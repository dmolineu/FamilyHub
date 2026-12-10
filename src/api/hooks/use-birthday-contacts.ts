import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FAMILY_DATA_REFRESH_MS } from "@/api/live-refresh";
import { birthdayContactsService } from "@/api/services";
import { assertOnlineForWrite } from "@/lib/offline/read-only-guard";
import type {
  ApiResponse,
  BirthdayContact,
  BirthdayContactRequest,
} from "@/lib/types";

export const birthdayContactKeys = {
  all: ["birthday-contacts"] as const,
};

const NONE: BirthdayContact[] = [];

/**
 * Relatives and friends kept for their birthdays, A to Z. Refetched like other family
 * data, so one added on a phone reaches the wall within a minute. Empty (never
 * undefined) while loading or when the server can't be reached, so the birthday lists
 * still show the members'.
 */
export function useBirthdayContacts(): BirthdayContact[] {
  const query = useQuery({
    queryKey: birthdayContactKeys.all,
    queryFn: () => birthdayContactsService.list(),
    select: (response: ApiResponse<BirthdayContact[]>) => response.data,
    refetchInterval: FAMILY_DATA_REFRESH_MS,
    staleTime: 15 * 1000,
  });
  return query.data ?? NONE;
}

/** Adds, changes (with an id) or removes a contact; anyone may, no PIN. */
export function useSaveBirthdayContact() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      request,
    }: {
      id?: string;
      request: BirthdayContactRequest;
    }) => {
      assertOnlineForWrite();
      return id
        ? birthdayContactsService.update(id, request)
        : birthdayContactsService.add(request);
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: birthdayContactKeys.all }),
  });
}

/** Removes a contact. */
export function useRemoveBirthdayContact() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => {
      assertOnlineForWrite();
      return birthdayContactsService.remove(id);
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: birthdayContactKeys.all }),
  });
}
