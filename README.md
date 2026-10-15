# We Run Web

The marketing site for We Run Web, a London, Ontario studio that builds, hosts and
maintains websites for local businesses and automates the admin behind them.
Live at [werunweb.com](https://werunweb.com).

## Stack

A static site with no build step, no framework and no runtime dependencies.

```
index.html             the page
privacy.html           privacy policy (PIPEDA)
assets/css/styles.css  every style, design tokens in :root
assets/js/fish.js      the dithered hero artwork
assets/js/main.js      navigation and the quote form
assets/js/seo.js       the free SEO check
assets/fonts/          Departure Mono, self-hosted, with its OFL licence
```

## Run locally

```bash
python -m http.server 4321
```

Then open http://localhost:4321. Opening `index.html` directly also works, except
for the SEO check, which needs to be served over HTTP.

## Deploy

GitHub Pages publishes `main`. The custom domain is set in `CNAME`.

## The quote form

With `data-endpoint` empty on the form, submitting opens the visitor's mail app with
the enquiry filled in and also shows the full enquiry on screen with a copy button,
so a mail app that never opens does not lose the lead. Setting `data-endpoint` to a
JSON endpoint (Formspree, Basin, Netlify Forms or a small Worker) switches the form
to a POST. The form includes a honeypot field and accessible validation.

## The SEO check

`#check` reads one page, its `robots.txt` and its `sitemap.xml` through a page
reader, scores fifteen on-page checks out of 100 and hands the result to the quote
form. Before it sees real traffic, set `ENDPOINT` at the top of `seo.js` to a proxy
we control (`worker/seo-proxy`, ready to deploy); the public readers it falls back to are
rate limited.

## Before outreach

- Fill the two `EDIT` comments in `privacy.html`: retention periods and the person
  accountable for privacy.
- Add a form endpoint (see above).
- The testimonials section is parked until there are real, approved quotes.
- An `og:image` for link previews.

Technical notes on the artwork, the SEO scoring and the font are in
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).
