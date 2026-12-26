# PolarNet Website

The official marketing website and interactive demo for **PolarNet** — self-hosted asset inventory, vulnerability management and daily reporting.

> **Complete Visibility. Smarter Management. Stronger Security.**

This is a fully static, self-contained site designed to be published directly with **GitHub Pages**. It has no build step, no backend and no external CDN dependencies — fonts, styles, scripts and screenshots are all bundled locally.

---

## Pages

| Page | Path | Description |
| --- | --- | --- |
| **Home** | `index.html` | Product overview, live snapshot strip, 12 feature cards, interactive 14-view product tour, how it works, security, mobile experience and FAQ. |
| **Contact** | `contact.html` | Contact page with placeholder cards for email, phone and location — ready for the real details to be added. |
| **Live Demo** | `demo/index.html` | Read-only demonstration of the real PolarNet dashboard, with the same navigation, tables, charts, filters, detail pages and dark/light themes as the live app. |

The home page, contact page and demo are linked together:

- Home **header** and **hero** link to the live demo.
- Demo **sidebar** includes a **Back to main website** link.
- Home **header**, **footer** and **contact page** link to one another.

All links are relative and point to `index.html` files directly, so the site works from a GitHub Pages project path such as `https://<username>.github.io/<repo>/`, a custom domain root, or even opened straight from local files.

---

## Screenshots & Highlights

- **Interactive 14-view product tour** covering Overview, Assets, Asset detail, Vulnerabilities, Finding detail, Software, Licenses, Procurement, Targets & scans, Windows scanning, Reports, Report snapshot, Users & roles and Settings.
- **Live dashboard demo** backed by a captured snapshot of real app data — no server or API required.
- **Fully responsive** layouts for desktop, tablet and mobile, with accessible navigation, keyboard-friendly controls and reduced-motion support.
- **Dark theme** designed around PolarNet's navy and cyan dashboard identity, with locally hosted Inter typography.
- **Zero external requests** — everything loads from the same static site.

---

## Project Structure

```text
.
├── index.html              # Home page
├── contact.html            # Contact page (placeholder details)
├── .nojekyll               # Tells GitHub Pages to serve files as-is
├── assets/
│   ├── css/
│   │   └── styles.css      # Marketing site theme, layout and responsive styles
│   ├── js/
│   │   └── main.js         # Mobile nav, tour tabs, FAQ accordion, scroll reveals
│   ├── fonts/
│   │   └── Inter.ttf       # Locally hosted font
│   └── img/                # Logo, favicon and dashboard screenshots (WebP)
└── demo/                   # Self-contained interactive dashboard demo
    ├── index.html          # Dashboard shell (relative asset paths)
    ├── demo-data.js        # Captured read-only API snapshot
    ├── demo-api.js         # Fetch interceptor, read-only guard and back link
    ├── demo.css            # Demo badge and sidebar link styling
    ├── styles.css          # PolarNet dashboard stylesheet
    ├── js/                 # PolarNet dashboard scripts
    └── ...                 # Logos, favicons and icons
```

---

## Deploying to GitHub Pages

1. Create a GitHub repository and push the contents of this folder to the `main` branch.
2. Open **Settings → Pages** in the repository.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select branch **`main`** and folder **`/ (root)`**, then save.
5. GitHub publishes the site at `https://<username>.github.io/<repo>/` within a minute or two.

Because every link and asset path is relative, no configuration changes are needed. To use a custom domain, add it under **Settings → Pages → Custom domain** and point a `CNAME` record at GitHub Pages.

### Previewing locally

This is a static site, so any simple file server works:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000/` in a browser. The site and demo can also be opened directly from disk by double-clicking `index.html` or `demo/index.html` — all links are relative and the demo loads its bundled snapshot without a server. A local server is still recommended for the closest match to GitHub Pages.

---

## Adding Contact Details

Open `contact.html` and find the three cards under `.contact-grid`:

- **Email**
- **Phone**
- **Location**

Replace each `<span class="contact-pending">Details coming soon</span>` with the real detail, for example:

```html
<a href="mailto:hello@example.com">hello@example.com</a>
```

Links automatically inherit the site styling; add a class if you want a button-style action.

---

## Live Demo Notes

The demo under `demo/` is a read-only snapshot with **direct access**:

- No login, username, password or admin account is required or shown — opening `demo/` lands straight on the dashboard as **Demo viewer (Read-only demo)**.
- The sign-in screen and all password fields from the authentication flow are removed.

- All `GET` requests are answered from `demo-data.js`; filters, search and pagination run in the browser.
- Write actions and scans are disabled and return a clear read-only message.
- Export/download links show an informational notice.
- The sidebar includes a **Back to main website** link to `../index.html`.

### Synthetic demo data

The published demo does **not** contain real production data. `demo/demo-data.js` is a sanitized, synthetic snapshot:

- Asset names, hostnames, IP addresses (`10.20.x.x`) and MAC addresses (`02:…`) are fictional.
- Machine IDs, credential profiles, scan targets, user accounts and organization details are replaced with placeholders.
- CVE, advisory, package and port information is generic public reference data.
- No real LAN addresses, hardware addresses, account names or credentials are stored in the demo files.

When refreshing the snapshot, run the sanitizer again (or capture data from a test environment) before committing publicly so real identifiers are never published.

When the dashboard changes, refresh the snapshot in `demo/demo-data.js` and copy the updated app assets into `demo/`.

---

## Browser Support

Tested in current Chromium-based browsers, Firefox and Safari. The site degrades gracefully without JavaScript: all marketing content remains readable, while interactive tour tabs, the FAQ accordion and the demo require JavaScript.

---

## License

The PolarNet name, logo, screenshots and website content belong to their respective owners. Demo data is a read-only snapshot reproduced for illustration.
