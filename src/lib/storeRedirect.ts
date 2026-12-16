export type Store = "apple" | "google";

/**
 * Which store a device should be sent to, like onelink.to does.
 * iPadOS reports a Mac user agent by default, so a Mac with a touch screen counts as an iPad.
 * Returns null for desktops, which stay on the page and see both store buttons.
 */
export function storeFor(userAgent: string, maxTouchPoints: number): Store | null {
  if (/android/i.test(userAgent)) return "google";
  if (/iphone|ipad|ipod/i.test(userAgent)) return "apple";
  if (/macintosh/i.test(userAgent) && maxTouchPoints > 1) return "apple";
  return null;
}
