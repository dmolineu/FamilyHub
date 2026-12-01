import { encode } from "uqr";

interface AuthenticatorQrCodeProps {
  /** The otpauth:// link the authenticator app scans. */
  uri: string;
  /** What a screen reader says, e.g. "QR code for Mom's app". */
  label: string;
}

/**
 * The QR code a parent scans to add FamilyHub to an authenticator app. Drawn
 * as plain SVG from the module grid uqr computes (no HTML injected), black on
 * white whatever the theme, because phone cameras read dark-on-light codes
 * best. A default export so the profile can load it (and uqr) only when a
 * parent adds an app, keeping it out of the wall's first download.
 */
export default function AuthenticatorQrCode({
  uri,
  label,
}: AuthenticatorQrCodeProps) {
  // A 2-module quiet border, enough on the white card around it.
  const qr = encode(uri, { border: 2 });
  let path = "";
  qr.data.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) path += `M${x} ${y}h1v1h-1z`;
    });
  });
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${qr.size} ${qr.size}`}
      shapeRendering="crispEdges"
      className="h-48 w-48 rounded-md"
    >
      <rect width={qr.size} height={qr.size} fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  );
}
