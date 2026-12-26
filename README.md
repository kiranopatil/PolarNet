# PolarNet Marketing Website

A self-contained static one-page product site for PolarNet, using fresh live dashboard screenshots from the running demo instance.

## Live URL

- Website: **http://192.168.0.8:8081/**
- Live PolarNet dashboard: **http://192.168.0.8:8000/**

## What the site includes

- Hero with exact brand tagline: **Complete Visibility. Smarter Management. Stronger Security.**
- Live snapshot strip: **9 assets · 37 open findings · 272 active software · 2 scan targets · 21 scans · 3 reports**
- **12 feature cards** covering Overview, Assets, Mobile & tablets, Vulnerabilities, Software licenses, Procurement & contracts, Software, Targets & scans, Windows scanning, Reports & delivery, Users & roles, and Settings & automation.
- **Interactive 14-view product tour** with live screenshots: Overview, Assets, Asset detail, Vulnerabilities, Finding detail, Software, Licenses, Procurement, Targets & scans, Windows scanning, Reports, Report snapshot, Users & roles and Settings.
- Four-step **How it works** flow: Discover → Assess → Manage → Prove.
- **Deployment & editions** section: Windows native, Linux local, Docker Desktop/Linux and full-version asset caps (10 / 25 / 50 / 100).
- **Security & governance** controls list.
- **Responsive mobile** section with live phone screenshots.
- **FAQ**, closing CTA with **BOOK YOUR DEMO TODAY**, and footer.

## Files

- `index.html` — full page markup and content.
- `assets/css/styles.css` — responsive dark navy/cyan theme, accessibility and print styles.
- `assets/js/main.js` — mobile navigation, product tour tabs, FAQ accordion, scroll reveals and demo links.
- `assets/img/` — live dashboard WebP screenshots, PolarNet logo and favicon.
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

## Demo links

All live-demo links automatically point at port `8000` on the same hostname used to open the site (for example `http://192.168.0.8:8000/`). The tour's "Open this view live" link also carries the correct dashboard hash route (`#/assets`, `#/vulnerabilities`, `#/settings`, etc.).

## Verification

Checked in Chromium at 1440×1000, 820×1000 and 390×844:

- HTTP 200 and no console errors, failed requests or missing images.
- All 14 tour tabs swap screenshots and metadata correctly.
- Mobile navigation, FAQ accordion and scroll reveals work.
- No horizontal overflow at desktop, tablet or mobile widths.
- Exact CTA and tagline strings verified.

No external network resources are required; the page works as a private LAN-hosted static site.
