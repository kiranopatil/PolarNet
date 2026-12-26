/* PolarNet dashboard — findings, software, targets, reports, settings views. */
(function () {
  "use strict";

  const AW = window.AW;
  const {
    $, $$, esc, icon, fmtDate, relativeTime, severityChip, statusChip, deliveryChip, scanStatusChip, titleCase, truncate,
    api, setHeader, isCurrent, toast, fixCell, fixDetail,
  } = AW;

  function emptyState({ iconName = "inbox", title, text, actions = "" }) {
    return `<div class="empty">
      <div class="empty-icon">${icon(iconName, 22)}</div>
      <h3 class="empty-title">${esc(title)}</h3>
      <p class="empty-text">${esc(text)}</p>
      ${actions ? `<div class="empty-actions">${actions}</div>` : ""}
    </div>`;
  }

  function pagination({ page, pageSize, page_size, total, kind }) {
    if (total === 0) return "";
    const size = Number(pageSize || page_size) || 25;
    const pages = Math.max(1, Math.ceil(total / size));
    const from = (page - 1) * size + 1;
    const to = Math.min(total, page * size);
    return `<div class="pagination">
      <span>Showing <strong>${from}–${to}</strong> of <strong>${total}</strong></span>
      <div class="pagination-controls">
        <button class="btn secondary sm" type="button" data-page="${page - 1}" data-kind="${kind}" ${page <= 1 ? "disabled" : ""}>Previous</button>
        <span class="page-label">Page ${page} of ${pages}</span>
        <button class="btn secondary sm" type="button" data-page="${page + 1}" data-kind="${kind}" ${page >= pages ? "disabled" : ""}>Next</button>
      </div>
    </div>`;
  }

  function fmtSeconds(value) {
    const secs = Number(value);
    if (!Number.isFinite(secs) || secs < 0) return "";
    if (secs < 1) return "<1s";
    const total = Math.round(secs);
    if (total < 60) return `${total}s`;
    const mins = Math.floor(total / 60);
    const rem = total % 60;
    if (mins < 60) return rem ? `${mins}m ${rem}s` : `${mins}m`;
    const hours = Math.floor(mins / 60);
    const remMin = mins % 60;
    return remMin ? `${hours}h ${remMin}m` : `${hours}h`;
  }

  function scanProgressBlock(scan) {
    const p = scan.progress || {};
    const percent = Math.max(0, Math.min(100, Number(p.percent) || 0));
    const queued = scan.status === "queued";
    const elapsed = scan.status === "running" && p.elapsed_seconds != null ? fmtSeconds(p.elapsed_seconds) : "";
    const eta = scan.status === "running" && p.eta_seconds != null ? fmtSeconds(p.eta_seconds) : "";
    const times = [];
    if (elapsed) times.push(`Elapsed ${elapsed}`);
    if (eta) times.push(`ETA ${eta}`);
    if (!times.length) times.push(queued ? "Usually 15–60 s for one reachable host" : "Estimating time…");
    return `<div class="scan-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(percent)}" aria-label="Scan progress for ${esc(scan.target_name || scan.cidr || "target")}">
      <div class="scan-progress-head">
        <span class="scan-progress-label">${icon(queued ? "clock" : "scan", 15)} ${esc(scan.target_name || scan.cidr || "Scan")} <span class="mono muted">${esc(scan.cidr || "")}</span></span>
        <span class="scan-progress-pct">${Math.round(percent)}%</span>
      </div>
      <div class="scan-progress-track${queued ? "" : " live"}"><div class="scan-progress-fill${queued ? " queued" : ""}" style="width:${percent}%"></div></div>
      <div class="scan-progress-meta">
        <span><strong>${esc(p.label || titleCase(scan.status))}</strong>${p.message ? ` · ${esc(p.message)}` : ""}</span>
        <span class="scan-progress-times">${esc(times.join(" · "))}</span>
      </div>
    </div>`;
  }

  function scanProgressInline(scan) {
    if (!scan || !["queued", "running"].includes(scan.status)) return "";
    const p = scan.progress || {};
    const percent = Math.max(0, Math.min(100, Number(p.percent) || 0));
    return `<div class="scan-progress-inline">
      <div class="scan-progress-track sm${scan.status === "running" ? " live" : ""}"><div class="scan-progress-fill${scan.status === "queued" ? " queued" : ""}" style="width:${percent}%"></div></div>
      <span>${Math.round(percent)}%</span>
    </div>`;
  }

  function sourceLabel(source) {
    return {
      nvd: "NVD",
      osv: "OSV",
      exposure: "Exposure rule",
      firmware: "Firmware NVD",
      application: "Application NVD",
      platform: "Platform EOL",
    }[source] || titleCase(source || "Unknown");
  }

  function sourceChip(source) {
    const cls = { nvd: "blue", osv: "violet", exposure: "amber", firmware: "amber" }[source] || "neutral";
    return `<span class="chip ${cls} sm">${esc(sourceLabel(source))}</span>`;
  }

  function reRender(name, overrideState) {
    const seq = ++AW.state.routeSeq;
    AW.pages[name].render(overrideState || {}, seq);
  }

  function wireViewRows(onRow, extraClick) {
    const view = $("#view");
    view.onclick = (event) => {
      if (event.target.closest("[data-copy-target]")) return;
      const pageBtn = event.target.closest("[data-page]");
      if (pageBtn && !pageBtn.disabled) { onRow("page", pageBtn); return; }
      const row = event.target.closest("[data-row]");
      if (row) { onRow("row", row); return; }
      if (extraClick) extraClick(event);
    };
    view.onkeydown = (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const row = event.target.closest("[data-row]");
      if (row && !["BUTTON", "A", "INPUT"].includes(event.target.tagName)) {
        event.preventDefault();
        onRow("row", row);
      }
    };
  }

  // ====================================================================== Vulnerabilities

  const vulnFilter = { severity: "", status: "open", source: "", search: "", page: 1, page_size: 25 };

  AW.pages.vulnerabilities = {
    title: "Vulnerabilities",
    render: async (parsed, seq) => {
      const view = $("#view");
      if (parsed && parsed.query && parsed.query.status) {
        const q = parsed.query.status;
        if (["open", "accepted", "false_positive", "resolved", "all"].includes(q)) vulnFilter.status = q;
      }
      setHeader("Vulnerabilities", "Findings from NVD CPE matching (services and BIOS/BMC firmware), OSV package advisories, and deterministic exposure rules.", `
        <a class="btn secondary" href="/api/exports/vulnerabilities.csv" download>${icon("download", 16)} Export CSV</a>`);

      const params = new URLSearchParams();
      Object.entries(vulnFilter).forEach(([k, v]) => { if (v !== "" && v != null) params.set(k, v); });
      const data = await api(`/api/vulnerabilities?${params.toString()}`);
      if (!isCurrent(seq)) return;
      const sevCounts = data.facets?.severity || {};

      const groups = [];
      const groupMap = new Map();
      data.items.forEach((f) => {
        const key = f.asset_id || `unknown-${f.asset_name || ""}`;
        let g = groupMap.get(key);
        if (!g) {
          g = {
            key,
            name: f.asset_name || "Unknown asset",
            ip: f.asset_ip || "",
            os: [f.asset_os_name, f.asset_os_version].filter(Boolean).join(" "),
            items: [],
          };
          groupMap.set(key, g);
          groups.push(g);
        }
        g.items.push(f);
      });

      const treeHtml = groups.map((g) => {
        const counts = {};
        g.items.forEach((f) => { counts[f.severity] = (counts[f.severity] || 0) + 1; });
        const sevHtml = ["critical", "high", "medium", "low", "unknown"]
          .filter((s) => counts[s])
          .map((s) => `<span class="chip ${s} sm">${counts[s]} ${titleCase(s)}</span>`)
          .join("");
        const findingsHtml = g.items.map((f) => `
          <details class="tree-finding-node">
            <summary class="tree-finding-head">
              ${icon("chevronRight", 16, "tree-caret")}
              ${severityChip(f.severity, true)}
              <span class="tree-finding-id mono">${esc(f.display_id)}</span>
              <span class="tree-finding-title">${esc(f.title)}</span>
              <span class="tree-finding-meta">${esc(f.component || "—")}${f.port ? ` · ${f.port}/${esc(f.protocol || "tcp")}` : ""} · ${esc(sourceLabel(f.source))}</span>
              ${statusChip(f.status, true)}
              <span class="tree-finding-cvss">${f.cvss_score != null ? Number(f.cvss_score).toFixed(1) : "—"}</span>
            </summary>
            <div class="tree-finding-body">
              ${fixDetail(f)}
              <div class="tree-finding-actions">
                <span class="cell-sub" title="${esc(fmtDate(f.last_seen_at))}">Last seen ${esc(relativeTime(f.last_seen_at))}</span>
                <button class="btn secondary sm" type="button" data-open-vuln="${f.id}">${icon("info", 14)} Open full details</button>
              </div>
            </div>
          </details>`).join("");
        return `<details class="tree-asset-node" open>
          <summary class="tree-asset-head">
            ${icon("chevronRight", 17, "tree-caret")}
            ${icon("server", 17)}
            <span class="tree-asset-name">${esc(g.name)}</span>
            ${g.ip ? `<span class="tree-asset-meta mono">${esc(g.ip)}</span>` : ""}
            ${g.os ? `<span class="tree-asset-os">${esc(g.os)}</span>` : ""}
            <span class="tree-asset-chips">${sevHtml}</span>
            <span class="tree-count">${g.items.length} finding${g.items.length === 1 ? "" : "s"}</span>
          </summary>
          <div class="tree-findings">${findingsHtml}</div>
        </details>`;
      }).join("");

      const activeFilter = vulnFilter.severity || vulnFilter.source || vulnFilter.search || ["open", "all"].includes(vulnFilter.status) === false;
      view.innerHTML = `
        <div class="card">
          <div class="filter-bar">
            <div class="search-input">${icon("scan", 16)}<input type="search" id="vuln-search" placeholder="Search CVE, title, component, asset…" value="${esc(vulnFilter.search)}" aria-label="Search findings"></div>
            <select id="vuln-severity" class="filter-select" aria-label="Filter by severity">
              <option value="">Any severity</option>
              ${["critical", "high", "medium", "low", "unknown"].map((s) => `<option value="${s}" ${vulnFilter.severity === s ? "selected" : ""}>${titleCase(s)}${sevCounts[s] ? ` (${sevCounts[s]} open)` : ""}</option>`).join("")}
            </select>
            <select id="vuln-filter-status" class="filter-select" aria-label="Filter by status">
              ${[["open", "Open"], ["accepted", "Accepted risk"], ["false_positive", "False positive"], ["resolved", "Resolved"], ["all", "All statuses"]].map(([v, l]) => `<option value="${v}" ${vulnFilter.status === v ? "selected" : ""}>${l}</option>`).join("")}
            </select>
            <select id="vuln-source" class="filter-select" aria-label="Filter by source">
              ${[["", "Any source"], ["nvd", "NVD (services)"], ["firmware", "Firmware NVD (BIOS/BMC)"], ["osv", "OSV packages"], ["exposure", "Exposure rules"]].map(([v, l]) => `<option value="${v}" ${vulnFilter.source === v ? "selected" : ""}>${l}</option>`).join("")}
            </select>
          </div>
          ${data.total === 0 ? emptyState({
            iconName: activeFilter ? "scan" : "shield",
            title: activeFilter ? "No matching findings" : "No findings in this view",
            text: activeFilter ? "Try a different filter or switch status to All statuses." : "Findings appear after scans or agent inventory updates. You can view resolved and accepted findings with the status filter.",
            actions: activeFilter ? `<button class="btn secondary" type="button" data-action="clear-vuln-filters">Clear filters</button>` : "",
          }) : `<div class="vuln-tree">${treeHtml}</div>${pagination({ ...vulnFilter, total: data.total, kind: "vulns" })}`}
        </div>`;

      const reload = () => reRender("vulnerabilities");
      const search = $("#vuln-search");
      let debounce = null;
      if (search) search.addEventListener("input", () => {
        clearTimeout(debounce);
        debounce = setTimeout(() => {
          vulnFilter.search = search.value.trim(); vulnFilter.page = 1; reload();
          setTimeout(() => { const s = $("#vuln-search"); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 25);
        }, 280);
      });
      [["vuln-severity", "severity"], ["vuln-filter-status", "status"], ["vuln-source", "source"]].forEach(([id, key]) => {
        const el = $(`#${id}`);
        if (el) el.addEventListener("change", () => { vulnFilter[key] = el.value; vulnFilter.page = 1; reload(); });
      });
      wireViewRows((kind, el) => {
        if (kind === "page") { vulnFilter.page = Number(el.dataset.page); reload(); }
        else AW.actions.openVulnerability(Number(el.dataset.vulnId), true);
      }, (event) => {
        if (event.target.closest('[data-action="clear-vuln-filters"]')) {
          Object.assign(vulnFilter, { severity: "", status: "all", source: "", search: "", page: 1 });
          reload();
          return;
        }
        const openBtn = event.target.closest("[data-open-vuln]");
        if (openBtn) AW.actions.openVulnerability(Number(openBtn.dataset.openVuln), true);
      });
    },
  };

  // ====================================================================== Software

  const softFilter = { search: "", source: "", include_inactive: false, page: 1, page_size: 25 };

  AW.pages.software = {
    title: "Software",
    render: async (_parsed, seq) => {
      const view = $("#view");
      setHeader("Software", "Detected network services and installed packages reported by the endpoint agent.", `
        <a class="btn secondary" href="/api/exports/software.csv" download>${icon("download", 16)} Export CSV</a>`);
      const params = new URLSearchParams();
      Object.entries(softFilter).forEach(([k, v]) => { if (v !== "" && v != null && v !== false) params.set(k, String(v)); });
      const data = await api(`/api/software?${params.toString()}`);
      if (!isCurrent(seq)) return;

      const rows = data.items.map((sw) => `
        <tr>
          <td>
            <a class="cell-main link" href="#/assets/${sw.asset_id}">${esc(sw.asset_name || "Asset")}</a>
            <span class="cell-sub mono">${esc(sw.asset_ip || "")}</span>
          </td>
          <td><span class="cell-main">${esc(sw.name)}</span><span class="cell-sub">${esc(sw.vendor || "")}</span></td>
          <td class="mono">${esc(sw.version || "—")}</td>
          <td><span class="chip ${sw.source === "agent_package" ? "violet" : "blue"} sm">${sw.source === "agent_package" ? "Agent package" : "Network service"}</span></td>
          <td>${sw.port ? `<span class="mono">${sw.port}/${esc(sw.protocol || "tcp")}</span>` : '<span class="muted">—</span>'}</td>
          <td><span class="cell-sub break mono">${esc(sw.ecosystem || "—")}</span></td>
          <td class="shrink">${sw.active ? '<span class="chip green sm">Active</span>' : '<span class="chip neutral sm">Inactive</span>'}</td>
          <td class="shrink"><span class="cell-sub nowrap" title="${esc(fmtDate(sw.last_seen_at))}">${esc(relativeTime(sw.last_seen_at))}</span></td>
        </tr>`).join("");

      view.innerHTML = `
        <div class="card">
          <div class="filter-bar">
            <div class="search-input">${icon("scan", 16)}<input type="search" id="soft-search" placeholder="Search software, version, vendor, asset…" value="${esc(softFilter.search)}" aria-label="Search software"></div>
            <select id="soft-source" class="filter-select" aria-label="Filter by source">
              ${[["", "Any source"], ["network_service", "Network services"], ["agent_package", "Agent packages"]].map(([v, l]) => `<option value="${v}" ${softFilter.source === v ? "selected" : ""}>${l}</option>`).join("")}
            </select>
            <label class="check-inline"><input type="checkbox" id="soft-inactive" ${softFilter.include_inactive ? "checked" : ""}> Include inactive</label>
          </div>
          ${data.total === 0 ? emptyState({
            iconName: "software",
            title: softFilter.search || softFilter.source || softFilter.include_inactive ? "No matching software" : "No software recorded yet",
            text: softFilter.search || softFilter.source || softFilter.include_inactive ? "Try changing the filters." : "Run a network scan to detect services, and connect the endpoint agent on hosts for installed package inventory.",
            actions: `<a class="btn secondary" href="#/targets">${icon("radar", 16)} Go to targets</a>`,
          }) : `<div class="table-wrap"><table class="table">
            <thead><tr><th>Asset</th><th>Software</th><th>Version</th><th>Source</th><th>Port / protocol</th><th>Ecosystem</th><th>State</th><th>Last seen</th></tr></thead>
            <tbody>${rows}</tbody></table></div>${pagination({ ...softFilter, total: data.total, kind: "software" })}`}
        </div>`;

      const reload = () => reRender("software");
      const search = $("#soft-search");
      let debounce = null;
      if (search) search.addEventListener("input", () => {
        clearTimeout(debounce);
        debounce = setTimeout(() => {
          softFilter.search = search.value.trim(); softFilter.page = 1; reload();
          setTimeout(() => { const s = $("#soft-search"); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 25);
        }, 280);
      });
      const source = $("#soft-source");
      if (source) source.addEventListener("change", () => { softFilter.source = source.value; softFilter.page = 1; reload(); });
      const inactive = $("#soft-inactive");
      if (inactive) inactive.addEventListener("change", () => { softFilter.include_inactive = inactive.checked; softFilter.page = 1; reload(); });
      wireViewRows((kind, el) => { if (kind === "page") { softFilter.page = Number(el.dataset.page); reload(); } });
    },
  };

  // ====================================================================== Targets & scans

  AW.pages.targets = {
    title: "Targets & scans",
    render: async (_parsed, seq) => {
      const view = $("#view");
      const canManageTargets = AW.can("manage_targets");
      const [targetsData, scansData, dash] = await Promise.all([
        api("/api/targets"),
        api("/api/scans?limit=30"),
        api("/api/dashboard").catch(() => null),
      ]);
      if (!isCurrent(seq)) return;
      if (dash) AW.setShell(dash);
      const targets = targetsData.items || [];
      const scans = scansData.items || [];
      const workerAlive = dash ? Boolean(dash.background?.worker_alive) : true;

      const targetActions = canManageTargets ? [
        `<button class="btn primary" type="button" data-action="add-target">${icon("plus", 16)} Add target</button>`,
        `<button class="btn secondary" type="button" data-action="scan-all" ${targets.some((t) => t.enabled && t.authorized) ? "" : "disabled"}>${icon("scan", 16)} Scan all targets</button>`,
      ].join("") : "";
      setHeader("Targets & scans", "Authorized IPv4 addresses or ranges (single IP up to /16), with optional domain/SSH authenticated collection.", targetActions);
      $("#page-actions").onclick = (event) => {
        const btn = event.target.closest("[data-action]");
        if (!btn) return;
        if (btn.dataset.action === "add-target") AW.actions.openTargetForm(null);
        if (btn.dataset.action === "scan-all") AW.actions.scanAll(btn);
      };

      const targetRows = targets.map((t) => {
        const last = t.last_scan;
        let lastHtml = '<span class="muted small">Never scanned</span>';
        if (last) {
          lastHtml = `<span class="cell-main" style="font-weight:550">${scanStatusChip(last.status)}</span>
            <span class="cell-sub">${last.status === "completed" ? `${last.hosts_found ?? 0} host${last.hosts_found === 1 ? "" : "s"}, ${last.open_ports ?? 0} open port${last.open_ports === 1 ? "" : "s"} · ` : ""}${esc(fmtDate(last.queued_at))}</span>${scanProgressInline(last)}`;
        }
        return `<tr data-target-row="${t.id}">
          <td><span class="cell-main">${esc(t.name)}</span><span class="cell-sub">${esc(truncate(t.description || "No description", 100))}</span></td>
          <td><span class="mono">${esc(t.cidr)}</span></td>
          <td><span class="chip ${t.enabled ? "green" : "neutral"} sm">${t.enabled ? "Enabled" : "Disabled"}</span> <span class="chip ${t.authorized ? "blue" : "red"} sm">${t.authorized ? "Authorized" : "Unauthorized"}</span><span class="cell-sub">${t.scan_mode === "authenticated" ? `<span class="chip violet sm">Authenticated</span> ${esc(t.credential_profile_name || "No credential")}` : '<span class="chip neutral sm">Network only</span>'}</span></td>
          <td>${lastHtml}</td>
          <td class="shrink"><div class="cell-actions">${canManageTargets ? `
            <button class="btn primary sm" type="button" data-scan-target="${t.id}" ${!t.enabled || !t.authorized ? "disabled" : ""}>${icon("scan", 14)} Scan now</button>
            <button class="btn secondary sm icon-only" type="button" title="Edit target" aria-label="Edit ${esc(t.name)}" data-edit-target="${t.id}">${icon("edit", 15)}</button>
            <button class="btn danger-ghost sm icon-only" type="button" title="Delete target" aria-label="Delete ${esc(t.name)}" data-delete-target="${t.id}">${icon("trash", 15)}</button>` : '<span class="muted small">View only</span>'}</div></td>
        </tr>`;
      }).join("");

      const scanRows = scans.map((s) => {
        const st = s.stats || {};
        const findings = [];
        if (st.new_findings) findings.push(`<span class="chip red sm">+${st.new_findings} new</span>`);
        if (st.reopened_findings) findings.push(`<span class="chip amber sm">${st.reopened_findings} reopened</span>`);
        if (st.resolved_findings) findings.push(`<span class="chip green sm">${st.resolved_findings} resolved</span>`);
        const warnings = Array.isArray(st.warnings) ? st.warnings.length : 0;
        return `<tr>
          <td><span class="cell-main">${esc(s.target_name || "Deleted target")}</span><span class="cell-sub mono">${esc(s.cidr || "")}</span></td>
          <td><span class="chip neutral sm">${esc(titleCase(s.trigger || "manual"))}</span></td>
          <td>${scanStatusChip(s.status)}${scanProgressInline(s)}${s.error ? `<span class="cell-sub error-text break">${esc(truncate(s.error, 140))}</span>` : ""}${warnings ? `<span class="cell-sub warn-text">${warnings} warning${warnings === 1 ? "" : "s"}</span>` : ""}</td>
          <td class="right">${s.hosts_found ?? "—"}</td>
          <td class="right">${s.open_ports ?? "—"}</td>
          <td>${findings.length ? `<span class="counts-inline">${findings.join("")}</span>` : '<span class="muted small">—</span>'}</td>
          <td><span class="cell-sub nowrap" title="${esc(fmtDate(s.queued_at))}">${esc(relativeTime(s.queued_at))}</span>${s.duration_seconds != null ? `<span class="cell-sub">${s.duration_seconds}s</span>` : ""}</td>
        </tr>`;
      }).join("");

      const pending = scans.some((s) => ["queued", "running"].includes(s.status));
      const workerBanner = !workerAlive ? `<div class="info-banner warn">${icon("alert", 18)}<div><strong>Background scan worker is not running.</strong> New scans will remain <em>queued</em> because this server started with <span class="mono">POLARNET_WORKER=0</span>. Restart with the worker enabled to process them automatically.</div></div>` : "";
      const activeScans = scans
        .filter((s) => ["queued", "running"].includes(s.status))
        .sort((a, b) => (a.status === b.status ? a.id - b.id : a.status === "running" ? -1 : 1));
      const shownActive = activeScans.slice(0, 3);
      const moreActive = activeScans.length - shownActive.length;
      const liveProgressCard = activeScans.length ? `
        <div class="card scan-live-card mb-18">
          <div class="card-header bordered">
            <div>
              <h2 class="card-title">${icon("radar", 17)} Live scan progress</h2>
              <p class="card-sub">Updates automatically about every 1.5 s. One reachable host typically takes 15–60 s with the default top-100 port scan; ranges take longer for each live host.</p>
            </div>
            <span class="status-line"><span class="status-dot pulse ok"></span>${activeScans.length} active</span>
          </div>
          <div class="card-body">
            ${shownActive.map(scanProgressBlock).join("")}
            ${moreActive > 0 ? `<p class="hint" style="margin:0">Plus ${moreActive} more queued scan${moreActive === 1 ? "" : "s"}.</p>` : ""}
          </div>
        </div>` : "";

      view.innerHTML = `
        ${workerBanner}
        ${liveProgressCard}
        <div class="card mb-18">
          <div class="card-header bordered">
            <div><h2 class="card-title">${icon("radar", 17)} Scan targets</h2><p class="card-sub">Only add networks and devices you own or are explicitly authorized to test. Scanning requires confirmed authorization.</p></div>
          </div>
          ${targets.length ? `<div class="table-wrap"><table class="table">
            <thead><tr><th>Target</th><th>Address / range</th><th>State</th><th>Last scan</th><th class="right">Actions</th></tr></thead>
            <tbody>${targetRows}</tbody></table></div>`
            : emptyState({
              iconName: "radar", title: "No scan targets yet", text: "Add a single IPv4 address (for example 192.168.1.10) or a CIDR range of /16 or smaller. Confirm you are authorized to scan it.",
              actions: canManageTargets ? `<button class="btn primary" type="button" data-action="add-target-empty">${icon("plus", 16)} Add your first target</button>` : "",
            })}
        </div>
        <div class="card">
          <div class="card-header bordered">
            <div><h2 class="card-title">${icon("scan", 17)} Scan history</h2><p class="card-sub">${pending ? "A scan is queued or running — this page refreshes automatically every 1.5 s." : "Most recent 30 scans. Nmap host discovery and service/version detection run on each target."}</p></div>
            ${pending ? '<span class="status-line"><span class="status-dot pulse ok"></span>Live updating</span>' : ""}
          </div>
          ${scans.length ? `<div class="table-wrap"><table class="table">
            <thead><tr><th>Target</th><th>Trigger</th><th>Status</th><th class="right">Hosts</th><th class="right">Open ports</th><th>Finding changes</th><th>Queued</th></tr></thead>
            <tbody>${scanRows}</tbody></table></div>`
            : emptyState({ iconName: "scan", title: "No scans have run", text: "Add a target and press Scan now. Results create or update assets, discovered services, and findings." })}
        </div>`;

      view.onclick = (event) => {
        const scanBtn = event.target.closest("[data-scan-target]");
        if (scanBtn) { AW.actions.scanTarget(Number(scanBtn.dataset.scanTarget), scanBtn); return; }
        const editBtn = event.target.closest("[data-edit-target]");
        if (editBtn) { const t = targets.find((x) => x.id === Number(editBtn.dataset.editTarget)); if (t) AW.actions.openTargetForm(t); return; }
        const delBtn = event.target.closest("[data-delete-target]");
        if (delBtn) { const t = targets.find((x) => x.id === Number(delBtn.dataset.deleteTarget)); if (t) AW.actions.confirmDeleteTarget(t); return; }
        if (event.target.closest('[data-action="add-target-empty"]')) AW.actions.openTargetForm(null);
      };

      if (pending) {
        AW.startTimer(() => { if (AW.state.route && ["targets"].includes(AW.state.route.name)) reRender("targets"); }, 1500);
      }
    },
  };

  // ====================================================================== Reports

  AW.pages.reports = {
    title: "Reports",
    render: async (_parsed, seq) => {
      const view = $("#view");
      const canManageReports = AW.can("manage_reports");
      const data = await api("/api/reports?limit=50");
      if (!isCurrent(seq)) return;
      const reports = data.items || [];
      setHeader("Reports", "Generated daily snapshots with full asset, software, and vulnerability detail. Every report is archived here.", canManageReports ? `
        <button class="btn secondary" type="button" data-action="generate-report">${icon("reports", 16)} Generate report</button>
        <button class="btn primary" type="button" data-action="generate-send">${icon("send", 16)} Generate &amp; send</button>` : "");
      $("#page-actions").onclick = (event) => {
        const btn = event.target.closest("[data-action]");
        if (!btn) return;
        if (btn.dataset.action === "generate-report") AW.actions.generateReport(false, btn);
        if (btn.dataset.action === "generate-send") AW.actions.generateReport(true, btn);
      };

      const rows = reports.map((r) => {
        const sum = r.summary || {};
        const totals = sum.totals || {};
        const sev = sum.severity || {};
        const delivery = r.delivery || {};
        return `<tr class="row-click" data-row data-report-id="${r.id}" tabindex="0">
          <td><span class="cell-main">${esc(r.report_date)}</span><span class="cell-sub">${esc(r.title)}</span></td>
          <td><span class="chip neutral sm">${esc(titleCase(r.trigger || "manual"))}</span></td>
          <td>${deliveryChip(delivery.overall || "not_configured", true)}</td>
          <td class="right"><strong>${totals.findings_open ?? 0}</strong></td>
          <td><span class="counts-inline">${sev.critical ? `<span class="chip critical sm">${sev.critical} critical</span>` : ""}${sev.high ? `<span class="chip high sm">${sev.high} high</span>` : ""}${!sev.critical && !sev.high ? '<span class="muted small">None</span>' : ""}</span></td>
          <td><span class="cell-sub nowrap" title="${esc(fmtDate(r.created_at))}">${esc(fmtDate(r.created_at))}</span></td>
          <td class="shrink right"><span class="link">Open ${icon("chevronRight", 14)}</span></td>
        </tr>`;
      }).join("");

      view.innerHTML = `
        <div class="info-banner">${icon("info", 18)}<div><strong>Daily reporting.</strong> The scheduler generates a report at your configured time and sends it to every configured channel: email (HTML body with CSV + JSON attachments), Slack summary, and a generic webhook with the complete JSON payload. You can also generate and send reports on demand.</div></div>
        <div class="card">
          ${reports.length ? `<div class="table-wrap"><table class="table">
            <thead><tr><th>Report</th><th>Trigger</th><th>Delivery</th><th class="right">Open findings</th><th>Critical / high</th><th>Generated</th><th></th></tr></thead>
            <tbody>${rows}</tbody></table></div>`
            : emptyState({
              iconName: "reports", title: "No reports yet", text: "Generate your first report now, or wait for the scheduled daily report. Reports capture all assets, software, findings, and scan activity from the last 24 hours.",
              actions: canManageReports ? `<button class="btn primary" type="button" data-action="generate-empty">${icon("reports", 16)} Generate report</button>` : "",
            })}
        </div>`;

      view.onclick = (event) => {
        if (event.target.closest('[data-action="generate-empty"]')) { AW.actions.generateReport(false, event.target.closest("button")); return; }
        const row = event.target.closest("[data-report-id]");
        if (row) AW.navigate(`#/reports/${row.dataset.reportId}`);
      };
      view.onkeydown = (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        const row = event.target.closest("[data-report-id]");
        if (row) { event.preventDefault(); AW.navigate(`#/reports/${row.dataset.reportId}`); }
      };
    },
  };

  // ====================================================================== Report detail

  AW.pages.reportDetail = {
    title: "Report",
    render: async (parsed, seq) => {
      const view = $("#view");
      const r = await api(`/api/reports/${encodeURIComponent(parsed.id)}`);
      if (!isCurrent(seq)) return;
      const sum = r.summary || {};
      const totals = sum.totals || {};
      const sev = sum.severity || {};
      const changes = sum.changes || {};
      const delivery = r.delivery || {};
      const channels = delivery.channels || {};
      const topRisks = sum.top_risks || [];
      const scanHealth = sum.scan_health || {};

      const canManageReports = AW.can("manage_reports");
      setHeader(r.title, `Generated ${fmtDate(r.created_at)} · trigger: ${titleCase(r.trigger)} · period ${fmtDate(r.period_start)} – ${fmtDate(r.period_end)}`, canManageReports ? `
        <button class="btn secondary" type="button" data-action="generate-report">${icon("reports", 16)} New report</button>
        <button class="btn primary" type="button" data-action="send-report">${icon("send", 16)} Send now</button>` : "");
      $("#page-actions").onclick = (event) => {
        const btn = event.target.closest("[data-action]");
        if (!btn) return;
        if (btn.dataset.action === "generate-report") AW.actions.generateReport(false, btn);
        if (btn.dataset.action === "send-report") AW.actions.sendReport(r.id, btn);
      };

      const stat = (label, value, meta, iconName, tone = "") => `
        <div class="card stat">
          <div class="stat-top"><span class="stat-label">${esc(label)}</span><span class="stat-icon ${tone}">${icon(iconName, 18)}</span></div>
          <div class="stat-value">${esc(value)}</div>
          <div class="stat-meta">${meta}</div>
        </div>`;

      const channelRows = ["email", "slack", "webhook"].map((name) => {
        const ch = channels[name];
        if (!ch) return `<div class="delivery-row"><span class="delivery-name">${titleCase(name)}</span><span class="delivery-detail">Not configured — skipped.</span></div>`;
        const cls = ch.status === "sent" ? "green" : ch.status === "failed" ? "red" : "neutral";
        return `<div class="delivery-row"><span class="delivery-name">${titleCase(name)}</span><span class="delivery-detail"><span class="chip ${cls} sm">${esc(ch.status)}</span> ${esc(ch.detail || "")}<br><span class="small">${esc(fmtDate(ch.at))}</span></span></div>`;
      }).join("");

      const riskRows = topRisks.map((f) => `
        <tr class="row-click" data-vuln-id="${f.id}" tabindex="0">
          <td class="shrink">${severityChip(f.severity, true)}</td>
          <td><span class="cell-main mono">${esc(f.display_id)}</span><span class="cell-sub finding-title">${esc(f.title)}</span></td>
          <td><span class="cell-main" style="font-weight:560">${esc(f.asset_name || "Unknown")}</span><span class="cell-sub mono">${esc(f.asset_ip || "")}</span></td>
          <td class="shrink">${sourceChip(f.source)}</td>
          <td class="shrink right"><span class="risk-score ${esc(f.severity)}">${f.cvss_score != null ? Number(f.cvss_score).toFixed(1) : "—"}</span></td>
        </tr>`).join("");

      const lastScan = scanHealth.last_scan;
      const failures = scanHealth.failures_in_period || [];
      const scanBlock = lastScan
        ? `<ul class="hw-list" style="font-size:13px">
            <li><span class="hk">Last scan</span><span class="hv">${esc(lastScan.target_name || "Target")} · ${esc(lastScan.status)}</span></li>
            <li><span class="hk">Completed at</span><span class="hv">${esc(fmtDate(lastScan.finished_at))}</span></li>
            <li><span class="hk">Hosts / open ports</span><span class="hv">${lastScan.hosts_found ?? 0} / ${lastScan.open_ports ?? 0}</span></li>
            <li><span class="hk">Scans in period</span><span class="hv">${changes.scans_completed ?? 0} completed · ${changes.scans_failed ?? 0} failed</span></li>
          </ul>`
        : `<p class="muted small" style="margin:0">No scans were completed in this report period.</p>`;

      view.innerHTML = `
        <a class="breadcrumb" href="#/reports">${icon("arrowLeft", 14)} Back to reports</a>
        <div class="stat-grid">
          ${stat("Assets", totals.assets_total ?? 0, `<span><strong>${totals.assets_online ?? 0}</strong> online</span><span><strong>${totals.assets_offline ?? 0}</strong> offline</span>`, "assets")}
          ${stat("Open findings", totals.findings_open ?? 0, `<span><strong>${sev.critical ?? 0}</strong> critical</span><span><strong>${sev.high ?? 0}</strong> high</span><span><strong>${sev.medium ?? 0}</strong> medium</span>`, "bug", (sev.critical || 0) > 0 ? "red" : "teal")}
          ${stat("Software records", totals.software_total ?? 0, `<span>Active services &amp; agent packages</span>`, "software", "teal")}
          ${stat("Last 24 hours", `+${changes.new_findings ?? 0} / −${changes.resolved_findings ?? 0}`, `<span><strong>${changes.new_assets ?? 0}</strong> new asset${changes.new_assets === 1 ? "" : "s"}</span><span>findings new / resolved</span>`, "chart", "amber")}
        </div>
        <div class="two-col mb-18">
          <div class="stack">
            <div class="card">
              <div class="card-header bordered"><div><h2 class="card-title">${icon("alert", 17)} Top risks</h2><p class="card-sub">Highest severity and CVSS open findings at the time this report was generated.</p></div></div>
              ${topRisks.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Severity</th><th>Finding</th><th>Asset</th><th>Source</th><th class="right">CVSS</th></tr></thead><tbody>${riskRows}</tbody></table></div>`
                : emptyState({ iconName: "shield", title: "No open findings", text: "There were no open findings when this report was generated." })}
            </div>
            <div class="card">
              <div class="card-header bordered"><div><h2 class="card-title">${icon("download", 17)} Downloads &amp; exports</h2><p class="card-sub">Every export contains the full report snapshot, including all asset, software, and vulnerability records.</p></div></div>
              <div class="card-body">
                <div class="form-actions">
                  <a class="btn primary" href="/api/reports/${r.id}/download?format=zip" download>${icon("download", 16)} Complete report (ZIP)</a>
                  <a class="btn secondary" href="/api/reports/${r.id}/download?format=html" download>${icon("globe", 16)} HTML</a>
                  <a class="btn secondary" href="/api/reports/${r.id}/download?format=md" download>${icon("reports", 16)} Markdown</a>
                  <a class="btn secondary" href="/api/reports/${r.id}/download?format=json" download>JSON</a>
                  <a class="btn secondary" href="/api/reports/${r.id}/download?format=csv" download>CSV bundle</a>
                </div>
                <p class="hint mt-8">ZIP contains the Markdown report, HTML report, JSON snapshot, and CSV files for assets, software, vulnerabilities, and scans.</p>
              </div>
            </div>
          </div>
          <div class="stack">
            <div class="card">
              <div class="card-header bordered"><div><h2 class="card-title">${icon("send", 17)} Delivery</h2></div><span>${deliveryChip(delivery.overall || "not_configured")}</span></div>
              <div class="card-body tight">
                ${channelRows}
                <p class="hint mt-8">Last delivery attempt: ${esc(fmtDate(delivery.at))}. Configure or change channels in <a class="link" href="#/settings">Settings</a>.</p>
              </div>
            </div>
            <div class="card">
              <div class="card-header bordered"><div><h2 class="card-title">${icon("scan", 17)} Scan activity</h2></div></div>
              <div class="card-body tight">
                ${scanBlock}
                ${failures.length ? `<p class="warn-text mt-8"><strong>${failures.length} failed scan${failures.length === 1 ? "" : "s"}:</strong> ${failures.slice(0, 3).map((f) => `${esc(f.target_name || "Target")} (${esc(truncate(f.error, 80))})`).join("; ")}</p>` : ""}
              </div>
            </div>
          </div>
        </div>
        <div class="card">
          <div class="card-header bordered"><div><h2 class="card-title">${icon("reports", 17)} Report document</h2><p class="card-sub">Markdown version generated and delivered for ${esc(r.report_date)}.</p></div></div>
          <div class="card-body">
            <details class="disclosure" open><summary>Show Markdown report</summary><div class="disclosure-body"><pre class="report-md">${esc(r.body_md || "")}</pre></div></details>
          </div>
        </div>`;

      view.onclick = (event) => {
        const row = event.target.closest("[data-vuln-id]");
        if (row) AW.actions.openVulnerability(Number(row.dataset.vulnId), true);
      };
      view.onkeydown = (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        const row = event.target.closest("[data-vuln-id]");
        if (row) { event.preventDefault(); AW.actions.openVulnerability(Number(row.dataset.vulnId), true); }
      };
    },
  };

  // ====================================================================== Settings

  function secretField({ name, label, hint, configured, placeholder, type = "password" }) {
    return `<div class="field">
      <label for="set-${name}">${esc(label)} <span class="optional">(optional)</span></label>
      <input id="set-${name}" name="${name}" type="${type}" autocomplete="off" spellcheck="false" placeholder="${esc(configured ? "•••••••• configured — leave blank to keep" : placeholder || "")}">
      <div class="flex flex-wrap" style="justify-content:space-between;gap:6px 12px">
        <span class="hint">${esc(hint || "")}</span>
        ${configured ? `<label class="check-inline"><input type="checkbox" name="clear_${name}"> Clear saved value</label>` : ""}
      </div>
    </div>`;
  }

  AW.pages.settings = {
    title: "Settings",
    render: async (_parsed, seq) => {
      const view = $("#view");
      const data = await api("/api/settings");
      if (!isCurrent(seq)) return;
      const s = data.settings || {};
      setHeader("Settings", "Scheduling, vulnerability intelligence, report delivery, and endpoint agent tokens.");

      const tzList = ["UTC", "Europe/London", "Europe/Berlin", "Europe/Amsterdam", "Europe/Paris", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney"];
      const serverOrigin = window.location.origin;

      view.innerHTML = `
        <form id="settings-form" novalidate>
          <div class="settings-grid">
            <div class="card">
              <div class="card-header"><div class="form-section-title"><span class="section-icon">${icon("globe", 17)}</span> Organization &amp; schedule</div></div>
              <div class="card-body">
                <div class="form-grid">
                  <div class="field"><label for="set-organization_name">Organization name</label><input id="set-organization_name" name="organization_name" type="text" required maxlength="100" value="${esc(s.organization_name || "")}"></div>
                  <div class="field">
                    <label for="set-timezone">Timezone</label>
                    <input id="set-timezone" name="timezone" type="text" list="tz-list" required maxlength="64" value="${esc(s.timezone || "UTC")}" placeholder="IANA timezone, e.g. Europe/Berlin">
                    <datalist id="tz-list">${tzList.map((z) => `<option value="${z}"></option>`).join("")}</datalist>
                    <span class="hint">IANA timezone used for both schedules and report dates.</span>
                  </div>
                  <div class="field">
                    <label for="set-daily_scan_enabled">Daily network scan</label>
                    <label class="check" style="margin-top:5px"><input id="set-daily_scan_enabled" name="daily_scan_enabled" type="checkbox" ${s.daily_scan_enabled ? "checked" : ""}><span><strong>Run scans every day</strong><span class="hint">Enqueues every enabled, authorized target.</span></span></label>
                  </div>
                  <div class="field"><label for="set-scan_time">Scan time</label><input id="set-scan_time" name="scan_time" type="time" required value="${esc(s.scan_time || "02:00")}"><span class="hint">Local time in the selected timezone.</span></div>
                  <div class="field">
                    <label for="set-daily_report_enabled">Daily report</label>
                    <label class="check" style="margin-top:5px"><input id="set-daily_report_enabled" name="daily_report_enabled" type="checkbox" ${s.daily_report_enabled ? "checked" : ""}><span><strong>Generate and deliver a report daily</strong><span class="hint">Waits while scans are queued or running.</span></span></label>
                  </div>
                  <div class="field"><label for="set-report_time">Report time</label><input id="set-report_time" name="report_time" type="time" required value="${esc(s.report_time || "08:00")}"><span class="hint">Schedule it after the daily scan finishes.</span></div>
                  <div class="field">
                    <label for="set-scan_top_ports">Nmap top ports to scan</label>
                    <input id="set-scan_top_ports" name="scan_top_ports" type="number" min="10" max="1000" step="1" required value="${esc(s.scan_top_ports ?? 100)}">
                    <span class="hint">Between 10 and 1000. 100 covers common services quickly; 1000 is broader but slower.</span>
                  </div>
                  <div class="field">
                    <label for="set-scan_retention_days">Scan history retention (days)</label>
                    <input id="set-scan_retention_days" name="scan_retention_days" type="number" min="0" max="3650" step="1" required value="${esc(s.scan_retention_days ?? 180)}">
                    <span class="hint">Old completed/failed scans are removed by the daily maintenance job. 0 keeps them forever.</span>
                  </div>
                  <div class="field">
                    <label for="set-report_retention_days">Report retention (days)</label>
                    <input id="set-report_retention_days" name="report_retention_days" type="number" min="0" max="3650" step="1" required value="${esc(s.report_retention_days ?? 365)}">
                    <span class="hint">Archived reports older than this are removed. 0 keeps them forever.</span>
                  </div>
                  <div class="field">
                    <label for="set-resolved_finding_retention_days">Resolved finding retention (days)</label>
                    <input id="set-resolved_finding_retention_days" name="resolved_finding_retention_days" type="number" min="0" max="3650" step="1" required value="${esc(s.resolved_finding_retention_days ?? 90)}">
                    <span class="hint">Resolved findings older than this are purged (open/accepted/false positives are kept). 0 disables.</span>
                  </div>
                  <div class="field">
                    <label for="set-base_url">Public base URL <span class="optional">(optional)</span></label>
                    <input id="set-base_url" name="base_url" type="url" maxlength="500" placeholder="https://assets.example.com" value="${esc(s.base_url || "")}">
                    <span class="hint">Used for report links in Slack and webhooks. Leave blank to omit links.</span>
                  </div>
                </div>
              </div>
            </div>

            <div class="card">
              <div class="card-header"><div class="form-section-title"><span class="section-icon amber">${icon("shield", 17)}</span> Vulnerability intelligence</div></div>
              <div class="card-body">
                <label class="check"><input name="nvd_lookup_enabled" type="checkbox" ${s.nvd_lookup_enabled ? "checked" : ""}><span><strong>NVD CPE matching for network services and firmware</strong><span class="hint">Matches detected service versions and reported BIOS/BMC firmware (iDRAC, iLO, ILOM) against the NIST National Vulnerability Database, applying version range constraints locally. Slow without an API key (about one request every 6 seconds, budgeted per scan and agent submission).</span></span></label>
                ${secretField({ name: "nvd_api_key", label: "NVD API key", configured: s.nvd_api_key_configured, hint: "Optional. Raises the NVD rate limit. Request one from nvd.nist.gov.", placeholder: "NVD API key" })}
                <div class="field">
                  <label for="set-application_lookup_budget">NVD application lookups per scan</label>
                  <input id="set-application_lookup_budget" name="application_lookup_budget" type="number" min="1" max="500" step="1" required value="${esc(s.application_lookup_budget ?? 250)}">
                  <span class="hint">Maximum installed applications checked against NVD on each authenticated scan (default 250). Higher values give fuller Windows/Linux application CVE coverage but take longer without an API key (about 6 seconds per lookup; cached results are faster).</span>
                </div>
                <label class="check"><input name="osv_lookup_enabled" type="checkbox" ${s.osv_lookup_enabled ? "checked" : ""}><span><strong>OSV package advisory matching for agent inventory</strong><span class="hint">Checks installed Linux packages against the open-source OSV database when the endpoint agent reports inventory.</span></span></label>
                <div class="info-banner" style="margin:0">${icon("info", 17)}<div>Built-in exposure rules always run: EOL or unknown service banners, unencrypted Telnet/FTP/HTTP admin services, exposed databases and caches, and similar deterministic checks.</div></div>
              </div>
            </div>

            <div class="card">
              <div class="card-header"><div class="form-section-title"><span class="section-icon">${icon("mail", 17)}</span> Email delivery (SMTP)</div></div>
              <div class="card-body">
                <p class="hint" style="margin:0">Daily reports are sent as HTML email with a plain-text alternative and six attachments: the HTML summary, JSON snapshot, and CSV exports for assets, software, vulnerabilities, and recent scans.</p>
                <div class="form-grid">
                  <div class="field"><label for="set-smtp_host">SMTP host</label><input id="set-smtp_host" name="smtp_host" type="text" maxlength="255" placeholder="smtp.example.com" value="${esc(s.smtp_host || "")}"></div>
                  <div class="field"><label for="set-smtp_port">SMTP port</label><input id="set-smtp_port" name="smtp_port" type="number" min="1" max="65535" value="${esc(s.smtp_port ?? 587)}"></div>
                  <div class="field"><label for="set-smtp_username">Username <span class="optional">(optional)</span></label><input id="set-smtp_username" name="smtp_username" type="text" maxlength="255" autocomplete="off" value="${esc(s.smtp_username || "")}"></div>
                  ${secretField({ name: "smtp_password", label: "SMTP password", configured: s.smtp_password_configured, hint: "Stored on this server; never returned by the API.", placeholder: "SMTP password" })}
                  <div class="field"><label for="set-smtp_from">From address</label><input id="set-smtp_from" name="smtp_from" type="email" maxlength="255" placeholder="polarnet@example.com" value="${esc(s.smtp_from || "")}"></div>
                  <div class="field"><label for="set-smtp_to">Recipients</label><input id="set-smtp_to" name="smtp_to" type="text" maxlength="1000" placeholder="security@example.com, ops@example.com" value="${esc(s.smtp_to || "")}"><span class="hint">Comma-separated email addresses.</span></div>
                  <div class="field">
                    <label for="set-smtp_tls">Transport security</label>
                    <select id="set-smtp_tls" name="smtp_tls">
                      <option value="starttls" ${s.smtp_tls === "starttls" ? "selected" : ""}>STARTTLS (typically port 587)</option>
                      <option value="ssl" ${s.smtp_tls === "ssl" ? "selected" : ""}>Implicit TLS / SMTPS (typically port 465)</option>
                      <option value="none" ${s.smtp_tls === "none" ? "selected" : ""}>No encryption (not recommended)</option>
                    </select>
                  </div>
                  <div class="field" style="justify-content:flex-end"><button class="btn secondary" type="button" data-action="test-email">${icon("send", 15)} Send test email</button><span class="hint">Uses saved settings — save changes first.</span></div>
                </div>
              </div>
            </div>

            <div class="card">
              <div class="card-header"><div class="form-section-title"><span class="section-icon teal">${icon("webhook", 17)}</span> Slack &amp; generic webhook</div></div>
              <div class="card-body">
                ${secretField({ name: "slack_webhook_url", label: "Slack incoming webhook URL", configured: s.slack_webhook_url_configured, hint: "Receives a concise summary and top risks; link opens the full in-app report when a base URL is set.", placeholder: "https://hooks.slack.com/services/…", type: "url" })}
                <div class="form-actions"><button class="btn secondary" type="button" data-action="test-slack">Send Slack test</button></div>
                <hr class="divider" style="margin:2px 0">
                ${secretField({ name: "webhook_url", label: "Generic webhook URL", configured: s.webhook_url_configured, hint: "Receives a JSON POST with event \"daily_report\", the summary, report Markdown, and every asset, software, vulnerability, and scan record.", placeholder: "https://your-automation.example.com/hooks/polarnet", type: "url" })}
                <div class="form-actions"><button class="btn secondary" type="button" data-action="test-webhook">Send webhook test</button></div>
              </div>
            </div>

            <div class="card">
              <div class="card-body" style="flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap">
                <span class="hint">Schedule preview: ${esc(data.schedule?.timezone || s.timezone || "UTC")} time · next scan ${esc(data.schedule?.daily_scan_enabled ? fmtDate(data.schedule.next_scan) : "disabled")} · next report ${esc(data.schedule?.daily_report_enabled ? fmtDate(data.schedule.next_report) : "disabled")}</span>
                <button class="btn primary" type="submit" id="settings-save">${icon("check", 16)} Save settings</button>
              </div>
            </div>

            <div class="card">
              <div class="card-header"><div class="form-section-title"><span class="section-icon slate">${icon("key", 17)}</span> Sessions</div></div>
              <div class="card-body">
                <p class="hint" style="margin:0">The administrator can be signed in from multiple browsers. Signing out other sessions keeps this browser signed in and invalidates all others.</p>
                <div class="form-actions"><button class="btn secondary" type="button" data-action="revoke-others">Sign out other sessions</button></div>
              </div>
            </div>

            <div class="card">
              <div class="card-header bordered">
                <div><div class="form-section-title"><span class="section-icon violet">${icon("key", 17)}</span> Domain &amp; SSH credentials</div><p class="card-sub">Read-only domain (WinRM) or SSH credentials for authenticated inside-machine scans. Secrets are encrypted at rest on this server, never returned by the API, and used only for read-only inventory collection.</p></div>
              </div>
              <div class="card-body" style="gap:14px">
                <form id="credential-form" novalidate>
                  <div class="form-grid">
                    <div class="field"><label for="cred-name">Profile name</label><input id="cred-name" name="cred_name" type="text" maxlength="120" required placeholder="e.g. AD read-only scanner"></div>
                    <div class="field"><label for="cred-kind">Credential type</label><select id="cred-kind" name="cred_kind"><option value="domain">Windows user (WinRM — AD or local)</option><option value="ssh">SSH user (Linux)</option></select></div>
                    <div class="field"><label for="cred-method">Authentication method</label><select id="cred-method" name="cred_method"></select></div>
                    <div class="field" id="credential-domain-field"><label for="cred-domain">Domain <span class="optional">(optional)</span></label><input id="cred-domain" name="cred_domain" type="text" maxlength="255" placeholder="CORP, PC hostname, or . for local"><span class="hint">Used when the username has no DOMAIN\\ or @realm suffix. For a workgroup/local account use the PC hostname or <span class="mono">.</span>.</span></div>
                    <div class="field"><label for="cred-username">Username</label><input id="cred-username" name="cred_username" type="text" maxlength="255" required autocomplete="off" placeholder="CORP\\svc_polarnet, PCNAME\\localuser, or localuser"></div>
                    <div class="field"><label for="cred-secret">Password / SSH private key</label><input id="cred-secret" name="cred_secret" type="password" maxlength="8192" required autocomplete="new-password" placeholder="Windows account password"></div>
                    <div class="field span-2"><label for="cred-notes">Notes <span class="optional">(optional)</span></label><input id="cred-notes" name="cred_notes" type="text" maxlength="500" placeholder="Scope, ticket reference, or least-privilege details"></div>
                  </div>
                  <div class="form-actions"><button class="btn primary" type="button" id="credential-create">${icon("plus", 16)} Save encrypted credential</button></div>
                </form>
                <div id="credentials-body"><div class="hint">Loading credentials…</div></div>
                <div class="info-banner" style="margin:0">${icon("shield", 17)}<div><strong>Least privilege &amp; read-only:</strong> create a dedicated domain account with local read-only access (event log / WMI / CIM) and enable WinRM on managed hosts (HTTP 5985 or HTTPS 5986). PolarNet never writes to managed machines, never brute-forces credentials, and never executes user-supplied commands.</div></div>
              </div>
            </div>

            <div class="card">
              <div class="card-header bordered">
                <div><div class="form-section-title"><span class="section-icon slate">${icon("key", 17)}</span> Endpoint agent tokens</div><p class="card-sub">The optional agent reports hardware, OS, and installed packages from Linux hosts. Each host needs a token; tokens are shown once and stored hashed.</p></div>
              </div>
              <div class="card-body" style="gap:14px">
                <div id="agent-token-form" class="flex flex-wrap" style="align-items:flex-end;gap:10px">
                  <div class="field" style="flex:1 1 240px"><label for="agent-token-name">New token name</label><input id="agent-token-name" name="agent_token_name" type="text" maxlength="120" placeholder="e.g. web-server-01"></div>
                  <button class="btn primary" type="button" id="agent-token-create">${icon("plus", 16)} Create token</button>
                </div>
                <div id="agent-tokens-body"><div class="hint">Loading tokens…</div></div>
                <details class="disclosure">
                  <summary>Agent installation &amp; usage</summary>
                  <div class="disclosure-body">
                    <p class="hint" style="margin-top:0">Requires Python 3.9+ on the endpoint and no third-party packages. Run as root (or with access to package metadata) so hardware and package inventory can be read. The script is stdlib-only and sends data outbound only.</p>
                    <p style="margin:0 0 8px"><a class="btn secondary sm" href="/api/agent/script" download>${icon("download", 15)} Download agent script</a></p>
                    <pre class="code-block"># 1. On the PolarNet server, make the script available to the endpoint
#    (use the Download button above, or copy it from the server's agent/ directory)
scp polarnet_agent.py admin@web-01:/tmp/polarnet_agent.py

# 2. Configure it on the endpoint
sudo install -d -m 0755 /opt/polarnet
sudo install -m 0755 /tmp/polarnet_agent.py /opt/polarnet/polarnet_agent.py
sudo tee /etc/polarnet-agent.env &gt;/dev/null &lt;&lt;'EOF'
POLARNET_URL=${esc(serverOrigin)}
POLARNET_TOKEN=paste-token-here
# POLARNET_INTERVAL=3600
EOF
sudo chmod 600 /etc/polarnet-agent.env

# 3. One-off test run
sudo env $(grep -v '^#' /etc/polarnet-agent.env | xargs) python3 /opt/polarnet/polarnet_agent.py --once

# 4. Install as a systemd timer (every hour)
sudo install -m 0644 deploy/polarnet-agent.service /etc/systemd/system/
sudo install -m 0644 deploy/polarnet-agent.timer /etc/systemd/system/
sudo systemctl daemon-reload &amp;&amp; sudo systemctl enable --now polarnet-agent.timer</pre>
                    <p class="hint">The agent can also be run continuously with <span class="mono">--interval 3600</span>. See <span class="mono">agent/README.md</span> and the files in <span class="mono">deploy/</span> in the project repository.</p>
                  </div>
                </details>
              </div>
            </div>
          </div>
        </form>`;

      AW.actions.bindSettings(view);
      AW.actions.bindCredentialForm();
    },
  };
})();
