import { test } from "node:test";
import assert from "node:assert/strict";
import { checkTarget, handle } from "../src/index.js";

const SITE = "https://werunweb.com";

function get(url, origin = SITE) {
  return new Request(`https://seo.example.workers.dev/?url=${encodeURIComponent(url)}`, {
    headers: origin ? { origin } : {},
  });
}

function upstream(body, { status = 200, type = "text/html; charset=utf-8" } = {}) {
  return async () => new Response(body, { status, headers: { "content-type": type } });
}

test("public http and https addresses are allowed", () => {
  assert.ok(checkTarget("https://example.com/"));
  assert.ok(checkTarget("http://www.example.co.uk/robots.txt"));
  assert.ok(checkTarget("https://sub.domain.example.ca:443/page?x=1"));
});

test("anything that could reach an internal address is refused", () => {
  for (const bad of [
    "http://127.0.0.1/",
    "http://10.0.0.78:8420/",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]/",
    "http://localhost/",
    "http://printer.local/",
    "http://intranet/",
    "http://metadata.google.internal/",
    "https://example.com:8080/",
    "https://user:pass@example.com/",
    "file:///etc/passwd",
    "ftp://example.com/",
    "javascript:alert(1)",
    "",
    null,
    "not a url",
  ]) {
    assert.equal(checkTarget(bad), null, `should refuse ${bad}`);
  }
});

test("a page comes back with a CORS header for our own site", async () => {
  const res = await handle(get("https://example.com/"), upstream("<html><title>Hi</title></html>"));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("access-control-allow-origin"), SITE);
  assert.equal(await res.text(), "<html><title>Hi</title></html>");
});

test("other origins get the reply without permission to read it", async () => {
  const res = await handle(get("https://example.com/", "https://evil.example"), upstream("<html></html>"));
  assert.equal(res.headers.get("access-control-allow-origin"), null);
});

test("a local dev server may read it", async () => {
  const res = await handle(get("https://example.com/", "http://localhost:4321"), upstream("<html></html>"));
  assert.equal(res.headers.get("access-control-allow-origin"), "http://localhost:4321");
});

test("a missing robots.txt passes through as a 404, which seo.js reads as an answer", async () => {
  const res = await handle(get("https://example.com/robots.txt"), upstream("Not found", { status: 404, type: "text/plain" }));
  assert.equal(res.status, 404);
});

test("binary responses are refused", async () => {
  const res = await handle(get("https://example.com/video.mp4"), upstream("....", { type: "video/mp4" }));
  assert.equal(res.status, 415);
});

test("a page over 2 MB is refused instead of streamed", async () => {
  const big = "x".repeat(2 * 1024 * 1024 + 10);
  const res = await handle(get("https://example.com/"), upstream(big));
  assert.equal(res.status, 413);
});

test("an unreachable site is a 502, not a crash", async () => {
  const res = await handle(get("https://example.com/"), async () => {
    throw new TypeError("network down");
  });
  assert.equal(res.status, 502);
});

test("bad input is a 400 and nothing is fetched", async () => {
  let fetched = false;
  const res = await handle(get("http://127.0.0.1/"), async () => {
    fetched = true;
    return new Response("");
  });
  assert.equal(res.status, 400);
  assert.equal(fetched, false);
});

test("only GET and OPTIONS", async () => {
  const post = new Request("https://seo.example.workers.dev/?url=https://example.com", { method: "POST", body: "x" });
  assert.equal((await handle(post, upstream(""))).status, 405);
  const pre = new Request("https://seo.example.workers.dev/", { method: "OPTIONS", headers: { origin: SITE } });
  const res = await handle(pre, upstream(""));
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("access-control-allow-origin"), SITE);
});

test("the upstream request identifies itself and asks for the edge cache", async () => {
  let seen;
  await handle(get("https://example.com/"), async (url, init) => {
    seen = { url, init };
    return new Response("<html></html>", { headers: { "content-type": "text/html" } });
  });
  assert.equal(seen.url, "https://example.com/");
  assert.match(seen.init.headers["user-agent"], /WeRunWebSEOCheck/);
  assert.equal(seen.init.cf.cacheTtl, 600);
});
