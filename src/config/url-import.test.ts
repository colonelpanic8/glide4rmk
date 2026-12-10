import { describe, expect, it, vi } from "vitest";
import { fetchLayoutFromUrl, parseLayoutUrl } from "./url-import";

describe("parseLayoutUrl", () => {
  it("rewrites GitHub blob and raw file links to raw.githubusercontent.com", () => {
    expect(parseLayoutUrl("https://github.com/moosylog/layouts/blob/main/my-layout.toml")).toEqual({
      ok: true,
      value: {
        fetchUrl: "https://raw.githubusercontent.com/moosylog/layouts/main/my-layout.toml",
        sourceUrl: "https://github.com/moosylog/layouts/blob/main/my-layout.toml",
        name: "my-layout.toml",
        kind: "github",
      },
    });

    expect(parseLayoutUrl("https://www.github.com/owner/repo/blob/feat/branch/dir/backup.json?plain=1#L10")).toEqual({
      ok: true,
      value: {
        fetchUrl: "https://raw.githubusercontent.com/owner/repo/feat/branch/dir/backup.json",
        sourceUrl: "https://www.github.com/owner/repo/blob/feat/branch/dir/backup.json?plain=1#L10",
        name: "backup.json",
        kind: "github",
      },
    });

    expect(parseLayoutUrl("http://github.com/owner/repo/raw/main/my%20layout.toml")).toEqual({
      ok: true,
      value: {
        fetchUrl: "https://raw.githubusercontent.com/owner/repo/main/my%20layout.toml",
        sourceUrl: "http://github.com/owner/repo/raw/main/my%20layout.toml",
        name: "my layout.toml",
        kind: "github",
      },
    });
  });

  it("accepts raw.githubusercontent.com links directly", () => {
    expect(parseLayoutUrl("https://raw.githubusercontent.com/owner/repo/main/config/board.toml#top")).toEqual({
      ok: true,
      value: {
        fetchUrl: "https://raw.githubusercontent.com/owner/repo/main/config/board.toml",
        sourceUrl: "https://raw.githubusercontent.com/owner/repo/main/config/board.toml#top",
        name: "board.toml",
        kind: "github",
      },
    });
  });

  it("normalizes GitHub Gist page and raw links to gist.githubusercontent.com", () => {
    const id = "0123456789abcdef0123456789abcdef";
    const rev = "abcdef0123456789abcdef0123456789abcdef01";

    expect(parseLayoutUrl(`https://gist.github.com/octocat/${id}`)).toEqual({
      ok: true,
      value: {
        fetchUrl: `https://gist.githubusercontent.com/octocat/${id}/raw`,
        sourceUrl: `https://gist.github.com/octocat/${id}`,
        name: "gist-01234567",
        kind: "gist",
      },
    });

    expect(parseLayoutUrl(`https://gist.github.com/octocat/${id}#file-my_layout-toml`)).toEqual({
      ok: true,
      value: {
        fetchUrl: `https://gist.githubusercontent.com/octocat/${id}/raw`,
        sourceUrl: `https://gist.github.com/octocat/${id}#file-my_layout-toml`,
        name: "my_layout.toml",
        kind: "gist",
      },
    });

    expect(parseLayoutUrl(`https://gist.github.com/${id}`)).toEqual({
      ok: true,
      value: {
        fetchUrl: `https://gist.githubusercontent.com/raw/${id}`,
        sourceUrl: `https://gist.github.com/${id}`,
        name: "gist-01234567",
        kind: "gist",
      },
    });

    expect(parseLayoutUrl(`https://gist.github.com/octocat/${id}/${rev}`)).toEqual({
      ok: true,
      value: {
        fetchUrl: `https://gist.githubusercontent.com/octocat/${id}/raw/${rev}`,
        sourceUrl: `https://gist.github.com/octocat/${id}/${rev}`,
        name: "gist-01234567",
        kind: "gist",
      },
    });

    expect(parseLayoutUrl(`https://gist.githubusercontent.com/octocat/${id}/raw/${rev}/layout.json`)).toEqual({
      ok: true,
      value: {
        fetchUrl: `https://gist.githubusercontent.com/octocat/${id}/raw/${rev}/layout.json`,
        sourceUrl: `https://gist.githubusercontent.com/octocat/${id}/raw/${rev}/layout.json`,
        name: "layout.json",
        kind: "gist",
      },
    });
  });

  it("accepts direct public .toml and .json URLs", () => {
    expect(parseLayoutUrl("  https://example.com/keyboards/custom.TOML?v=2#section  ")).toEqual({
      ok: true,
      value: {
        fetchUrl: "https://example.com/keyboards/custom.TOML?v=2",
        sourceUrl: "https://example.com/keyboards/custom.TOML?v=2#section",
        name: "custom.TOML",
        kind: "direct",
      },
    });

    expect(parseLayoutUrl("https://cdn.example.org/backup.json")).toEqual({
      ok: true,
      value: {
        fetchUrl: "https://cdn.example.org/backup.json",
        sourceUrl: "https://cdn.example.org/backup.json",
        name: "backup.json",
        kind: "direct",
      },
    });
  });

  it("rejects empty, malformed, non-http(s), credentialed, repository, and non-layout URLs", () => {
    expect(parseLayoutUrl("   ")).toEqual({ ok: false, message: expect.stringContaining("Paste a link") });
    expect(parseLayoutUrl("not a url")).toEqual({ ok: false, message: expect.stringContaining("not a valid web address") });
    expect(parseLayoutUrl("file:///etc/passwd.toml")).toEqual({ ok: false, message: expect.stringContaining("http:// and https://") });
    expect(parseLayoutUrl("javascript:alert(1)")).toEqual({ ok: false, message: expect.stringContaining("http:// and https://") });
    expect(parseLayoutUrl("ftp://example.com/layout.toml")).toEqual({ ok: false, message: expect.stringContaining("http:// and https://") });
    expect(parseLayoutUrl("https://user:pass@example.com/layout.toml")).toEqual({ ok: false, message: expect.stringContaining("username or password") });
    expect(parseLayoutUrl("https://github.com/owner/repo")).toEqual({ ok: false, message: expect.stringContaining("open the .toml or .json file on GitHub") });
    expect(parseLayoutUrl("https://github.com/owner/repo/tree/main/layouts")).toEqual({ ok: false, message: expect.stringContaining("open the .toml or .json file on GitHub") });
    expect(parseLayoutUrl("https://github.com/owner/repo/blob/main/config/board.keymap")).toEqual({ ok: false, message: expect.stringContaining("only .toml and .json") });
    expect(parseLayoutUrl("https://raw.githubusercontent.com/owner/repo/main")).toEqual({ ok: false, message: expect.stringContaining("does not point to a file") });
    expect(parseLayoutUrl("https://gist.github.com/octocat")).toEqual({ ok: false, message: expect.stringContaining("not a profile page") });
    expect(parseLayoutUrl("https://gist.githubusercontent.com/octocat/0123456789abcdef0123456789abcdef")).toEqual({ ok: false, message: expect.stringContaining("does not point to a raw gist file") });
    expect(parseLayoutUrl("https://example.com/")).toEqual({ ok: false, message: expect.stringContaining("does not point to a .toml or .json") });
    expect(parseLayoutUrl("https://example.com/readme.md")).toEqual({ ok: false, message: expect.stringContaining("only .toml and .json") });
  });
});

