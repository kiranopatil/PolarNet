/* PolarNet dashboard — core helpers, API client, auth, modal, router. */
(function () {
  "use strict";

  const AW = (window.AW = window.AW || {});
  AW.views = AW.views || {};
  AW.actions = AW.actions || {};
  AW.pages = AW.pages || {};
  AW.state = AW.state || { user: null, dashboard: null, route: null, routeSeq: 0, timer: null, lastHash: "" };
  const state = AW.state;

  // ------------------------------------------------------------------ Helpers

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const ESC_MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ESC_MAP[ch]);

  const ICONS = {
    overview: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    assets: '<rect x="2" y="4" width="20" height="7" rx="2"/><rect x="2" y="13" width="20" height="7" rx="2"/><path d="M6 7.5h.01M6 16.5h.01M10 7.5h4M10 16.5h4"/>',
    mobile: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M10 18h4M11 5h2"/>',
    bug: '<path d="m8 2 1.88 1.88M14.12 3.88 16 2M9 7.13v-1a3 3 0 0 1 6 0v1"/><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6Z"/><path d="M12 20v-9M6.53 9C4.6 8.8 3 7.1 3 5M6 13H2M3 21l1.5-1.5M20.97 5c0 2.1-1.6 3.8-3.5 4M22 13h-4M21 21l-1.5-1.5"/>',
    software: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6M14.5 4l-5 16"/>',
    radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/><path d="M12 3v4M12 19v-2M3 12h4M21 12h-2"/>',
    reports: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h8M8 9h2"/>',
    settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    scan: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M11 8v6M8 11h6"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    edit: '<path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash: '<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    server: '<rect x="2" y="3" width="20" height="7" rx="2"/><rect x="2" y="14" width="20" height="7" rx="2"/><path d="M6 6.5h.01M6 17.5h.01M10 6.5h4M10 17.5h4"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
    webhook: '<path d="M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 0 1 2 17c.01-.7.2-1.4.57-2M6 17l3.13-5.78c.53-.97.1-2.18-.5-3.1a4 4 0 1 1 6.89-4.06M12 6l3.13 5.73C15.66 12.7 16.9 13 18 13a4 4 0 0 1 0 8"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    arrowLeft: '<path d="m12 19-7-7 7-7M19 12H5"/>',
    arrowRight: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    chevronRight: '<path d="m9 18 6-6-6-6"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    key: '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4"/>',
    chart: '<path d="M3 3v18h18M7 16l4-6 4 3 5-8"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  };

  function icon(name, size = 18, cls = "") {
    const body = ICONS[name] || ICONS.info;
    return `<svg class="${cls}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }

  function fmtDate(value, opts = {}) {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    const { dateOnly = false, timeOnly = false, short = false } = opts;
    const dateOpts = short ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" };
    const timeOpts = { hour: "2-digit", minute: "2-digit" };
    try {
      if (dateOnly) return new Intl.DateTimeFormat(undefined, dateOpts).format(d);
      if (timeOnly) return new Intl.DateTimeFormat(undefined, timeOpts).format(d);
      return new Intl.DateTimeFormat(undefined, { ...dateOpts, ...timeOpts }).format(d);
    } catch (_err) {
      return value;
    }
  }

  function relativeTime(value) {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    const diff = Math.round((Date.now() - d.getTime()) / 1000);
    const abs = Math.abs(diff);
    const rtf = typeof Intl !== "undefined" && Intl.RelativeTimeFormat ? new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }) : null;
    const units = [["year", 31536000], ["month", 2592000], ["week", 604800], ["day", 86400], ["hour", 3600], ["minute", 60], ["second", 1]];
    for (const [unit, secs] of units) {
      if (abs >= secs || unit === "second") {
        const val = Math.round(diff / secs);
        return rtf ? rtf.format(-val, unit) : `${Math.abs(val)} ${unit}${Math.abs(val) === 1 ? "" : "s"} ago`;
      }
    }
    return fmtDate(value);
  }

  function severityChip(sev, sm = false) {
    const s = ["critical", "high", "medium", "low"].includes(sev) ? sev : "unknown";
    const label = sev ? sev.charAt(0).toUpperCase() + sev.slice(1) : "Unknown";
    return `<span class="chip ${s}${sm ? " sm" : ""}">${esc(label)}</span>`;
  }

  const STATUS_LABEL = { open: "Open", accepted: "Accepted risk", false_positive: "False positive", resolved: "Resolved" };
  function statusChip(status, sm = false) {
    const cls = { open: "red", accepted: "amber", false_positive: "neutral", resolved: "green" }[status] || "neutral";
    return `<span class="chip ${cls}${sm ? " sm" : ""}">${esc(STATUS_LABEL[status] || status)}</span>`;
  }

  const DELIVERY_LABEL = { sent: "Sent", partial: "Partial", failed: "Failed", not_configured: "Not configured" };
  function deliveryChip(overall, sm = false) {
    const cls = { sent: "green", partial: "amber", failed: "red", not_configured: "neutral" }[overall] || "neutral";
    return `<span class="chip ${cls}${sm ? " sm" : ""}">${esc(DELIVERY_LABEL[overall] || overall || "Unknown")}</span>`;
  }

  function scanStatusChip(status) {
    const cls = { completed: "green", failed: "red", running: "blue", queued: "amber", cancelled: "neutral" }[status] || "neutral";
    const pulse = status === "running" ? '<span class="status-dot pulse" style="width:6px;height:6px;background:currentColor"></span>' : "";
    return `<span class="chip ${cls} sm">${pulse}${esc(status || "unknown")}</span>`;
  }

  function deviceLabel(type) {
    return { server: "Server", workstation: "Workstation", network: "Network device", printer: "Printer", mobile: "Mobile / tablet", iot: "IoT / embedded", unknown: "Unknown" }[type] || type || "Unknown";
  }

  function titleCase(value) {
    return String(value || "").replace(/(^|[\s_-])([a-z])/g, (_m, p, c) => p.replace("_", " ") + c.toUpperCase());
  }

  function tagList(tags) {
    if (!Array.isArray(tags) || !tags.length) return "";
    return tags.map((t) => `<span class="chip neutral sm">${esc(t)}</span>`).join(" ");
  }

  function truncate(value, limit = 120) {
    const text = String(value ?? "");
    return text.length > limit ? text.slice(0, limit - 1) + "…" : text;
  }

  function errorMessage(err) {
    if (!err) return "Something went wrong.";
    if (typeof err === "string") return err;
    return err.message || "Something went wrong.";
  }

  function fixCell(finding) {
    const rem = (finding && finding.remediation) || {};
    if (!rem.summary && !rem.command && !rem.verify) return '<span class="muted small">—</span>';
    const id = finding.id;
    return `<div class="fix-cell">
      ${rem.summary ? `<div class="fix-cell-summary">${esc(rem.summary)}</div>` : ""}
      ${rem.detected_os ? `<div class="fix-cell-os">Target: ${esc(rem.detected_os)}</div>` : ""}
      ${rem.command ? `<div class="fix-cell-cmd"><code id="fix-cmd-${esc(id)}">${esc(rem.command)}</code><button class="icon-btn" type="button" data-copy-target="fix-cmd-${esc(id)}" title="Copy fix command" aria-label="Copy fix command">${icon("copy", 14)}</button></div>` : ""}
      ${rem.verify ? `<div class="fix-cell-verify"><span class="fix-cell-label">Verify</span><code id="fix-verify-${esc(id)}">${esc(rem.verify)}</code><button class="icon-btn" type="button" data-copy-target="fix-verify-${esc(id)}" title="Copy verify command" aria-label="Copy verify command">${icon("copy", 14)}</button></div>` : ""}
    </div>`;
  }

  function fixDetail(finding) {
    const rem = (finding && finding.remediation) || {};
    const steps = Array.isArray(rem.steps) ? rem.steps.filter(Boolean) : [];
    const refs = Array.isArray(rem.references) ? rem.references : [];
    const cmdId = `dfix-cmd-${esc(finding.id)}`;
    const verifyId = `dfix-verify-${esc(finding.id)}`;
    const refHtml = refs.length
      ? `<ul class="ref-list">${refs.map((ref) => {
          const href = /^https?:\/\//i.test(ref) ? ref : "";
          return href
            ? `<li><a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(ref)}</a></li>`
            : `<li>${esc(ref)}</li>`;
        }).join("")}</ul>`
      : "";
    return `<div class="tree-fix-grid">
      <div class="tree-fix-main">
        ${rem.summary ? `<p class="tree-fix-summary">${esc(rem.summary)}</p>` : '<p class="muted small" style="margin:0">No remediation summary available.</p>'}
        ${rem.detected_os ? `<div class="fix-detected">Detected target: <strong>${esc(rem.detected_os)}</strong></div>` : ""}
        ${steps.length ? `<div class="tree-section-label">Steps</div><ol class="fix-steps">${steps.map((step) => `<li>${esc(step)}</li>`).join("")}</ol>` : ""}
        ${refHtml ? `<div class="tree-section-label">Advisory links</div>${refHtml}` : ""}
      </div>
      <div class="tree-fix-cmd">
        ${rem.command ? `<div class="tree-section-label">${esc(rem.command_label || "Suggested command")}</div>
          <div class="fix-command">
            <div class="fix-command-head"><span>Copy and review before running</span><button class="icon-btn" type="button" data-copy-target="${cmdId}" title="Copy fix command" aria-label="Copy fix command">${icon("copy", 16)}</button></div>
            <pre><code id="${cmdId}">${esc(rem.command)}</code></pre>
          </div>` : ""}
        ${rem.verify ? `<div class="tree-section-label">Verify after applying</div>
          <div class="fix-verify-row"><code id="${verifyId}">${esc(rem.verify)}</code><button class="icon-btn" type="button" data-copy-target="${verifyId}" title="Copy verify command" aria-label="Copy verify command">${icon("copy", 15)}</button></div>` : ""}
        <p class="fix-note">Guidance only — PolarNet never runs commands. Test changes in a maintenance window.</p>
      </div>
    </div>`;
  }

  // ------------------------------------------------------------------ Theme

  const THEME_KEY = "pn-theme";
  const LEGACY_THEME_KEY = "polarnet-theme";

  function themeButtons() {
    const buttons = new Set($$(".theme-toggle"));
    ["theme-toggle", "auth-theme-toggle"].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) buttons.add(btn);
    });
    return Array.from(buttons);
  }

  AW.getTheme = function getTheme() {
    return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  };

  AW.applyTheme = function applyTheme(theme, persist = true) {
    const next = theme === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    document.documentElement.style.colorScheme = next;
    const schemeMeta = document.querySelector('meta[name="color-scheme"]');
    if (schemeMeta) schemeMeta.setAttribute("content", next);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", next === "dark" ? "#070d19" : "#0f172a");
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, next);
        localStorage.setItem(LEGACY_THEME_KEY, next);
      } catch (_err) { /* storage may be unavailable */ }
    }
    const label = next === "dark" ? "Switch to light mode" : "Switch to dark mode";
    const glyph = next === "dark" ? "sun" : "moon";
    themeButtons().forEach((btn) => {
      btn.innerHTML = icon(glyph, 17);
      btn.title = label;
      btn.setAttribute("aria-label", label);
      btn.setAttribute("aria-pressed", next === "dark" ? "true" : "false");
    });
  };

  AW.toggleTheme = function toggleTheme() {
    AW.applyTheme(AW.getTheme() === "dark" ? "light" : "dark");
  };

  AW.initTheme = function initTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem(THEME_KEY) || localStorage.getItem(LEGACY_THEME_KEY);
    } catch (_err) { /* storage may be unavailable */ }
    if (saved !== "light" && saved !== "dark") {
      saved = document.documentElement.dataset.theme || "dark";
    }
    AW.applyTheme(saved, false);
    themeButtons().forEach((btn) => btn.addEventListener("click", AW.toggleTheme));
  };

  Object.assign(AW, {
    $, $$, esc, icon, fmtDate, relativeTime, severityChip, statusChip, deliveryChip, scanStatusChip,
    deviceLabel, titleCase, tagList, truncate, errorMessage, fixCell, fixDetail, STATUS_LABEL, DELIVERY_LABEL,
  });

  // ------------------------------------------------------------------ API client

  AW.api = async function api(path, opts = {}) {
    const method = (opts.method || "GET").toUpperCase();
    const headers = Object.assign({ Accept: "application/json" }, opts.headers || {});
    if (!["GET", "HEAD", "OPTIONS"].includes(method)) headers["X-Requested-With"] = "PolarNet";
    let body = opts.body;
    if (body !== undefined && body !== null && typeof body !== "string" && !(body instanceof FormData)) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(body);
    }
    let response;
    try {
      response = await fetch(path, { method, headers, body: body ?? undefined, credentials: "same-origin" });
    } catch (_err) {
      throw new Error("Cannot reach the PolarNet server. Check that it is running and try again.");
    }
    let data = null;
    const text = await response.text();
    if (text) {
      try { data = JSON.parse(text); } catch (_err) { data = text; }
    }
    if (!response.ok) {
      let detail = data && typeof data === "object" ? data.detail : data;
      if (Array.isArray(detail)) detail = detail.map((d) => d.msg || String(d)).join("; ");
      if (response.status === 401 && !opts.skipAuthRedirect) {
        AW.state.user = null;
        if (AW.showAuth) AW.showAuth(false);
      }
      const error = new Error(detail || `Request failed (HTTP ${response.status}).`);
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  };

  // ------------------------------------------------------------------ Toast

  AW.toast = function toast(message, kind = "success") {
    const root = $("#toast-root");
    if (!root) return;
    const el = document.createElement("div");
    el.className = `toast ${kind}`;
    const iconName = kind === "error" ? "alert" : kind === "info" ? "info" : "check";
    el.innerHTML = `${icon(iconName, 17)}<div>${esc(message)}</div>`;
    root.appendChild(el);
    setTimeout(() => {
      el.style.transition = "opacity .2s ease";
      el.style.opacity = "0";
      setTimeout(() => el.remove(), 220);
    }, kind === "error" ? 6500 : 3800);
  };

  AW.toastError = (err) => AW.toast(errorMessage(err), "error");

  // ------------------------------------------------------------------ Permissions

  AW.can = function can(permission) {
    const permissions = state.user && Array.isArray(state.user.permissions) ? state.user.permissions : [];
    return permissions.includes(permission);
  };

  AW.canAny = function canAny(permissions) {
    return (permissions || []).some((permission) => AW.can(permission));
  };

  AW.setButtonBusy = function setButtonBusy(button, busy, busyLabel) {
    if (!button) return;
    if (busy) {
      if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
      button.disabled = true;
      button.innerHTML = `<span class="spinner"></span>${esc(busyLabel || "Working…")}`;
    } else {
      button.disabled = false;
      if (button.dataset.originalHtml) {
        button.innerHTML = button.dataset.originalHtml;
        delete button.dataset.originalHtml;
      }
    }
  };

  // ------------------------------------------------------------------ Modal

  let modalCleanup = null;

  AW.openModal = function openModal({ title, kicker = "", body = "", footer = "", wide = false, onMount = null, dismissible = true }) {
    AW.closeModal();
    const root = $("#modal-root");
    root.innerHTML = `
      <div class="modal-overlay" data-modal-overlay>
        <div class="modal${wide ? " wide" : ""}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div class="modal-header">
            <div class="modal-title-wrap">
              ${kicker ? `<div class="modal-kicker">${kicker}</div>` : ""}
              <h2 class="modal-title" id="modal-title">${esc(title || "")}</h2>
            </div>
            ${dismissible ? `<button class="icon-btn" type="button" data-close-modal aria-label="Close dialog">${icon("x", 19)}</button>` : ""}
          </div>
          <div class="modal-body">${body}</div>
          ${footer ? `<div class="modal-footer">${footer}</div>` : ""}
        </div>
      </div>`;
    document.body.style.overflow = "hidden";
    const overlay = $("[data-modal-overlay]", root);
    const modal = $(".modal", root);
    const onOverlay = (event) => {
      if (event.target === overlay && dismissible) AW.closeModal();
    };
    const onKey = (event) => {
      if (event.key === "Escape" && dismissible) AW.closeModal();
      if (event.key === "Tab") {
        const focusables = $$('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])', modal)
          .filter((el) => el.offsetParent !== null);
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    overlay.addEventListener("mousedown", onOverlay);
    document.addEventListener("keydown", onKey);
    $$("[data-close-modal]", root).forEach((btn) => btn.addEventListener("click", () => AW.closeModal()));
    modalCleanup = () => document.removeEventListener("keydown", onKey);
    const focusTarget = $("input:not([type=hidden]), select, textarea, button.primary", modal) || $("[data-close-modal]", modal);
    if (focusTarget) setTimeout(() => focusTarget.focus(), 30);
    if (typeof onMount === "function") onMount(modal);
    return modal;
  };

  AW.closeModal = function closeModal() {
    const root = $("#modal-root");
    if (!root) return;
    root.innerHTML = "";
    document.body.style.overflow = "";
    if (modalCleanup) { modalCleanup(); modalCleanup = null; }
  };

  AW.openConfirm = function openConfirm({ title, message, confirmLabel = "Confirm", danger = false, onConfirm }) {
    AW.openModal({
      title,
      body: `<p style="margin:0;color:var(--text-soft);line-height:1.6;font-size:13.5px">${esc(message)}</p>`,
      footer: `<button class="btn secondary" type="button" data-close-modal>Cancel</button>
               <button class="btn ${danger ? "danger" : "primary"}" type="button" data-confirm>${esc(confirmLabel)}</button>`,
      onMount(modal) {
        const btn = $("[data-confirm]", modal);
        btn.addEventListener("click", async () => {
          AW.setButtonBusy(btn, true, "Working…");
          try { await onConfirm(); } catch (err) { AW.toastError(err); AW.setButtonBusy(btn, false); }
        });
      },
    });
  };

  AW.copyText = async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_err) { /* fall through */ }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch (_err) { return false; }
  };

  // ------------------------------------------------------------------ Auth

  AW.showAuth = function showAuth() {
    // Demo build: authentication is disabled. Keep the dashboard visible.
    var authView = $("#auth-view");
    if (authView) authView.classList.add("hidden");
    var appView = $("#app-view");
    if (appView) appView.classList.remove("hidden");
  };

  async function initAuth() {
    // Demo build: always open the dashboard directly; no login or password.
    try {
      const status = await AW.api("/api/auth/status", { skipAuthRedirect: true });
      if (status && status.user) state.user = status.user;
    } catch (_err) { /* the demo snapshot works without any server */ }
    showApp();
  }

  function bindAuthForm() {
    const form = $("#auth-form");
    if (!form) return;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const err = $("#auth-error");
      err.classList.add("hidden");
      const username = $("#auth-username").value.trim();
      const password = $("#auth-password").value;
      const submit = $("#auth-submit");
      const fail = (msg) => { err.textContent = msg; err.classList.remove("hidden"); };
      if (!username) return fail("Enter your username.");
      if (!password) return fail("Enter your password.");
      if (state.authMode === "setup") {
        if (username.length < 3) return fail("Username must be at least 3 characters.");
        if (password.length < 10) return fail("Password must be at least 10 characters. A longer passphrase is better.");
        if (password !== $("#auth-confirm").value) return fail("The passwords do not match.");
      }
      AW.setButtonBusy(submit, true, state.authMode === "setup" ? "Creating account…" : "Signing in…");
      try {
        const path = state.authMode === "setup" ? "/api/auth/setup" : "/api/auth/login";
        const result = await AW.api(path, { method: "POST", body: { username, password }, skipAuthRedirect: true });
        state.user = result.user;
        form.reset();
        showApp();
        AW.toast(state.authMode === "setup" ? "Administrator account created." : "Signed in.");
      } catch (requestError) {
        fail(errorMessage(requestError));
      } finally {
        AW.setButtonBusy(submit, false);
        submit.textContent = state.authMode === "setup" ? "Create account" : "Sign in";
      }
    });
  }

  AW.logout = async function logout() {
    try { await AW.api("/api/auth/logout", { method: "POST", skipAuthRedirect: true }); } catch (_err) { /* ignore */ }
    state.user = null;
    state.dashboard = null;
    state.lastHash = "";
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    AW.showAuth(false);
    setTimeout(() => { const u = $("#auth-username"); if (u) u.focus(); }, 50);
  };

  async function showApp() {
    const authView = $("#auth-view");
    if (authView) authView.classList.add("hidden");
    const appView = $("#app-view");
    if (appView) appView.classList.remove("hidden");
    const user = state.user || { username: "user" };
    $("#user-name").textContent = user.username;
    $("#user-avatar").textContent = (user.username || "?").charAt(0).toUpperCase();
    const roleEl = $("#user-role");
    if (roleEl) roleEl.textContent = user.role_name || user.role || "";
    buildNav();
    if (!location.hash || location.hash === "#" || location.hash === "#/") {
      // history.replaceState can be blocked for file:// documents in some browsers.
      try { history.replaceState(null, "", "#/overview"); }
      catch (_err) { /* routing falls back to #/overview below */ }
    }
    try {
      route();
      AW.refreshShell();
    } catch (bootErr) {
      // Keep the dashboard shell visible and report the problem instead of a blank page.
      const view = $("#view");
      if (view && !view.innerText.trim()) {
        view.innerHTML = '<div class="card"><div class="empty"><h3 class="empty-title">Could not load the demo view</h3><p class="empty-text">' +
          String(bootErr && bootErr.message ? bootErr.message : bootErr).replace(/[<>&]/g, "") +
          '</p></div></div>';
      }
    }
    AW.refreshShell();
  }

  // ------------------------------------------------------------------ Shell / nav

  const NAV = [
    { key: "overview", label: "Overview", href: "#/overview", icon: "overview", permission: "view_dashboard" },
    { key: "assets", label: "Assets", href: "#/assets", icon: "assets", permission: "view_assets" },
    { key: "mobile", label: "Mobile & tablets", href: "#/mobile", icon: "mobile", badge: true, badgeId: "nav-mobile-badge", permission: "view_assets" },
    { key: "vulnerabilities", label: "Vulnerabilities", href: "#/vulnerabilities", icon: "bug", badge: true, badgeId: "nav-vuln-badge", permission: "view_vulnerabilities" },
    { key: "license", label: "Software licenses", href: "#/licensing", icon: "key", permission: "view_software" },
    { key: "procurement", label: "Procurement", href: "#/procurement", icon: "inbox", permission: "view_software" },
    { key: "software", label: "Software", href: "#/software", icon: "software", permission: "view_software" },
    { key: "targets", label: "Targets & scans", href: "#/targets", icon: "radar", permission: "view_targets" },
    { key: "windows", label: "Windows scanning", href: "#/windows", icon: "server", permission: "manage_windows" },
    { key: "reports", label: "Reports", href: "#/reports", icon: "reports", permission: "view_reports" },
    { key: "users", label: "Users & roles", href: "#/users", icon: "users", permission: "manage_users" },
    { key: "settings", label: "Settings", href: "#/settings", icon: "settings", permission: "manage_settings" },
  ];

  const PAGE_PERMISSIONS = {
    overview: "view_dashboard",
    assets: "view_assets",
    assetDetail: "view_assets",
    mobile: "view_assets",
    vulnerabilities: "view_vulnerabilities",
    software: "view_software",
    licensing: "view_software",
    procurement: "view_software",
    targets: "view_targets",
    windows: "manage_windows",
    reports: "view_reports",
    reportDetail: "view_reports",
    users: "manage_users",
    settings: "manage_settings",
  };

  function buildNav() {
    const visible = NAV.filter((item) => !item.permission || AW.can(item.permission));
    $("#nav").innerHTML = visible.map((item) => `
      <a class="nav-item" href="${item.href}" data-nav="${item.key}">
        ${icon(item.icon, 18)}<span>${esc(item.label)}</span>
        ${item.badge ? `<span class="nav-badge calm hidden" id="${item.badgeId || `nav-${item.key}-badge`}" title="${item.key === "vulnerabilities" ? "Open findings" : "Mobile devices"}">0</span>` : ""}
      </a>`).join("");
    const logout = $("#logout-btn");
    if (logout) logout.innerHTML = icon("logout", 17);
  }

  AW.setActiveNav = function setActiveNav(key) {
    $$("#nav .nav-item").forEach((el) => el.classList.toggle("active", el.dataset.nav === key));
  };

  AW.setHeader = function setHeader(title, subtitle = "", actionsHtml = "") {
    $("#page-title").textContent = title;
    $("#page-subtitle").textContent = subtitle || "";
    $("#page-actions").innerHTML = actionsHtml || "";
  };

  AW.setShell = function setShell(data) {
    if (!data) return;
    state.dashboard = data;
    const badge = $("#nav-vuln-badge");
    if (badge) {
      const total = Number(data.totals?.open_findings || 0);
      badge.textContent = total > 999 ? "999+" : String(total);
      badge.classList.remove("hidden");
      badge.classList.toggle("calm", total === 0);
    }
    const mobileBadge = $("#nav-mobile-badge");
    if (mobileBadge) {
      const mobileTotal = Number(data.totals?.assets_mobile || 0);
      mobileBadge.textContent = mobileTotal > 999 ? "999+" : String(mobileTotal);
      mobileBadge.classList.toggle("hidden", mobileTotal === 0);
      mobileBadge.classList.remove("calm");
    }
    const scannerOk = Boolean(data.scanner?.available);
    const workerAlive = Boolean(data.background?.worker_alive);
    const schedulerAlive = Boolean(data.background?.scheduler_alive);
    const status = $("#sidebar-status");
    if (status) {
      status.innerHTML = `
        <div class="line" title="${esc(data.scanner?.detail || "")}"><span class="status-dot ${scannerOk ? "ok" : "bad"}"></span><span>${scannerOk ? "Scanner ready" : "Nmap not found"}</span></div>
        <div class="line"><span class="status-dot ${workerAlive ? "ok" : "warn"}"></span><span>${workerAlive ? "Scan worker active" : "Scan worker off"}</span></div>
        <div class="line"><span class="status-dot ${schedulerAlive ? "ok" : "warn"}"></span><span>${schedulerAlive ? "Scheduler active" : "Scheduler off"}</span></div>`;
    }
  };

  AW.refreshShell = async function refreshShell() {
    if (!state.user) return;
    try {
      const data = await AW.api("/api/dashboard", { skipAuthRedirect: false });
      AW.setShell(data);
      if (state.route && state.route.name === "overview" && AW.views.overviewRefresh) AW.views.overviewRefresh(data);
    } catch (_err) { /* keep current shell data */ }
  };

  AW.stopTimer = function stopTimer() {
    if (state.timer) { clearInterval(state.timer); state.timer = null; }
  };

  AW.startTimer = function startTimer(fn, ms) {
    AW.stopTimer();
    state.timer = setInterval(() => {
      if (!state.user) { AW.stopTimer(); return; }
      if (document.hidden) return;
      fn();
    }, ms);
  };

  // ------------------------------------------------------------------ Router

  AW.parseHash = function parseHash() {
    const raw = (location.hash || "#/overview").replace(/^#\/?/, "");
    const [pathPart, queryPart] = raw.split("?");
    const segments = pathPart.split("/").filter(Boolean);
    const query = {};
    if (queryPart) new URLSearchParams(queryPart).forEach((v, k) => { query[k] = v; });
    return { name: segments[0] || "overview", id: segments[1] ? decodeURIComponent(segments[1]) : null, query };
  };

  AW.navigate = function navigate(hash) {
    if (location.hash === hash) route();
    else location.hash = hash;
  };

  async function route() {
    if (!state.user) { initAuth(); return; }
    AW.stopTimer();
    AW.closeModal();
    const parsed = AW.parseHash();
    if (parsed.name === "assets" && parsed.id) parsed.name = "assetDetail";
    if (parsed.name === "reports" && parsed.id) parsed.name = "reportDetail";
    const page = AW.pages[parsed.name];
    if (!page) {
      AW.navigate("#/overview");
      return;
    }
    const requiredPermission = PAGE_PERMISSIONS[parsed.name];
    if (requiredPermission && !AW.can(requiredPermission)) {
      state.route = parsed;
      state.lastHash = location.hash;
      AW.setActiveNav(parsed.name === "assetDetail" ? "assets" : parsed.name === "reportDetail" ? "reports" : parsed.name);
      AW.setHeader(page.title ? (typeof page.title === "function" ? page.title(parsed) : page.title) : "", "", "");
      const view = $("#view");
      view.innerHTML = `<div class="card"><div class="empty">
        <div class="empty-icon">${icon("shield", 22)}</div>
        <h3 class="empty-title">Permission required</h3>
        <p class="empty-text">Your role does not include permission to view this page. Ask an administrator to update your role permissions.</p>
      </div></div>`;
      return;
    }
    state.route = parsed;
    state.lastHash = location.hash;
    AW.setActiveNav(parsed.name === "assetDetail" ? "assets" : parsed.name === "reportDetail" ? "reports" : parsed.name);
    AW.setHeader(page.title ? (typeof page.title === "function" ? page.title(parsed) : page.title) : "", "", "");
    const seq = ++state.routeSeq;
    const view = $("#view");
    view.innerHTML = loadingSkeleton(parsed.name);
    window.scrollTo({ top: 0, behavior: "instant" });
    try {
      const renderer = page.render || AW.views[page.view || parsed.name];
      if (renderer) await renderer(parsed, seq);
    } catch (err) {
      if (seq !== state.routeSeq) return;
      if (err && err.status === 401) return;
      view.innerHTML = renderError(err);
      const retry = $("[data-retry]", view);
      if (retry) retry.addEventListener("click", route);
    }
  }

  function loadingSkeleton(name) {
    if (["overview"].includes(name)) {
      return `<div class="loading"><div class="sk-stats">${'<div class="skeleton sk-stat"></div>'.repeat(4)}</div><div class="sk-panel skeleton"></div></div>`;
    }
    return `<div class="loading"><div class="skeleton" style="height:74px"></div><div class="skeleton sk-panel"></div></div>`;
  }

  function renderError(err) {
    return `<div class="card"><div class="empty">
      <div class="empty-icon">${icon("alert", 22)}</div>
      <h3 class="empty-title">Could not load this page</h3>
      <p class="empty-text">${esc(errorMessage(err))}</p>
      <button class="btn secondary" type="button" data-retry>${icon("refresh", 16)} Try again</button>
    </div></div>`;
  }

  AW.isCurrent = (seq) => seq === state.routeSeq;
  AW.rerender = () => { if (state.user) route(); };

  // ------------------------------------------------------------------ Boot

  document.addEventListener("DOMContentLoaded", () => {
    AW.initTheme();
    bindAuthForm();
    const logoutBtn = $("#logout-btn");
    if (logoutBtn) logoutBtn.addEventListener("click", AW.logout);
    // Delegated copy handler for inline fix commands and modal command buttons.
    document.addEventListener("click", async (event) => {
      const btn = event.target.closest("[data-copy-target]");
      if (!btn) return;
      const target = document.getElementById(btn.getAttribute("data-copy-target"));
      const ok = await AW.copyText(target ? target.textContent : "");
      if (ok) AW.toast("Copied to clipboard.");
      else AW.toast("Could not copy automatically — select and copy the text manually.", "info");
    });
    window.addEventListener("hashchange", () => {
      if (state.user) route();
    });
    initAuth();
  });

  // Expose tiny hook so page modules loaded before DOMContentLoaded register pages.
  AW.registerPage = function registerPage(name, page) { AW.pages[name] = page; };
})();
