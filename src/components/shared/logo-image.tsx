import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * A team logo from someone else's image host. Those links can go dead (Wikipedia's NFL
 * thumbnails started answering 400 in December 2026), so a logo that fails to load is
 * dropped rather than shown as a broken-image box. `keepSpace` leaves an empty slot of
 * the same size, for rows that line up on the logo column.
 */
export function LogoImage({
  url,
  className,
  keepSpace = false,
}: {
  url: string | null | undefined;
  className?: string;
  keepSpace?: boolean;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (!url || failedUrl === url) {
    return keepSpace ? (
      <span aria-hidden="true" className={cn("shrink-0", className)} />
    ) : null;
  }
  return (
    <img
      src={url}
      alt=""
      draggable={false}
      onError={() => setFailedUrl(url)}
      className={cn("shrink-0 object-contain", className)}
    />
  );
}
