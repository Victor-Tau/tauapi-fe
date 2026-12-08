const STORAGE_KEY = "api-console-notice-seen";

/** FNV-1a: a short, stable fingerprint of the notice text (not security-related). */
export function noticeFingerprint(content: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < content.length; index++) {
    hash ^= content.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${content.length}:${(hash >>> 0).toString(16)}`;
}

/** An empty notice is never shown; otherwise it shows until this exact text is dismissed. */
export function shouldShowNotice(
  content: string,
  seen: string | null,
): boolean {
  const text = content.trim();
  return text !== "" && noticeFingerprint(text) !== seen;
}

export function readSeenNotice(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function markNoticeSeen(content: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, noticeFingerprint(content.trim()));
  } catch {
    // Storage unavailable (private mode): the notice simply shows again next time.
  }
}
