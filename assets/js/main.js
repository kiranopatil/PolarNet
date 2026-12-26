/* PolarNet website interactions */
(function () {
  "use strict";

  var DEMO_BASE =
    window.location.protocol === "http:" || window.location.protocol === "https:"
      ? window.location.protocol + "//" + window.location.hostname + ":8000"
      : "http://192.168.0.8:8000";

  /* ------------------------------------------------------------------
     Demo links: use the same host as the visitor, on PolarNet's port.
     ------------------------------------------------------------------ */
  function syncDemoLinks() {
    document.querySelectorAll("[data-demo-link]").forEach(function (link) {
      var route = link.getAttribute("data-route") || "/";
      link.setAttribute("href", DEMO_BASE + route);
    });
  }

  /* ------------------------------------------------------------------
     Mobile navigation
     ------------------------------------------------------------------ */
  var header = document.getElementById("site-header");
  var navToggle = document.getElementById("nav-toggle");
  var nav = document.getElementById("primary-nav");

  function setNav(open) {
    if (!nav || !navToggle) return;
    nav.classList.toggle("is-open", open);
    navToggle.setAttribute("aria-expanded", String(open));
    navToggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
  }

  if (navToggle && nav) {
    navToggle.addEventListener("click", function () {
      setNav(navToggle.getAttribute("aria-expanded") !== "true");
    });

    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) setNav(false);
    });

    document.addEventListener("click", function (event) {
      if (!nav.classList.contains("is-open")) return;
      if (nav.contains(event.target) || navToggle.contains(event.target)) return;
      setNav(false);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && nav.classList.contains("is-open")) {
        setNav(false);
        navToggle.focus();
      }
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 920) setNav(false);
    });
  }

  function onScroll() {
    if (header) header.classList.toggle("is-scrolled", window.scrollY > 8);
  }
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  /* ------------------------------------------------------------------
     Scroll reveal
     ------------------------------------------------------------------ */
  var revealEls = Array.prototype.slice.call(document.querySelectorAll(".reveal"));
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (reduceMotion || !("IntersectionObserver" in window)) {
    revealEls.forEach(function (el) { el.classList.add("is-visible"); });
  } else {
    var observer = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        obs.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -36px 0px" });

    revealEls.forEach(function (el) { observer.observe(el); });
  }

  /* ------------------------------------------------------------------
     Product tour
     ------------------------------------------------------------------ */
  var TOUR = {
    overview: {
      badge: "01 · Overview",
      title: "Live security posture at a glance",
      description:
        "The Overview dashboard answers “what needs attention right now?” with live KPIs, remediation trends, severity distribution and the highest-priority open risks.",
      points: [
        "Asset, open-finding, active-software and next-report KPIs",
        "Fixes over time for 24 h / 7 d / 30 d to show remediation progress",
        "Top risks ranked by severity and CVSS with inline fix guidance",
        "Automation, scheduler and delivery status in the same view"
      ],
      image: "assets/img/overview.webp",
      alt: "PolarNet Overview dashboard with live KPIs, fixes-over-time chart, top risks and severity distribution",
      route: "/#/overview"
    },
    assets: {
      badge: "02 · Assets",
      title: "A searchable, risk-ranked inventory",
      description:
        "Every authorized scan, optional Linux agent and authenticated collection feeds one asset register — complete with hardware, OS, ownership, risk score and open-finding counts.",
      points: [
        "Search by name, IP, OS, owner or location; filter by status, type and criticality",
        "Automatic classification for servers, workstations, network devices, printers and IoT",
        "Risk score, open findings and last-seen status at a glance",
        "Add assets manually, export CSV and open any row for 360° detail"
      ],
      image: "assets/img/assets.webp",
      alt: "PolarNet Assets inventory table with risk scores, online status and filters",
      route: "/#/assets"
    },
    asset: {
      badge: "02 · Asset detail",
      title: "360° view of a single asset",
      description:
        "Turn a raw IP address into a managed configuration item with identity, lifecycle, ownership, findings, software, procurement and CMDB relationships in one record.",
      points: [
        "Hardware, BIOS/BMC firmware, OS, build, virtualization and risk score",
        "Owner, location, purchase details, warranty and first/last-seen timestamps",
        "Tabs for Overview, Findings, Software, Lifecycle, Relationships, Procurement and Hardware",
        "Bidirectional CMDB links: depends_on, runs_on, hosts, connects_to, uses and more"
      ],
      image: "assets/img/asset-detail.webp",
      alt: "PolarNet asset detail page showing hardware, OS, risk score and lifecycle context",
      route: "/#/assets"
    },
    vulnerabilities: {
      badge: "04 · Vulnerabilities",
      title: "Prioritized, explainable findings",
      description:
        "One queue combines NVD matches for services, firmware and Windows applications, OSV package advisories, built-in exposure rules and deterministic platform EOL rules.",
      points: [
        "Grouped by asset with severity and CVSS prioritization",
        "Filter by severity, status, source and free-text search",
        "Lifecycle: open, accepted, false positive and resolved",
        "Missing findings auto-resolve; reappearing findings reopen automatically"
      ],
      image: "assets/img/vulnerabilities.webp",
      alt: "PolarNet Vulnerabilities queue grouped by asset with severity chips and filters",
      route: "/#/vulnerabilities"
    },
    finding: {
      badge: "04 · Finding detail",
      title: "Evidence and copy-ready remediation",
      description:
        "Each finding includes the evidence, references, affected component and a structured How to fix block — so an operator can act without guessing.",
      points: [
        "Asset, IP, port/protocol, CVSS score, source and evidence in one modal",
        "Ordered remediation steps with targeted OS and copyable command",
        "Suggested verification command to confirm the fix after re-scan",
        "Triage in place — PolarNet never executes remediation on your behalf"
      ],
      image: "assets/img/vulnerability-detail.webp",
      alt: "PolarNet finding detail modal showing evidence and copy-ready remediation commands",
      route: "/#/vulnerabilities"
    },
    software: {
      badge: "05 · Software",
      title: "Services and packages in one inventory",
      description:
        "See what is running, where it is installed and which collector observed it. The software inventory is also the foundation for vulnerability matching and licence reconciliation.",
      points: [
        "Open ports and services from Nmap plus installed packages from agents and SSH",
        "Version, vendor, ecosystem, port/protocol, source and last-seen metadata",
        "Search by software, version, vendor or asset; filter by source",
        "Include inactive records when you need historical context"
      ],
      image: "assets/img/software.webp",
      alt: "PolarNet Software inventory table with services, versions, vendors and source labels",
      route: "/#/software"
    },
    licenses: {
      badge: "06 · Software licenses",
      title: "Entitlements reconciled with reality",
      description:
        "Bring seat counts, expiry dates, costs and observed usage together to turn software inventory into practical software asset management.",
      points: [
        "Track licence name, entitled seats, expiry date, cost and linked contract",
        "Compliance states: compliant, over-deployed, expired, expiring soon, unused, unlicensed",
        "Reconcile entitlements against active installs and optional agent usage telemetry",
        "Unlicensed software is surfaced with install counts so mapping is straightforward"
      ],
      image: "assets/img/licensing.webp",
      alt: "PolarNet Software licenses page with compliance KPIs and unlicensed software guidance",
      route: "/#/licensing"
    },
    procurement: {
      badge: "07 · Procurement",
      title: "Lifecycle, vendors, contracts and renewals",
      description:
        "Connect each asset to what it costs, who supports it and when it expires — then see renewal and warranty risk before it becomes urgent.",
      points: [
        "Asset lifecycle: Procured → Deployed → Maintenance → Retired, with history",
        "Vendors, purchase orders and support, lease, warranty or subscription contracts",
        "Renewals-due (60-day), overdue/upcoming counts and warranty alerts",
        "Export contracts as CSV and link spend directly to assets"
      ],
      image: "assets/img/procurement.webp",
      alt: "PolarNet Procurement page with lifecycle, contracts and renewal KPIs",
      route: "/#/procurement"
    },
    targets: {
      badge: "08 · Targets & scans",
      title: "Authorized discovery with live progress",
      description:
        "Define exactly what PolarNet may scan, choose network-only or authenticated collection, and watch stage, percentage, elapsed time and ETA update live.",
      points: [
        "Explicit authorization confirmation required for every target",
        "Strict IPv4 or canonical CIDR /16 or smaller; host bits must be zero",
        "Network-only Nmap discovery or read-only authenticated WinRM/SSH",
        "Scan history records hosts, open ports, finding changes and warnings"
      ],
      image: "assets/img/targets.webp",
      alt: "PolarNet Targets and scans page showing authorized targets, live progress and scan history",
      route: "/#/targets"
    },
    windows: {
      badge: "09 · Windows scanning",
      title: "Read-only Windows inventory over WinRM",
      description:
        "Collect deep inventory from managed Windows machines without writing to the host — system details, hardware, installed applications and hotfixes.",
      points: [
        "System, BIOS, OS build, CPU, DIMMs, disks, network adapters and installed apps",
        "Application inventory from the Uninstall registry plus Get-HotFix hotfixes",
        "NTLM with DOMAIN\\user or user@domain; optional Kerberos via pykerberos",
        "Credentials are encrypted at rest and never returned by the API or logs"
      ],
      image: "assets/img/windows.webp",
      alt: "PolarNet Windows scanning page with credential profiles and read-only collection workflow",
      route: "/#/windows"
    },
    reports: {
      badge: "10 · Reports",
      title: "Daily evidence, archived and shareable",
      description:
        "Every report is a complete point-in-time snapshot covering assets, software, findings and scan activity — ready for audits, trend tracking or distribution.",
      points: [
        "Scheduled daily reports or on-demand generation from the dashboard",
        "Download as Markdown, HTML, JSON, CSV bundle or ZIP",
        "Deliver by SMTP email, Slack webhook or generic webhook",
        "Searchable archive with delivery status and scan activity"
      ],
      image: "assets/img/reports.webp",
      alt: "PolarNet Reports page listing archived daily report snapshots",
      route: "/#/reports"
    },
    report: {
      badge: "10 · Report snapshot",
      title: "A full snapshot in every report",
      description:
        "Open any archived report to see the summary KPIs, top risks, delivery status and scan activity exactly as they were when the snapshot was generated.",
      points: [
        "Assets, open findings, software records and 24-hour change KPIs",
        "Top risks with severity, CVSS, asset and source",
        "Delivery status for email, Slack and webhook channels",
        "Send now, download exports or keep the report as audit evidence"
      ],
      image: "assets/img/report-detail.webp",
      alt: "PolarNet report detail view showing KPIs, top risks, delivery and export options",
      route: "/#/reports"
    },
    users: {
      badge: "11 · Users & roles",
      title: "Least-privilege access control",
      description:
        "Local accounts, built-in roles and custom permission sets keep every user inside the modules they need — enforced in both the UI and the API.",
      points: [
        "Administrator, Operator and Viewer built-in roles",
        "14 granular permissions for custom roles",
        "Last-administrator safeguards and immediate session revocation",
        "Administrator-only user management and role assignment"
      ],
      image: "assets/img/users.webp",
      alt: "PolarNet Users and roles page showing local accounts and role assignments",
      route: "/#/users"
    },
    settings: {
      badge: "12 · Settings",
      title: "Scheduling, intelligence, delivery and controls",
      description:
        "Configure the live instance in one place: organisation and timezone, scan and report schedules, intelligence sources, delivery channels and secret material.",
      points: [
        "Daily scan/report times, timezone, retention and public base URL",
        "NVD API key, lookup budget, OSV package matching and offline mode",
        "SMTP email, Slack webhook and generic webhook with test buttons",
        "Encrypted credential profiles and hashed endpoint agent tokens"
      ],
      image: "assets/img/settings.webp",
      alt: "PolarNet Settings page with schedules, vulnerability intelligence, delivery and security controls",
      route: "/#/settings"
    }
  };

  var tabs = Array.prototype.slice.call(document.querySelectorAll(".tour-tab"));
  var tourImage = document.getElementById("tour-image");
  var tourBadge = document.getElementById("tour-badge");
  var tourTitle = document.getElementById("tour-title");
  var tourDescription = document.getElementById("tour-description");
  var tourList = document.getElementById("tour-list");
  var tourLink = document.getElementById("tour-link");
  var currentTour = "overview";
  var swapTimer = null;
  var imageCache = {};

  function preloadImage(src) {
    if (imageCache[src]) return imageCache[src];
    imageCache[src] = new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () { resolve(true); };
      img.onerror = function () { resolve(false); };
      img.src = src;
    });
    return imageCache[src];
  }

  function renderTour(key, opts) {
    var item = TOUR[key];
    if (!item || !tourImage) return;
    var options = opts || {};
    currentTour = key;

    tabs.forEach(function (tab) {
      var active = tab.getAttribute("data-tour") === key;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
      tab.setAttribute("tabindex", active ? "0" : "-1");
      if (active && options.scroll) {
        tab.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
      }
    });

    if (tourBadge) tourBadge.textContent = item.badge;
    if (tourTitle) tourTitle.textContent = item.title;
    if (tourDescription) tourDescription.textContent = item.description;

    if (tourList) {
      tourList.textContent = "";
      item.points.forEach(function (point) {
        var li = document.createElement("li");
        li.textContent = point;
        tourList.appendChild(li);
      });
    }

    if (tourLink) tourLink.setAttribute("href", DEMO_BASE + item.route);

    var updateImage = function () {
      tourImage.src = item.image;
      tourImage.alt = item.alt;
      tourImage.classList.remove("is-swapping");
    };

    window.clearTimeout(swapTimer);
    if (options.immediate) {
      updateImage();
      return;
    }

    tourImage.classList.add("is-swapping");
    preloadImage(item.image).then(function (ok) {
      swapTimer = window.setTimeout(function () {
        if (currentTour !== key) return;
        tourImage.classList.remove("is-swapping");
        if (ok) {
          tourImage.src = item.image;
          tourImage.alt = item.alt;
        }
      }, reduceMotion ? 0 : 130);
    });
  }

  if (tabs.length && tourImage) {
    tabs.forEach(function (tab, index) {
      tab.addEventListener("click", function () {
        renderTour(tab.getAttribute("data-tour"));
      });

      tab.addEventListener("keydown", function (event) {
        var nextIndex = null;
        if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
        else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === "Home") nextIndex = 0;
        else if (event.key === "End") nextIndex = tabs.length - 1;
        if (nextIndex === null) return;

        event.preventDefault();
        var nextTab = tabs[nextIndex];
        nextTab.focus();
        renderTour(nextTab.getAttribute("data-tour"), { scroll: true });
      });
    });

    renderTour(currentTour, { immediate: true });
  }

  /* ------------------------------------------------------------------
     FAQ: keep one answer open at a time
     ------------------------------------------------------------------ */
  var faqItems = Array.prototype.slice.call(document.querySelectorAll(".faq-list details"));
  faqItems.forEach(function (item) {
    item.addEventListener("toggle", function () {
      if (!item.open) return;
      faqItems.forEach(function (other) {
        if (other !== item && other.open) other.open = false;
      });
    });
  });

  /* ------------------------------------------------------------------
     Init
     ------------------------------------------------------------------ */
  syncDemoLinks();
})();
