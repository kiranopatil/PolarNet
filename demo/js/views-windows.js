/* PolarNet — dedicated Windows machine scanning tab. */
(function () {
  "use strict";

  const AW = window.AW;
  const { $, $$, esc, icon, relativeTime, scanStatusChip, truncate, api, setHeader, isCurrent } = AW;

  function rerenderWindows() {
    if (AW.state.route && AW.state.route.name === "windows") {
      AW.stopTimer();
      const seq = ++AW.state.routeSeq;
      AW.pages.windows.render({}, seq);
    }
  }

  function emptyState({ iconName = "server", title, text, actions = "" }) {
    return `<div class="empty">
      <div class="empty-icon">${icon(iconName, 22)}</div>
      <h3 class="empty-title">${esc(title)}</h3>
      <p class="empty-text">${esc(text)}</p>
      ${actions ? `<div class="empty-actions">${actions}</div>` : ""}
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

  function lastScanHtml(last) {
    if (!last) return '<span class="muted small">Never scanned</span>';
    const summary = last.status === "completed"
      ? `${last.hosts_found ?? 0} host${last.hosts_found === 1 ? "" : "s"}${last.stats?.authenticated_hosts ? ` · ${last.stats.authenticated_hosts} authenticated` : ""} · `
      : "";
    return `<span class="cell-main" style="font-weight:550">${scanStatusChip(last.status)}</span>
      <span class="cell-sub">${summary}${esc(relativeTime(last.queued_at))}</span>${scanProgressInline(last)}`;
  }

  AW.pages.windows = {
    title: "Windows scanning",
    render: async (_parsed, seq) => {
      const view = $("#view");
      const canManageTargets = AW.can("manage_targets");
      const [status, credentialsData, targetsData, scansData, dash] = await Promise.all([
        api("/api/windows/status"),
        api("/api/credentials"),
        api("/api/targets"),
        api("/api/scans?limit=60"),
        api("/api/dashboard").catch(() => null),
      ]);
      if (!isCurrent(seq)) return;
      if (dash) AW.setShell(dash);

      const currentUser = status?.current_user || {};
      const winrm = status?.winrm || {};
      const currentAvailable = Boolean(currentUser.available);
      const credentials = credentialsData.items || [];
      const targets = targetsData.items || [];
      const allScans = scansData.items || [];
      AW.state.credentials = credentials;

      const domainCredentials = credentials.filter((c) => c.kind === "domain");
      const newDomainCredentials = domainCredentials.filter((c) => c.method !== "current_user");
      const domainCredentialIds = new Set(domainCredentials.map((c) => c.id));
      const windowsTargets = targets.filter((t) => t.scan_mode === "authenticated" && (
        t.credential_profile_kind === "domain" || domainCredentialIds.has(t.credential_profile_id)
      ));
      const windowsTargetIds = new Set(windowsTargets.map((t) => t.id));
      const windowsScans = allScans.filter((s) => s.target_id && windowsTargetIds.has(s.target_id)).slice(0, 20);
      const pending = windowsScans.some((s) => ["queued", "running"].includes(s.status));
      const port = winrm.port || 5985;
      const transportLabel = winrm.https ? `WinRM over HTTPS (port ${port})` : `WinRM over HTTP (port ${port})`;
      const savedOptions = newDomainCredentials.map((c) => (
        `<option value="${c.id}">${esc(c.name)} — ${esc(c.method)} (${esc(c.username)})</option>`
      )).join("");

      setHeader(
        "Windows scanning",
        "Scan Windows machines with read-only WinRM inventory using a domain account or the server's logged-in user session.",
        `<button class="btn secondary" type="button" data-action="refresh-windows">${icon("refresh", 16)} Refresh</button>`,
      );
      $("#page-actions").onclick = (event) => {
        if (event.target.closest('[data-action="refresh-windows"]')) rerenderWindows();
      };

      const targetRows = windowsTargets.map((t) => `<tr>
        <td><span class="cell-main">${esc(t.name)}</span><span class="cell-sub">${esc(truncate(t.description || "No description", 100))}</span></td>
        <td><span class="mono">${esc(t.cidr)}</span></td>
        <td>
          <span class="chip violet sm">AD WinRM</span>
          <span class="cell-sub">${esc(t.credential_profile_name || "No credential")}${t.credential_profile_method === "current_user" ? " · logged-in user" : t.credential_profile_method ? ` · ${esc(t.credential_profile_method)}` : ""}</span>
        </td>
        <td>${lastScanHtml(t.last_scan)}</td>
        <td class="shrink"><div class="cell-actions">${canManageTargets ? `
          <button class="btn primary sm" type="button" data-scan-target="${t.id}" ${!t.enabled || !t.authorized ? "disabled" : ""}>${icon("scan", 14)} Scan now</button>
          <button class="btn secondary sm icon-only" type="button" title="Edit Windows target" aria-label="Edit ${esc(t.name)}" data-edit-target="${t.id}">${icon("edit", 15)}</button>
          <button class="btn danger-ghost sm icon-only" type="button" title="Delete Windows target" aria-label="Delete ${esc(t.name)}" data-delete-target="${t.id}">${icon("trash", 15)}</button>` : '<span class="muted small">View only</span>'}</div></td>
      </tr>`).join("");

      const scanRows = windowsScans.map((s) => {
        const stats = s.stats || {};
        const warnings = Array.isArray(stats.warnings) ? stats.warnings : [];
        return `<tr>
          <td><span class="cell-main">${esc(s.target_name || "Deleted target")}</span><span class="cell-sub mono">${esc(s.cidr || "")}</span></td>
          <td>
            ${scanStatusChip(s.status)}${scanProgressInline(s)}
            ${s.error ? `<span class="cell-sub error-text break">${esc(truncate(s.error, 160))}</span>` : ""}
            ${warnings.length ? `<span class="cell-sub warn-text" title="${esc(warnings.join("\n"))}">${esc(truncate(warnings[0], 120))}${warnings.length > 1 ? ` +${warnings.length - 1} more` : ""}</span>` : ""}
          </td>
          <td class="right">${stats.authenticated_hosts ?? 0} / ${s.hosts_found ?? 0}</td>
          <td class="right">${stats.authenticated_packages ?? 0}</td>
          <td><span class="cell-sub nowrap" title="${esc(s.queued_at || "")}">${esc(relativeTime(s.queued_at))}</span>${s.duration_seconds != null ? `<span class="cell-sub">${s.duration_seconds}s</span>` : ""}</td>
        </tr>`;
      }).join("");

      const credentialRows = domainCredentials.map((c) => {
        const isCurrent = c.method === "current_user";
        const methodLabel = isCurrent ? "Logged-in user" : c.method === "kerberos" ? "Kerberos" : "NTLM";
        return `<tr>
          <td><span class="cell-main">${esc(c.name)}</span>${c.notes ? `<span class="cell-sub">${esc(truncate(c.notes, 90))}</span>` : ""}</td>
          <td><span class="chip ${isCurrent ? "teal" : "violet"} sm">${esc(methodLabel)}</span></td>
          <td><span class="mono small">${isCurrent ? esc(c.username || currentUser.username || "current user") : `${c.domain ? esc(c.domain) + "\\" : ""}${esc(c.username)}`}</span></td>
          <td><span class="cell-sub nowrap">${c.last_used_at ? esc(new Date(c.last_used_at).toLocaleString()) : "Never"}</span></td>
          <td class="right"><div class="cell-actions">
            <button class="btn secondary sm" type="button" data-test-credential="${c.id}">${icon("scan", 14)} Test</button>
            <button class="btn danger-ghost sm icon-only" type="button" title="Delete credential profile" aria-label="Delete ${esc(c.name)}" data-delete-credential="${c.id}">${icon("trash", 14)}</button>
          </div></td>
        </tr>`;
      }).join("");

      const userBadge = currentAvailable ? "ok" : "warn";
      view.innerHTML = `
        <div class="info-banner ${userBadge}">
          ${icon(currentAvailable ? "check" : "alert", 18)}
          <div>
            <strong>${currentAvailable ? "Logged-in user credentials are ready" : "Logged-in user credentials are unavailable on this server"}</strong>
            <span class="cell-sub">${esc(currentUser.detail || "No current-user session detected.")}</span>
            ${currentUser.help ? `<div class="hint" style="margin-top:4px">${esc(currentUser.help)}</div>` : ""}
          </div>
        </div>

        <div class="card mb-18">
          <div class="card-header bordered">
            <div>
              <h2 class="card-title">${icon("server", 17)} Scan Windows machines</h2>
              <p class="card-sub">Enter a Windows IPv4 address or CIDR range. PolarNet authenticates over ${esc(transportLabel)} and collects hardware, OS, installed applications, and hotfixes read-only.</p>
            </div>
          </div>
          <div class="card-body">
            <form id="windows-scan-form" novalidate>
              <div id="windows-scan-error" class="form-error hidden" role="alert"></div>
              <div class="form-grid">
                <div class="field">
                  <label for="win-name">Target name</label>
                  <input id="win-name" name="name" type="text" maxlength="120" placeholder="e.g. Finance workstations" autocomplete="off">
                </div>
                <div class="field">
                  <label for="win-cidr">Windows machine IP or CIDR range</label>
                  <input id="win-cidr" name="cidr" type="text" class="mono" maxlength="64" placeholder="192.168.1.10 or 192.168.1.0/28" spellcheck="false">
                  <span class="hint">Single IPv4 address or a CIDR range of /16 or smaller. WinRM must be enabled on the Windows machines.</span>
                </div>
                <div class="field span-2">
                  <label for="win-description">Description <span class="optional">(optional)</span></label>
                  <input id="win-description" name="description" type="text" maxlength="500" placeholder="What these Windows machines are and why they are in scope." autocomplete="off">
                </div>
                <div class="field span-2">
                  <label>Credentials</label>
                  <div class="auth-options">
                    <label class="check auth-option" data-auth-option="domain_password">
                      <input type="radio" name="auth_mode" value="domain_password" checked>
                      <span><strong>Domain username &amp; password</strong><span class="hint">Pass an AD account for WinRM. The password is encrypted at rest and never returned by the API.</span></span>
                    </label>
                    <label class="check auth-option" data-auth-option="logged_in_user">
                      <input type="radio" name="auth_mode" value="logged_in_user" ${currentAvailable ? "" : "disabled"}>
                      <span><strong>Logged-in user credentials</strong><span class="hint">${currentAvailable ? "Uses the current Windows/Kerberos user session on the PolarNet server. No password is stored." : "Unavailable on this server. Kerberos is for AD domain machines; for workgroup/local accounts use Domain username &amp; password with NTLM."}</span></span>
                    </label>
                  </div>
                </div>
                <div id="win-domain-fields" class="span-2">
                  ${newDomainCredentials.length ? `
                  <div class="field" style="margin-bottom:14px">
                    <label for="win-saved-credential">Saved domain credential <span class="optional">(optional)</span></label>
                    <select id="win-saved-credential" name="credential_profile_id">
                      <option value="">— Enter new domain credentials below —</option>
                      ${savedOptions}
                    </select>
                  </div>` : ""}
                  <div id="win-manual-credential-fields" class="form-grid">
                    <div class="field">
                      <label for="win-domain">Domain <span class="optional">(optional)</span></label>
                      <input id="win-domain" name="domain" type="text" maxlength="255" placeholder="CORP, PC hostname, or . for local" autocomplete="off">
                      <span class="hint">AD domain, or for a workgroup/local account use the PC hostname (from <span class="mono">hostname</span>) or <span class="mono">.</span>.</span>
                    </div>
                    <div class="field">
                      <label for="win-username">Domain / local username</label>
                      <input id="win-username" name="username" type="text" maxlength="255" placeholder="CORP\\svc_polarnet, PCNAME\\localuser, or localuser" autocomplete="off" spellcheck="false">
                      <span class="hint">Use a least-privilege account. For local accounts use NTLM and PCNAME\\user (or .\\user).</span>
                    </div>
                    <div class="field">
                      <label for="win-password">Password</label>
                      <input id="win-password" name="password" type="password" maxlength="8192" placeholder="Domain account password" autocomplete="new-password">
                    </div>
                    <div class="field">
                      <label for="win-method">WinRM authentication</label>
                      <select id="win-method" name="method">
                        <option value="ntlm" selected>NTLM (default)</option>
                        <option value="kerberos">Kerberos (requires krb5 on server)</option>
                      </select>
                      <span class="hint">NTLM works with DOMAIN\\user or user@domain over WinRM.</span>
                    </div>
                  </div>
                </div>
                <div id="win-current-fields" class="field span-2 hidden">
                  <div class="info-banner ${userBadge}" style="margin:0">
                    ${icon("key", 17)}
                    <div><strong>${currentAvailable ? "No password will be stored for this scan." : "Logged-in user credentials are unavailable."}</strong>
                    <span class="cell-sub">${esc(currentUser.detail || "")}${currentUser.help ? ` ${esc(currentUser.help)}` : ""}</span></div>
                  </div>
                </div>
                <div class="field span-2">
                  <label class="check" style="padding:11px 12px;border:1px solid var(--border);border-radius:10px;background:var(--surface-2)">
                    <input id="win-authorized" name="authorized" type="checkbox">
                    <span><strong>I own these Windows machines or have explicit authorization to test them.</strong><span class="hint">PolarNet only scans targets with confirmed authorization and never writes to managed machines.</span></span>
                  </label>
                </div>
              </div>
              <div class="form-actions" style="margin-top:14px">
                <button class="btn primary" type="submit" id="win-scan-submit">${icon("scan", 16)} Save &amp; scan now</button>
                <span class="hint">Read-only collection: hardware, OS, installed software, and hotfixes. No commands are executed on the server or targets beyond the fixed collector.</span>
              </div>
            </form>
          </div>
        </div>

        ${pending ? '<div class="info-banner"><span class="status-dot pulse ok"></span><div>Windows scan in progress — this page refreshes automatically.</div></div>' : ""}

        <div class="card mb-18">
          <div class="card-header bordered">
            <div>
              <h2 class="card-title">${icon("radar", 17)} Windows targets</h2>
              <p class="card-sub">Targets using authenticated WinRM inventory collection. You can also manage all targets in the Targets &amp; scans tab.</p>
            </div>
          </div>
          ${windowsTargets.length ? `<div class="table-wrap"><table class="table">
            <thead><tr><th>Target</th><th>Address / range</th><th>Credential</th><th>Last scan</th><th class="right">Actions</th></tr></thead>
            <tbody>${targetRows}</tbody></table></div>`
            : emptyState({
              iconName: "server",
              title: "No Windows targets yet",
              text: "Use the form above to add a Windows machine or range, choose domain credentials or the logged-in user session, and start a read-only scan.",
              actions: `<button class="btn primary" type="button" data-focus-windows-form>${icon("server", 16)} Scan a Windows machine</button>`,
            })}
        </div>

        <div class="card mb-18">
          <div class="card-header bordered">
            <div>
              <h2 class="card-title">${icon("scan", 17)} Recent Windows scans</h2>
              <p class="card-sub">Read-only WinRM collection results and authenticated inventory counts.</p>
            </div>
          </div>
          ${windowsScans.length ? `<div class="table-wrap"><table class="table">
            <thead><tr><th>Target</th><th>Status</th><th class="right">Auth hosts / found</th><th class="right">Applications</th><th>Queued</th></tr></thead>
            <tbody>${scanRows}</tbody></table></div>`
            : emptyState({
              iconName: "scan",
              title: "No Windows scans yet",
              text: "Start a scan above. Queued and running scans show live progress here automatically.",
            })}
        </div>

        <div class="card">
          <div class="card-header bordered">
            <div>
              <h2 class="card-title">${icon("key", 17)} Windows credential profiles</h2>
              <p class="card-sub">Domain credentials reused for Windows scans. Secrets are encrypted at rest and never returned. Add SSH credentials in Settings → Domain &amp; SSH credentials.</p>
            </div>
          </div>
          ${domainCredentials.length ? `<div class="table-wrap"><table class="table compact">
            <thead><tr><th>Profile</th><th>Method</th><th>Identity</th><th>Last used</th><th class="right">Actions</th></tr></thead>
            <tbody>${credentialRows}</tbody></table></div>`
            : `<div class="card-body"><p class="hint" style="margin:0">No Windows credential profiles yet. Starting a scan with domain credentials saves an encrypted profile here; the logged-in user option creates a no-password profile automatically.</p></div>`}
        </div>`;

      const form = $("#windows-scan-form", view);
      const domainFields = $("#win-domain-fields", form);
      const currentFields = $("#win-current-fields", form);
      const manualFields = $("#win-manual-credential-fields", form);
      const savedSelect = $("#win-saved-credential", form);

      function syncWindowsAuth() {
        const modeInput = form.querySelector('input[name="auth_mode"]:checked');
        const mode = modeInput ? modeInput.value : "domain_password";
        domainFields.classList.toggle("hidden", mode !== "domain_password");
        currentFields.classList.toggle("hidden", mode !== "logged_in_user");
        $$(".auth-option", form).forEach((option) => {
          const input = $('input[type="radio"]', option);
          option.classList.toggle("selected", Boolean(input && input.checked));
          option.classList.toggle("disabled", Boolean(input && input.disabled));
        });
        if (savedSelect && manualFields) {
          manualFields.classList.toggle("hidden", Boolean(savedSelect.value));
        }
      }

      $$('input[name="auth_mode"]', form).forEach((input) => input.addEventListener("change", syncWindowsAuth));
      if (savedSelect) savedSelect.addEventListener("change", syncWindowsAuth);
      syncWindowsAuth();

      form.addEventListener("submit", (event) => AW.actions.submitWindowsScan(form, event));

      view.onclick = (event) => {
        const refresh = event.target.closest('[data-action="refresh-windows"]');
        if (refresh) { rerenderWindows(); return; }
        const focusBtn = event.target.closest("[data-focus-windows-form]");
        if (focusBtn) {
          const nameInput = $("#win-name", form);
          if (nameInput) { nameInput.scrollIntoView({ behavior: "smooth", block: "center" }); nameInput.focus(); }
          return;
        }
        const scanBtn = event.target.closest("[data-scan-target]");
        if (scanBtn) { AW.actions.scanTarget(Number(scanBtn.dataset.scanTarget), scanBtn); return; }
        const editBtn = event.target.closest("[data-edit-target]");
        if (editBtn) {
          const target = windowsTargets.find((x) => x.id === Number(editBtn.dataset.editTarget));
          if (target) AW.actions.openTargetForm(target);
          return;
        }
        const deleteBtn = event.target.closest("[data-delete-target]");
        if (deleteBtn) {
          const target = windowsTargets.find((x) => x.id === Number(deleteBtn.dataset.deleteTarget));
          if (target) AW.actions.confirmDeleteTarget(target);
          return;
        }
        const testCred = event.target.closest("[data-test-credential]");
        if (testCred) { AW.actions.testCredential(Number(testCred.dataset.testCredential)); return; }
        const deleteCred = event.target.closest("[data-delete-credential]");
        if (deleteCred) { AW.actions.deleteCredential(Number(deleteCred.dataset.deleteCredential)); return; }
      };

      if (pending) {
        AW.startTimer(() => {
          if (AW.state.route && AW.state.route.name === "windows") rerenderWindows();
        }, 2000);
      } else {
        AW.stopTimer();
      }
    },
  };
})();
