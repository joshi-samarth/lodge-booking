// Placeholder origin used only to let the URL parser reject anything that would leave this site
const INTERNAL_BASE = 'http://internal.invalid';

/**
 * Returns a same-site path ("/rooms?x=1#top") for a post-login redirect target, or null if it is not safe.
 *
 * Redirect targets come from places an attacker can influence (?from=, ?redirect=, history state, session storage).
 * Following them blindly lets a crafted link such as /login?from=https://evil.example send a signed-in user to
 * another site (open redirect / phishing). Only plain site-relative paths are accepted.
 *
 * @param {string | { pathname?: string, search?: string, hash?: string } | null | undefined} candidate
 * @returns {string | null}
 */
export function toSafeInternalPath(candidate) {
  let raw = null;
  if (typeof candidate === 'string') {
    raw = candidate.trim();
  } else if (candidate && typeof candidate === 'object' && typeof candidate.pathname === 'string') {
    raw = `${candidate.pathname}${candidate.search || ''}${candidate.hash || ''}`;
  }
  if (!raw) return null;

  // Must be an absolute path on this site: "/x" yes; "x", "https://..", "//host" (protocol-relative) no
  if (!raw.startsWith('/') || raw.startsWith('//')) return null;
  // Backslashes are treated as "/" by browsers ("/\host"), and control characters (tab, newline) are stripped by
  // URL parsers, which can turn "/<tab>/host" into "//host"
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return null;

  try {
    const url = new URL(raw, INTERNAL_BASE);
    if (url.origin !== INTERNAL_BASE) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}
