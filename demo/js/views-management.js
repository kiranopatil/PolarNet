/* PolarNet dashboard — software licensing (SAM) and procurement/contracts pages. */
(function () {
  "use strict";

  const AW = window.AW;
  const {
    $, esc, icon, fmtDate, relativeTime, titleCase, api, setHeader, isCurrent,
  } = AW;

  function emptyState({ iconName = "inbox", title, text, actions = "" }) {
    return `<div class="empty">
      <div class="empty-icon">${icon(iconName, 22)}</div>
      <h3 class="empty-title">${esc(title)}</h3>
      <p class="empty-text">${esc(text)}</p>
      ${actions ? `<div class="empty-actions">${actions}</div>` : ""}
    </div>`;
  }

  function statusChip(status) {
    const map = {
      compliant: ["green", "Compliant"],
      over_deployed: ["red", "Over-deployed"],
      expired: ["red", "Expired"],
      expiring: ["amber", "Expiring soon"],
      unused: ["neutral", "Unused"],
      active: ["green", "Active"],
      cancelled: ["neutral", "Cancelled"],
      no_end_date: ["blue", "No end date"],
      paid: ["green", "Paid"],
      draft: ["neutral", "Draft"],
      ordered: ["blue", "Ordered"],
      received: ["green", "Received"],
    };
    const [cls, label] = map[status] || ["neutral", titleCase(String(status || "").replace(/_/g, " "))];
    return `<span class="chip ${cls} sm">${esc(label)}</span>`;
  }

  function money(value, currency) {
    if (value == null) return "—";
    const cur = currency || "USD";
    try { return new Intl.NumberFormat(undefined, { style: "currency", currency: cur, maximumFractionDigits: 2 }).format(Number(value)); }
    catch (_err) { return `${Number(value).toLocaleString()} ${cur}`; }
  }

  function statCard(label, value, meta, iconName, tone = "") {
    return `<div class="card stat">
      <div class="stat-top"><span class="stat-label">${esc(label)}</span><span class="stat-icon ${tone}">${icon(iconName, 18)}</span></div>
      <div class="stat-value">${esc(value)}</div>
      <div class="stat-meta">${meta}</div>
    </div>`;
  }

  // ====================================================================== Software licensing / SAM

  AW.pages.licensing = {
    title: "Software licensing",
    render: async (_parsed, seq) => {
      const view = $("#view");
      const [data, usageData] = await Promise.all([
        api("/api/licenses"),
        api("/api/usage?limit=100").catch(() => ({ items: [] })),
      ]);
      if (!isCurrent(seq)) return;
      const items = data.items || [];
      const summary = data.summary || {};
      const unlicensed = data.unlicensed || [];
      const usage = usageData.items || [];
      const canManageSoftware = AW.can("manage_software");

      setHeader("Software licensing", "Software asset management: reconcile entitlements against installed software and observed usage.", `
        <a class="btn secondary" href="/api/exports/licenses.csv" download>${icon("download", 16)} Export licences CSV</a>
        ${canManageSoftware ? `<button class="btn primary" type="button" data-action="add-license">${icon("plus", 16)} Add licence</button>` : ""}`);
      $("#page-actions").onclick = (event) => {
        if (event.target.closest('[data-action="add-license"]')) AW.actions.openLicenseForm(null);
      };

      const licRows = items.map((lic) => `
        <tr>
          <td>
            <span class="cell-main">${esc(lic.software_name)}</span>
            <span class="cell-sub">${esc(lic.vendor || "")}${lic.vendor ? " · " : ""}${esc(titleCase(String(lic.license_type || "other").replace(/_/g, " ")))}</span>
          </td>
          <td class="shrink">${statusChip(lic.status)}</td>
          <td class="right">${lic.seats != null ? lic.seats : "∞"}</td>
          <td class="right">${lic.installed_count}</td>
          <td class="right">${lic.used_count}</td>
          <td class="shrink">${lic.compliance_gap > 0 ? `<span class="chip red sm">+${lic.compliance_gap} over</span>` : '<span class="muted small">—</span>'}</td>
          <td class="shrink">
            <span class="cell-main">${esc(lic.expires_at || "—")}</span>
            ${lic.days_until_expiry != null ? `<span class="cell-sub">${lic.days_until_expiry < 0 ? `${Math.abs(lic.days_until_expiry)}d ago` : `in ${lic.days_until_expiry}d`}</span>` : ""}
          </td>
          <td class="right">${lic.total_cost != null ? esc(money(lic.total_cost, lic.currency)) : "—"}</td>
          <td class="shrink"><div class="cell-actions">${canManageSoftware ? `
            <button class="btn secondary sm icon-only" type="button" title="Edit licence" data-edit-license="${lic.id}">${icon("edit", 15)}</button>
            <button class="btn danger-ghost sm icon-only" type="button" title="Delete licence" data-delete-license="${lic.id}">${icon("trash", 15)}</button>` : '<span class="muted small">View only</span>'}</div></td>
        </tr>`).join("");

      const unlicensedRows = unlicensed.map((u) => `
        <tr>
          <td><span class="cell-main">${esc(u.name)}</span></td>
          <td class="right">${u.installed_count}</td>
          <td class="right">${u.used_count}</td>
          <td><span class="cell-sub">${u.last_used_at ? esc(fmtDate(u.last_used_at)) : "No usage observed"}</span></td>
        </tr>`).join("");

      const usageRows = usage.slice(0, 50).map((u) => `
        <tr>
          <td><span class="cell-main">${esc(u.asset_name)}</span><span class="cell-sub mono">${esc(u.user_name || "—")}</span></td>
          <td><span class="cell-main">${esc(u.software_name || u.name)}</span><span class="cell-sub mono">${esc(u.executable || "")}</span></td>
          <td class="right">${u.observation_count}</td>
          <td><span class="cell-sub nowrap">${esc(fmtDate(u.last_seen_at))}</span></td>
        </tr>`).join("");

      view.innerHTML = `
        <div class="stat-grid">
          ${statCard("Tracked licences", summary.licenses_total ?? 0, `<span><strong>${summary.seats_total ?? 0}</strong> entitled seats</span><span><strong>${summary.installs_total ?? 0}</strong> active installs</span>`, "key", "teal")}
          ${statCard("Compliance issues", (summary.over_deployed ?? 0) + (summary.expired ?? 0), `<span><strong>${summary.over_deployed ?? 0}</strong> over-deployed</span><span><strong>${summary.expired ?? 0}</strong> expired</span>`, "shield", (summary.over_deployed || summary.expired) ? "red" : "teal")}
          ${statCard("Renewals due (30d)", summary.expiring ?? 0, `<span><strong>${summary.compliant ?? 0}</strong> compliant</span><span><strong>${summary.unused ?? 0}</strong> unused</span>`, "clock", "amber")}
          ${statCard("Utilisation", `${Number(summary.utilization_percent || 0).toFixed(1)}%`, `<span><strong>${summary.used_installs ?? 0}</strong> installs used in ${summary.usage_window_days ?? 30} days</span>`, "chart", "amber")}
        </div>
        ${summary.unlicensed_names ? `<div class="info-banner warn">${icon("alert", 18)}<div><strong>${summary.unlicensed_names} unlicensed software name${summary.unlicensed_names === 1 ? "" : "s"}</strong> observed in inventory. Add entitlements below to track compliance for them.</div></div>` : ""}
        <div class="card mb-18">
          <div class="card-header bordered"><div><h2 class="card-title">${icon("key", 17)} Entitlements &amp; reconciliation</h2><p class="card-sub">Licences are matched to active inventory by software name. Usage counts installations seen by the endpoint agent in the last ${summary.usage_window_days ?? 30} days.</p></div></div>
          ${licRows ? `<div class="table-wrap"><table class="table"><thead><tr><th>Licence</th><th>Status</th><th class="right">Seats</th><th class="right">Installed</th><th class="right">Used</th><th>Gap</th><th>Expiry</th><th class="right">Cost</th><th></th></tr></thead><tbody>${licRows}</tbody></table></div>`
            : emptyState({ iconName: "key", title: "No software licences tracked", text: "Add a licence with its entitled seat count, expiry date, and cost to reconcile against installed inventory and usage observations.", actions: canManageSoftware ? `<button class="btn primary" type="button" data-action="add-license-empty">${icon("plus", 16)} Add licence</button>` : "" })}
        </div>
        <div class="two-col">
          <div class="card">
            <div class="card-header bordered"><div><h2 class="card-title">${icon("alert", 17)} Unlicensed software</h2><p class="card-sub">Software names observed in inventory without a matching entitlement.</p></div></div>
            ${unlicensedRows ? `<div class="table-wrap"><table class="table"><thead><tr><th>Software</th><th class="right">Installed</th><th class="right">Used</th><th>Last used</th></tr></thead><tbody>${unlicensedRows}</tbody></table></div>`
              : emptyState({ iconName: "shield", title: "Inventory fully covered", text: "Every software name currently in active inventory has a matching licence record." })}
          </div>
          <div class="card">
            <div class="card-header bordered"><div><h2 class="card-title">${icon("chart", 17)} Recent usage telemetry</h2><p class="card-sub">Process observations reported by endpoint agents.</p></div></div>
            ${usageRows ? `<div class="table-wrap"><table class="table"><thead><tr><th>Asset / user</th><th>Application</th><th class="right">Samples</th><th>Last seen</th></tr></thead><tbody>${usageRows}</tbody></table></div>`
              : emptyState({ iconName: "server", title: "No usage observations yet", text: "Deploy the endpoint agent (Settings → Agent) to report currently running applications. Usage drives utilisation and unused-licence checks." })}
          </div>
        </div>`;

      view.onclick = (event) => {
        if (event.target.closest('[data-action="add-license-empty"]')) { AW.actions.openLicenseForm(null); return; }
        const edit = event.target.closest("[data-edit-license]");
        if (edit) { const lic = items.find((x) => x.id === Number(edit.dataset.editLicense)); if (lic) AW.actions.openLicenseForm(lic); return; }
        const del = event.target.closest("[data-delete-license]");
        if (del) { const lic = items.find((x) => x.id === Number(del.dataset.deleteLicense)); if (lic) AW.actions.deleteLicense(lic); }
      };
    },
  };

  // ====================================================================== Procurement & contracts

  AW.pages.procurement = {
    title: "Procurement & contracts",
    render: async (_parsed, seq) => {
      const view = $("#view");
      const canManageSoftware = AW.can("manage_software");
      const [contractsData, poData, vendorsData, renewals, lifecycle] = await Promise.all([
        api("/api/contracts"),
        api("/api/purchase-orders"),
        api("/api/vendors"),
        api("/api/renewals?days=60"),
        api("/api/lifecycle").catch(() => ({ summary: {} })),
      ]);
      if (!isCurrent(seq)) return;
      const contracts = contractsData.items || [];
      const orders = poData.items || [];
      const vendors = vendorsData.items || [];
      const renewalItems = renewals.items || [];
      const stages = lifecycle.summary || {};

      setHeader("Procurement & contracts", "Purchase orders, vendors, asset lifecycle, warranties, and contract renewals.", `
        <a class="btn secondary" href="/api/exports/contracts.csv" download>${icon("download", 16)} Contracts CSV</a>
        ${canManageSoftware ? `<button class="btn secondary" type="button" data-action="add-vendor">${icon("plus", 16)} Add vendor</button>
        <button class="btn secondary" type="button" data-action="add-po">${icon("plus", 16)} Add purchase order</button>
        <button class="btn primary" type="button" data-action="add-contract">${icon("plus", 16)} Add contract</button>` : ""}`);
      $("#page-actions").onclick = (event) => {
        const btn = event.target.closest("[data-action]");
        if (!btn) return;
        if (btn.dataset.action === "add-vendor") AW.actions.openVendorForm(null);
        if (btn.dataset.action === "add-po") AW.actions.openPurchaseOrderForm(null);
        if (btn.dataset.action === "add-contract") AW.actions.openContractForm(null);
      };

      const renewalRows = renewalItems.map((item) => `
        <tr>
          <td>${statusChip(item.state === "expired" ? "expired" : "expiring")}</td>
          <td><span class="cell-main">${esc(item.name)}</span><span class="cell-sub">${esc(titleCase(item.kind || ""))}${item.asset_name ? ` · ${esc(item.asset_name)}` : ""}</span></td>
          <td>${esc(item.counterparty || "—")}</td>
          <td class="shrink"><span class="cell-main">${esc(item.date || "—")}</span><span class="cell-sub">${item.days_until < 0 ? `${Math.abs(item.days_until)} days overdue` : `in ${item.days_until} days`}</span></td>
        </tr>`).join("");

      const contractRows = contracts.map((c) => `
        <tr>
          <td><span class="cell-main">${esc(c.name)}</span><span class="cell-sub">${esc(c.contract_number || "")}${c.contract_number ? " · " : ""}${esc(titleCase(c.contract_type || "other"))}</span></td>
          <td>${statusChip(c.state)}</td>
          <td><span class="cell-sub">${esc(c.vendor_name || "—")}${c.asset_name ? `<br>${esc(c.asset_name)}` : ""}</span></td>
          <td class="shrink"><span class="cell-main">${esc(c.end_date || "—")}</span>${c.auto_renew ? '<span class="cell-sub">Auto-renews</span>' : ""}</td>
          <td class="right">${c.cost != null ? esc(money(c.cost, c.currency)) : "—"}</td>
          <td class="shrink"><div class="cell-actions">${canManageSoftware ? `
            <button class="btn secondary sm icon-only" type="button" title="Edit contract" data-edit-contract="${c.id}">${icon("edit", 15)}</button>
            <button class="btn danger-ghost sm icon-only" type="button" title="Delete contract" data-delete-contract="${c.id}">${icon("trash", 15)}</button>` : '<span class="muted small">View only</span>'}</div></td>
        </tr>`).join("");

      const poRows = orders.map((po) => `
        <tr>
          <td><span class="cell-main mono">${esc(po.po_number)}</span><span class="cell-sub">${esc(po.description || "")}</span></td>
          <td>${statusChip(po.status)}</td>
          <td><span class="cell-sub">${esc(po.vendor_name || "—")}${po.asset_name ? `<br>${esc(po.asset_name)}` : ""}</span></td>
          <td class="shrink"><span class="cell-main">${esc(po.order_date || "—")}</span><span class="cell-sub">${po.expected_date ? `Expected ${esc(po.expected_date)}` : ""}</span></td>
          <td class="right">${po.total_cost != null ? esc(money(po.total_cost, po.currency)) : "—"}</td>
          <td class="shrink"><div class="cell-actions">${canManageSoftware ? `
            <button class="btn secondary sm icon-only" type="button" title="Edit purchase order" data-edit-po="${po.id}">${icon("edit", 15)}</button>
            <button class="btn danger-ghost sm icon-only" type="button" title="Delete purchase order" data-delete-po="${po.id}">${icon("trash", 15)}</button>` : '<span class="muted small">View only</span>'}</div></td>
        </tr>`).join("");

      const vendorRows = vendors.map((v) => `
        <tr>
          <td><span class="cell-main">${esc(v.name)}</span><span class="cell-sub">${esc(v.contact_name || "")}</span></td>
          <td><span class="cell-sub">${v.email ? `<a class="link" href="mailto:${esc(v.email)}">${esc(v.email)}</a>` : "—"}${v.phone ? `<br>${esc(v.phone)}` : ""}</span></td>
          <td><span class="cell-sub">${esc(v.website || "—")}</span></td>
          <td class="shrink"><div class="cell-actions">${canManageSoftware ? `
            <button class="btn secondary sm icon-only" type="button" title="Edit vendor" data-edit-vendor="${v.id}">${icon("edit", 15)}</button>
            <button class="btn danger-ghost sm icon-only" type="button" title="Delete vendor" data-delete-vendor="${v.id}">${icon("trash", 15)}</button>` : '<span class="muted small">View only</span>'}</div></td>
        </tr>`).join("");

      view.innerHTML = `
        <div class="stat-grid">
          ${statCard("Asset lifecycle", `${stages.deployed ?? 0} deployed`, `<span>Procured <strong>${stages.procured ?? 0}</strong> · Maintenance <strong>${stages.maintenance ?? 0}</strong></span><span>Retired <strong>${stages.retired ?? 0}</strong></span>`, "assets", "teal")}
          ${statCard("Contracts", `${contracts.length}`, `<span><strong>${contracts.filter((c) => c.state === "active").length}</strong> active · <strong>${contracts.filter((c) => c.state === "expired").length}</strong> expired</span><span><strong>${contracts.filter((c) => c.state === "expiring").length}</strong> expiring in 30d</span>`, "reports", "amber")}
          ${statCard("Renewals due (60d)", `${renewals.count ?? 0}`, `<span><strong>${renewals.expired ?? 0}</strong> overdue</span><span><strong>${renewals.expiring_soon ?? 0}</strong> upcoming</span>`, "clock", (renewals.count || 0) ? "amber" : "teal")}
          ${statCard("Purchase orders", `${orders.length}`, `<span><strong>${vendors.length}</strong> vendor${vendors.length === 1 ? "" : "s"}</span><span><strong>${orders.filter((o) => o.status === "received").length}</strong> received</span>`, "inbox", "teal")}
        </div>
        ${renewalItems.length ? `<div class="card mb-18">
          <div class="card-header bordered"><div><h2 class="card-title">${icon("clock", 17)} Renewals, warranties &amp; expiries</h2><p class="card-sub">Expired or upcoming within 60 days. Contract and asset warranty dates are included.</p></div></div>
          <div class="table-wrap"><table class="table"><thead><tr><th>State</th><th>Item</th><th>Counterparty</th><th>Date</th></tr></thead><tbody>${renewalRows}</tbody></table></div>
        </div>` : ""}
        <div class="card mb-18">
          <div class="card-header bordered"><div><h2 class="card-title">${icon("reports", 17)} Contracts, support &amp; warranties</h2><p class="card-sub">Track contract term, renewal dates, auto-renew flags, owners, and linked assets or vendors.</p></div></div>
          ${contractRows ? `<div class="table-wrap"><table class="table"><thead><tr><th>Contract</th><th>State</th><th>Vendor / asset</th><th>End date</th><th class="right">Cost</th><th></th></tr></thead><tbody>${contractRows}</tbody></table></div>`
            : emptyState({ iconName: "reports", title: "No contracts recorded", text: "Add support agreements, leases, warranties, or software subscription contracts to get renewal alerts.", actions: canManageSoftware ? `<button class="btn primary" type="button" data-action="add-contract-empty">${icon("plus", 16)} Add contract</button>` : "" })}
        </div>
        <div class="two-col">
          <div class="card">
            <div class="card-header bordered"><div><h2 class="card-title">${icon("inbox", 17)} Purchase orders</h2><p class="card-sub">Procurement pipeline from draft to received.</p></div></div>
            ${poRows ? `<div class="table-wrap"><table class="table"><thead><tr><th>PO</th><th>Status</th><th>Vendor / asset</th><th>Dates</th><th class="right">Cost</th><th></th></tr></thead><tbody>${poRows}</tbody></table></div>`
              : emptyState({ iconName: "inbox", title: "No purchase orders", text: "Record purchase orders to link procurement spend to assets." })}
          </div>
          <div class="card">
            <div class="card-header bordered"><div><h2 class="card-title">${icon("globe", 17)} Vendors</h2><p class="card-sub">Suppliers and service providers linked to contracts and POs.</p></div></div>
            ${vendorRows ? `<div class="table-wrap"><table class="table"><thead><tr><th>Vendor</th><th>Contact</th><th>Website</th><th></th></tr></thead><tbody>${vendorRows}</tbody></table></div>`
              : emptyState({ iconName: "globe", title: "No vendors yet", text: "Add vendors to associate contracts and purchase orders with suppliers." })}
          </div>
        </div>`;

      view.onclick = (event) => {
        if (event.target.closest('[data-action="add-contract-empty"]')) { AW.actions.openContractForm(null); return; }
        const ec = event.target.closest("[data-edit-contract]");
        if (ec) { const c = contracts.find((x) => x.id === Number(ec.dataset.editContract)); if (c) AW.actions.openContractForm(c); return; }
        const dc = event.target.closest("[data-delete-contract]");
        if (dc) { const c = contracts.find((x) => x.id === Number(dc.dataset.deleteContract)); if (c) AW.actions.deleteContract(c); return; }
        const ep = event.target.closest("[data-edit-po]");
        if (ep) { const po = orders.find((x) => x.id === Number(ep.dataset.editPo)); if (po) AW.actions.openPurchaseOrderForm(po); return; }
        const dp = event.target.closest("[data-delete-po]");
        if (dp) { const po = orders.find((x) => x.id === Number(dp.dataset.deletePo)); if (po) AW.actions.deletePurchaseOrder(po); return; }
        const ev = event.target.closest("[data-edit-vendor]");
        if (ev) { const v = vendors.find((x) => x.id === Number(ev.dataset.editVendor)); if (v) AW.actions.openVendorForm(v); return; }
        const dv = event.target.closest("[data-delete-vendor]");
        if (dv) { const v = vendors.find((x) => x.id === Number(dv.dataset.deleteVendor)); if (v) AW.actions.deleteVendor(v); }
      };
    },
  };
})();
