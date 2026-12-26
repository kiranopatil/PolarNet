# PolarNet Marketing Website

A self-contained static one-page product site for PolarNet, using screenshots from the running dashboard.

## Live URL

- **http://192.168.0.8:8081/**

## What the site includes

- Hero with the exact brand tagline: **Complete Visibility. Smarter Management. Stronger Security.**
- Product snapshot strip: **9 assets · 37 open findings · 272 active software · 2 scan targets · 21 scans · 3 reports**
- **12 feature cards** covering Overview, Assets, Mobile & tablets, Vulnerabilities, Software licenses, Procurement & contracts, Software, Targets & scans, Windows scanning, Reports & delivery, Users & roles, and Settings & automation.
- **Interactive 14-view product tour** with dashboard screenshots: Overview, Assets, Asset detail, Vulnerabilities, Finding detail, Software, Licenses, Procurement, Targets & scans, Windows scanning, Reports, Report snapshot, Users & roles and Settings.
- Four-step **How it works** flow: Discover → Assess → Manage → Prove.
- **Security & governance** controls list.
- **Responsive mobile** section with phone screenshots.
- **FAQ** and footer.

Removed by request: all live-demo links/CTAs, the demo navigation tab, the demo CTA section, and the deployment section (“Runs where your data lives.”). The site is now self-contained product information with no demo links or external calls to action.

## Files

- `index.html` — full page markup and content.
- `assets/css/styles.css` — responsive dark navy/cyan theme, accessibility and print styles.
- `assets/js/main.js` — mobile navigation, product tour tabs, FAQ accordion and scroll reveals.
- `assets/img/` — dashboard WebP screenshots, PolarNet logo and favicon.
- `assets/fonts/Inter.ttf` — locally hosted font (no external CDN).
- `serve.sh` — start the static server if it is not already running.

## Running

```bash
/home/admin/PolarNet/website/serve.sh
```

This serves the folder with Python's built-in HTTP server on `0.0.0.0:8081`, writing logs to `/home/admin/PolarNet/logs/website.log` and the PID to `/home/admin/PolarNet/website.pid`.

To stop it:

```bash
kill "$(cat /home/admin/PolarNet/website.pid)"
```

Override the port with `WEBSITE_PORT=8082 /home/admin/PolarNet/website/serve.sh`.

## Verification

Checked in Chromium at desktop, tablet and mobile widths:

- HTTP 200 and no console errors, failed requests or missing images.
- All 14 product-tour tabs swap screenshots and content correctly.
- Mobile navigation, FAQ accordion and scroll reveals work.
- No horizontal overflow.
- No remaining demo/deployment section content or links.
