// Opening or importing a public layout file from a link (GitHub, GitHub Gist,
// or a direct public .toml / .json URL). Pure URL normalization and validation
// stay separate from the network fetch so screens can validate immediately and
// tests can cover every link shape without touching the network.

export type LayoutUrlKind = "github" | "gist" | "direct";

export interface ResolvedLayoutUrl {
  /** The normalized URL to download from (for example, raw.githubusercontent.com). */
  fetchUrl: string;
  /** The trimmed URL as entered. */
  sourceUrl: string;
  /** Display filename for the workspace and transfer reports. */
  name: string;
  /** Where the link points. */
  kind: LayoutUrlKind;
}

export type LayoutUrlResult =
  | { ok: true; value: ResolvedLayoutUrl }
  | { ok: false; message: string };

/** A layout file already read into memory, with the name shown for it. */
export interface LayoutText {
  name: string;
  text: string;
}

export interface FetchedLayout extends LayoutText {
  resolved: ResolvedLayoutUrl;
}

export interface FetchLayoutOptions {
  fetch?: typeof fetch;
  signal?: AbortSignal;
}

const MAX_LAYOUT_BYTES = 5 * 1024 * 1024;
const SUPPORTED_EXT = /\.(toml|json)$/i;
const GIST_ID = /^[0-9a-f]{10,}$/i;
const LEGACY_GIST_ID = /^\d+$/;
const FULL_SHA = /^[0-9a-f]{40}$/i;
const SHORT_SHA = /^[0-9a-f]{7,40}$/i;
const GIST_FILE_HASH = /^#file-(.+)-(toml|json)$/i;
const HTML_SNIFF = /^\s*(?:<!doctype\s+html\b|<html\b)/i;

const isGistId = (segment: string): boolean => GIST_ID.test(segment) || LEGACY_GIST_ID.test(segment);

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function gistNameFromHash(hash: string): string | undefined {
  const match = GIST_FILE_HASH.exec(hash);
  return match ? `${match[1]}.${match[2].toLowerCase()}` : undefined;
}

function unsupportedFileError(fileName: string): { ok: false; message: string } {
  return {
    ok: false,
    message: `Cannot open ${fileName}: only .toml and .json layout files are supported.`,
  };
}

