/* PolarNet dashboard — user and role management actions. */
(function () {
  "use strict";

  const AW = window.AW;
  const {
    $, $$, esc, icon, api, openModal, closeModal, openConfirm, toast, toastError, setButtonBusy, rerender,
  } = AW;

  function showFormError(modal, message) {
    const box = $("#user-form-error, #role-form-error", modal);
    if (!box) return;
    box.textContent = message;
    box.classList.remove("hidden");
  }

  function roleOptions(roles, selected) {
    return roles.map((role) => `<option value="${esc(role.key)}" ${role.key === selected ? "selected" : ""}>${esc(role.name)} (${esc(role.key)})</option>`).join("");
  }

  async function refreshSelf() {
    try {
      const data = await api("/api/auth/me");
      AW.state.user = data.user;
      $("#user-name").textContent = data.user.username;
      $("#user-avatar").textContent = (data.user.username || "?").charAt(0).toUpperCase();
      const roleEl = $("#user-role");
      if (roleEl) roleEl.textContent = data.user.role_name || data.user.role || "";
    } catch (_err) { /* the next rerender handles auth */ }
  }

  AW.actions.openUserForm = function openUserForm(user) {
    const editing = Boolean(user);
    const roles = AW.state.roles || [];
    const active = editing ? Boolean(user.is_active) : true;
    const isSelf = editing && AW.state.user && user.id === AW.state.user.id;
    openModal({
      title: editing ? `Edit ${user.username}` : "Create user",
      kicker: editing ? `<span class="chip neutral sm">${esc(user.role)}</span>` : "",
      body: `
        <form id="user-form" novalidate>
          <div id="user-form-error" class="form-error hidden" role="alert"></div>
          <div class="form-grid">
            <div class="field">
              <label for="uf-username">Username</label>
              <input id="uf-username" name="username" type="text" maxlength="50" required autocomplete="off" autocapitalize="none" spellcheck="false" value="${esc(editing ? user.username : "")}" placeholder="e.g. jdoe">
              <span class="hint">3–50 characters: letters, numbers, dot, dash, or underscore.</span>
            </div>
            <div class="field">
              <label for="uf-role">Role</label>
              <select id="uf-role" name="role" ${isSelf ? "disabled" : ""}>${roleOptions(roles, editing ? user.role : "viewer")}</select>
              <span class="hint">${isSelf ? "You cannot change your own role. Ask another administrator." : "The role’s permissions are enforced on every API request."}</span>
            </div>
            <div class="field span-2">
              <label for="uf-password">${editing ? "Reset password <span class=\"optional\">(optional)</span>" : "Password"}</label>
              <input id="uf-password" name="password" type="password" minlength="10" maxlength="200" autocomplete="new-password" ${editing ? "" : "required"} placeholder="${editing ? "Leave blank to keep the current password" : "At least 10 characters"}">
              <span class="hint">${editing ? "Setting a new password signs this user out of all other sessions." : "Use at least 10 characters. A longer passphrase is better."}</span>
            </div>
            <div class="field span-2">
              <input type="hidden" name="is_active_present" value="1">
              <label class="check"><input id="uf-active" name="is_active" type="checkbox" ${active ? "checked" : ""} ${isSelf ? "disabled" : ""}><span><strong>Account is active</strong><span class="hint">${isSelf ? "You cannot disable your own account." : "Inactive accounts cannot sign in, and all existing sessions are revoked when disabled."}</span></span></label>
            </div>
          </div>
        </form>`,
      footer: `<button class="btn secondary" type="button" data-close-modal>Cancel</button>
               <button class="btn primary" type="button" id="user-save">${icon("check", 16)} ${editing ? "Save user" : "Create user"}</button>`,
      onMount(modal) {
        const save = async () => {
          const form = $("#user-form", modal);
          const err = $("#user-form-error", modal);
          err.classList.add("hidden");
          const username = String(form.elements.username.value || "").trim();
          const password = String(form.elements.password.value || "");
          const role = isSelf ? user.role : String(form.elements.role.value || "");
          if (!/^[A-Za-z0-9._-]{3,50}$/.test(username)) return showFormError(modal, "Username must be 3–50 characters using letters, numbers, dot, dash, or underscore.");
          if (!editing && password.length < 10) return showFormError(modal, "Password must be at least 10 characters.");
          if (editing && password && password.length < 10) return showFormError(modal, "The new password must be at least 10 characters.");
          if (!role) return showFormError(modal, "Choose a role.");
          const payload = { username, role };
          if (password) payload.password = password;
          if (!isSelf) payload.is_active = Boolean(form.elements.is_active.checked);
          const btn = $("#user-save", modal);
          setButtonBusy(btn, true, editing ? "Saving…" : "Creating…");
          try {
            if (editing) await api(`/api/users/${user.id}`, { method: "PATCH", body: payload });
            else await api("/api/users", { method: "POST", body: payload });
            closeModal();
            toast(editing ? "User updated." : "User created.");
            if (isSelf) await refreshSelf();
            rerender();
          } catch (err2) {
            showFormError(modal, AW.errorMessage(err2));
            setButtonBusy(btn, false);
          }
        };
        $("#user-save", modal).addEventListener("click", save);
        $("#user-form", modal).addEventListener("submit", (event) => { event.preventDefault(); save(); });
      },
    });
  };

  AW.actions.confirmDeleteUser = function confirmDeleteUser(user) {
    openConfirm({
      title: `Delete user “${user.username}”?`,
      message: "This permanently removes the account and revokes every session. Existing inventory and scan data are not deleted.",
      confirmLabel: "Delete user",
      danger: true,
      onConfirm: async () => {
        await api(`/api/users/${user.id}`, { method: "DELETE" });
        closeModal();
        toast("User deleted.");
        rerender();
      },
    });
  };

  AW.actions.openRoleForm = function openRoleForm(role) {
    const editing = Boolean(role);
    const catalog = AW.state.roleCatalog || [];
    const granted = new Set(editing ? role.permissions || [] : []);
    const locked = editing && role.key === "admin";
    const permissionGroups = catalog.map((group) => `
      <div class="permission-group">
        <div class="permission-group-title">${esc(group.group)}</div>
        <div class="permission-grid">
          ${group.items.map((item) => `<label class="check permission-check">
            <input type="checkbox" name="permission" value="${esc(item.key)}" ${granted.has(item.key) ? "checked" : ""} ${locked ? "disabled" : ""}>
            <span><strong>${esc(item.label)}</strong><span class="hint mono">${esc(item.key)}</span></span>
          </label>`).join("")}
        </div>
      </div>`).join("");

    openModal({
      title: editing ? `Edit role ${role.name}` : "Create role",
      kicker: editing ? `<span class="chip ${role.is_system ? "neutral" : "teal"} sm">${role.is_system ? "Built-in" : "Custom"}</span>` : "",
      wide: true,
      body: `
        <form id="role-form" novalidate>
          <div id="role-form-error" class="form-error hidden" role="alert"></div>
          <div class="form-grid">
            <div class="field">
              <label for="rf-key">Role key</label>
              <input id="rf-key" name="key" type="text" maxlength="32" required ${editing ? "disabled" : ""} value="${esc(editing ? role.key : "")}" placeholder="e.g. auditor" autocapitalize="none" spellcheck="false">
              <span class="hint">${editing ? "Role keys cannot be changed after creation." : "2–32 lowercase letters, numbers, dash, or underscore; starts with a letter."}</span>
            </div>
            <div class="field">
              <label for="rf-name">Display name</label>
              <input id="rf-name" name="name" type="text" maxlength="120" required value="${esc(editing ? role.name : "")}" placeholder="e.g. Security auditor">
            </div>
            <div class="field span-2">
              <label for="rf-description">Description <span class="optional">(optional)</span></label>
              <input id="rf-description" name="description" type="text" maxlength="500" value="${esc(editing ? role.description || "" : "")}" placeholder="What this role is for">
            </div>
          </div>
          ${locked ? `<div class="info-banner" style="margin:14px 0 0">${icon("shield", 17)}<div><strong>Administrator always keeps all permissions.</strong> This prevents locking every administrator out of user management.</div></div>` : ""}
          <div class="permission-groups">${permissionGroups}</div>
        </form>`,
      footer: `<button class="btn secondary" type="button" data-close-modal>Cancel</button>
               <button class="btn primary" type="button" id="role-save">${icon("check", 16)} ${editing ? "Save role" : "Create role"}</button>`,
      onMount(modal) {
        const save = async () => {
          const form = $("#role-form", modal);
          const err = $("#role-form-error", modal);
          err.classList.add("hidden");
          const key = String(form.elements.key.value || "").trim().toLowerCase();
          const name = String(form.elements.name.value || "").trim();
          const description = String(form.elements.description.value || "").trim();
          if (!editing && !/^[a-z][a-z0-9_-]{1,31}$/.test(key)) return showFormError(modal, "Role key must be 2–32 lowercase letters, numbers, dash, or underscore and start with a letter.");
          if (!name) return showFormError(modal, "Role name is required.");
          const permissions = locked
            ? (role.permissions || [])
            : $$('input[name="permission"]:checked', modal).map((el) => el.value);
          const payload = { name, description, permissions };
          const btn = $("#role-save", modal);
          setButtonBusy(btn, true, editing ? "Saving…" : "Creating…");
          try {
            if (editing) await api(`/api/roles/${encodeURIComponent(role.key)}`, { method: "PATCH", body: { name, description, permissions } });
            else await api("/api/roles", { method: "POST", body: { key, ...payload } });
            closeModal();
            toast(editing ? "Role permissions updated." : "Role created.");
            rerender();
          } catch (err2) {
            showFormError(modal, AW.errorMessage(err2));
            setButtonBusy(btn, false);
          }
        };
        $("#role-save", modal).addEventListener("click", save);
        $("#role-form", modal).addEventListener("submit", (event) => { event.preventDefault(); save(); });
      },
    });
  };

  AW.actions.confirmDeleteRole = function confirmDeleteRole(role) {
    openConfirm({
      title: `Delete role “${role.name}”?`,
      message: "This removes the custom role and its permission set. It can only be deleted when no users are assigned to it.",
      confirmLabel: "Delete role",
      danger: true,
      onConfirm: async () => {
        await api(`/api/roles/${encodeURIComponent(role.key)}`, { method: "DELETE" });
        closeModal();
        toast("Role deleted.");
        rerender();
      },
    });
  };
})();
