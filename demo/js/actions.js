/* PolarNet dashboard — modals, mutations, settings and agent-token actions. */
(function () {
  "use strict";

  const AW = window.AW;
  const {
    $, $$, esc, icon, fmtDate, severityChip, statusChip, titleCase, api, openModal, closeModal, openConfirm,
    toast, toastError, setButtonBusy, refreshShell, rerender,
  } = AW;

  function safeUrl(value) {
    try {
      const url = new URL(value, window.location.origin);
      return ["http:", "https:"].includes(url.protocol) ? url.href : null;
    } catch (_err) { return null; }
  }

  // ====================================================================== Vulnerability detail

  AW.actions.openVulnerability = async function openVulnerability(id, _fromPage) {
    try {
      const f = await api(`/api/vulnerabilities/${id}`);
      const asset = f.asset || null;
      const sevClass = ["critical", "high", "medium", "low"].includes(f.severity) ? f.severity : "unknown";
      const statusOptions = ["open", "accepted", "false_positive", "resolved"].map((s) =>
        `<option value="${s}" ${f.status === s ? "selected" : ""}>${esc(AW.STATUS_LABEL[s])}</option>`).join("");
      const refs = Array.isArray(f.references) ? f.references : [];
      const refList = (items) => `<ul class="ref-list">${items.map((ref) => {
        const href = safeUrl(ref);
        return href ? `<li><a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(ref)}</a></li>` : `<li>${esc(ref)}</li>`;
      }).join("")}</ul>`;
      const refHtml = refs.length ? refList(refs) : `<p class="muted small" style="margin:0">No external references provided.</p>`;

      const rem = f.remediation || {};
      const remSteps = Array.isArray(rem.steps) ? rem.steps.filter(Boolean) : [];
      const remRefs = Array.isArray(rem.references) ? rem.references : [];
      const copyBtn = (target, label) => `<button class="icon-btn" type="button" data-copy-target="${target}" title="${label}" aria-label="${label}">${icon("copy", 16)}</button>`;
      const remHtml = rem.summary ? `<div class="detail-block fix-block">
          <h4>How to fix</h4>
          <p class="fix-summary">${esc(rem.summary)}</p>
          ${rem.detected_os ? `<div class="fix-detected">Detected target: <strong>${esc(rem.detected_os)}</strong></div>` : ""}
          ${remSteps.length ? `<ol class="fix-steps">${remSteps.map((step) => `<li>${esc(step)}</li>`).join("")}</ol>` : ""}
          ${rem.command ? `<div class="fix-command">
            <div class="fix-command-head"><span>${esc(rem.command_label || "Suggested command")}</span>${copyBtn("fix-command", "Copy command")}</div>
            <pre><code id="fix-command">${esc(rem.command)}</code></pre>
          </div>` : ""}
          ${rem.verify ? `<div class="fix-verify"><span class="fix-label">Verify after applying</span><div class="fix-verify-row"><code id="fix-verify">${esc(rem.verify)}</code>${copyBtn("fix-verify", "Copy verify command")}</div></div>` : ""}
          ${remRefs.length ? `<div class="fix-refs"><span class="fix-label">Vendor / advisory links</span>${refList(remRefs)}</div>` : ""}
          <p class="fix-note">Commands are guidance only — PolarNet never runs them. Test changes in a maintenance window and re-scan to confirm.</p>
        </div>` : "";

      const sourceLabel = {
        nvd: "NIST NVD (CPE match)",
        osv: "OSV package advisory",
        firmware: "NVD firmware CPE match",
        exposure: "Built-in exposure rule",
      }[f.source] || f.source || "Unknown source";

      const mini = [
        ["Asset", asset ? `${asset.name}${asset.ip ? ` (${asset.ip})` : ""}` : "Unknown asset"],
        ["Component", f.component || "—"],
        ["CVSS score", f.cvss_score != null ? `${Number(f.cvss_score).toFixed(1)}${f.cvss_vector ? ` · ${f.cvss_vector}` : ""}` : "—"],
        ["Source", sourceLabel],
        ["First seen", fmtDate(f.first_seen_at)],
        ["Last seen", fmtDate(f.last_seen_at)],
        ["Resolved", f.resolved_at ? fmtDate(f.resolved_at) : "—"],
        ["Status changed", fmtDate(f.status_changed_at)],
      ].map(([k, v]) => `<div class="mini-item"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div></div>`).join("");

      const canEditStatus = AW.can("manage_vulnerabilities");
      openModal({
        title: f.display_id || "Finding",
        wide: true,
        kicker: `${severityChip(f.severity)} ${statusChip(f.status)} ${f.port ? `<span class="chip outline sm">port ${f.port}/${esc(f.protocol || "tcp")}</span>` : ""}`,
        body: `
          <p style="margin:0 0 16px;font-size:14.5px;font-weight:620;line-height:1.5;color:var(--text)">${esc(f.title || "Untitled finding")}</p>
          <div class="mini-grid">${mini}</div>
          <div class="detail-block"><h4>Description</h4><p>${esc(f.description || "No description available.")}</p></div>
          ${remHtml}
          ${f.evidence ? `<div class="detail-block"><h4>Detection evidence</h4><div class="evidence-box">${esc(f.evidence)}</div></div>` : ""}
          <div class="detail-block"><h4>References</h4>${refHtml}</div>`,
        footer: `
          ${asset ? `<a class="btn ghost" href="#/assets/${asset.id}" data-close-modal>${icon("assets", 16)} Open asset</a>` : ""}
          <span class="spacer"></span>
          ${canEditStatus ? `<label for="vuln-status" class="small muted" style="font-weight:600">Status</label>
          <select id="vuln-status" style="width:auto;min-width:160px" aria-label="Finding status">${statusOptions}</select>
          <button class="btn primary" type="button" id="vuln-save">${icon("check", 16)} Save status</button>` : '<span class="hint">Your role can view findings but cannot change their status.</span>'}`,
        onMount(modal) {
          if (!canEditStatus) return;
          const save = $("#vuln-save", modal);
          if (!save) return;
          save.addEventListener("click", async () => {
            const status = $("#vuln-status", modal).value;
            setButtonBusy(save, true, "Saving…");
            try {
              await api(`/api/vulnerabilities/${f.id}`, { method: "PATCH", body: { status } });
              closeModal();
              toast(`Finding marked as ${(AW.STATUS_LABEL[status] || status).toLowerCase()}.`);
              refreshShell();
              rerender();
            } catch (err) {
              toastError(err);
              setButtonBusy(save, false);
            }
          });
        },
      });
    } catch (err) {
      toastError(err);
    }
  };

  // ====================================================================== Asset form

  function assetFields(a) {
    const v = a || {};
    const tags = Array.isArray(v.tags) ? v.tags.join(", ") : "";
    const opt = (value, label, current) => `<option value="${value}" ${current === value ? "selected" : ""}>${label}</option>`;
    return `
      <form id="asset-form" novalidate>
        <div id="asset-form-error" class="form-error hidden" role="alert"></div>
        <div class="form-grid">
          <div class="field span-2"><label for="af-name">Display name <span class="muted">(required)</span></label><input id="af-name" name="name" type="text" maxlength="200" required value="${esc(v.name || "")}" placeholder="e.g. Core router, Finance file server"></div>
          <div class="field"><label for="af-hostname">Hostname</label><input id="af-hostname" name="hostname" type="text" maxlength="255" value="${esc(v.hostname || "")}" placeholder="host.internal"></div>
          <div class="field"><label for="af-ip">IP address <span class="optional">(optional)</span></label><input id="af-ip" name="ip" type="text" maxlength="64" value="${esc(v.ip || "")}" placeholder="192.168.1.20"></div>
          <div class="field"><label for="af-mac">MAC address <span class="optional">(optional)</span></label><input id="af-mac" name="mac" type="text" maxlength="32" value="${esc(v.mac || "")}" placeholder="AA:BB:CC:DD:EE:FF"></div>
          <div class="field"><label for="af-vendor">Hardware vendor</label><input id="af-vendor" name="vendor" type="text" maxlength="160" value="${esc(v.vendor || "")}" placeholder="Dell, Cisco, Supermicro…"></div>
          <div class="field"><label for="af-os_name">Operating system</label><input id="af-os_name" name="os_name" type="text" maxlength="200" value="${esc(v.os_name || "")}" placeholder="Ubuntu Linux"></div>
          <div class="field"><label for="af-os_version">OS version</label><input id="af-os_version" name="os_version" type="text" maxlength="200" value="${esc(v.os_version || "")}" placeholder="24.04 LTS"></div>
          <div class="field"><label for="af-device_type">Device type</label><select id="af-device_type" name="device_type">${opt("server", "Server", v.device_type || "unknown")}${opt("workstation", "Workstation", v.device_type || "unknown")}${opt("network", "Network device", v.device_type || "unknown")}${opt("printer", "Printer", v.device_type || "unknown")}${opt("mobile", "Mobile / tablet", v.device_type || "unknown")}${opt("iot", "IoT / embedded", v.device_type || "unknown")}${opt("unknown", "Unknown", v.device_type || "unknown")}</select></div>
          <div class="field"><label for="af-criticality">Business criticality</label><select id="af-criticality" name="criticality">${opt("critical", "Critical", v.criticality || "medium")}${opt("high", "High", v.criticality || "medium")}${opt("medium", "Medium", v.criticality || "medium")}${opt("low", "Low", v.criticality || "medium")}</select><span class="hint">Scales the asset risk score.</span></div>
          <div class="field"><label for="af-owner">Owner</label><input id="af-owner" name="owner" type="text" maxlength="160" value="${esc(v.owner || "")}" placeholder="Team or person"></div>
          <div class="field"><label for="af-location">Location</label><input id="af-location" name="location" type="text" maxlength="160" value="${esc(v.location || "")}" placeholder="HQ — server room"></div>
          <div class="field"><label for="af-asset_tag">Asset tag</label><input id="af-asset_tag" name="asset_tag" type="text" maxlength="64" value="${esc(v.asset_tag || "")}" placeholder="FIN-LT-0042"></div>
          <div class="field"><label for="af-lifecycle_stage">Lifecycle stage</label><select id="af-lifecycle_stage" name="lifecycle_stage">${["procured", "deployed", "maintenance", "retired"].map((st) => opt(st, { procured: "Procured", deployed: "Deployed", maintenance: "Maintenance", retired: "Retired" }[st], v.lifecycle_stage || "deployed")).join("")}</select></div>
          <div class="field"><label for="af-purchase_date">Purchase date</label><input id="af-purchase_date" name="purchase_date" type="date" value="${esc(v.purchase_date || "")}"></div>
          <div class="field"><label for="af-purchase_cost">Purchase cost</label><input id="af-purchase_cost" name="purchase_cost" type="number" min="0" step="0.01" value="${v.purchase_cost ?? ""}"></div>
          <div class="field"><label for="af-currency">Currency</label><input id="af-currency" name="currency" type="text" maxlength="8" value="${esc(v.currency || "USD")}"></div>
          <div class="field"><label for="af-warranty_expires_at">Warranty expiry</label><input id="af-warranty_expires_at" name="warranty_expires_at" type="date" value="${esc(v.warranty_expires_at || "")}"></div>
          <div class="field"><label for="af-warranty_provider">Warranty provider</label><input id="af-warranty_provider" name="warranty_provider" type="text" maxlength="160" value="${esc(v.warranty_provider || "")}"></div>
          <div class="field span-2"><label for="af-tags">Tags <span class="optional">(comma-separated)</span></label><input id="af-tags" name="tags" type="text" maxlength="500" value="${esc(tags)}" placeholder="production, pci, rack-a2"></div>
          <div class="field span-2"><label for="af-notes">Notes</label><textarea id="af-notes" name="notes" maxlength="5000" placeholder="Ownership, maintenance windows, context…">${esc(v.notes || "")}</textarea></div>
        </div>
      </form>`;
  }

  AW.actions.openAssetForm = function openAssetForm(asset) {
    const editing = Boolean(asset && asset.id);
    openModal({
      title: editing ? `Edit ${asset.name}` : "Add asset manually",
      kicker: editing ? "" : '<span class="chip blue sm">Manual inventory</span>',
      wide: true,
      body: assetFields(asset),
      footer: `<button class="btn secondary" type="button" data-close-modal>Cancel</button><button class="btn primary" type="submit" form="asset-form" id="asset-save">${icon("check", 16)} ${editing ? "Save changes" : "Add asset"}</button>`,
      onMount(modal) {
        const form = $("#asset-form", modal);
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const errEl = $("#asset-form-error", modal);
          const showError = (msg) => { errEl.textContent = msg; errEl.classList.remove("hidden"); errEl.scrollIntoView({ block: "nearest" }); };
          errEl.classList.add("hidden");
          if (!form.reportValidity()) return;
          const fd = new FormData(form);
          const payload = {
            name: String(fd.get("name") || "").trim(),
            hostname: String(fd.get("hostname") || "").trim(),
            ip: String(fd.get("ip") || "").trim(),
            mac: String(fd.get("mac") || "").trim(),
            vendor: String(fd.get("vendor") || "").trim(),
            os_name: String(fd.get("os_name") || "").trim(),
            os_version: String(fd.get("os_version") || "").trim(),
            device_type: String(fd.get("device_type") || "unknown"),
            criticality: String(fd.get("criticality") || "medium"),
            owner: String(fd.get("owner") || "").trim(),
            location: String(fd.get("location") || "").trim(),
            asset_tag: String(fd.get("asset_tag") || "").trim(),
            lifecycle_stage: String(fd.get("lifecycle_stage") || "deployed"),
            purchase_date: String(fd.get("purchase_date") || "") || null,
            purchase_cost: String(fd.get("purchase_cost") || "").trim() ? Number(fd.get("purchase_cost")) : null,
            currency: String(fd.get("currency") || "USD").trim().toUpperCase() || "USD",
            warranty_expires_at: String(fd.get("warranty_expires_at") || "") || null,
            warranty_provider: String(fd.get("warranty_provider") || "").trim(),
            tags: String(fd.get("tags") || "").split(",").map((t) => t.trim()).filter(Boolean),
            notes: String(fd.get("notes") || ""),
          };
          if (!payload.name) return showError("Display name is required.");
          const btn = $("#asset-save", modal);
          setButtonBusy(btn, true, editing ? "Saving…" : "Adding…");
          try {
            if (editing) {
              await api(`/api/assets/${asset.id}`, { method: "PATCH", body: payload });
              closeModal();
              toast("Asset updated.");
              refreshShell();
              rerender();
            } else {
              const created = await api("/api/assets", { method: "POST", body: payload });
              closeModal();
              toast("Asset added.");
              refreshShell();
              if (AW.state.route && ["assets", "mobile"].includes(AW.state.route.name)) rerender();
              else AW.navigate(`#/assets/${created.id}`);
            }
          } catch (err) {
            showError(AW.errorMessage(err));
            setButtonBusy(btn, false);
          }
        });
      },
    });
  };

  AW.actions.confirmDeleteAsset = function confirmDeleteAsset(asset) {
    openConfirm({
      title: `Delete ${asset.name}?`,
      message: "This permanently removes the asset, its software inventory, and all of its vulnerability findings. Scan history is kept. This cannot be undone.",
      confirmLabel: "Delete asset",
      danger: true,
      onConfirm: async () => {
        await api(`/api/assets/${asset.id}`, { method: "DELETE" });
        closeModal();
        toast("Asset deleted.");
        refreshShell();
        AW.navigate("#/assets");
      },
    });
  };

  // ====================================================================== Target form

  AW.actions.openTargetForm = async function openTargetForm(target) {
    const editing = Boolean(target && target.id);
    const t = target || { name: "", cidr: "", description: "", authorized: false, enabled: true, scan_mode: "network", credential_profile_id: null };
    let credentials = [];
    try {
      const result = await api("/api/credentials");
      credentials = result.items || [];
    } catch (_err) {
      credentials = [];
    }
    const mode = t.scan_mode || "network";
    const credOptions = credentials.map((c) => `<option value="${c.id}" ${Number(t.credential_profile_id) === c.id ? "selected" : ""}>${esc(c.name)} — ${esc(c.kind === "domain" ? "AD / WinRM" : "SSH")} (${esc(c.username)})</option>`).join("");
    openModal({
      title: editing ? `Edit ${t.name}` : "Add scan target",
      body: `
        <form id="target-form" novalidate>
          <div id="target-form-error" class="form-error hidden" role="alert"></div>
          <div class="form-grid">
            <div class="field span-2"><label for="tf-name">Target name <span class="muted">(required)</span></label><input id="tf-name" name="name" type="text" maxlength="120" required value="${esc(t.name)}" placeholder="e.g. Office LAN, DMZ web server, Lab switch"></div>
            <div class="field span-2"><label for="tf-cidr">IPv4 address or CIDR range</label><input id="tf-cidr" name="cidr" type="text" class="mono" maxlength="64" required value="${esc(t.cidr)}" placeholder="192.168.1.0/24 or 192.168.1.10" spellcheck="false"><span class="hint">Single IPv4 address, or a CIDR range of /16 (65,536 addresses) or smaller — for example /16, /22, /23, /24, /25, /26, /27, /28, /29, /30, /31, /32. IPv6 is not supported.</span></div>
            <div class="field span-2"><label for="tf-description">Description <span class="optional">(optional)</span></label><textarea id="tf-description" name="description" maxlength="500" placeholder="What this range covers and why it is in scope.">${esc(t.description || "")}</textarea></div>
            <div class="field span-2">
              <label for="tf-scan-mode">Collection method</label>
              <select id="tf-scan-mode" name="scan_mode">
                <option value="network" ${mode === "network" ? "selected" : ""}>Network only (unauthenticated Nmap + service probes)</option>
                <option value="authenticated" ${mode === "authenticated" ? "selected" : ""}>Authenticated inside-machine scan (AD domain WinRM / SSH)</option>
              </select>
              <span class="hint">Authenticated scanning collects hardware, OS, installed software, and hotfixes from inside each host using a read-only domain or SSH credential profile.</span>
            </div>
            <div class="field span-2 ${mode === "authenticated" ? "" : "hidden"}" id="tf-credential-field">
              <label for="tf-credential">Domain / SSH credential profile <span class="muted">(required for authenticated scans)</span></label>
              <select id="tf-credential" name="credential_profile_id">
                <option value="">Select a credential profile…</option>
                ${credOptions}
              </select>
              <span class="hint">Create credentials in Settings → Domain &amp; SSH credentials. Secrets are encrypted at rest and never returned by the API.</span>
            </div>
            <div class="field span-2">
              <label class="check" style="padding:11px 12px;border:1px solid var(--border);border-radius:10px;background:var(--surface-2)">
                <input id="tf-authorized" name="authorized" type="checkbox" ${t.authorized ? "checked" : ""}>
                <span><strong>I own this network/devices or have explicit authorization to test them.</strong><span class="hint">PolarNet only scans targets with confirmed authorization. Only scan systems you are responsible for or have written permission to assess.</span></span>
              </label>
            </div>
            <div class="field span-2">
              <label class="check"><input id="tf-enabled" name="enabled" type="checkbox" ${t.enabled ? "checked" : ""}><span><strong>Enabled for scheduled and bulk scans</strong><span class="hint">Disable to keep the target without including it in daily scans.</span></span></label>
            </div>
          </div>
        </form>`,
      footer: `<button class="btn secondary" type="button" data-close-modal>Cancel</button><button class="btn primary" type="submit" form="target-form" id="target-save">${icon("check", 16)} ${editing ? "Save changes" : "Add target"}</button>`,
      onMount(modal) {
        const form = $("#target-form", modal);
        const modeSelect = $("#tf-scan-mode", modal);
        const credField = $("#tf-credential-field", modal);
        modeSelect.addEventListener("change", () => {
          credField.classList.toggle("hidden", modeSelect.value !== "authenticated");
        });
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const errEl = $("#target-form-error", modal);
          const showError = (msg) => { errEl.textContent = msg; errEl.classList.remove("hidden"); errEl.scrollIntoView({ block: "nearest" }); };
          errEl.classList.add("hidden");
          if (!form.reportValidity()) return;
          const credValue = String(form.elements.credential_profile_id.value || "");
          const payload = {
            name: String(form.elements.name.value || "").trim(),
            cidr: String(form.elements.cidr.value || "").trim(),
            description: String(form.elements.description.value || "").trim(),
            authorized: form.elements.authorized.checked,
            enabled: form.elements.enabled.checked,
            scan_mode: form.elements.scan_mode.value,
            credential_profile_id: credValue ? Number(credValue) : null,
          };
          if (!payload.name) return showError("Target name is required.");
          if (!payload.authorized) return showError("You must confirm that you own or are authorized to scan this target.");
          if (payload.scan_mode === "authenticated" && !payload.credential_profile_id) return showError("Choose a domain or SSH credential profile for authenticated scanning.");
          const btn = $("#target-save", modal);
          setButtonBusy(btn, true, editing ? "Saving…" : "Adding…");
          try {
            if (editing) await api(`/api/targets/${t.id}`, { method: "PATCH", body: payload });
            else await api("/api/targets", { method: "POST", body: payload });
            closeModal();
            toast(editing ? "Target updated." : "Target added. You can run a scan now.");
            refreshShell();
            if (AW.state.route && AW.state.route.name === "targets") rerender();
            else AW.navigate("#/targets");
          } catch (err) {
            showError(AW.errorMessage(err));
            setButtonBusy(btn, false);
          }
        });
      },
    });
  };

  AW.actions.confirmDeleteTarget = function confirmDeleteTarget(target) {
    openConfirm({
      title: `Delete target “${target.name}”?`,
      message: `The target ${target.cidr} will no longer be scanned. Existing assets and scan history are kept. Queued scans for this target will be cancelled.`,
      confirmLabel: "Delete target",
      danger: true,
      onConfirm: async () => {
        await api(`/api/targets/${target.id}`, { method: "DELETE" });
        closeModal();
        toast("Target deleted.");
        refreshShell();
        rerender();
      },
    });
  };

  // ====================================================================== Scans

  AW.actions.scanTarget = async function scanTarget(targetId, button) {
    setButtonBusy(button, true, "Queueing…");
    try {
      await api(`/api/targets/${targetId}/scan`, { method: "POST", body: {} });
      const workerAlive = Boolean(AW.state.dashboard?.background?.worker_alive);
      toast(workerAlive ? "Scan queued. Results will appear as soon as it finishes." : "Scan queued. Note: the background worker is not running, so it will stay queued.", workerAlive ? "success" : "info");
      await refreshShell();
      rerender();
    } catch (err) {
      toastError(err);
      setButtonBusy(button, false);
    }
  };

  AW.actions.scanAll = async function scanAll(button) {
    setButtonBusy(button, true, "Queueing…");
    try {
      const result = await api("/api/scans", { method: "POST", body: {} });
      const queued = (result.scans || []).length;
      const skipped = result.skipped_pending || 0;
      const workerAlive = Boolean(AW.state.dashboard?.background?.worker_alive);
      toast(`Queued ${queued} scan${queued === 1 ? "" : "s"}${skipped ? ` (${skipped} already pending)` : ""}.${workerAlive ? "" : " The background worker is not running."}`, workerAlive ? "success" : "info");
      await refreshShell();
      rerender();
    } catch (err) {
      toastError(err);
      setButtonBusy(button, false);
    }
  };

  // ====================================================================== Reports

  AW.actions.generateReport = async function generateReport(send, button) {
    setButtonBusy(button, true, send ? "Generating & sending…" : "Generating…");
    try {
      const report = await api("/api/reports/run", { method: "POST", body: { send: Boolean(send) } });
      if (send) {
        const overall = report.delivery?.overall;
        if (overall === "sent") toast("Report generated and sent.");
        else if (overall === "not_configured") toast("Report generated. No delivery channels are configured yet.", "info");
        else if (overall === "partial") toast("Report generated; at least one delivery channel failed. See report details.", "info");
        else toast("Report generated, but delivery failed. See report details for the error.", "error");
      } else {
        toast("Report generated.");
      }
      refreshShell();
      AW.navigate(`#/reports/${report.id}`);
    } catch (err) {
      toastError(err);
      setButtonBusy(button, false);
    }
  };

  AW.actions.sendReport = async function sendReport(reportId, button) {
    setButtonBusy(button, true, "Sending…");
    try {
      const report = await api(`/api/reports/${reportId}/send`, { method: "POST", body: {} });
      const overall = report.delivery?.overall;
      if (overall === "sent") toast("Report sent to all configured channels.");
      else if (overall === "not_configured") toast("No delivery channels are configured. Add email, Slack, or webhook in Settings.", "info");
      else if (overall === "partial") toast("Some channels failed. See the delivery card for details.", "info");
      else toast("Delivery failed. See the delivery card for details.", "error");
      await refreshShell();
      rerender();
    } catch (err) {
      toastError(err);
      setButtonBusy(button, false);
    }
  };

  // ====================================================================== Settings & agent tokens

  function showFormError(view, message) {
    let box = $("#settings-error", view);
    if (!box) {
      box = document.createElement("div");
      box.id = "settings-error";
      box.className = "form-error";
      box.setAttribute("role", "alert");
      box.style.maxWidth = "1020px";
      const form = $("#settings-form", view);
      form.parentNode.insertBefore(box, form);
    }
    box.textContent = message;
    box.classList.remove("hidden");
    box.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  AW.actions.bindSettings = function bindSettings(view) {
    const form = $("#settings-form", view);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const old = $("#settings-error", view);
      if (old) old.remove();
      if (!form.reportValidity()) return showFormError(view, "Please fill in all required fields with valid values.");
      const el = form.elements;
      const num = (name) => Number(el[name].value);
      const str = (name) => String(el[name].value || "").trim();
      const payload = {
        organization_name: str("organization_name"),
        timezone: str("timezone"),
        daily_scan_enabled: el.daily_scan_enabled.checked,
        scan_time: String(el.scan_time.value || ""),
        daily_report_enabled: el.daily_report_enabled.checked,
        report_time: String(el.report_time.value || ""),
        scan_top_ports: num("scan_top_ports"),
        scan_retention_days: num("scan_retention_days"),
        report_retention_days: num("report_retention_days"),
        resolved_finding_retention_days: num("resolved_finding_retention_days"),
        nvd_lookup_enabled: el.nvd_lookup_enabled.checked,
        application_lookup_budget: num("application_lookup_budget"),
        osv_lookup_enabled: el.osv_lookup_enabled.checked,
        smtp_host: str("smtp_host"),
        smtp_port: num("smtp_port"),
        smtp_username: str("smtp_username"),
        smtp_from: str("smtp_from"),
        smtp_to: str("smtp_to"),
        smtp_tls: String(el.smtp_tls.value || "starttls"),
        base_url: str("base_url"),
      };
      if (!payload.organization_name) return showFormError(view, "Organization name cannot be empty.");
      if (!payload.timezone) return showFormError(view, "Timezone is required (for example UTC or Europe/Berlin).");
      if (!Number.isFinite(payload.scan_top_ports) || payload.scan_top_ports < 10 || payload.scan_top_ports > 1000) return showFormError(view, "Nmap top ports must be between 10 and 1000.");
      if (!Number.isInteger(payload.application_lookup_budget) || payload.application_lookup_budget < 1 || payload.application_lookup_budget > 500) return showFormError(view, "NVD application lookups per scan must be a whole number between 1 and 500.");
      if (![payload.scan_retention_days, payload.report_retention_days, payload.resolved_finding_retention_days].every((v) => Number.isInteger(v) && v >= 0 && v <= 3650)) return showFormError(view, "Retention days must be whole numbers between 0 and 3650.");
      if (!Number.isFinite(payload.smtp_port) || payload.smtp_port < 1 || payload.smtp_port > 65535) return showFormError(view, "SMTP port must be between 1 and 65535.");
      ["nvd_api_key", "smtp_password", "slack_webhook_url", "webhook_url"].forEach((name) => {
        const clear = el[`clear_${name}`];
        if (clear && clear.checked) { payload[name] = null; return; }
        const value = str(name);
        if (value) payload[name] = value;
      });
      const btn = $("#settings-save", view);
      setButtonBusy(btn, true, "Saving…");
      btn.scrollIntoView({ block: "nearest" });
      try {
        await api("/api/settings", { method: "PUT", body: payload });
        toast("Settings saved.");
        refreshShell();
        rerender();
      } catch (err) {
        showFormError(view, AW.errorMessage(err));
        setButtonBusy(btn, false);
      }
    });

    view.onclick = async (event) => {
      const actionBtn = event.target.closest("[data-action]");
      if (actionBtn) {
        const action = actionBtn.dataset.action;
        if (action === "revoke-others") {
          setButtonBusy(actionBtn, true, "Signing out…");
          try {
            const result = await api("/api/sessions/revoke-others", { method: "POST", body: {} });
            const count = result.revoked || 0;
            toast(`Signed out ${count} other session${count === 1 ? "" : "s"}.`);
          } catch (err) {
            toastError(err);
          } finally {
            setButtonBusy(actionBtn, false);
          }
          return;
        }
        if (action === "test-email" || action === "test-slack" || action === "test-webhook") {
          const labels = { "test-email": "Sending…", "test-slack": "Sending…", "test-webhook": "Sending…" };
          setButtonBusy(actionBtn, true, labels[action]);
          try {
            let result;
            if (action === "test-email") result = await api("/api/settings/test-email", { method: "POST", body: {} });
            else result = await api("/api/settings/test-webhook", { method: "POST", body: { kind: action === "test-slack" ? "slack" : "webhook" } });
            toast(result.detail || "Test delivered.");
          } catch (err) {
            toastError(err);
          } finally {
            setButtonBusy(actionBtn, false);
          }
        }
        return;
      }
      const revokeBtn = event.target.closest("[data-revoke-token]");
      if (revokeBtn) {
        const token = (AW.state.agentTokens || []).find((t) => t.id === Number(revokeBtn.dataset.revokeToken));
        if (token) AW.actions.confirmRevokeToken(token);
        return;
      }
      if (event.target.closest("#agent-token-create")) {
        AW.actions.createAgentToken(event.target.closest("#agent-token-create"));
      }
      if (event.target.closest("#credential-create")) {
        AW.actions.createCredential(event.target.closest("#credential-create"));
        return;
      }
      const testBtn = event.target.closest("[data-test-credential]");
      if (testBtn) {
        AW.actions.testCredential(Number(testBtn.dataset.testCredential));
        return;
      }
      const deleteBtn = event.target.closest("[data-delete-credential]");
      if (deleteBtn) {
        AW.actions.deleteCredential(Number(deleteBtn.dataset.deleteCredential));
        return;
      }
    };

    const nameInput = $("#agent-token-name", view);
    if (nameInput) nameInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") { event.preventDefault(); AW.actions.createAgentToken($("#agent-token-create", view)); }
    });

    AW.actions.loadAgentTokens();
    AW.actions.loadCredentials();
  };

  // ====================================================================== Domain / SSH credentials

  AW.actions.loadCredentials = async function loadCredentials() {
    const body = $("#credentials-body");
    if (!body) return;
    try {
      const data = await api("/api/credentials");
      const items = data.items || [];
      AW.state.credentials = items;
      if (!items.length) {
        body.innerHTML = '<p class="hint" style="margin:0">No domain or SSH credential profiles yet. Add a least-privilege read-only account below, then choose it when creating an authenticated scan target.</p>';
        return;
      }
      body.innerHTML = `<div class="table-wrap"><table class="table compact">
        <thead><tr><th>Profile</th><th>Protocol</th><th>Identity</th><th>Last used</th><th class="right">Actions</th></tr></thead>
        <tbody>${items.map((c) => `<tr>
          <td><span class="cell-main">${esc(c.name)}</span>${c.notes ? `<span class="cell-sub">${esc(truncate(c.notes, 80))}</span>` : ""}</td>
          <td><span class="chip ${c.kind === "domain" ? "blue" : "teal"} sm">${c.kind === "domain" ? "AD / WinRM" : "SSH"}</span> <span class="chip neutral sm">${esc(c.method)}</span></td>
          <td><span class="mono small">${c.domain ? esc(c.domain) + "\\" : ""}${esc(c.username)}</span></td>
          <td><span class="cell-sub nowrap">${c.last_used_at ? esc(fmtDate(c.last_used_at)) : "Never"}</span></td>
          <td class="right"><div class="cell-actions">
            <button class="btn secondary sm" type="button" data-test-credential="${c.id}">${icon("scan", 14)} Test</button>
            <button class="btn danger-ghost sm icon-only" type="button" title="Delete credential" aria-label="Delete ${esc(c.name)}" data-delete-credential="${c.id}">${icon("trash", 14)}</button>
          </div></td>
        </tr>`).join("")}</tbody></table></div>`;
    } catch (err) {
      body.innerHTML = `<p class="error-text" style="margin:0">${esc(AW.errorMessage(err))}</p>`;
    }
  };

  AW.actions.createCredential = async function createCredential(button) {
    const form = $("#credential-form");
    if (!form) return;
    if (!form.reportValidity()) return;
    const el = form.elements;
    const payload = {
      name: String(el.cred_name.value || "").trim(),
      kind: String(el.cred_kind.value || "domain"),
      method: String(el.cred_method.value || "ntlm"),
      username: String(el.cred_username.value || "").trim(),
      domain: String(el.cred_domain.value || "").trim(),
      secret: String(el.cred_secret.value || ""),
      notes: String(el.cred_notes.value || "").trim(),
    };
    if (!payload.name || !payload.username || !payload.secret) {
      toast("Name, username, and password/key are required.", "error");
      return;
    }
    setButtonBusy(button, true, "Saving…");
    try {
      await api("/api/credentials", { method: "POST", body: payload });
      form.reset();
      syncCredentialMethod(form);
      toast("Credential profile saved encrypted on this server.");
      AW.actions.loadCredentials();
      rerender();
    } catch (err) {
      toastError(err);
    } finally {
      setButtonBusy(button, false);
    }
  };

  function syncCredentialMethod(form) {
    const kind = String(form.elements.cred_kind.value || "domain");
    const select = form.elements.cred_method;
    const options = kind === "domain"
      ? [["ntlm", "NTLM (AD domain account)"], ["kerberos", "Kerberos (requires krb5 on server)"]]
      : [["password", "Password"], ["key", "SSH private key (PEM)"]];
    select.innerHTML = options.map(([value, label]) => `<option value="${value}">${label}</option>`).join("");
    form.elements.cred_secret.placeholder = kind === "domain" ? "Domain account password" : "SSH password or PEM private key";
    form.elements.cred_secret.type = kind === "domain" || select.value === "password" ? "password" : "text";
    $("#credential-domain-field").classList.toggle("hidden", kind !== "domain");
  }

  AW.actions.bindCredentialForm = function bindCredentialForm() {
    const form = $("#credential-form");
    if (!form) return;
    syncCredentialMethod(form);
    form.elements.cred_kind.addEventListener("change", () => syncCredentialMethod(form));
    form.elements.cred_method.addEventListener("change", () => {
      form.elements.cred_secret.type = form.elements.cred_kind.value === "domain" || form.elements.cred_method.value === "password" ? "password" : "text";
    });
  };

  AW.actions.deleteCredential = async function deleteCredential(profileId) {
    const profile = (AW.state.credentials || []).find((c) => c.id === profileId);
    openConfirm({
      title: `Delete credential “${profile ? profile.name : profileId}”?`,
      message: "The encrypted secret will be removed. Targets using this credential will fall back to network-only scanning.",
      confirmLabel: "Delete credential",
      danger: true,
      onConfirm: async () => {
        await api(`/api/credentials/${profileId}`, { method: "DELETE" });
        closeModal();
        toast("Credential profile deleted.");
        AW.actions.loadCredentials();
        rerender();
      },
    });
  };

  AW.actions.testCredential = async function testCredential(profileId) {
    const profile = (AW.state.credentials || []).find((c) => c.id === profileId);
    openModal({
      title: `Test ${profile ? profile.name : "credential"}`,
      body: `
        <form id="credential-test-form" novalidate>
          <div id="credential-test-error" class="form-error hidden" role="alert"></div>
          <div class="form-grid">
            <div class="field"><label for="ct-host">Host IP or name</label><input id="ct-host" name="host" type="text" required placeholder="192.168.1.10" spellcheck="false"></div>
            <div class="field"><label for="ct-port">Port <span class="optional">(optional)</span></label><input id="ct-port" name="port" type="number" min="1" max="65535" placeholder="${profile && profile.kind === "domain" ? "5985 / 5986" : "22"}"></div>
          </div>
          <div id="credential-test-result" class="info-banner hidden" style="margin-top:12px"></div>
        </form>`,
      footer: `<button class="btn secondary" type="button" data-close-modal>Close</button><button class="btn primary" type="submit" form="credential-test-form" id="credential-test-run">${icon("scan", 15)} Run read-only test</button>`,
      onMount(modal) {
        const form = $("#credential-test-form", modal);
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const errEl = $("#credential-test-error", modal);
          const resultEl = $("#credential-test-result", modal);
          errEl.classList.add("hidden");
          resultEl.classList.add("hidden");
          const btn = $("#credential-test-run", modal);
          const portRaw = String(form.elements.port.value || "").trim();
          setButtonBusy(btn, true, "Connecting…");
          try {
            const result = await api(`/api/credentials/${profileId}/test`, {
              method: "POST",
              body: { host: String(form.elements.host.value || "").trim(), port: portRaw ? Number(portRaw) : null },
            });
            resultEl.innerHTML = `${icon("check", 17)}<div><strong>Connected to ${esc(result.host)} via ${esc(result.source)}.</strong><span class="cell-sub">${esc([result.hostname, result.os_name, result.os_version].filter(Boolean).join(" · ") || "Host reachable")} · ${result.packages_found} application${result.packages_found === 1 ? "" : "s"}, ${result.hotfixes_found} hotfix${result.hotfixes_found === 1 ? "" : "es"}${result.warnings && result.warnings.length ? ` · ${result.warnings.length} warning(s)` : ""}</span></div>`;
            resultEl.classList.remove("hidden");
            AW.actions.loadCredentials();
          } catch (err) {
            errEl.textContent = AW.errorMessage(err);
            errEl.classList.remove("hidden");
          } finally {
            setButtonBusy(btn, false);
          }
        });
      },
    });
  };

  AW.actions.loadAgentTokens = async function loadAgentTokens() {
    const body = $("#agent-tokens-body");
    if (!body) return;
    try {
      const data = await api("/api/agent-tokens");
      const tokens = data.items || [];
      AW.state.agentTokens = tokens;
      if (!tokens.length) {
        body.innerHTML = '<p class="hint" style="margin:0">No agent tokens yet. Create one for each host you want to enroll.</p>';
        return;
      }
      body.innerHTML = `<div class="table-wrap"><table class="table compact">
        <thead><tr><th>Name</th><th>Token prefix</th><th>Created</th><th>Last used</th><th>State</th><th class="right">Action</th></tr></thead>
        <tbody>${tokens.map((t) => `<tr>
          <td><span class="cell-main">${esc(t.name)}</span></td>
          <td><span class="token-prefix">${esc(t.token_prefix)}…</span></td>
          <td><span class="cell-sub nowrap">${esc(fmtDate(t.created_at))}</span></td>
          <td><span class="cell-sub nowrap">${t.last_used_at ? esc(fmtDate(t.last_used_at)) : "Never"}</span></td>
          <td><span class="chip ${t.active ? "green" : "neutral"} sm">${t.active ? "Active" : "Revoked"}</span>${t.revoked_at ? `<span class="cell-sub">${esc(fmtDate(t.revoked_at))}</span>` : ""}</td>
          <td class="right">${t.active ? `<button class="btn danger-ghost sm" type="button" data-revoke-token="${t.id}">${icon("trash", 14)} Revoke</button>` : '<span class="muted small">—</span>'}</td>
        </tr>`).join("")}</tbody></table></div>`;
    } catch (err) {
      body.innerHTML = `<p class="error-text" style="margin:0">${esc(AW.errorMessage(err))}</p>`;
    }
  };

  AW.actions.createAgentToken = async function createAgentToken(button) {
    const input = $("#agent-token-name");
    if (!input) return;
    const name = input.value.trim();
    if (!name) { toast("Enter a name for the token, such as the hostname.", "error"); input.focus(); return; }
    setButtonBusy(button, true, "Creating…");
    try {
      const created = await api("/api/agent-tokens", { method: "POST", body: { name } });
      input.value = "";
      setButtonBusy(button, false);
      toast("Agent token created.");
      AW.actions.loadAgentTokens();
      const origin = window.location.origin;
      openModal({
        title: "Copy your agent token",
        kicker: `<span class="chip green sm">${esc(created.name)}</span>`,
        body: `
          <div class="info-banner warn">${icon("alert", 18)}<div><strong>This token is shown only once.</strong> Store it securely (for example in <span class="mono">/etc/polarnet-agent.env</span> with mode 600). If you lose it, revoke it and create a new one.</div></div>
          <div class="token-box"><code id="new-agent-token">${esc(created.token)}</code><button class="icon-btn" type="button" id="copy-new-token" title="Copy token" aria-label="Copy token">${icon("copy", 17)}</button></div>
          <div class="detail-block mt-16"><h4>Agent environment file</h4>
            <pre class="code-block">POLARNET_URL=${esc(origin)}
POLARNET_TOKEN=${esc(created.token)}</pre>
          </div>`,
        footer: `<button class="btn primary" type="button" data-close-modal>Done</button>`,
        onMount(modal) {
          const copyBtn = $("#copy-new-token", modal);
          copyBtn.addEventListener("click", async () => {
            const ok = await AW.copyText(created.token);
            if (ok) toast("Token copied to clipboard.");
            else toast("Could not copy automatically — select and copy the token manually.", "info");
          });
        },
      });
    } catch (err) {
      toastError(err);
      setButtonBusy(button, false);
    }
  };

  AW.actions.confirmRevokeToken = function confirmRevokeToken(token) {
    openConfirm({
      title: `Revoke token “${token.name}”?`,
      message: "Hosts using this token will no longer be able to report inventory. This cannot be undone. You can create a new token at any time.",
      confirmLabel: "Revoke token",
      danger: true,
      onConfirm: async () => {
        await api(`/api/agent-tokens/${token.id}`, { method: "DELETE" });
        closeModal();
        toast("Agent token revoked.");
        AW.actions.loadAgentTokens();
      },
    });
  };
})();