describe("fetchLayoutFromUrl", () => {
  it("downloads the normalized raw URL and returns its text and filename", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response("[keyboard]\n", { status: 200 }));
    const result = await fetchLayoutFromUrl(
      "https://github.com/owner/repo/blob/main/travel.toml",
      { fetch: fetchMock },
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "https://raw.githubusercontent.com/owner/repo/main/travel.toml",
      undefined,
    );
    expect(result.name).toBe("travel.toml");
    expect(result.text).toBe("[keyboard]\n");
    expect(result.resolved.kind).toBe("github");
  });

  it("refines an extensionless gist filename from Content-Disposition or redirected response URL", async () => {
    const id = "0123456789abcdef0123456789abcdef";
    const fromHeader = vi.fn<typeof fetch>(async () =>
      new Response('{"keyboard":"glove80"}', {
        status: 200,
        headers: { "content-disposition": 'inline; filename="shared.json"' },
      }),
    );
    const first = await fetchLayoutFromUrl(`https://gist.github.com/octocat/${id}`, { fetch: fromHeader });
    expect(first.name).toBe("shared.json");

    const fromUrl = vi.fn<typeof fetch>(async () => {
      const response = new Response("[keyboard]\n", { status: 200 });
      Object.defineProperty(response, "url", { value: `https://gist.githubusercontent.com/octocat/${id}/raw/abc/desk.toml` });
      return response;
    });
    const second = await fetchLayoutFromUrl(`https://gist.github.com/octocat/${id}`, { fetch: fromUrl });
    expect(second.name).toBe("desk.toml");
  });

  it("reports HTTP 404, 403, and other error statuses consequence-first", async () => {
    const notFound = vi.fn<typeof fetch>(async () => new Response("Not Found", { status: 404 }));
    await expect(fetchLayoutFromUrl("https://example.com/a.toml", { fetch: notFound }))
      .rejects.toThrow(/Could not download a\.toml.*not found \(404\)/);

    const forbidden = vi.fn<typeof fetch>(async () => new Response("Forbidden", { status: 403 }));
    await expect(fetchLayoutFromUrl("https://example.com/private.json", { fetch: forbidden }))
      .rejects.toThrow(/Could not download private\.json.*access was denied \(403\)/);

    const serverError = vi.fn<typeof fetch>(async () => new Response("Err", { status: 502, statusText: "Bad Gateway" }));
    await expect(fetchLayoutFromUrl("https://example.com/b.toml", { fetch: serverError }))
      .rejects.toThrow(/Could not download b\.toml.*502 Bad Gateway/);
  });

  it("reports network/CORS failures clearly and rethrows aborts", async () => {
    const failed = vi.fn<typeof fetch>(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(fetchLayoutFromUrl("https://example.com/c.toml", { fetch: failed }))
      .rejects.toThrow(/Could not download c\.toml.*CORS/);

    const controller = new AbortController();
    controller.abort();
    const aborted = vi.fn<typeof fetch>(async () => {
      throw new DOMException("Aborted", "AbortError");
    });
    await expect(fetchLayoutFromUrl("https://example.com/c.toml", { fetch: aborted, signal: controller.signal }))
      .rejects.toThrow(/Aborted/);
  });

  it("rejects HTML pages, empty files, and oversized responses", async () => {
    const htmlHeader = vi.fn<typeof fetch>(async () =>
      new Response("not html", { status: 200, headers: { "content-type": "text/html; charset=utf-8" } }),
    );
    await expect(fetchLayoutFromUrl("https://example.com/page.toml", { fetch: htmlHeader }))
      .rejects.toThrow(/returned a web page instead of a layout file/);

    const htmlBody = vi.fn<typeof fetch>(async () => new Response("<!DOCTYPE html><html></html>", { status: 200 }));
    await expect(fetchLayoutFromUrl("https://example.com/page.json", { fetch: htmlBody }))
      .rejects.toThrow(/returned a web page instead of a layout file/);

    const empty = vi.fn<typeof fetch>(async () => new Response("   \n", { status: 200 }));
    await expect(fetchLayoutFromUrl("https://example.com/empty.toml", { fetch: empty }))
      .rejects.toThrow(/file at that link is empty/);

    const huge = vi.fn<typeof fetch>(async () =>
      new Response("ok", { status: 200, headers: { "content-length": String(6 * 1024 * 1024) } }),
    );
    await expect(fetchLayoutFromUrl("https://example.com/huge.json", { fetch: huge }))
      .rejects.toThrow(/larger than 5 MB/);
  });

  it("rejects invalid URLs before calling fetch", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    await expect(fetchLayoutFromUrl("ftp://example.com/a.toml", { fetch: fetchMock }))
      .rejects.toThrow(/http:\/\/ and https:\/\//);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
