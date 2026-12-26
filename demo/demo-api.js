/* Read-only demo adapter for the PolarNet dashboard frontend. */
(function () {
  "use strict";

  var DATA = window.__POLARNET_DEMO_DATA__ || { responses: {} };
  var RESPONSES = DATA.responses || {};
  var nativeFetch = window.fetch ? window.fetch.bind(window) : null;

  // ------------------------------------------------------------------ Demo identity
  // The public demo opens directly with a neutral demo viewer; no admin login.
  var DEMO_USER = {
    id: 0,
    username: "Demo viewer",
    role: "demo",
    role_name: "Read-only demo",
    is_active: true,
    permissions: [
      "view_dashboard", "view_assets", "manage_assets", "view_vulnerabilities",
      "manage_vulnerabilities", "view_software", "manage_software", "view_targets",
      "manage_targets", "manage_windows", "view_reports", "manage_reports",
      "manage_settings", "manage_users"
    ],
    created_at: "2026-01-01T00:00:00Z"
  };

  function demoAuthUser(base) {
    var perms = base && Array.isArray(base.permissions) && base.permissions.length
      ? base.permissions : DEMO_USER.permissions.slice();
    return Object.assign({}, DEMO_USER, { permissions: perms });
  }

  function sanitizeResponses() {
    var status = RESPONSES["/api/auth/status"];
    if (status && status.json && typeof status.json === "object") {
      status.json.authenticated = true;
      status.json.setup_required = false;
      status.json.user = demoAuthUser(status.json.user);
    }
    var me = RESPONSES["/api/auth/me"];
    if (me && me.json && typeof me.json === "object") {
      me.json.user = demoAuthUser(me.json.user);
    }
    var users = RESPONSES["/api/users"];
    if (users && users.json && Array.isArray(users.json.items)) {
      users.json.items = users.json.items.filter(function (u) {
        return String(u.username || "").toLowerCase() !== "admin";
      });
      if (typeof users.json.total === "number") users.json.total = users.json.items.length;
      if (typeof users.json.count === "number") users.json.count = users.json.items.length;
    }
    var win = RESPONSES["/api/windows/status"];
    if (win && win.json && win.json.winrm && typeof win.json.winrm === "object") {
      if (String(win.json.winrm.username || "").toLowerCase() === "admin") {
        win.json.winrm.username = "demo";
      }
    }
  }
  sanitizeResponses();

  function reply(body, status, contentType) {
    return new Response(typeof body === "string" ? body : JSON.stringify(body), {
      status: status || 200,
      headers: { "Content-Type": contentType || "application/json" }
    });
  }

  function fromEntry(entry) {
    if (entry.json !== undefined) return reply(entry.json, entry.status || 200, entry.ct || "application/json");
    return reply(entry.text || "", entry.status || 200, entry.ct || "text/plain");
  }

  function getJSON(key) {
    var entry = RESPONSES[key];
    return entry && entry.json !== undefined ? entry.json : null;
  }

  function paginate(items, page, pageSize) {
    page = Math.max(1, parseInt(page, 10) || 1);
    pageSize = Math.max(1, Math.min(200, parseInt(pageSize, 10) || 25));
    var start = (page - 1) * pageSize;
    return {
      items: items.slice(start, start + pageSize),
      total: items.length,
      page: page,
      page_size: pageSize
    };
  }

  function contains(value, needle) {
    return String(value == null ? "" : value).toLowerCase().indexOf(needle) !== -1;
  }

  function loadAssets() {
    var data = getJSON("/api/assets?page=1&page_size=100&sort=risk") ||
      getJSON("/api/assets?page_size=100") || { items: [] };
    return data.items.slice();
  }

  function loadSoftware() {
    var all = [];
    for (var page = 1; page <= 11; page++) {
      var data = getJSON("/api/software?page=" + page + "&page_size=25");
      if (data && data.items && data.items.length) all = all.concat(data.items);
    }
    return all;
  }

  function loadVulnerabilities() {
    var data = getJSON("/api/vulnerabilities?page_size=100&status=all") ||
      getJSON("/api/vulnerabilities?page_size=100") || { items: [] };
    return data.items.slice();
  }

  function handleAssets(params) {
    var items = loadAssets();
    var search = (params.get("search") || "").trim().toLowerCase();
    if (search) {
      items = items.filter(function (a) {
        return ["name", "hostname", "ip", "mac", "vendor", "os_name", "owner", "location"].some(function (key) {
          return contains(a[key], search);
        });
      });
    }
    ["status", "device_type", "criticality"].forEach(function (key) {
      var val = params.get(key);
      if (val) items = items.filter(function (a) { return a[key] === val; });
    });
    var sort = params.get("sort") || "risk";
    if (sort === "name") {
      items.sort(function (a, b) { return String(a.name || "").toLowerCase().localeCompare(String(b.name || "").toLowerCase()); });
    } else if (sort === "last_seen") {
      items.sort(function (a, b) { return String(b.last_seen_at || "").localeCompare(String(a.last_seen_at || "")); });
    } else {
      items.sort(function (a, b) {
        var ao = a.open_findings || {}, bo = b.open_findings || {};
        return (b.risk_score || 0) - (a.risk_score || 0) ||
          (bo.critical || 0) - (ao.critical || 0) ||
          (bo.high || 0) - (ao.high || 0) ||
          String(a.name || "").toLowerCase().localeCompare(String(b.name || "").toLowerCase());
      });
    }
    return paginate(items, params.get("page"), params.get("page_size"));
  }

  function handleSoftware(params) {
    var items = loadSoftware();
    var includeInactive = ["1", "true", "yes"].indexOf(params.get("include_inactive")) !== -1;
    if (!includeInactive) items = items.filter(function (s) { return s.active !== false && s.active !== 0; });
    var source = params.get("source");
    if (source) items = items.filter(function (s) { return s.source === source; });
    var search = (params.get("search") || "").trim().toLowerCase();
    if (search) {
      items = items.filter(function (s) {
        return ["name", "version", "vendor", "asset_name", "asset_ip"].some(function (key) {
          return contains(s[key], search);
        });
      });
    }
    return paginate(items, params.get("page"), params.get("page_size"));
  }

  function handleVulnerabilities(params) {
    var items = loadVulnerabilities();
    var status = params.get("status") || "open";
    if (status !== "all") items = items.filter(function (v) { return v.status === status; });
    var severity = params.get("severity");
    if (severity) items = items.filter(function (v) { return v.severity === severity; });
    var source = params.get("source");
    if (source) items = items.filter(function (v) { return v.source === source; });
    var assetId = params.get("asset_id");
    if (assetId) items = items.filter(function (v) { return String(v.asset_id) === String(assetId); });
    var search = (params.get("search") || "").trim().toLowerCase();
    if (search) {
      items = items.filter(function (v) {
        return ["cve_id", "advisory_id", "title", "component", "asset_name", "asset_ip"].some(function (key) {
          return contains(v[key], search);
        });
      });
    }
    var result = paginate(items, params.get("page"), params.get("page_size"));
    var facets = (getJSON("/api/vulnerabilities?status=open&page=1&page_size=25") || {}).facets || { severity: {} };
    result.facets = facets;
    return result;
  }

  if (nativeFetch) {
    window.fetch = function (input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      // API paths are app-relative ("/api/..."). Parse them against a fixed
      // fake base so the demo also works when opened directly via file://.
      var parsed;
      try { parsed = new URL(url, "http://polarnet.demo"); } catch (_err) { return nativeFetch(input, init); }
      if (parsed.pathname.indexOf("/api/") !== 0) {
        return nativeFetch(input, init);
      }

      var method = String((init && init.method) || (input && input.method) || "GET").toUpperCase();
      if (method !== "GET") {
        return Promise.resolve(reply({
          detail: "This is a read-only demo snapshot. Changes and scans are disabled."
        }, 403, "application/json"));
      }

      // Direct demo access: auth checks always report an authenticated demo viewer.
      if (parsed.pathname === "/api/auth/status") {
        var authEntry = RESPONSES["/api/auth/status"];
        var baseJson = authEntry && authEntry.json ? authEntry.json : {};
        return Promise.resolve(reply({
          setup_required: false,
          authenticated: true,
          user: demoAuthUser(baseJson.user)
        }, 200, "application/json"));
      }
      if (parsed.pathname === "/api/auth/me") {
        var meEntry = RESPONSES["/api/auth/me"];
        var meBase = meEntry && meEntry.json && meEntry.json.user ? meEntry.json.user : null;
        return Promise.resolve(reply({ user: demoAuthUser(meBase) }, 200, "application/json"));
      }

      var key = parsed.pathname + parsed.search;
      if (RESPONSES[key]) return Promise.resolve(fromEntry(RESPONSES[key]));

      if (parsed.pathname === "/api/assets") return Promise.resolve(reply(handleAssets(parsed.searchParams)));
      if (parsed.pathname === "/api/software") return Promise.resolve(reply(handleSoftware(parsed.searchParams)));
      if (parsed.pathname === "/api/vulnerabilities") return Promise.resolve(reply(handleVulnerabilities(parsed.searchParams)));

      return Promise.resolve(reply({ detail: "Not included in this demo snapshot." }, 404, "application/json"));
    };
  }

  document.addEventListener("DOMContentLoaded", function () {
    // Demo identity badge and removed sign-out control.
    var badge = document.createElement("div");
    badge.className = "demo-corner-badge";
    badge.innerHTML = '<span class="demo-dot"></span><span>Direct access · read-only demo</span><span class="demo-sep">·</span><span>Captured ' + (DATA.captured_at || "live") + '</span>';
    document.body.appendChild(badge);

    // Link back to the main marketing website (added after the dashboard
    // shell renders and kept in place if the sidebar navigation refreshes).
    function addBackLink() {
      var nav = document.getElementById("nav");
      if (!nav || nav.querySelector(".demo-back-link")) return;
      var back = document.createElement("a");
      back.className = "nav-item demo-back-link";
      back.href = "../index.html";
      back.innerHTML = '<span aria-hidden="true" style="font-size:15px;line-height:1">&larr;</span><span>Back to main website</span>';
      nav.appendChild(back);
    }
    window.addEventListener("load", function () {
      addBackLink();
      var nav = document.getElementById("nav");
      if (nav && window.MutationObserver) {
        new MutationObserver(addBackLink).observe(nav, { childList: true });
      }
    });

    var logout = document.getElementById("logout-btn");
    if (logout) logout.style.display = "none";

    // Downloads are static snapshot views; intercept export/download links.
    document.addEventListener("click", function (event) {
      var link = event.target.closest && event.target.closest('a[href^="/api/"]');
      if (!link) return;
      event.preventDefault();
      if (window.AW && AW.toast) AW.toast("Downloads and write actions are disabled in this read-only demo.", "info");
    }, true);
  });
})();