function parseGitHubUrl(segments: string[], sourceUrl: string): LayoutUrlResult {
  if (segments.length >= 5 && (segments[2] === "blob" || segments[2] === "raw")) {
    const [owner, repo, , ...rest] = segments;
    const fileName = decodeSegment(rest[rest.length - 1]);
    if (!SUPPORTED_EXT.test(fileName)) return unsupportedFileError(fileName);
    const fetchUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${rest.join("/")}`;
    return { ok: true, value: { fetchUrl, sourceUrl, name: fileName, kind: "github" } };
  }
  return {
    ok: false,
    message: "Cannot open that GitHub link: open the .toml or .json file on GitHub and copy its link.",
  };
}

function parseRawGitHubUrl(url: URL, segments: string[], sourceUrl: string): LayoutUrlResult {
  if (segments.length < 4) {
    return { ok: false, message: "Cannot open that link: it does not point to a file on GitHub." };
  }
  const fileName = decodeSegment(segments[segments.length - 1]);
  if (!SUPPORTED_EXT.test(fileName)) return unsupportedFileError(fileName);
  const fetchUrl = `https://raw.githubusercontent.com/${segments.join("/")}${url.search}`;
  return { ok: true, value: { fetchUrl, sourceUrl, name: fileName, kind: "github" } };
}

function gistRawFileName(afterRaw: string[], hash: string, gistId: string): { ok: true; name: string } | { ok: false; message: string } {
  if (afterRaw.length === 0) {
    return { ok: true, name: gistNameFromHash(hash) ?? `gist-${gistId.slice(0, 8)}` };
  }
  const last = decodeSegment(afterRaw[afterRaw.length - 1]);
  const isCommitOnly = afterRaw.length === 1 && FULL_SHA.test(last);
  if (isCommitOnly) {
    return { ok: true, name: gistNameFromHash(hash) ?? `gist-${gistId.slice(0, 8)}` };
  }
  if (!SUPPORTED_EXT.test(last)) return unsupportedFileError(last);
  return { ok: true, name: last };
}

function parseGistPageUrl(url: URL, segments: string[], sourceUrl: string): LayoutUrlResult {
  if (segments.length === 1 && isGistId(segments[0])) {
    const gistId = segments[0];
    return {
      ok: true,
      value: {
        fetchUrl: `https://gist.githubusercontent.com/raw/${gistId}`,
        sourceUrl,
        name: gistNameFromHash(url.hash) ?? `gist-${gistId.slice(0, 8)}`,
        kind: "gist",
      },
    };
  }
  if (segments.length >= 2 && isGistId(segments[1])) {
    const [user, gistId, ...rest] = segments;
    if (rest.length === 0) {
      return {
        ok: true,
        value: {
          fetchUrl: `https://gist.githubusercontent.com/${user}/${gistId}/raw`,
          sourceUrl,
          name: gistNameFromHash(url.hash) ?? `gist-${gistId.slice(0, 8)}`,
          kind: "gist",
        },
      };
    }
    if (rest[0] === "raw") {
      const checked = gistRawFileName(rest.slice(1), url.hash, gistId);
      if (!checked.ok) return checked;
      return {
        ok: true,
        value: {
          fetchUrl: `https://gist.githubusercontent.com/${user}/${gistId}/${rest.join("/")}`,
          sourceUrl,
          name: checked.name,
          kind: "gist",
        },
      };
    }
    if (rest.length === 1 && SHORT_SHA.test(rest[0])) {
      return {
        ok: true,
        value: {
          fetchUrl: `https://gist.githubusercontent.com/${user}/${gistId}/raw/${rest[0]}`,
          sourceUrl,
          name: gistNameFromHash(url.hash) ?? `gist-${gistId.slice(0, 8)}`,
          kind: "gist",
        },
      };
    }
    return {
      ok: false,
      message: "Cannot open that Gist link: copy the link to the gist itself or its Raw file.",
    };
  }
  return {
    ok: false,
    message: "Cannot open that Gist link: copy the link to a public gist, not a profile page.",
  };
}

function parseRawGistUrl(url: URL, segments: string[], sourceUrl: string): LayoutUrlResult {
  if (segments.length >= 2 && segments[0] === "raw" && isGistId(segments[1])) {
    const checked = gistRawFileName(segments.slice(2), url.hash, segments[1]);
    if (!checked.ok) return checked;
    return {
      ok: true,
      value: {
        fetchUrl: `https://gist.githubusercontent.com/${segments.join("/")}${url.search}`,
        sourceUrl,
        name: checked.name,
        kind: "gist",
      },
    };
  }
  if (segments.length >= 3 && isGistId(segments[1]) && segments[2] === "raw") {
    const checked = gistRawFileName(segments.slice(3), url.hash, segments[1]);
    if (!checked.ok) return checked;
    return {
      ok: true,
      value: {
        fetchUrl: `https://gist.githubusercontent.com/${segments.join("/")}${url.search}`,
        sourceUrl,
        name: checked.name,
        kind: "gist",
      },
    };
  }
  return { ok: false, message: "Cannot open that Gist link: it does not point to a raw gist file." };
}

/** Validates and normalizes a user-pasted layout URL without making any network call. */
export function parseLayoutUrl(input: string): LayoutUrlResult {
  const sourceUrl = input.trim();
  if (!sourceUrl) {
    return { ok: false, message: "Paste a link to a .toml or .json layout file." };
  }
  let url: URL;
  try {
    url = new URL(sourceUrl);
  } catch {
    return { ok: false, message: "Cannot open that link: it is not a valid web address." };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { ok: false, message: "Cannot open that link: only http:// and https:// links are supported." };
  }
  if (url.username || url.password) {
    return { ok: false, message: "Cannot open that link: links with a username or password are not supported." };
  }

  const host = url.hostname.toLowerCase();
  const segments = url.pathname.split("/").filter(Boolean);

  if (host === "github.com" || host === "www.github.com") {
    return parseGitHubUrl(segments, sourceUrl);
  }
  if (host === "raw.githubusercontent.com") {
    return parseRawGitHubUrl(url, segments, sourceUrl);
  }
  if (host === "gist.github.com") {
    return parseGistPageUrl(url, segments, sourceUrl);
  }
  if (host === "gist.githubusercontent.com") {
    return parseRawGistUrl(url, segments, sourceUrl);
  }

  if (segments.length === 0 || url.pathname.endsWith("/")) {
    return { ok: false, message: "Cannot open that link: it does not point to a .toml or .json layout file." };
  }
  const fileName = decodeSegment(segments[segments.length - 1]);
  if (!SUPPORTED_EXT.test(fileName)) return unsupportedFileError(fileName);
  const fetchUrl = `${url.origin}${url.pathname}${url.search}`;
  return { ok: true, value: { fetchUrl, sourceUrl, name: fileName, kind: "direct" } };
}

function refinedName(resolved: ResolvedLayoutUrl, response: Response): string {
  if (SUPPORTED_EXT.test(resolved.name)) return resolved.name;
  const disposition = response.headers?.get("content-disposition") ?? "";
  const dispMatch = /filename\*?=(?:UTF-8''|"?)([^";\r\n"]+)/i.exec(disposition);
  if (dispMatch) {
    const candidate = decodeSegment(dispMatch[1].trim());
    if (SUPPORTED_EXT.test(candidate)) return candidate;
  }
  if (response.url) {
    try {
      const last = new URL(response.url).pathname.split("/").filter(Boolean).pop();
      if (last) {
        const candidate = decodeSegment(last);
        if (SUPPORTED_EXT.test(candidate)) return candidate;
      }
    } catch {
      // Ignore malformed response.url values from custom test doubles.
    }
  }
  return resolved.name;
}

/** Validates, normalizes, and downloads a public layout file from its URL. */
export async function fetchLayoutFromUrl(
  input: string,
  options: FetchLayoutOptions = {},
): Promise<FetchedLayout> {
  const parsed = parseLayoutUrl(input);
  if (!parsed.ok) throw new Error(parsed.message);
  const resolved = parsed.value;
  const fetchFn = options.fetch ?? fetch;

  let response: Response;
  try {
    response = await fetchFn(resolved.fetchUrl, options.signal ? { signal: options.signal } : undefined);
  } catch (error) {
    if (options.signal?.aborted || (error instanceof Error && error.name === "AbortError")) {
      throw error;
    }
    throw new Error(
      `Could not download ${resolved.name}: the browser could not reach that address. Check your connection, that the file is public, and that the host allows browser downloads (CORS).`,
    );
  }

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error(
        `Could not download ${resolved.name}: the file was not found (404). Check that the link is right and the file is public.`,
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        `Could not download ${resolved.name}: access was denied (${response.status}). Only public files can be opened by link.`,
      );
    }
    const status = response.statusText ? `${response.status} ${response.statusText}` : String(response.status);
    throw new Error(`Could not download ${resolved.name}: the server answered ${status}.`);
  }

  const lengthHeader = response.headers?.get("content-length");
  if (lengthHeader && Number(lengthHeader) > MAX_LAYOUT_BYTES) {
    throw new Error(`Could not open ${resolved.name}: the file is larger than 5 MB and does not look like a layout file.`);
  }

  const contentType = response.headers?.get("content-type") ?? "";
  if (/\btext\/html\b/i.test(contentType)) {
    throw new Error(
      `Could not open ${resolved.name}: that link returned a web page instead of a layout file. Check that it points to a public .toml or .json file.`,
    );
  }

  const text = await response.text();
  if (text.length > MAX_LAYOUT_BYTES) {
    throw new Error(`Could not open ${resolved.name}: the file is larger than 5 MB and does not look like a layout file.`);
  }
  if (text.trim().length === 0) {
    throw new Error(`Could not open ${resolved.name}: the file at that link is empty.`);
  }
  if (HTML_SNIFF.test(text)) {
    throw new Error(
      `Could not open ${resolved.name}: that link returned a web page instead of a layout file. Check that it points to a public .toml or .json file.`,
    );
  }

  return { name: refinedName(resolved, response), text, resolved };
}
