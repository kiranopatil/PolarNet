/* PolarNet dashboard — overview, assets list, asset detail views. */
(function () {
  "use strict";

  const AW = window.AW;
  const {
    $, $$, esc, icon, fmtDate, relativeTime, severityChip, statusChip, deviceLabel, titleCase, tagList, truncate,
    api, setHeader, isCurrent, fixCell, fixDetail,
  } = AW;

  // Bind click + keyboard activation on data-attribute rows/buttons inside a container.
  function bindActivation(root, selector, handler) {
    root.onclick = (event) => {
      const target = event.target.closest(selector);
      if (target && root.contains(target)) handler(target, event);
    };
    root.onkeydown = (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const target = event.target.closest(selector);
      if (!target || target.tagName === "BUTTON" || target.tagName === "A" || target.tagName === "INPUT") return;
      if (root.contains(target)) { event.preventDefault(); handler(target, event); }
    };
  }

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

  function trendChart(trend) {
    if (!trend || !trend.length) return "";
    const width = 720, height = 190, left = 34, right = 14, top = 16, bottom = 30;
    const innerW = width - left - right, innerH = height - top - bottom;
    const maxVal = Math.max(1, ...trend.map((p) => Math.max(Number(p.open) || 0, Number(p.critical) || 0, Number(p.high) || 0)));
    const niceMax = Math.max(4, Math.ceil(maxVal / 4) * 4);
    const stepX = trend.length > 1 ? innerW / (trend.length - 1) : 0;
    const xAt = (i) => left + (trend.length > 1 ? i * stepX : innerW / 2);
    const yAt = (v) => top + innerH - (Math.max(0, Number(v) || 0) / niceMax) * innerH;
    const line = (key) => trend.map((p, i) => `${xAt(i).toFixed(1)},${yAt(p[key]).toFixed(1)}`).join(" ");
    const gridLines = [0, 0.5, 1].map((f) => {
      const y = top + innerH - f * innerH;
      return `<line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" stroke="var(--border)" stroke-width="1"/>
        <text x="${left - 8}" y="${y + 4}" text-anchor="end" font-size="10.5" fill="var(--muted)">${Math.round(niceMax * f)}</text>`;
    }).join("");
    const labelEvery = trend.length > 8 ? Math.ceil(trend.length / 6) : 1;
    const labels = trend.map((p, i) => (i % labelEvery === 0 || i === trend.length - 1)
      ? `<text x="${xAt(i).toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="10.5" fill="var(--muted)">${esc(String(p.date || "").slice(5))}</text>` : "").join("");
    const dots = (key, color) => trend.map((p, i) => `<circle cx="${xAt(i).toFixed(1)}" cy="${yAt(p[key]).toFixed(1)}" r="${trend.length > 20 ? 2 : 3}" fill="var(--surface)" stroke="${color}" stroke-width="1.8"><title>${esc(p.date)}: ${esc(String(p[key] ?? 0))}</title></circle>`).join("");
    return `<div class="trend-wrap">
      <svg class="trend-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Open findings trend across reports">
        ${gridLines}${labels}${dots("critical", "#dc2626")}
        <polyline points="${line("open")}" fill="none" stroke="#2563eb" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
        <polyline points="${line("critical")}" fill="none" stroke="#dc2626" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
        ${dots("open", "#2563eb")}
      </svg>
      <div class="trend-legend">
        <span><span class="legend-dot blue"></span>Open findings</span>
        <span><span class="legend-dot"></span>Open critical</span>
      </div>
    </div>`;
  }

  function fixBars(fixes) {
    const periods = [
      { label: "Last 24 h", value: Number(fixes.last_day) || 0, color: "#38bdf8" },
      { label: "Last 7 days", value: Number(fixes.last_week) || 0, color: "#2dd4bf" },
      { label: "Last 30 days", value: Number(fixes.last_month) || 0, color: "#818cf8" },
    ];
    const width = 420, height = 190, left = 24, right = 24, top = 28, bottom = 40;
    const innerW = width - left - right;
    const innerH = height - top - bottom;
    const baseline = top + innerH;
    const maxVal = Math.max(1, ...periods.map((p) => p.value));
    const slot = innerW / periods.length;
    const barW = 58;
    const grid = [0, 0.5, 1].map((f) => {
      const y = baseline - f * innerH;
      return `<line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" class="fix-axis"${f === 0 ? "" : ' stroke-dasharray="3 5"'} opacity="${f === 0 ? 1 : 0.55}"/>`;
    }).join("");
    const bars = periods.map((p, i) => {
      const h = p.value > 0 ? Math.max(6, (p.value / maxVal) * innerH) : 0;
      const x = left + i * slot + (slot - barW) / 2;
      const y = baseline - h;
      const cx = x + barW / 2;
      return `<g>
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW}" height="${h.toFixed(1)}" rx="8" style="fill:${p.color}"/>
        <text x="${cx.toFixed(1)}" y="${(y - 9).toFixed(1)}" text-anchor="middle" class="fix-bar-value">${p.value}</text>
        <text x="${cx.toFixed(1)}" y="${height - 12}" text-anchor="middle" class="fix-bar-label">${esc(p.label)}</text>
      </g>`;
    }).join("");
    return `<svg class="fix-chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Resolved findings in the last 24 hours, 7 days, and 30 days">
      ${grid}${bars}
    </svg>`;
  }

  function fixDonut(fixes) {
    const sev = fixes.by_severity_month || {};
    const order = ["critical", "high", "medium", "low", "unknown"];
    const colors = { critical: "#ef4444", high: "#f97316", medium: "#eab308", low: "#3b82f6", unknown: "#94a3b8" };
    const total = Number(fixes.last_month) || 0;
    const radius = 48;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    const segments = total > 0 ? order.map((key) => {
      const count = Number(sev[key]) || 0;
      if (!count) return "";
      const dash = (count / total) * circumference;
      const el = `<circle cx="70" cy="70" r="${radius}" fill="none" stroke="${colors[key]}" stroke-width="15" stroke-dasharray="${dash.toFixed(2)} ${(circumference - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 70 70)"><title>${esc(titleCase(key))}: ${count}</title></circle>`;
      offset += dash;
      return el;
    }).join("") : `<circle cx="70" cy="70" r="${radius}" fill="none" stroke="var(--border)" stroke-width="15"/>`;
    const legend = order.map((key) => {
      const count = Number(sev[key]) || 0;
      return `<div class="fix-legend-row">
        <span class="fix-legend-dot" style="background:${colors[key]}"></span>
        <span>${esc(titleCase(key))}</span>
        <span class="fix-legend-count">${count}</span>
      </div>`;
    }).join("");
    return `<div class="fix-donut-wrap">
      <svg class="fix-donut-svg" viewBox="0 0 140 140" role="img" aria-label="Resolved findings in the last 30 days by severity">
        ${segments}
        <text x="70" y="68" text-anchor="middle" class="fix-donut-total">${total}</text>
        <text x="70" y="85" text-anchor="middle" class="fix-donut-sub">fixed</text>
      </svg>
      <div class="fix-legend">${legend}</div>
    </div>`;
  }

  function fixesCard(fixes) {
    const data = fixes || {};
    return `<div class="card fixes-card">
      <div class="card-header bordered">
        <div><h2 class="card-title">${icon("check", 17)} Fixes over time</h2><p class="card-sub">Resolved findings completed in the last 24 hours, 7 days, and 30 days.</p></div>
        <a class="card-link" href="#/vulnerabilities?status=resolved">Resolved findings ${icon("arrowRight", 14)}</a>
      </div>
      <div class="card-body">
        <div class="fix-chart-grid">
          <div class="fix-bars-panel">${fixBars(data)}</div>
          <div class="fix-donut-panel">
            <div class="fix-chart-heading">Last 30 days by severity</div>
            ${fixDonut(data)}
          </div>
        </div>
      </div>
      <div class="card-footer">
        <span class="muted">Counts use when a finding was marked resolved. A fixed finding reopens if a later scan detects it again.</span>
        <span class="muted"><strong>${Number(data.total_resolved) || 0}</strong> resolved all-time</span>
      </div>
    </div>`;
  }

  function findingsCell(counts) {
    const order = ["critical", "high", "medium", "low"];
    const chips = order.filter((s) => counts && counts[s] > 0).map((s) => `<span class="chip ${s} sm">${counts[s]} ${s.charAt(0).toUpperCase()}</span>`);
    return chips.length ? `<span class="counts-inline">${chips.join("")}</span>` : '<span class="muted small">None</span>';
  }

  function scanSummary(scan) {
    if (!scan) return '<span class="muted small">Never scanned</span>';
    const stats = scan.stats || {};
    if (scan.status === "completed") {
      return `<span class="cell-main" style="font-weight:550">${scan.hosts_found ?? 0} host${scan.hosts_found === 1 ? "" : "s"}, ${scan.open_ports ?? 0} open port${scan.open_ports === 1 ? "" : "s"}</span>
        <span class="cell-sub">${stats.new_findings ?? 0} new finding${stats.new_findings === 1 ? "" : "s"} · ${fmtDate(scan.finished_at)}</span>`;
    }
    if (scan.status === "failed") return `<span class="cell-sub error-text">${esc(truncate(scan.error || "Scan failed", 90))}</span>`;
    return `<span class="cell-sub">${esc(scanStatusChip(scan.status))}</span>`;
  }

  // ====================================================================== Overview

  AW.pages.overview = {
    title: "Overview",
    render: async (_parsed, seq) => {
      const view = $("#view");
      const data = await api("/api/dashboard");
      AW.setShell(data);
      if (!isCurrent(seq)) return;
      const t = data.totals || {};
      const sev = data.severity || {};
      const schedule = data.schedule || {};
      const background = data.background || {};
      const channels = data.channels || {};
      const actions = $("#page-actions");
      const overviewActions = [
        AW.can("manage_reports") ? `<button class="btn secondary" type="button" data-action="generate-report">${icon("reports", 16)} Generate report</button>` : "",
        AW.can("manage_targets") ? `<button class="btn primary" type="button" data-action="scan-all" ${t.targets_enabled ? "" : "disabled"}>${icon("scan", 16)} Scan all targets</button>` : "",
      ].filter(Boolean).join("");
      setHeader("Overview", "Live posture across your authorized network and assets.", overviewActions);
      actions.onclick = (event) => {
        const button = event.target.closest("[data-action]");
        if (!button) return;
        if (button.dataset.action === "scan-all") AW.actions.scanAll(button);
        if (button.dataset.action === "generate-report") AW.actions.generateReport(false, button);
      };

      const fixes = data.fixes || {};
      const onboardActions = [
        AW.can("manage_targets") ? `<a class="btn primary" href="#/targets">${icon("plus", 16)} Add scan target</a>` : "",
        AW.can("manage_assets") ? `<button class="btn secondary" type="button" data-action="add-asset">${icon("assets", 16)} Add asset manually</button>` : "",
      ].filter(Boolean).join("");
      const onboarding = (t.targets === 0 && t.assets === 0) ? `
        <section class="onboard">
          <div>
            <h2>Welcome to PolarNet</h2>
            <p>Discover what is on your network, keep hardware and software inventory current, track vulnerabilities, and receive a complete daily report. Start by adding a network range you own or are explicitly authorized to scan.</p>
            <ul class="onboard-steps">
              <li><span class="step-num">1</span> Add an authorized target</li>
              <li><span class="step-num">2</span> Run your first Nmap scan</li>
              <li><span class="step-num">3</span> Review findings &amp; reports</li>
              <li><span class="step-num">4</span> Configure daily delivery</li>
            </ul>
          </div>
          ${onboardActions ? `<div class="onboard-actions">${onboardActions}</div>` : ""}
        </section>` : "";
      const statAssets = `
        <div class="card stat">
          <div class="stat-top"><span class="stat-label">Assets</span><span class="stat-icon">${icon("assets", 18)}</span></div>
          <div class="stat-value">${t.assets ?? 0}</div>
          <div class="stat-meta"><span><strong>${t.assets_online ?? 0}</strong> online</span><span><strong>${t.assets_offline ?? 0}</strong> offline</span><span>${t.targets_enabled ?? 0} scan target${t.targets_enabled === 1 ? "" : "s"}</span></div>
        </div>`;
      const statFindings = `
        <div class="card stat">
          <div class="stat-top"><span class="stat-label">Open findings</span><span class="stat-icon ${(sev.critical || 0) > 0 ? "red" : "teal"}">${icon("bug", 18)}</span></div>
          <div class="stat-value">${t.open_findings ?? 0}</div>
          <div class="stat-meta"><span><strong>${sev.critical ?? 0}</strong> critical</span><span><strong>${sev.high ?? 0}</strong> high</span><span><strong>${sev.medium ?? 0}</strong> medium</span></div>
        </div>`;
      const statSoftware = `
        <div class="card stat">
          <div class="stat-top"><span class="stat-label">Active software</span><span class="stat-icon teal">${icon("software", 18)}</span></div>
          <div class="stat-value">${t.software ?? 0}</div>
          <div class="stat-meta"><span>network services &amp; agent packages</span></div>
        </div>`;
      const nextReport = schedule.daily_report_enabled ? fmtDate(schedule.next_report) : "Daily report off";
      const statSchedule = `
        <div class="card stat">
          <div class="stat-top"><span class="stat-label">Next report</span><span class="stat-icon amber">${icon("clock", 18)}</span></div>
          <div class="stat-value text">${esc(nextReport)}</div>
          <div class="stat-meta">${schedule.daily_report_enabled
            ? `<span>Daily at <strong>${esc(schedule.report_time || "08:00")}</strong> · ${esc(schedule.timezone || "UTC")}</span>`
            : `<span>Enable it in <a class="link" href="#/settings">Settings</a></span>`}</div>
        </div>`;

      const recent = data.recent_findings || [];
      const recentRows = recent.map((f) => `
        <tr class="row-click" data-vuln-id="${f.id}" tabindex="0">
          <td class="shrink">${severityChip(f.severity, true)}</td>
          <td>
            <span class="cell-main mono">${esc(f.display_id)}</span>
            <span class="cell-sub finding-title" title="${esc(f.title)}">${esc(f.title)}</span>
          </td>
          <td>
            <span class="cell-main">${esc(f.asset_name || "Unknown")}</span>
            <span class="cell-sub mono">${esc(f.asset_ip || "")}</span>
          </td>
          <td class="fix-td">${fixCell(f)}</td>
          <td class="shrink right"><span class="risk-score ${esc(f.severity)}">${f.cvss_score != null ? Number(f.cvss_score).toFixed(1) : "—"}</span></td>
        </tr>`).join("");

      const recentFindings = `
        <div class="card">
          <div class="card-header bordered">
            <div><h2 class="card-title">${icon("bug", 17)} Highest-priority open findings</h2><p class="card-sub">Ranked by severity and CVSS score across all assets.</p></div>
            <a class="card-link" href="#/vulnerabilities">View all ${icon("arrowRight", 14)}</a>
          </div>
          ${recent.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Severity</th><th>Finding</th><th>Asset</th><th>How to fix</th><th class="right">CVSS</th></tr></thead><tbody>${recentRows}</tbody></table></div>`
            : emptyState({ iconName: "shield", title: "No open findings", text: "No vulnerabilities are currently open. Run a scan or connect the endpoint agent to enrich inventory." })}
        </div>`;

      const topAssets = (data.top_assets || []).filter((a) => a.risk_score > 0 || (data.top_assets || []).length <= 6).slice(0, 6);
      const topAssetRows = topAssets.map((a) => `
        <tr class="row-click" data-asset-id="${a.id}" tabindex="0">
          <td><span class="cell-main">${esc(a.name)}</span><span class="cell-sub mono">${esc(a.ip || "No IP")}</span></td>
          <td><span class="cell-sub">${esc(deviceLabel(a.device_type))}</span></td>
          <td>${findingsCell(a.open_findings)}</td>
          <td class="right"><span class="risk-score ${esc(a.risk_score >= 20 ? "critical" : a.risk_score >= 8 ? "high" : a.risk_score >= 2 ? "medium" : "low")}">${Number(a.risk_score || 0).toFixed(1)}</span></td>
        </tr>`).join("");
      const topAssetsCard = `
        <div class="card">
          <div class="card-header bordered">
            <div><h2 class="card-title">${icon("chart", 17)} Assets by risk</h2><p class="card-sub">Weighted by open severity and asset criticality.</p></div>
            <a class="card-link" href="#/assets">All assets ${icon("arrowRight", 14)}</a>
          </div>
          ${topAssets.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Asset</th><th>Type</th><th>Open findings</th><th class="right">Risk</th></tr></thead><tbody>${topAssetRows}</tbody></table></div>`
            : emptyState({ iconName: "assets", title: "No assets yet", text: "Add an authorized target and run a scan, or add an asset manually." })}
        </div>`;

      const sevRows = ["critical", "high", "medium", "low", "unknown"].map((s) => {
        const count = Number(sev[s] || 0);
        const pct = Math.round((count / Math.max(1, t.open_findings || 0)) * 100);
        return `<div class="sev-row ${s}">
          <span class="sev-name"><span class="sev-dot"></span>${titleCase(s)}</span>
          <div class="sev-bar"><div class="sev-fill" style="width:${pct}%"></div></div>
          <span class="sev-count">${count}</span>
        </div>`;
      }).join("");
      const severityCard = `
        <div class="card">
          <div class="card-header"><div><h2 class="card-title">${icon("alert", 17)} Open findings by severity</h2></div></div>
          <div class="card-body">
            <div class="sev-total"><span>Total open</span><strong>${t.open_findings ?? 0}</strong></div>
            <div class="sev-list">${sevRows}</div>
          </div>
          <div class="card-footer">
            <span class="muted">Accepted, false-positive, and resolved findings are excluded.</span>
            <a class="card-link" href="#/vulnerabilities?status=all">All findings ${icon("arrowRight", 14)}</a>
          </div>
        </div>`;

      const bgWarning = !background.worker_alive
        ? `<div class="info-banner warn" style="margin:14px 0 0">${icon("alert", 17)}<div><strong>Background scan worker is not running.</strong> Scans you start will stay queued while the server runs with the worker disabled.</div></div>` : "";
      const automationCard = `
        <div class="card">
          <div class="card-header"><div><h2 class="card-title">${icon("clock", 17)} Automation &amp; delivery</h2></div><a class="card-link" href="#/settings">Configure ${icon("arrowRight", 14)}</a></div>
          <div class="card-body tight">
            <div class="schedule-row">
              <span class="schedule-icon ${schedule.daily_scan_enabled ? "active" : ""}">${icon("scan", 17)}</span>
              <div class="schedule-main">
                <div class="schedule-title">Daily network scan <span class="chip ${schedule.daily_scan_enabled ? "green" : "neutral"} sm">${schedule.daily_scan_enabled ? "On" : "Off"}</span></div>
                <div class="schedule-note">${schedule.daily_scan_enabled ? `At ${esc(schedule.scan_time)} ${esc(schedule.timezone)} · next ${esc(fmtDate(schedule.next_scan))}` : "Scheduled scans are disabled."}${schedule.last_daily_scan_date ? ` · last ran ${esc(schedule.last_daily_scan_date)}` : ""}</div>
              </div>
            </div>
            <div class="schedule-row">
              <span class="schedule-icon ${schedule.daily_report_enabled ? "active" : ""}">${icon("reports", 17)}</span>
              <div class="schedule-main">
                <div class="schedule-title">Daily report <span class="chip ${schedule.daily_report_enabled ? "green" : "neutral"} sm">${schedule.daily_report_enabled ? "On" : "Off"}</span></div>
                <div class="schedule-note">${schedule.daily_report_enabled ? `At ${esc(schedule.report_time)} ${esc(schedule.timezone)} · next ${esc(fmtDate(schedule.next_report))}` : "Scheduled reports are disabled."}${schedule.last_daily_report_date ? ` · last ran ${esc(schedule.last_daily_report_date)}` : ""}</div>
              </div>
            </div>
            <div class="schedule-row">
              <span class="schedule-icon">${icon("radar", 17)}</span>
              <div class="schedule-main">
                <div class="schedule-title">Scan worker</div>
                <div class="schedule-note">${background.worker_alive ? "Active and processing the scan queue." : "Not running — enable the worker or process scans manually."} ${data.queue && data.queue.queued ? `${data.queue.queued} queued` : ""}${data.queue && data.queue.running ? `, ${data.queue.running} running` : ""}</div>
              </div>
            </div>
            <div class="channel-row">
              <span class="chip ${channels.email ? "green" : "outline"} sm">${icon("mail", 13)} Email ${channels.email ? "ready" : "not set"}</span>
              <span class="chip ${channels.slack ? "green" : "outline"} sm">Slack ${channels.slack ? "ready" : "not set"}</span>
              <span class="chip ${channels.webhook ? "green" : "outline"} sm">${icon("webhook", 13)} Webhook ${channels.webhook ? "ready" : "not set"}</span>
            </div>
            ${bgWarning}
          </div>
        </div>`;

      const lastScan = data.recent_scans && data.recent_scans[0];
      const trend = data.trend || [];
      const trendCard = trend.length >= 1 ? `
        <div class="card">
          <div class="card-header bordered">
            <div><h2 class="card-title">${icon("chart", 17)} Finding trend</h2><p class="card-sub">Open and critical findings recorded in your most recent reports.</p></div>
            <a class="card-link" href="#/reports">Reports ${icon("arrowRight", 14)}</a>
          </div>
          <div class="card-body">${trendChart(trend)}</div>
        </div>` : "";

      view.innerHTML = `
        ${onboarding}
        <div class="stat-grid">${statAssets}${statFindings}${statSoftware}${statSchedule}</div>
        ${fixesCard(fixes)}
        <div class="dash-grid">
          <div class="stack">${recentFindings}${topAssetsCard}</div>
          <div class="stack">${severityCard}${automationCard}</div>
        </div>
        ${trendCard ? `<div class="mt-16">${trendCard}</div>` : ""}`;

      if ($(".onboard")) {
        $(".onboard").onclick = (event) => {
          if (event.target.closest('[data-action="add-asset"]')) AW.actions.openAssetForm(null);
        };
      }
      bindActivation(view, "[data-vuln-id]", (el) => AW.actions.openVulnerability(Number(el.dataset.vulnId)));
      view.onclick = (event) => {
        if (event.target.closest("[data-copy-target]")) return;
        if (event.target.closest('[data-action="add-asset"]')) { AW.actions.openAssetForm(null); return; }
        const vuln = event.target.closest("[data-vuln-id]");
        if (vuln) { AW.actions.openVulnerability(Number(vuln.dataset.vulnId)); return; }
        const asset = event.target.closest("[data-asset-id]");
        if (asset) AW.navigate(`#/assets/${asset.dataset.assetId}`);
      };
      view.onkeydown = (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        if (["BUTTON", "A", "INPUT", "SELECT"].includes(event.target.tagName)) return;
        const row = event.target.closest("[data-vuln-id], [data-asset-id]");
        if (!row) return;
        event.preventDefault();
        if (row.dataset.vulnId) AW.actions.openVulnerability(Number(row.dataset.vulnId));
        else AW.navigate(`#/assets/${row.dataset.assetId}`);
      };
    },
  };

  AW.views.overviewRefresh = function overviewRefresh(data) {
    // The overview view re-renders only on navigation; refresh the shell badge/status here.
    if (AW.state.dashboard) AW.setShell(data);
  };

  // ====================================================================== Assets list

  const assetFilter = { search: "", status: "", device_type: "", criticality: "", sort: "risk", page: 1, page_size: 25 };

  AW.pages.assets = {
    title: "Assets",
    render: async (_parsed, seq) => {
      const view = $("#view");
      const canManageAssets = AW.can("manage_assets");
      setHeader("Assets", "Hardware and software inventory discovered by scans and the endpoint agent.", `
        <a class="btn secondary" href="/api/exports/assets.csv" download>${icon("download", 16)} Export CSV</a>
        ${canManageAssets ? `<button class="btn primary" type="button" data-action="add-asset">${icon("plus", 16)} Add asset</button>` : ""}`);
      $("#page-actions").onclick = (event) => {
        if (event.target.closest('[data-action="add-asset"]')) AW.actions.openAssetForm(null);
      };

      const params = new URLSearchParams();
      Object.entries(assetFilter).forEach(([k, v]) => { if (v !== "" && v != null) params.set(k, v); });
      const data = await api(`/api/assets?${params.toString()}`);
      if (!isCurrent(seq)) return;

      const rows = data.items.map((a) => `
        <tr class="row-click" data-asset-id="${a.id}" tabindex="0">
          <td>
            <span class="cell-main">${esc(a.name)}</span>
            <span class="cell-sub">${esc(a.hostname || "")}${a.owner ? `${a.hostname ? " · " : ""}${esc(a.owner)}` : ""}</span>
          </td>
          <td><span class="mono">${esc(a.ip || "—")}</span><span class="cell-sub mono">${esc(a.mac || "")}</span></td>
          <td><span class="cell-main" style="font-weight:530">${esc(hardwareModel(a.hardware) || "—")}</span><span class="cell-sub">${esc(a.vendor || "")}</span></td>
          <td><span class="cell-main" style="font-weight:530">${esc(a.os_name || "—")}</span><span class="cell-sub">${esc(a.os_version || "")}</span></td>
          <td><span class="chip neutral sm">${esc(deviceLabel(a.device_type))}</span></td>
          <td><span class="chip ${a.criticality === "critical" ? "red" : a.criticality === "high" ? "amber" : a.criticality === "low" ? "neutral" : "blue"} sm">${esc(titleCase(a.criticality || "medium"))}</span></td>
          <td>${findingsCell(a.open_findings)}</td>
          <td class="right"><span class="risk-score ${esc(a.risk_score >= 20 ? "critical" : a.risk_score >= 8 ? "high" : a.risk_score >= 2 ? "medium" : "low")}">${Number(a.risk_score || 0).toFixed(1)}</span></td>
          <td class="shrink"><span class="status-line"><span class="status-dot ${a.status === "online" ? "ok" : "warn"}"></span>${a.status === "online" ? "Online" : "Offline"}</span></td>
          <td class="shrink"><span class="cell-sub nowrap" title="${esc(fmtDate(a.last_seen_at))}">${esc(relativeTime(a.last_seen_at))}</span></td>
        </tr>`).join("");

      view.innerHTML = `
        <div class="card">
          <div class="filter-bar">
            <div class="search-input">${icon("scan", 16)}<input type="search" id="asset-search" placeholder="Search name, IP, OS, owner, location…" value="${esc(assetFilter.search)}" aria-label="Search assets"></div>
            <select id="asset-status" class="filter-select" aria-label="Filter by status">
              <option value="">Any status</option><option value="online" ${assetFilter.status === "online" ? "selected" : ""}>Online</option><option value="offline" ${assetFilter.status === "offline" ? "selected" : ""}>Offline</option>
            </select>
            <select id="asset-type" class="filter-select" aria-label="Filter by device type">
              ${[["", "Any type"], ["server", "Server"], ["workstation", "Workstation"], ["network", "Network device"], ["printer", "Printer"], ["mobile", "Mobile / tablet"], ["iot", "IoT / embedded"], ["unknown", "Unknown"]].map(([v, l]) => `<option value="${v}" ${assetFilter.device_type === v ? "selected" : ""}>${l}</option>`).join("")}
            </select>
            <select id="asset-crit" class="filter-select" aria-label="Filter by criticality">
              ${[["", "Any criticality"], ["critical", "Critical"], ["high", "High"], ["medium", "Medium"], ["low", "Low"]].map(([v, l]) => `<option value="${v}" ${assetFilter.criticality === v ? "selected" : ""}>${l}</option>`).join("")}
            </select>
            <select id="asset-sort" class="filter-select" aria-label="Sort assets">
              <option value="risk" ${assetFilter.sort === "risk" ? "selected" : ""}>Sort: risk score</option>
              <option value="name" ${assetFilter.sort === "name" ? "selected" : ""}>Sort: name</option>
              <option value="last_seen" ${assetFilter.sort === "last_seen" ? "selected" : ""}>Sort: last seen</option>
            </select>
          </div>
          ${data.total === 0 ? emptyState({
            iconName: "assets",
            title: Object.values(assetFilter).some((v) => v && v !== "risk" && v !== 1 && v !== 25) ? "No matching assets" : "No assets yet",
            text: Object.values(assetFilter).some((v) => v && v !== "risk" && v !== 1 && v !== 25) ? "Try clearing or changing the filters." : "Run a scan against an authorized target or add an asset manually.",
            actions: `<a class="btn primary" href="#/targets">${icon("radar", 16)} Go to targets</a>${canManageAssets ? `<button class="btn secondary" type="button" data-action="add-asset-empty">${icon("plus", 16)} Add asset</button>` : ""}`,
          }) : `<div class="table-wrap"><table class="table">
            <thead><tr><th>Asset</th><th>Address</th><th>Hardware model</th><th>Operating system</th><th>Type</th><th>Criticality</th><th>Open findings</th><th class="right">Risk</th><th>Status</th><th>Last seen</th></tr></thead>
            <tbody>${rows}</tbody></table></div>${pagination({ ...assetFilter, total: data.total, kind: "assets" })}`}
        </div>`;

      const reload = () => AW.pages.assets.render({}, ++AW.state.routeSeq);
      const search = $("#asset-search");
      let debounce = null;
      if (search) search.addEventListener("input", () => {
        clearTimeout(debounce);
        debounce = setTimeout(() => { assetFilter.search = search.value.trim(); assetFilter.page = 1; reload(); setTimeout(() => { const s = $("#asset-search"); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 30); }, 280);
      });
      [["asset-status", "status"], ["asset-type", "device_type"], ["asset-crit", "criticality"], ["asset-sort", "sort"]].forEach(([id, key]) => {
        const el = $(`#${id}`);
        if (el) el.addEventListener("change", () => { assetFilter[key] = el.value; assetFilter.page = 1; reload(); });
      });

      view.onclick = (event) => {
        const row = event.target.closest("[data-asset-id]");
        if (row) { AW.navigate(`#/assets/${row.dataset.assetId}`); return; }
        const pageBtn = event.target.closest("[data-page]");
        if (pageBtn && !pageBtn.disabled) { assetFilter.page = Number(pageBtn.dataset.page); reload(); return; }
        if (event.target.closest('[data-action="add-asset-empty"]')) AW.actions.openAssetForm(null);
      };
      view.onkeydown = (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        const row = event.target.closest("[data-asset-id]");
        if (row) { event.preventDefault(); AW.navigate(`#/assets/${row.dataset.assetId}`); }
      };
    },
  };

  // ====================================================================== Mobile & tablets

  const mobileFilter = { search: "", status: "", sort: "last_seen", page: 1, page_size: 25 };

  AW.pages.mobile = {
    title: "Mobile & tablets",
    render: async (_parsed, seq) => {
      const view = $("#view");
      const canManageAssets = AW.can("manage_assets");
      setHeader("Mobile & tablets", "Phones and tablets discovered on your network, or classified manually.", `
        <a class="btn secondary" href="/api/exports/assets.csv" download>${icon("download", 16)} Export CSV</a>
        ${canManageAssets ? `<button class="btn primary" type="button" data-action="add-mobile">${icon("plus", 16)} Add mobile / tablet</button>` : ""}`);
      $("#page-actions").onclick = (event) => {
        if (event.target.closest('[data-action="add-mobile"]')) AW.actions.openAssetForm({ device_type: "mobile" });
      };

      const params = new URLSearchParams({ device_type: "mobile" });
      Object.entries(mobileFilter).forEach(([k, v]) => { if (v !== "" && v != null) params.set(k, v); });
      const [data, unknownData] = await Promise.all([
        api(`/api/assets?${params.toString()}`),
        api("/api/assets?device_type=unknown&sort=last_seen&page_size=50").catch(() => ({ items: [] })),
      ]);
      if (!isCurrent(seq)) return;

      const rows = data.items.map((a) => `
        <tr class="row-click" data-asset-id="${a.id}" tabindex="0">
          <td>
            <span class="cell-main">${esc(a.name)}</span>
            <span class="cell-sub">${esc(a.hostname || "")}${a.owner ? `${a.hostname ? " · " : ""}${esc(a.owner)}` : ""}</span>
          </td>
          <td><span class="mono">${esc(a.ip || "—")}</span><span class="cell-sub mono">${esc(a.mac || "")}</span></td>
          <td><span class="cell-main" style="font-weight:530">${esc(hardwareModel(a.hardware) || "—")}</span><span class="cell-sub">${esc(a.vendor || "")}</span></td>
          <td><span class="cell-main" style="font-weight:530">${esc(a.os_name || "—")}</span><span class="cell-sub">${esc(a.os_version || "")}</span></td>
          <td><span class="chip neutral sm">${esc(deviceLabel(a.device_type))}</span></td>
          <td>${findingsCell(a.open_findings)}</td>
          <td class="right"><span class="risk-score ${esc(a.risk_score >= 20 ? "critical" : a.risk_score >= 8 ? "high" : a.risk_score >= 2 ? "medium" : "low")}">${Number(a.risk_score || 0).toFixed(1)}</span></td>
          <td class="shrink"><span class="status-line"><span class="status-dot ${a.status === "online" ? "ok" : "warn"}"></span>${a.status === "online" ? "Online" : "Offline"}</span></td>
          <td class="shrink"><span class="cell-sub nowrap" title="${esc(fmtDate(a.last_seen_at))}">${esc(relativeTime(a.last_seen_at))}</span></td>
        </tr>`).join("");

      const unknownItems = (unknownData.items || []).slice(0, 12);
      const unknownRows = unknownItems.map((a) => `
        <tr>
          <td><span class="cell-main">${esc(a.name)}</span><span class="cell-sub mono">${esc(a.ip || "")}</span></td>
          <td><span class="cell-sub mono">${esc(a.mac || "—")}</span></td>
          <td><span class="cell-sub">${esc(a.vendor || "—")}</span></td>
          <td><span class="cell-sub">${esc(a.os_name || "—")}</span></td>
          <td class="shrink"><span class="cell-sub nowrap">${esc(relativeTime(a.last_seen_at))}</span></td>
          <td class="shrink right">${canManageAssets ? `<button class="btn secondary sm" type="button" data-promote="${a.id}">${icon("mobile", 14)} Mark as mobile</button>` : '<span class="muted small">—</span>'}</td>
        </tr>`).join("");

      view.innerHTML = `
        <div class="card">
          <div class="filter-bar">
            <div class="search-input">${icon("scan", 16)}<input type="search" id="mobile-search" placeholder="Search mobile devices…" value="${esc(mobileFilter.search)}" aria-label="Search mobile devices"></div>
            <select id="mobile-status" class="filter-select" aria-label="Filter by status">
              <option value="">Any status</option><option value="online" ${mobileFilter.status === "online" ? "selected" : ""}>Online</option><option value="offline" ${mobileFilter.status === "offline" ? "selected" : ""}>Offline</option>
            </select>
            <select id="mobile-sort" class="filter-select" aria-label="Sort mobile devices">
              <option value="last_seen" ${mobileFilter.sort === "last_seen" ? "selected" : ""}>Sort: last seen</option>
              <option value="risk" ${mobileFilter.sort === "risk" ? "selected" : ""}>Sort: risk score</option>
              <option value="name" ${mobileFilter.sort === "name" ? "selected" : ""}>Sort: name</option>
            </select>
          </div>
          ${data.total === 0 ? emptyState({
            iconName: "mobile",
            title: "No mobile or tablet devices yet",
            text: "Phones and tablets are detected from hostname, vendor, model, and banner clues. Devices with randomized MACs or strict firewalls may appear as Unknown — use Mark as mobile below, or edit any asset to change its device type.",
            actions: `${canManageAssets ? `<button class="btn primary" type="button" data-action="add-mobile-empty">${icon("plus", 16)} Add mobile / tablet</button>` : ""}<a class="btn secondary" href="#/targets">${icon("radar", 16)} Go to targets</a>`,
          }) : `<div class="table-wrap"><table class="table">
            <thead><tr><th>Device</th><th>Address</th><th>Hardware model</th><th>Operating system</th><th>Type</th><th>Open findings</th><th class="right">Risk</th><th>Status</th><th>Last seen</th></tr></thead>
            <tbody>${rows}</tbody></table></div>${pagination({ ...mobileFilter, total: data.total, kind: "mobile" })}`}
        </div>
        ${unknownItems.length ? `<div class="card" style="margin-top:18px">
          <div class="card-header"><h3 class="card-title">${icon("mobile", 17)} Unclassified devices</h3></div>
          <div class="card-body" style="padding-bottom:6px"><p class="muted small" style="margin:0 0 10px">These devices have no confirmed type. If one is a phone or tablet, mark it to move it into the Mobile &amp; tablets tab.</p></div>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Device</th><th>MAC</th><th>Vendor</th><th>OS</th><th>Last seen</th><th></th></tr></thead>
            <tbody>${unknownRows}</tbody></table></div>
        </div>` : ""}`;

      const reload = () => AW.pages.mobile.render({}, ++AW.state.routeSeq);
      const search = $("#mobile-search");
      let debounce = null;
      if (search) search.addEventListener("input", () => {
        clearTimeout(debounce);
        debounce = setTimeout(() => { mobileFilter.search = search.value.trim(); mobileFilter.page = 1; reload(); setTimeout(() => { const s = $("#mobile-search"); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 30); }, 280);
      });
      [["mobile-status", "status"], ["mobile-sort", "sort"]].forEach(([id, key]) => {
        const el = $(`#${id}`);
        if (el) el.addEventListener("change", () => { mobileFilter[key] = el.value; mobileFilter.page = 1; reload(); });
      });

      view.onclick = async (event) => {
        const promote = event.target.closest("[data-promote]");
        if (promote) {
          const btn = promote;
          const id = Number(btn.dataset.promote);
          btn.disabled = true;
          try {
            await api(`/api/assets/${id}`, { method: "PATCH", body: { device_type: "mobile" } });
            AW.toast("Moved to Mobile & tablets.");
            await AW.refreshShell();
            reload();
          } catch (err) {
            AW.toastError(err);
            btn.disabled = false;
          }
          return;
        }
        if (event.target.closest('[data-action="add-mobile-empty"]')) { AW.actions.openAssetForm({ device_type: "mobile" }); return; }
        const row = event.target.closest("[data-asset-id]");
        if (row) { AW.navigate(`#/assets/${row.dataset.assetId}`); return; }
        const pageBtn = event.target.closest("[data-page]");
        if (pageBtn && !pageBtn.disabled) { mobileFilter.page = Number(pageBtn.dataset.page); reload(); return; }
      };
      view.onkeydown = (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        const row = event.target.closest("[data-asset-id]");
        if (row) { event.preventDefault(); AW.navigate(`#/assets/${row.dataset.assetId}`); }
      };
    },
  };

  // ====================================================================== Asset detail

  function hardwareModel(hw) {
    const sys = (hw && typeof hw === "object" && hw.system) || {};
    return String(sys.model || sys.product || "").trim();
  }

  function renderHardware(hw) {
    if (!hw || typeof hw !== "object" || !Object.keys(hw).length) {
      return emptyState({ iconName: "server", title: "No hardware details", text: "Hardware details come from network discovery (HTTP/UPnP/SNMP/Redfish, MAC vendor, TTL) and the optional PolarNet endpoint agent (server/board/serial, BIOS version, BMC firmware such as iDRAC/iLO/ILOM, CPU, RAM modules, disks with serial/WWN, RAID/storage controllers, NICs, Fibre Channel HBAs, and virtualization platform). Exact model numbers and component serials require the endpoint agent or an authenticated management interface." });
    }
    const pretty = (value) => {
      if (value === null || value === undefined || value === "") return "—";
      if (Array.isArray(value)) {
        if (!value.length) return "—";
        if (value.every((v) => typeof v !== "object" || v === null)) return value.join(", ");
        return value.map((item, i) => `<div style="margin-top:${i ? "5px" : "0"}">${Object.entries(item).map(([k, v]) => `<span class="muted">${esc(titleCase(k))}:</span> ${esc(typeof v === "object" ? JSON.stringify(v) : v)}`).join(" · ")}</div>`).join("");
      }
      if (typeof value === "object") return Object.entries(value).map(([k, v]) => `<span class="muted">${esc(titleCase(k))}:</span> ${esc(typeof v === "object" ? JSON.stringify(v) : v)}`).join(" · ");
      return String(value);
    };
    const cards = Object.entries(hw).map(([section, value]) => {
      if (value === null || value === undefined || value === "" || (Array.isArray(value) && !value.length)) return "";
      if (typeof value === "object" && !Array.isArray(value)) {
        const items = Object.entries(value).map(([k, v]) => `<li><span class="hk">${esc(titleCase(k))}</span><span class="hv">${pretty(v)}</span></li>`).join("");
        return `<div class="hw-card"><h4>${esc(titleCase(section))}</h4><ul class="hw-list">${items}</ul></div>`;
      }
      if (Array.isArray(value) && value.some((v) => typeof v === "object" && v !== null)) {
        const items = value.map((item) => `<li><span class="hv" style="text-align:left">${pretty(item)}</span></li>`).join("");
        return `<div class="hw-card"><h4>${esc(titleCase(section))}</h4><ul class="hw-list">${items}</ul></div>`;
      }
      return `<div class="hw-card"><h4>${esc(titleCase(section))}</h4><div style="font-size:13.3px;line-height:1.55">${pretty(value)}</div></div>`;
    }).join("");
    return `<div class="hw-grid">${cards}</div>`;
  }

  AW.pages.assetDetail = {
    title: "Asset details",
    render: async (parsed, seq) => {
      const view = $("#view");
      const data = await api(`/api/assets/${encodeURIComponent(parsed.id)}`);
      if (!isCurrent(seq)) return;
      const a = data.asset;
      const software = data.software || [];
      const findings = data.vulnerabilities || [];
      const lifecycleEvents = data.lifecycle_events || [];
      const relationships = data.relationships || [];
      const purchaseOrders = data.purchase_orders || [];
      const contracts = data.contracts || [];
      const usage = data.usage || [];
      const counts = a.open_findings || {};
      const openCount = counts.total || 0;
      const riskClass = a.risk_score >= 20 ? "high" : a.risk_score >= 2 ? "medium" : "low";
      const stage = a.lifecycle_stage || "deployed";
      const stageLabel = { procured: "Procured", deployed: "Deployed", maintenance: "Maintenance", retired: "Retired" }[stage] || stage;
      const stageTone = { procured: "blue", deployed: "green", maintenance: "amber", retired: "neutral" }[stage] || "neutral";

      const lifecycleRows = lifecycleEvents.map((ev) => `
        <tr>
          <td class="shrink"><span class="chip ${ev.to_stage === "retired" ? "neutral" : ev.to_stage === "maintenance" ? "amber" : "green"} sm">${esc(titleCase(ev.to_stage || ""))}</span></td>
          <td><span class="cell-main">${esc(ev.from_stage ? `${titleCase(ev.from_stage)} → ${titleCase(ev.to_stage)}` : titleCase(ev.to_stage || ""))}</span><span class="cell-sub">${esc(ev.note || "")}</span></td>
          <td class="shrink"><span class="cell-sub nowrap">${esc(fmtDate(ev.created_at))}</span></td>
        </tr>`).join("");
      const canManageAssets = AW.can("manage_assets");
      const canManageSoftware = AW.can("manage_software");
      const relationshipRows = relationships.map((rel) => `
        <tr>
          <td class="shrink"><span class="chip ${rel.direction === "incoming" ? "violet" : "blue"} sm">${esc(rel.direction === "incoming" ? "incoming" : "outgoing")}</span></td>
          <td><span class="cell-main">${esc(titleCase(String(rel.relationship_type || "").replace(/_/g, " ")))}</span><span class="cell-sub">${esc(rel.description || "")}</span></td>
          <td><a class="link" href="#/assets/${rel.other_asset_id}">${esc(rel.other_asset_name || "Unknown asset")}</a><span class="cell-sub mono"> ${esc(rel.other_asset_ip || "")}</span></td>
          <td class="shrink">${canManageAssets ? `<button class="btn danger-ghost sm icon-only" type="button" title="Remove relationship" data-delete-relationship="${rel.id}">${icon("trash", 15)}</button>` : ""}</td>
        </tr>`).join("");
      const poRowsDetail = purchaseOrders.map((po) => `
        <tr>
          <td><span class="cell-main mono">${esc(po.po_number)}</span><span class="cell-sub">${esc(po.description || "")}</span></td>
          <td><span class="chip neutral sm">${esc(titleCase(po.status || "draft"))}</span></td>
          <td class="shrink"><span class="cell-sub">${esc(po.order_date || "—")}</span></td>
          <td class="shrink"><span class="cell-sub">${esc(po.expected_date || "—")}</span></td>
          <td class="right">${po.total_cost != null ? `${esc(String(po.currency || "USD"))} ${Number(po.total_cost).toLocaleString()}` : "—"}</td>
        </tr>`).join("");
      const contractRowsDetail = contracts.map((c) => `
        <tr>
          <td><span class="cell-main">${esc(c.name)}</span><span class="cell-sub">${esc(c.contract_number || "")}${c.contract_number ? " · " : ""}${esc(titleCase(c.contract_type || "other"))}</span></td>
          <td><span class="chip ${c.state === "expired" ? "red" : c.state === "expiring" ? "amber" : "green"} sm">${esc(titleCase(String(c.state || "active").replace(/_/g, " ")))}</span></td>
          <td class="shrink"><span class="cell-main">${esc(c.end_date || "—")}</span>${c.auto_renew ? '<span class="cell-sub">Auto-renews</span>' : ""}</td>
          <td class="right">${c.cost != null ? `${esc(String(c.currency || "USD"))} ${Number(c.cost).toLocaleString()}` : "—"}</td>
        </tr>`).join("");
      const usageRowsDetail = usage.slice(0, 50).map((u) => `
        <tr>
          <td><span class="cell-main">${esc(u.name)}</span><span class="cell-sub mono">${esc(u.user_name || "—")}${u.executable ? ` · ${esc(u.executable)}` : ""}</span></td>
          <td class="right">${u.observation_count}</td>
          <td><span class="cell-sub">${esc(fmtDate(u.last_seen_at))}</span></td>
        </tr>`).join("");

      setHeader(a.name, `${a.ip || "No IP"}${a.hostname ? ` · ${a.hostname}` : ""}`, canManageAssets ? `
        <button class="btn secondary" type="button" data-action="edit-asset">${icon("edit", 16)} Edit</button>
        <button class="btn danger-ghost" type="button" data-action="delete-asset">${icon("trash", 16)} Delete</button>` : "");
      $("#page-actions").onclick = (event) => {
        const btn = event.target.closest("[data-action]");
        if (!btn) return;
        if (btn.dataset.action === "edit-asset") AW.actions.openAssetForm(a);
        if (btn.dataset.action === "delete-asset") AW.actions.confirmDeleteAsset(a);
      };

      const sourceLabel = { network: "Network scan", agent: "Endpoint agent", manual: "Manual entry" }[a.source] || a.source;
      const swRows = software.map((sw) => `
        <tr>
          <td><span class="cell-main">${esc(sw.name)}</span><span class="cell-sub">${esc(sw.vendor || "")}</span></td>
          <td class="mono">${esc(sw.version || "—")}</td>
          <td><span class="chip ${sw.source === "agent_package" ? "violet" : "blue"} sm">${sw.source === "agent_package" ? "Agent package" : "Network service"}</span></td>
          <td>${sw.port ? `<span class="mono">${sw.port}/${esc(sw.protocol || "tcp")}</span>` : '<span class="muted">—</span>'}</td>
          <td><span class="cell-sub break mono">${esc(sw.ecosystem || "—")}${sw.cpe ? `<br>${esc(sw.cpe)}` : ""}</span></td>
          <td class="shrink"><span class="cell-sub nowrap">${esc(fmtDate(sw.last_seen_at))}</span></td>
        </tr>`).join("");

      const vulnRows = findings.map((f) => `
        <details class="tree-finding-node">
          <summary class="tree-finding-head">
            ${icon("chevronRight", 16, "tree-caret")}
            ${severityChip(f.severity, true)}
            <span class="tree-finding-id mono">${esc(f.display_id)}</span>
            <span class="tree-finding-title">${esc(f.title)}</span>
            <span class="tree-finding-meta">${esc(f.component || "—")} · ${esc({ nvd: "NVD", osv: "OSV", exposure: "Exposure rule", firmware: "Firmware NVD" }[f.source] || f.source || "")}</span>
            ${statusChip(f.status, true)}
            <span class="tree-finding-cvss">${f.cvss_score != null ? Number(f.cvss_score).toFixed(1) : "—"}</span>
          </summary>
          <div class="tree-finding-body">
            ${fixDetail(f)}
            <div class="tree-finding-actions">
              <span class="cell-sub">Last seen ${esc(fmtDate(f.last_seen_at, { dateOnly: true }))}</span>
              <button class="btn secondary sm" type="button" data-open-vuln="${f.id}">${icon("info", 14)} Open full details</button>
            </div>
          </div>
        </details>`).join("");

      const hw = a.hardware && typeof a.hardware === "object" ? a.hardware : {};
      const fw = hw.firmware && typeof hw.firmware === "object" ? hw.firmware : {};
      const bmc = hw.bmc && typeof hw.bmc === "object" ? hw.bmc : {};
      const biosLabel = [fw.vendor, fw.version].filter(Boolean).join(" ") || "—";
      const bmcLabel = [bmc.name || bmc.model, bmc.version || bmc.firmware_revision].filter(Boolean).join(" ") || "—";
      const meta = [
        ["Lifecycle stage", stageLabel], ["Asset tag", a.asset_tag || "—", true],
        ["IP address", a.ip || "—", true], ["Hostname", a.hostname || "—"], ["MAC address", a.mac || "—", true], ["Vendor", a.vendor || "—"],
        ["Hardware model", hardwareModel(a.hardware) || "—", true],
        ["Serial number", ((a.hardware && a.hardware.system) || {}).serial || "—", true],
        ["BIOS version", biosLabel],
        ["BMC firmware", bmcLabel],
        ["Virtualization", ((a.hardware && a.hardware.virtualization) || {}).type || "—"],
        ["Operating system", a.os_name || "—"], ["OS version", a.os_version || "—"], ["Device type", deviceLabel(a.device_type)], ["Criticality", titleCase(a.criticality)],
        ["Owner", a.owner || "—"], ["Location", a.location || "—"], ["Source", sourceLabel], ["Status", a.status === "online" ? "Online" : "Offline"],
        ["Purchase date", a.purchase_date || "—"], ["Purchase cost", a.purchase_cost != null ? `${a.currency || "USD"} ${Number(a.purchase_cost).toLocaleString()}` : "—"],
        ["Warranty expiry", a.warranty_expires_at || "—"], ["Warranty provider", a.warranty_provider || "—"],
        ["First seen", fmtDate(a.first_seen_at)], ["Last seen", fmtDate(a.last_seen_at)], ["Packages updated", fmtDate(a.packages_updated_at)], ["Inventory updated", fmtDate(a.updated_at)],
      ].map(([k, v, mono]) => `<div class="meta-item"><div class="k">${esc(k)}</div><div class="v${mono ? " mono" : ""}">${esc(v)}</div></div>`).join("");

      view.innerHTML = `
        <a class="breadcrumb" href="#/assets">${icon("arrowLeft", 14)} Back to assets</a>
        <div class="card mb-18">
          <div class="detail-hero">
            <div class="detail-main">
              <div class="detail-title-row">
                <h2 class="detail-title">${esc(a.name)}</h2>
                <span class="status-line"><span class="status-dot ${a.status === "online" ? "ok" : "warn"}"></span>${a.status === "online" ? "Online" : "Offline"}</span>
                <span class="chip neutral sm">${esc(deviceLabel(a.device_type))}</span>
                <span class="chip ${stageTone} sm">${esc(stageLabel)}</span>
                <span class="chip ${a.criticality === "critical" ? "red" : a.criticality === "high" ? "amber" : a.criticality === "low" ? "neutral" : "blue"} sm">${esc(titleCase(a.criticality))} criticality</span>
                ${tagList(a.tags)}
              </div>
              <div class="meta-grid">${meta}</div>
            </div>
            <div class="risk-orb" title="Risk = weighted open findings × criticality factor">
              <div class="num ${riskClass}">${Number(a.risk_score || 0).toFixed(1)}</div>
              <div class="lbl">Risk score</div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="tabs" role="tablist">
            <button class="tab active" type="button" role="tab" data-tab="overview" aria-selected="true">Overview</button>
            <button class="tab" type="button" role="tab" data-tab="findings" aria-selected="false">Findings <span class="tab-count">${openCount}</span></button>
            <button class="tab" type="button" role="tab" data-tab="software" aria-selected="false">Software <span class="tab-count">${software.length}</span></button>
            <button class="tab" type="button" role="tab" data-tab="lifecycle" aria-selected="false">Lifecycle <span class="tab-count">${lifecycleEvents.length}</span></button>
            <button class="tab" type="button" role="tab" data-tab="relationships" aria-selected="false">Relationships <span class="tab-count">${relationships.length}</span></button>
            <button class="tab" type="button" role="tab" data-tab="procurement" aria-selected="false">Procurement</button>
            <button class="tab" type="button" role="tab" data-tab="hardware" aria-selected="false">Hardware</button>
          </div>
          <div class="card-body tab-panel" data-panel="overview" role="tabpanel">
            <div class="two-col">
              <div>
                <div class="card-header" style="padding:0 0 8px"><h3 class="card-title">${icon("assets", 17)} Inventory notes</h3></div>
                ${a.notes ? `<div class="notes-box">${esc(a.notes)}</div>` : `<p class="muted small" style="margin:0">No notes yet. Use Edit to record ownership, location, or maintenance context.</p>`}
                <div class="card-header" style="padding:18px 0 8px"><h3 class="card-title">${icon("bug", 17)} Findings summary</h3></div>
                ${openCount ? `<div class="counts-inline">${["critical", "high", "medium", "low", "unknown"].filter((s) => counts[s]).map((s) => `<span class="chip ${s}">${counts[s]} ${titleCase(s)}</span>`).join("")}</div>` : `<p class="muted small" style="margin:0">No open findings for this asset.</p>`}
              </div>
              <div>
                <div class="card-header" style="padding:0 0 8px"><h3 class="card-title">${icon("shield", 17)} Coverage</h3></div>
                <ul class="hw-list" style="font-size:13px">
                  <li><span class="hk">Inventory source</span><span class="hv">${esc(sourceLabel)}</span></li>
                  <li><span class="hk">Network services found</span><span class="hv">${software.filter((s) => s.source === "network_service").length}</span></li>
                  <li><span class="hk">Installed packages (agent)</span><span class="hv">${software.filter((s) => s.source === "agent_package").length}</span></li>
                  <li><span class="hk">Total findings (all statuses)</span><span class="hv">${findings.length}</span></li>
                  <li><span class="hk">Hardware inventory</span><span class="hv">${Object.keys(a.hardware || {}).length ? "Available" : "Not reported"}</span></li>
                </ul>
              </div>
            </div>
          </div>
          <div class="tab-panel" data-panel="findings" role="tabpanel" hidden>
            ${findings.length ? `<div class="tree-findings asset-findings">${vulnRows}</div>`
              : emptyState({ iconName: "shield", title: "No findings for this asset", text: "Vulnerability matching runs after scans and agent inventory updates." })}
          </div>
          <div class="tab-panel" data-panel="software" role="tabpanel" hidden>
            ${software.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Software</th><th>Version</th><th>Source</th><th>Port / protocol</th><th>Ecosystem / CPE</th><th>Last seen</th></tr></thead><tbody>${swRows}</tbody></table></div>`
              : emptyState({ iconName: "software", title: "No software recorded", text: "Network services come from Nmap detection. Installed packages come from the optional endpoint agent." })}
          </div>
          <div class="tab-panel" data-panel="lifecycle" role="tabpanel" hidden>
            <div class="card-header bordered"><div><h2 class="card-title">${icon("clock", 17)} Lifecycle history</h2><p class="card-sub">Stage: <strong>${esc(stageLabel)}</strong>${a.retired_at ? ` · retired ${esc(fmtDate(a.retired_at))}` : ""}. Every stage transition is recorded.</p></div>
              ${canManageAssets ? `<button class="btn primary sm" type="button" data-action="change-lifecycle">${icon("refresh", 15)} Change stage</button>` : ""}</div>
            ${lifecycleRows ? `<div class="table-wrap"><table class="table"><thead><tr><th>Stage</th><th>Transition / note</th><th>Recorded</th></tr></thead><tbody>${lifecycleRows}</tbody></table></div>`
              : `<div class="card-body"><p class="muted small" style="margin:0">No lifecycle transitions recorded yet.</p></div>`}
          </div>
          <div class="tab-panel" data-panel="relationships" role="tabpanel" hidden>
            <div class="card-header bordered"><div><h2 class="card-title">${icon("server", 17)} CMDB relationships</h2><p class="card-sub">Dependencies and links to other assets. Incoming and outgoing links are shown.</p></div>
              ${canManageAssets ? `<button class="btn primary sm" type="button" data-action="add-relationship">${icon("plus", 15)} Add relationship</button>` : ""}</div>
            ${relationshipRows ? `<div class="table-wrap"><table class="table"><thead><tr><th>Direction</th><th>Relationship</th><th>Other asset</th><th></th></tr></thead><tbody>${relationshipRows}</tbody></table></div>`
              : `<div class="card-body"><p class="muted small" style="margin:0">No relationships yet. Link dependencies (runs on, hosts, depends on) to understand blast radius.</p></div>`}
          </div>
          <div class="tab-panel" data-panel="procurement" role="tabpanel" hidden>
            <div class="card-header bordered"><div><h2 class="card-title">${icon("inbox", 17)} Purchase orders</h2><p class="card-sub">Procurement records linked to this asset.</p></div>
              ${canManageSoftware ? `<button class="btn secondary sm" type="button" data-action="add-asset-po">${icon("plus", 15)} Add purchase order</button>` : ""}</div>
            ${poRowsDetail ? `<div class="table-wrap"><table class="table"><thead><tr><th>PO</th><th>Status</th><th>Ordered</th><th>Expected</th><th class="right">Cost</th></tr></thead><tbody>${poRowsDetail}</tbody></table></div>` : `<div class="card-body"><p class="muted small" style="margin:0">No purchase orders linked.</p></div>`}
            <div class="card-header bordered"><div><h2 class="card-title">${icon("reports", 17)} Contracts &amp; warranties</h2><p class="card-sub">Support, lease, warranty, and licence agreements for this asset.</p></div>
              ${canManageSoftware ? `<button class="btn secondary sm" type="button" data-action="add-asset-contract">${icon("plus", 15)} Add contract</button>` : ""}</div>
            ${contractRowsDetail ? `<div class="table-wrap"><table class="table"><thead><tr><th>Contract</th><th>State</th><th>End / renewal</th><th class="right">Cost</th></tr></thead><tbody>${contractRowsDetail}</tbody></table></div>` : `<div class="card-body"><p class="muted small" style="margin:0">No contracts linked.</p></div>`}
            <div class="card-header bordered"><div><h2 class="card-title">${icon("chart", 17)} Observed usage</h2><p class="card-sub">Applications observed running on this asset by the endpoint agent.</p></div></div>
            ${usageRowsDetail ? `<div class="table-wrap"><table class="table"><thead><tr><th>Process / user</th><th class="right">Samples</th><th>Last seen</th></tr></thead><tbody>${usageRowsDetail}</tbody></table></div>` : `<div class="card-body"><p class="muted small" style="margin:0">No usage observations reported.</p></div>`}
          </div>
          <div class="tab-panel" data-panel="hardware" role="tabpanel" hidden>
            <div class="card-body">${renderHardware(a.hardware)}</div>
          </div>
        </div>`;

      $$(".tab", view).forEach((tab) => tab.addEventListener("click", () => {
        $$(".tab", view).forEach((t) => { t.classList.toggle("active", t === tab); t.setAttribute("aria-selected", t === tab ? "true" : "false"); });
        $$(".tab-panel", view).forEach((panel) => { panel.hidden = panel.dataset.panel !== tab.dataset.tab; });
      }));

      view.onclick = (event) => {
        const action = event.target.closest("[data-action]");
        if (action) {
          if (action.dataset.action === "change-lifecycle") AW.actions.openLifecycleForm(a);
          if (action.dataset.action === "add-relationship") AW.actions.openRelationshipForm({ id: a.id });
          if (action.dataset.action === "add-asset-contract") AW.actions.openContractForm(null, a.id);
          if (action.dataset.action === "add-asset-po") AW.actions.openPurchaseOrderForm(null, a.id);
          return;
        }
        const delRel = event.target.closest("[data-delete-relationship]");
        if (delRel) {
          const rel = relationships.find((r) => r.id === Number(delRel.dataset.deleteRelationship));
          if (rel) AW.actions.deleteRelationship(rel);
          return;
        }
        if (event.target.closest("[data-copy-target]")) return;
        const openBtn = event.target.closest("[data-open-vuln]");
        if (openBtn) { AW.actions.openVulnerability(Number(openBtn.dataset.openVuln), true); return; }
        const row = event.target.closest("[data-vuln-id]");
        if (row) AW.actions.openVulnerability(Number(row.dataset.vulnId), true);
      };
      view.onkeydown = (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        if (["BUTTON", "A", "INPUT", "SELECT"].includes(event.target.tagName)) return;
        const row = event.target.closest("[data-vuln-id]");
        if (row) { event.preventDefault(); AW.actions.openVulnerability(Number(row.dataset.vulnId), true); }
      };
    },
  };
})();
