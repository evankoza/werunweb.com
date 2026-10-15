# SEO check proxy

A Cloudflare Worker that reads a page for the free SEO check on werunweb.com, so the
check stops depending on public proxies that rate limit.

`GET /?url=<address>` returns that page's body, with an `Access-Control-Allow-Origin`
header for werunweb.com (and `localhost` for development). A missing file comes back as
its own 4xx, which `seo.js` treats as an answer rather than a failure.

It refuses to be a general-purpose proxy: GET only, public hostnames only (no IP
literals, `localhost`, `.local` or single-label names), default ports, text and XML
responses only, a 2 MB cap and an 8 second timeout. Successful reads are cached at the
edge for ten minutes.

## Test

```bash
npm test
```

## Deploy

```bash
npx wrangler login
npx wrangler deploy
```

Wrangler prints the Worker's address. Put it, with `?url=` on the end, into `ENDPOINT` at
the top of `assets/js/seo.js`:

```js
var ENDPOINT = 'https://werunweb-seo-proxy.<account>.workers.dev/?url=';
```

The public proxy list is ignored from then on. Adding a Cloudflare rate-limiting rule on
the Worker's route is a sensible second step once it sees real traffic.
