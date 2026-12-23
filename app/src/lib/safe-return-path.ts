/** Only allow same-site routes. Never redirect a recovery or login session off-site. */
export function safeReturnPath(value: string | null, fallback = "/cuenta"): string {
  if (!value || !value.startsWith("/") || /^[\/][\/\\]/.test(value) || /[\\\u0000-\u0020\u007f]/.test(value)) return fallback;
  // Reject ambiguous encoded slashes/backslashes in the leading path.
  if (/^\/(?:%2f|%5c)/i.test(value)) return fallback;
  try {
    const url = new URL(value, "https://local.invalid");
    if (url.origin !== "https://local.invalid" || url.pathname.startsWith("//") || /^\/(?:%2f|%5c)/i.test(url.pathname)) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
