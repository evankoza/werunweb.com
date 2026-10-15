/*
  The SEO check's own page reader.

  A browser cannot read another site's HTML, so assets/js/seo.js fetches pages
  through a proxy. The public ones it falls back to rate limit within an
  afternoon. This Worker replaces them: GET /?url=<address> returns that page's
  body with a CORS header our site can read.

  An open proxy is a liability, so it only does the one job:
    - GET only, http or https only, default ports only
    - public hostnames only: no IP literals, no localhost, no single-label names
    - text responses only (HTML, plain text, XML), capped at 2 MB, 8 s timeout
    - the browser may read the reply only from werunweb.com or a local dev server
  Cloudflare's edge cannot reach private networks, so a redirect to an internal
  address goes nowhere either.
*/

const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 8000;
const CACHE_SECONDS = 600;
const USER_AGENT = "WeRunWebSEOCheck/1.0 (+https://werunweb.com/#check)";

const ALLOWED_ORIGINS = [/^https:\/\/(www\.)?werunweb\.com$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
const TEXT_TYPES = /^(text\/(html|plain|xml)|application\/(xml|xhtml\+xml|rss\+xml|atom\+xml))\b/i;

/** The address to read, or null if it is not one this Worker will fetch. */
export function checkTarget(raw) {
  if (!raw) return null;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== "80" && url.port !== "443") return null;
  const host = url.hostname.toLowerCase();
  // a dotted name ending in a real-looking TLD; IPv4 literals end in digits, IPv6 has brackets
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(host)) return null;
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return null;
  }
  return url;
}

function corsHeaders(origin) {
  const headers = { "access-control-allow-methods": "GET, OPTIONS", vary: "Origin" };
  if (origin && ALLOWED_ORIGINS.some((re) => re.test(origin))) headers["access-control-allow-origin"] = origin;
  return headers;
}

function reply(status, body, origin, extra = {}) {
  return new Response(body, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", ...corsHeaders(origin), ...extra },
  });
}

/** Reads at most MAX_BYTES of the body, or returns null if it is bigger. */
async function readCapped(response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export async function handle(request, fetchImpl = fetch) {
  const origin = request.headers.get("origin") || "";
  if (request.method === "OPTIONS") return reply(204, null, origin);
  if (request.method !== "GET") return reply(405, "GET only.", origin, { allow: "GET, OPTIONS" });

  const target = checkTarget(new URL(request.url).searchParams.get("url"));
  if (!target) return reply(400, "Give a public http or https address as ?url=", origin);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let upstream;
  try {
    upstream = await fetchImpl(target.toString(), {
      headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml,text/plain,*/*;q=0.5" },
      redirect: "follow",
      signal: controller.signal,
      cf: { cacheTtl: CACHE_SECONDS, cacheEverything: true },
    });
  } catch {
    clearTimeout(timer);
    return reply(502, "That site did not answer.", origin);
  }

  try {
    const type = upstream.headers.get("content-type") || "";
    if (upstream.ok && type && !TEXT_TYPES.test(type)) {
      return reply(415, "Not a page.", origin);
    }
    const body = await readCapped(upstream);
    if (body === null) return reply(413, "That page is over 2 MB.", origin);
    // 4xx passes through as itself: seo.js reads "robots.txt is missing" as an answer
    return reply(upstream.status, body, origin, { "cache-control": `public, max-age=${CACHE_SECONDS}` });
  } catch {
    return reply(502, "That site did not answer in time.", origin);
  } finally {
    clearTimeout(timer);
  }
}

export default {
  fetch(request) {
    return handle(request);
  },
};
