export const researchUrlError = "Source URL must be a valid http:// or https:// URL, or left blank.";

/** Shared input and rendering policy. Never resolve against the app's origin. */
export function parseResearchUrl(value: unknown):
  | { success: true; url: string | null }
  | { success: false } {
  if (value == null) return { success: true, url: null };
  if (typeof value !== "string" || value.length > 2048) return { success: false };
  const url = value.trim();
  if (!url) return { success: true, url: null };
  // Reject parser-normalized controls and scheme obfuscation before URL parsing.
  if (!/^https?:\/\//i.test(url) || /[\s\u0000-\u001f\u007f]/u.test(url)) {
    return { success: false };
  }
  try {
    const parsed = new URL(url);
    if (!parsed.hostname || !["http:", "https:"].includes(parsed.protocol)) {
      return { success: false };
    }
    return { success: true, url };
  } catch {
    return { success: false };
  }
}

/** Unsafe legacy data remains readable text, never a navigable URL. */
export function safeResearchHref(value: unknown): string | null {
  const parsed = parseResearchUrl(value);
  return parsed.success ? parsed.url : null;
}
