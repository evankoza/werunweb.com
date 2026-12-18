# State — We Run Web (marketing site)

_As of 2026-12-18._

**Status:** marketing page retired 2026-12-18; index.html is now a different app, copied in by its own publish script. Restore with `git checkout 50e6c53 -- index.html`
**Stack:** web, static, html, css, js
**Repo:** evankoza/werunweb.com

## What works

- Live at werunweb.com on GitHub Pages.
- The free SEO check.
- Dithered sprite logo, real phone number, hello@werunweb.com.
- Enquiry form with a mailto fallback and a copy-to-clipboard recovery panel. Verified headless 2026-10-15 at 1366 and 390 wide: panel renders, enquiry text is complete, no overflow.
- privacy.html (PIPEDA), linked from the consent line and footer. Added 2026-10-15.

## In progress

- 5 local commits ahead of origin (SEO proxy Worker in worker/seo-proxy, enquiry fallback, gitignore, privacy page + untracked .claude/launch.json, company-voice README + docs/DEVELOPMENT.md + font OFL). Not pushed: Evan's remote.
- privacy.html has two EDIT comments: confirm retention periods, name the accountable person.

## How to run

```
Open index.html, or python -m http.server 8080
```

## How to deploy

Push to main on evankoza/werunweb.com. GitHub Pages publishes it.
