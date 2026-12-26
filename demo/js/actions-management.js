/* PolarNet dashboard — lifecycle, CMDB, procurement, contract, and licensing modals. */
(function () {
  "use strict";

  const AW = window.AW;
  const {
    $, esc, icon, api, openModal, closeModal, openConfirm, toast, toastError, setButtonBusy,
  } = AW;

  function opt(value, label, current) {
    return `<option value="${esc(value)}" ${String(current ?? "") === String(value ?? "") ? "selected" : ""}>${esc(label)}</option>`;
  }

  function str(fd, key) { return String(fd.get(key) || "").trim(); }
  function num(fd, key) {
    const raw = String(fd.get(key) || "").trim();
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  function dateOrNull(fd, key) { const raw = str(fd, key); return raw || null; }

  function simpleForm({ title, kicker = "", formId, html, editing, saveLabel, onSave }) {
    openModal({
      title,
      kicker,
      wide: true,
      body: `<form id="${formId}" novalidate>
        <div class="form-error hidden" data-form-error role="alert"></div>
        <div class="form-grid">${html}</div>
      </form>`,
      footer: `<button class="btn secondary" type="button" data-close-modal>Cancel</button>
        <button class="btn primary" type="submit" form="${formId}" data-save>${icon("check", 16)} ${esc(saveLabel || (editing ? "Save changes" : "Create"))}</button>`,
      onMount(modal) {
        const form = $(`#${formId}`, modal);
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const errEl = $("[data-form-error]", modal);
          const fail = (msg) => { errEl.textContent = msg; errEl.classList.remove("hidden"); errEl.scrollIntoView({ block: "nearest" }); };
          errEl.classList.add("hidden");
          if (!form.reportValidity()) return fail("Please fill in all required fields with valid values.");
          const btn = $("[data-save]", modal);
          setButtonBusy(btn, true, "Saving…");
          try {
            await onSave(new FormData(form));
            closeModal();
            toast(editing ? "Changes saved." : "Created.");
            AW.refreshShell();
            AW.rerender();
          } catch (err) {
            fail(AW.errorMessage(err));
            setButtonBusy(btn, false);
          }
        });
      },
    });
  }

  function confirmDelete({ title, message, endpoint, after }) {
    openConfirm({
      title,
      message,
      confirmLabel: "Delete",
      danger: true,
      onConfirm: async () => {
        await api(endpoint, { method: "DELETE" });
        closeModal();
        toast("Deleted.");
        if (after) after(); else { AW.refreshShell(); AW.rerender(); }
      },
    });
  }

  const assetOptions = (assets, current) => `<option value="">— None —</option>` +
    assets.map((a) => opt(a.id, `${a.name}${a.ip ? ` (${a.ip})` : ""}`, current)).join("");
  const vendorOptions = (vendors, current) => `<option value="">— None —</option>` +
    vendors.map((v) => opt(v.id, v.name, current)).join("");

  async function loadRefs() {
    const [vendors, assets] = await Promise.all([
      api("/api/vendors").catch(() => ({ items: [] })),
      api("/api/assets?page_size=100&sort=name").catch(() => ({ items: [] })),
    ]);
    return { vendors: vendors.items || [], assets: assets.items || [] };
  }

  // ------------------------------------------------------------------ Licences

  AW.actions.openLicenseForm = function openLicenseForm(lic) {
    const v = lic || {};
    const editing = Boolean(v.id);
    const types = ["perpetual", "subscription", "saas", "open_source", "freeware", "other"];
    const html = `
      <div class="field span-2"><label>Software name <span class="muted">(required)</span></label>
        <input name="software_name" type="text" maxlength="240" required value="${esc(v.software_name || "")}" placeholder="e.g. Microsoft Office, Adobe Acrobat, OpenSSL"></div>
      <div class="field"><label>Vendor / publisher</label><input name="vendor" type="text" maxlength="160" value="${esc(v.vendor || "")}"></div>
      <div class="field"><label>Licence type</label><select name="license_type">${types.map((t) => opt(t, t.replace("_", " "), v.license_type || "subscription")).join("")}</select></div>
      <div class="field"><label>Entitled seats <span class="optional">(blank = unlimited / unknown)</span></label><input name="seats" type="number" min="0" value="${v.seats ?? ""}"></div>
      <div class="field"><label>Expires on <span class="optional">(optional)</span></label><input name="expires_at" type="date" value="${esc(v.expires_at || "")}"></div>
      <div class="field"><label>Total cost</label><input name="total_cost" type="number" min="0" step="0.01" value="${v.total_cost ?? ""}"></div>
      <div class="field"><label>Currency</label><input name="currency" type="text" maxlength="8" value="${esc(v.currency || "USD")}"></div>
      <div class="field span-2"><label>Licence key / entitlement reference</label><textarea name="license_key" maxlength="2000" rows="2">${esc(v.license_key || "")}</textarea></div>
      <div class="field span-2"><label>Notes</label><textarea name="notes" maxlength="5000">${esc(v.notes || "")}</textarea></div>`;
    simpleForm({
      title: editing ? `Edit licence — ${v.software_name}` : "Add software licence",
      kicker: '<span class="chip blue sm">SAM · entitlement</span>',
      formId: "license-form",
      html,
      editing,
      saveLabel: editing ? "Save changes" : "Add licence",
      onSave: async (fd) => {
        const payload = {
          software_name: str(fd, "software_name"),
          vendor: str(fd, "vendor"),
          license_type: str(fd, "license_type") || "other",
          license_key: str(fd, "license_key"),
          seats: num(fd, "seats"),
          expires_at: dateOrNull(fd, "expires_at"),
          total_cost: num(fd, "total_cost"),
          currency: str(fd, "currency") || "USD",
          notes: String(fd.get("notes") || ""),
        };
        if (!payload.software_name) throw new Error("Software name is required.");
        if (editing) await api(`/api/licenses/${v.id}`, { method: "PATCH", body: payload });
        else await api("/api/licenses", { method: "POST", body: payload });
      },
    });
  };

  AW.actions.deleteLicense = function deleteLicense(lic) {
    confirmDelete({
      title: `Delete licence for ${lic.software_name}?`,
      message: "Installed software remains in inventory but will be reported as unlicensed.",
      endpoint: `/api/licenses/${lic.id}`,
    });
  };

  // ------------------------------------------------------------------ Vendors

  AW.actions.openVendorForm = function openVendorForm(vendor) {
    const v = vendor || {};
    const editing = Boolean(v.id);
    const html = `
      <div class="field span-2"><label>Vendor name <span class="muted">(required)</span></label><input name="name" type="text" maxlength="160" required value="${esc(v.name || "")}"></div>
      <div class="field"><label>Contact</label><input name="contact_name" type="text" maxlength="160" value="${esc(v.contact_name || "")}"></div>
      <div class="field"><label>Email</label><input name="email" type="email" maxlength="255" value="${esc(v.email || "")}"></div>
      <div class="field"><label>Phone</label><input name="phone" type="text" maxlength="80" value="${esc(v.phone || "")}"></div>
      <div class="field"><label>Website</label><input name="website" type="url" maxlength="300" value="${esc(v.website || "")}" placeholder="https://…"></div>
      <div class="field span-2"><label>Notes</label><textarea name="notes" maxlength="5000">${esc(v.notes || "")}</textarea></div>`;
    simpleForm({
      title: editing ? `Edit vendor — ${v.name}` : "Add vendor",
      kicker: '<span class="chip violet sm">Procurement</span>',
      formId: "vendor-form",
      html,
      editing,
      saveLabel: editing ? "Save changes" : "Add vendor",
      onSave: async (fd) => {
        const payload = {
          name: str(fd, "name"),
          contact_name: str(fd, "contact_name"),
          email: str(fd, "email"),
          phone: str(fd, "phone"),
          website: str(fd, "website"),
          notes: String(fd.get("notes") || ""),
        };
        if (!payload.name) throw new Error("Vendor name is required.");
        if (editing) await api(`/api/vendors/${v.id}`, { method: "PATCH", body: payload });
        else await api("/api/vendors", { method: "POST", body: payload });
      },
    });
  };

  AW.actions.deleteVendor = function deleteVendor(vendor) {
    confirmDelete({
      title: `Delete ${vendor.name}?`,
      message: "Linked purchase orders and contracts will keep their records but lose the vendor link.",
      endpoint: `/api/vendors/${vendor.id}`,
    });
  };

  // ------------------------------------------------------------------ Purchase orders

  AW.actions.openPurchaseOrderForm = async function openPurchaseOrderForm(po, presetAssetId = null) {
    const v = po || {};
    const editing = Boolean(v.id);
    let refs;
    try { refs = await loadRefs(); } catch (err) { toastError(err); return; }
    const statuses = ["draft", "ordered", "received", "cancelled"];
    const html = `
      <div class="field"><label>PO number <span class="muted">(required)</span></label><input name="po_number" type="text" maxlength="100" required value="${esc(v.po_number || "")}"></div>
      <div class="field"><label>Status</label><select name="status">${statuses.map((s) => opt(s, s, v.status || "draft")).join("")}</select></div>
      <div class="field span-2"><label>Description</label><input name="description" type="text" maxlength="300" value="${esc(v.description || "")}"></div>
      <div class="field"><label>Vendor</label><select name="vendor_id">${vendorOptions(refs.vendors, v.vendor_id)}</select></div>
      <div class="field"><label>Linked asset</label><select name="asset_id">${assetOptions(refs.assets, v.asset_id ?? presetAssetId)}</select></div>
      <div class="field"><label>Order date</label><input name="order_date" type="date" value="${esc(v.order_date || "")}"></div>
      <div class="field"><label>Expected date</label><input name="expected_date" type="date" value="${esc(v.expected_date || "")}"></div>
      <div class="field"><label>Total cost</label><input name="total_cost" type="number" min="0" step="0.01" value="${v.total_cost ?? ""}"></div>
      <div class="field"><label>Currency</label><input name="currency" type="text" maxlength="8" value="${esc(v.currency || "USD")}"></div>
      <div class="field span-2"><label>Notes</label><textarea name="notes" maxlength="5000">${esc(v.notes || "")}</textarea></div>`;
    simpleForm({
      title: editing ? `Edit PO ${v.po_number}` : "Add purchase order",
      kicker: '<span class="chip amber sm">Procurement</span>',
      formId: "po-form",
      html,
      editing,
      saveLabel: editing ? "Save changes" : "Add purchase order",
      onSave: async (fd) => {
        const payload = {
          po_number: str(fd, "po_number"),
          description: str(fd, "description"),
          vendor_id: num(fd, "vendor_id"),
          asset_id: num(fd, "asset_id"),
          status: str(fd, "status") || "draft",
          order_date: dateOrNull(fd, "order_date"),
          expected_date: dateOrNull(fd, "expected_date"),
          total_cost: num(fd, "total_cost"),
          currency: str(fd, "currency") || "USD",
          notes: String(fd.get("notes") || ""),
        };
        if (!payload.po_number) throw new Error("PO number is required.");
        if (editing) await api(`/api/purchase-orders/${v.id}`, { method: "PATCH", body: payload });
        else await api("/api/purchase-orders", { method: "POST", body: payload });
      },
    });
  };

  AW.actions.deletePurchaseOrder = function deletePurchaseOrder(po) {
    confirmDelete({
      title: `Delete purchase order ${po.po_number}?`,
      message: "This procurement record will be permanently removed.",
      endpoint: `/api/purchase-orders/${po.id}`,
    });
  };

  // ------------------------------------------------------------------ Contracts

  AW.actions.openContractForm = async function openContractForm(contract, presetAssetId = null) {
    const v = contract || {};
    const editing = Boolean(v.id);
    let refs;
    try { refs = await loadRefs(); } catch (err) { toastError(err); return; }
    const types = ["support", "license", "lease", "warranty", "service", "maintenance", "other"];
    const html = `
      <div class="field span-2"><label>Contract name <span class="muted">(required)</span></label><input name="name" type="text" maxlength="200" required value="${esc(v.name || "")}"></div>
      <div class="field"><label>Contract number</label><input name="contract_number" type="text" maxlength="120" value="${esc(v.contract_number || "")}"></div>
      <div class="field"><label>Type</label><select name="contract_type">${types.map((t) => opt(t, t, v.contract_type || "support")).join("")}</select></div>
      <div class="field"><label>Vendor</label><select name="vendor_id">${vendorOptions(refs.vendors, v.vendor_id)}</select></div>
      <div class="field"><label>Linked asset</label><select name="asset_id">${assetOptions(refs.assets, v.asset_id ?? presetAssetId)}</select></div>
      <div class="field"><label>Start date</label><input name="start_date" type="date" value="${esc(v.start_date || "")}"></div>
      <div class="field"><label>End / renewal date</label><input name="end_date" type="date" value="${esc(v.end_date || "")}"></div>
      <div class="field"><label>Cost</label><input name="cost" type="number" min="0" step="0.01" value="${v.cost ?? ""}"></div>
      <div class="field"><label>Currency</label><input name="currency" type="text" maxlength="8" value="${esc(v.currency || "USD")}"></div>
      <div class="field"><label>Owner</label><input name="owner" type="text" maxlength="160" value="${esc(v.owner || "")}"></div>
      <div class="field"><label>Status</label><select name="status">${["active", "cancelled"].map((s) => opt(s, s, v.status || "active")).join("")}</select></div>
      <div class="field span-2"><label class="check-inline"><input type="checkbox" name="auto_renew" ${v.auto_renew ? "checked" : ""}> Auto-renews at end date</label></div>
      <div class="field span-2"><label>Notes</label><textarea name="notes" maxlength="5000">${esc(v.notes || "")}</textarea></div>`;
    simpleForm({
      title: editing ? `Edit contract — ${v.name}` : "Add contract / warranty",
      kicker: '<span class="chip amber sm">Contracts &amp; renewals</span>',
      formId: "contract-form",
      html,
      editing,
      saveLabel: editing ? "Save changes" : "Add contract",
      onSave: async (fd) => {
        const payload = {
          name: str(fd, "name"),
          contract_number: str(fd, "contract_number"),
          contract_type: str(fd, "contract_type") || "other",
          vendor_id: num(fd, "vendor_id"),
          asset_id: num(fd, "asset_id"),
          start_date: dateOrNull(fd, "start_date"),
          end_date: dateOrNull(fd, "end_date"),
          cost: num(fd, "cost"),
          currency: str(fd, "currency") || "USD",
          auto_renew: fd.get("auto_renew") === "on",
          owner: str(fd, "owner"),
          status: str(fd, "status") || "active",
          notes: String(fd.get("notes") || ""),
        };
        if (!payload.name) throw new Error("Contract name is required.");
        if (payload.start_date && payload.end_date && payload.end_date < payload.start_date) {
          throw new Error("End date cannot be before the start date.");
        }
        if (editing) await api(`/api/contracts/${v.id}`, { method: "PATCH", body: payload });
        else await api("/api/contracts", { method: "POST", body: payload });
      },
    });
  };

  AW.actions.deleteContract = function deleteContract(contract) {
    confirmDelete({
      title: `Delete ${contract.name}?`,
      message: "Any licences linked to this contract will remain but lose the link.",
      endpoint: `/api/contracts/${contract.id}`,
    });
  };

  // ------------------------------------------------------------------ Lifecycle

  AW.actions.openLifecycleForm = function openLifecycleForm(asset) {
    const stages = ["procured", "deployed", "maintenance", "retired"];
    const labels = { procured: "Procured (ordered / in stock)", deployed: "Deployed (in service)", maintenance: "In maintenance / repair", retired: "Retired / disposed" };
    const html = `
      <div class="field span-2"><label>New lifecycle stage <span class="muted">(required)</span></label>
        <select name="stage">${stages.map((s) => opt(s, labels[s], asset.lifecycle_stage || "deployed")).join("")}</select></div>
      <div class="field span-2"><label>Reason / note</label><textarea name="note" maxlength="1000" placeholder="e.g. RMA opened, moved to spare pool, decommissioned after refresh"></textarea></div>`;
    simpleForm({
      title: `Change lifecycle stage — ${asset.name}`,
      kicker: `<span class="chip neutral sm">Current: ${esc(asset.lifecycle_stage || "deployed")}</span>`,
      formId: "lifecycle-form",
      html,
      editing: true,
      saveLabel: "Update stage",
      onSave: async (fd) => {
        await api(`/api/assets/${asset.id}/lifecycle`, {
          method: "POST",
          body: { stage: str(fd, "stage") || "deployed", note: String(fd.get("note") || "") },
        });
      },
    });
  };

  // ------------------------------------------------------------------ Relationships

  AW.actions.openRelationshipForm = async function openRelationshipForm(asset, presetSourceId = null) {
    let assets;
    try { assets = (await api("/api/assets?page_size=100&sort=name")).items || []; } catch (err) { toastError(err); return; }
    const relTypes = ["depends_on", "runs_on", "hosts", "connects_to", "part_of", "backed_up_by", "uses", "monitors", "other"];
    const optionsHtml = (current) => `<option value="">— Select asset —</option>` + assets.map((a) => opt(a.id, `${a.name}${a.ip ? ` (${a.ip})` : ""}`, current)).join("");
    const html = `
      <div class="field"><label>Source asset <span class="muted">(from)</span></label><select name="source_asset_id" required>${optionsHtml(presetSourceId || asset.id)}</select></div>
      <div class="field"><label>Target asset <span class="muted">(to)</span></label><select name="target_asset_id" required><option value="">— Select asset —</option>${assets.filter((a) => a.id !== (presetSourceId || asset.id)).map((a) => opt(a.id, `${a.name}${a.ip ? ` (${a.ip})` : ""}`, "")).join("")}</select></div>
      <div class="field"><label>Relationship type</label><select name="relationship_type">${relTypes.map((t) => opt(t, t.replace(/_/g, " "), "depends_on")).join("")}</select></div>
      <div class="field"><label>Description</label><input name="description" type="text" maxlength="500" placeholder="Optional context"></div>`;
    simpleForm({
      title: "Add CMDB relationship",
      kicker: '<span class="chip blue sm">Configuration item link</span>',
      formId: "relationship-form",
      html,
      saveLabel: "Add relationship",
      onSave: async (fd) => {
        const payload = {
          source_asset_id: num(fd, "source_asset_id"),
          target_asset_id: num(fd, "target_asset_id"),
          relationship_type: str(fd, "relationship_type") || "depends_on",
          description: str(fd, "description"),
        };
        if (!payload.source_asset_id || !payload.target_asset_id) throw new Error("Choose both a source and a target asset.");
        if (payload.source_asset_id === payload.target_asset_id) throw new Error("An asset cannot relate to itself.");
        await api("/api/relationships", { method: "POST", body: payload });
      },
    });
  };

  AW.actions.deleteRelationship = function deleteRelationship(rel) {
    confirmDelete({
      title: "Remove relationship?",
      message: `This removes the ${String(rel.relationship_type || "link").replace(/_/g, " ")} relationship between ${rel.source_name || "source"} and ${rel.target_name || "target"}. Assets themselves are not affected.`,
      endpoint: `/api/relationships/${rel.id}`,
    });
  };
})();
