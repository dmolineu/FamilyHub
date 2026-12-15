import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Photo } from "@/lib/types";
import { useScreensaverStore } from "@/stores";
import { useParentGraceStore } from "@/stores/parent-grace-store";
import {
  getMockPhotos,
  seedMockPhotoSource,
  seedMockPhotos,
  setupMswServer,
} from "@/test/mocks/server";
import {
  fireEvent,
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
  within,
} from "@/test/test-utils";
import { PhotosView } from "./photos-view";

const prepare = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prepare-photo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/prepare-photo")>()),
  preparePhotoForUpload: prepare,
}));

setupMswServer();

beforeAll(() => {
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:thumb-${++n}`);
  URL.revokeObjectURL = vi.fn();
});

function photo(id: string): Photo {
  return {
    id,
    contentType: "image/jpeg",
    width: 1920,
    height: 1080,
    sizeBytes: 1000,
    createdAt: "2026-10-25T20:00:00Z",
  };
}

/**
 * One finger dragged across the open photo and lifted. Browsers may send a click
 * after it, so this does too. Sent as MouseEvents because fireEvent.pointer* drops
 * clientX in jsdom.
 */
function drag(viewer: HTMLElement, dx: number, dy = 0) {
  const target = within(viewer).getByRole("button");
  const at = (type: string, x: number, y: number) =>
    fireEvent(
      target,
      new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }),
    );
  at("pointerdown", 400, 300);
  at("pointermove", 400 + dx, 300 + dy);
  at("pointerup", 400 + dx, 300 + dy);
  at("click", 400 + dx, 300 + dy);
}

describe("PhotosView", () => {
  beforeEach(() => {
    seedFamilyStore({ members: [{ id: "m1", name: "Mom", color: "coral" }] });
    prepare.mockReset();
    prepare.mockImplementation(
      async (file: File) => new Blob([file.name], { type: "image/jpeg" }),
    );
  });

  it("shows the family's photos as thumbnails", async () => {
    seedMockPhotos([photo("p1"), photo("p2")]);
    renderWithUser(<PhotosView />);

    const thumbs = await screen.findAllByRole("img", { name: /^Added / });
    expect(thumbs).toHaveLength(2);
    expect(screen.getByText("2 photos")).toBeInTheDocument();
  });

  it("explains what photos are for when there are none", async () => {
    renderWithUser(<PhotosView />);

    expect(
      await screen.findByText(/Add photos to show them on the screensaver/),
    ).toBeInTheDocument();
  });

  it("says where to choose a folder of photos the family already has", async () => {
    renderWithUser(<PhotosView />);

    expect(
      await screen.findByText(/Settings → Photos → Photos from a folder/),
    ).toBeInTheDocument();
  });

  it("shows the photos from the family's folder beside the ones added here", async () => {
    seedMockPhotos([photo("p1")]);
    seedMockPhotoSource({ folder: "/photos/nas/Photos", photoCount: 3 }, [
      "f1",
      "f2",
      "f3",
    ]);
    renderWithUser(<PhotosView />);

    expect(
      await screen.findByRole("heading", { name: "From /photos/nas/Photos" }),
    ).toBeInTheDocument();
    const folder = screen.getByRole("list", {
      name: "From /photos/nas/Photos",
    });
    expect(
      await within(folder).findAllByRole("img", { name: /^photo-\d\.jpg, / }),
    ).toHaveLength(3);
    // The share is only ever read: no deleting its photos from here.
    expect(
      within(folder).queryByRole("button", { name: "Delete photo" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Added here" }),
    ).toBeInTheDocument();
    expect(screen.getByText("4 photos")).toBeInTheDocument();
    expect(screen.queryByText("No photos yet")).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Settings → Photos → Photos from a folder/),
    ).not.toBeInTheDocument();
  });

  it("shows more of the folder's photos on request", async () => {
    const ids = Array.from({ length: 70 }, (_, i) => `f${i + 1}`);
    seedMockPhotoSource({ folder: "/photos/nas/Photos", photoCount: 70 }, ids);
    const { user } = renderWithUser(<PhotosView />);

    const folder = await screen.findByRole("list", {
      name: "From /photos/nas/Photos",
    });
    await waitFor(() =>
      expect(within(folder).getAllByRole("listitem")).toHaveLength(60),
    );
    await user.click(screen.getByRole("button", { name: "Show more photos" }));
    await waitFor(() =>
      expect(within(folder).getAllByRole("listitem")).toHaveLength(70),
    );
    expect(
      screen.queryByRole("button", { name: "Show more photos" }),
    ).not.toBeInTheDocument();
  });

  it("says when the family's folder is still being read", async () => {
    seedMockPhotoSource({
      folder: "/photos/nas/Photos",
      photoCount: 12,
      indexing: true,
    });
    renderWithUser(<PhotosView />);

    expect(
      await screen.findByText("Reading the photos in /photos/nas/Photos…"),
    ).toBeInTheDocument();
  });

  it("shrinks and uploads each chosen photo", async () => {
    const { user } = renderWithUser(<PhotosView />);

    await user.upload(screen.getByLabelText("Add photos"), [
      new File(["a"], "beach.jpg", { type: "image/jpeg" }),
      new File(["b"], "party.png", { type: "image/png" }),
    ]);

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Added 2 photos.",
    );
    expect(prepare).toHaveBeenCalledTimes(2);
    expect(getMockPhotos()).toHaveLength(2);
  });

  it("names a photo that could not be added and keeps going", async () => {
    prepare.mockImplementation(async (file: File) => {
      if (file.name.endsWith(".heic")) {
        throw new Error("This browser can't open that kind of photo.");
      }
      return new Blob([file.name], { type: "image/jpeg" });
    });
    const { user } = renderWithUser(<PhotosView />);

    await user.upload(screen.getByLabelText("Add photos"), [
      new File(["a"], "IMG_1.heic", { type: "image/heic" }),
      new File(["b"], "beach.jpg", { type: "image/jpeg" }),
    ]);

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Added 1 photo.",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "IMG_1.heic: This browser can't open that kind of photo.",
    );
  });

  it("deletes a photo after asking", async () => {
    seedMockPhotos([photo("p1"), photo("p2")]);
    const { user } = renderWithUser(<PhotosView />);

    const deletes = await screen.findAllByRole("button", {
      name: "Delete photo",
    });
    await user.click(deletes[0]);
    await user.click(await screen.findByRole("button", { name: "Delete" }));

    await waitFor(() =>
      expect(getMockPhotos().map((p) => p.id)).toEqual(["p2"]),
    );
    await waitFor(() =>
      expect(screen.getAllByRole("img", { name: /^Added / })).toHaveLength(1),
    );
  });

  it.each([
    ["a screen a parent just unlocked", false],
    ["a parent's trusted phone", true],
  ])(
    "asks a parent's PIN to delete, every time, after asking first: %s",
    async (_, fromPhone) => {
      // User, 2026-12-14: trash shows a confirmation, and a PIN is always needed,
      // even just after a parent unlocked something on this screen.
      seedFamilyStore({
        members: [
          {
            id: "m1",
            name: "Mom",
            color: "coral",
            role: "PARENT",
            hasPin: true,
          },
        ],
      });
      useParentGraceStore.getState().start({
        approverMemberId: "m1",
        approverName: "Mom",
        pin: "pp_mom",
        expiresAt: Date.now() + 300_000,
        fromPhone,
      });
      seedMockPhotos([photo("p1"), photo("p2")]);
      const { user } = renderWithUser(<PhotosView />);

      const deletes = await screen.findAllByRole("button", {
        name: "Delete photo",
      });
      await user.click(deletes[0]);
      const confirm = await screen.findByRole("dialog", {
        name: "Delete this photo?",
      });
      // No 5-minute shortcut: the pad asks which parent, then their PIN.
      await user.click(
        await within(confirm).findByRole("button", { name: /Mom/ }),
      );
      expect(
        await within(confirm).findByLabelText(/Mom's PIN/),
      ).toBeInTheDocument();
      expect(getMockPhotos()).toHaveLength(2);

      await user.keyboard("2468");
      await waitFor(() =>
        expect(getMockPhotos().map((p) => p.id)).toEqual(["p2"]),
      );
      useParentGraceStore.setState({ grace: null });
    },
  );

  it("shows a tapped photo full screen; a tap anywhere or Escape closes it", async () => {
    seedMockPhotos([photo("p1"), photo("p2")]);
    const { user } = renderWithUser(<PhotosView />);

    const opens = await screen.findAllByRole("button", { name: /^Show photo/ });
    await user.click(opens[1]);
    const viewer = await screen.findByRole("dialog", { name: "Photo" });
    const shown = await within(viewer).findByRole("img", { name: /2 of 2/ });
    // No X: the photo itself is the only thing to tap (user, 2026-12-14).
    expect(within(viewer).getAllByRole("button")).toHaveLength(1);

    await user.click(shown);
    expect(
      screen.queryByRole("dialog", { name: "Photo" }),
    ).not.toBeInTheDocument();

    // Escape closes it too, and the trash button never opens it.
    await user.click(opens[0]);
    await screen.findByRole("dialog", { name: "Photo" });
    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("dialog", { name: "Photo" }),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getAllByRole("button", { name: "Delete photo" })[0],
    );
    expect(
      screen.queryByRole("dialog", { name: "Photo" }),
    ).not.toBeInTheDocument();
  });

  it("swipes left to the next photo and right to the previous, stopping at the ends", async () => {
    seedMockPhotos([photo("p1"), photo("p2")]);
    seedMockPhotoSource({ folder: "/photos/nas/Photos", photoCount: 1 }, [
      "f1",
    ]);
    const { user } = renderWithUser(<PhotosView />);
    await screen.findByRole("button", { name: /^Show photo, photo-1/ });
    const opens = screen.getAllByRole("button", { name: /^Show photo/ });
    await user.click(opens[0]);
    const viewer = await screen.findByRole("dialog", { name: "Photo" });
    const shows = async (name: RegExp) => {
      expect(await within(viewer).findByRole("img", { name })).toBeVisible();
      expect(within(viewer).getAllByRole("img")).toHaveLength(1);
    };

    await shows(/1 of 2/);
    drag(viewer, 120); // already at the first
    await shows(/1 of 2/);
    drag(viewer, -120);
    await shows(/2 of 2/);
    drag(viewer, -120); // on into the family's folder
    await shows(/photo-1\.jpg/);
    drag(viewer, -120); // already at the last
    await shows(/photo-1\.jpg/);
    drag(viewer, 120);
    await shows(/2 of 2/);
    await user.keyboard("{ArrowLeft}");
    await shows(/1 of 2/);
    await user.keyboard("{ArrowRight}");
    await shows(/2 of 2/);
  });

  it("neither closes nor moves on a short or mostly up-and-down drag", async () => {
    seedMockPhotos([photo("p1"), photo("p2")]);
    const { user } = renderWithUser(<PhotosView />);
    const opens = await screen.findAllByRole("button", { name: /^Show photo/ });
    await user.click(opens[0]);
    const viewer = await screen.findByRole("dialog", { name: "Photo" });

    drag(viewer, -30);
    drag(viewer, -80, 200);
    expect(
      await within(viewer).findByRole("img", { name: /1 of 2/ }),
    ).toBeVisible();

    // A finger that wobbles a little is still a tap.
    drag(viewer, 5);
    expect(
      screen.queryByRole("dialog", { name: "Photo" }),
    ).not.toBeInTheDocument();
  });

  it("loads more of the folder while swiping near its end", async () => {
    const ids = Array.from({ length: 70 }, (_, i) => `f${i + 1}`);
    seedMockPhotoSource({ folder: "/photos/nas/Photos", photoCount: 70 }, ids);
    const { user } = renderWithUser(<PhotosView />);
    await waitFor(() =>
      expect(
        screen.getAllByRole("button", { name: /^Show photo/ }),
      ).toHaveLength(60),
    );
    await user.click(
      screen.getAllByRole("button", { name: /^Show photo/ })[59],
    );
    const viewer = await screen.findByRole("dialog", { name: "Photo" });
    await waitFor(() =>
      expect(
        screen.getAllByRole("button", { name: /^Show photo/ }),
      ).toHaveLength(70),
    );
    drag(viewer, -120);
    expect(
      await within(viewer).findByRole("img", { name: /61 of 70/ }),
    ).toBeVisible();
  });

  it("shows a photo from the family's folder full screen too", async () => {
    seedMockPhotoSource({ folder: "/photos/nas/Photos", photoCount: 1 }, [
      "f1",
    ]);
    const { user } = renderWithUser(<PhotosView />);
    const open = await screen.findAllByRole("button", { name: /^Show photo/ });
    await user.click(open[0]);
    expect(
      await screen.findByRole("dialog", { name: "Photo" }),
    ).toBeInTheDocument();
  });

  it("starts the slideshow on demand", async () => {
    seedMockPhotos([photo("p1")]);
    const { user } = renderWithUser(<PhotosView />);

    await user.click(
      await screen.findByRole("button", { name: "Start slideshow" }),
    );

    expect(useScreensaverStore.getState().isActive).toBe(true);
  });
});
