/* PolarNet dashboard — user accounts, roles, and permission management. */
(function () {
  "use strict";

  const AW = window.AW;
  const {
    $, esc, icon, fmtDate, titleCase, api, setHeader, isCurrent,
  } = AW;

  function roleChip(role) {
    const tone = role && role.key === "admin" ? "violet" : role && role.key === "operator" ? "blue" : "neutral";
    return `<span class="chip ${tone} sm">${esc(role ? role.name : "Unknown role")}</span>`;
  }

  AW.pages.users = {
    title: "Users & roles",
    render: async (_parsed, seq) => {
      const view = $("#view");
      const [usersData, rolesData] = await Promise.all([
        api("/api/users"),
        api("/api/roles"),
      ]);
      if (!isCurrent(seq)) return;
      const users = usersData.items || [];
      const roles = rolesData.items || [];
      const catalog = rolesData.permissions || [];
      AW.state.users = users;
      AW.state.roles = roles;
      AW.state.roleCatalog = catalog;

      setHeader(
        "Users & roles",
        "Create local accounts, assign roles, and control exactly which features and actions each role can access.",
        `<button class="btn secondary" type="button" data-action="add-role">${icon("shield", 16)} New role</button>
         <button class="btn primary" type="button" data-action="add-user">${icon("plus", 16)} New user</button>`
      );
      $("#page-actions").onclick = (event) => {
        const btn = event.target.closest("[data-action]");
        if (!btn) return;
        if (btn.dataset.action === "add-user") AW.actions.openUserForm(null);
        if (btn.dataset.action === "add-role") AW.actions.openRoleForm(null);
      };

      const roleMap = new Map(roles.map((role) => [role.key, role]));
      const currentId = AW.state.user ? AW.state.user.id : null;
      const activeUsers = users.filter((user) => user.is_active).length;
      const adminUsers = users.filter((user) => user.role === "admin" && user.is_active).length;
      const customRoles = roles.filter((role) => !role.is_system).length;

      const statCard = (label, value, meta, iconName, tone = "") => `
        <div class="card stat">
          <div class="stat-top"><span class="stat-label">${esc(label)}</span><span class="stat-icon ${tone}">${icon(iconName, 18)}</span></div>
          <div class="stat-value">${esc(value)}</div>
          <div class="stat-meta">${meta}</div>
        </div>`;

      const userRows = users.map((user) => {
        const role = roleMap.get(user.role);
        const isSelf = user.id === currentId;
        const status = user.is_active
          ? '<span class="chip green sm">Active</span>'
          : '<span class="chip red sm">Disabled</span>';
        return `<tr>
          <td>
            <span class="user-table-identity">
              <span class="avatar">${esc((user.username || "?").charAt(0).toUpperCase())}</span>
              <span>
                <span class="cell-main">${esc(user.username)}${isSelf ? ' <span class="chip blue sm">You</span>' : ""}</span>
                <span class="cell-sub">Created ${esc(fmtDate(user.created_at))}</span>
              </span>
            </span>
          </td>
          <td>${roleChip(role)}<span class="cell-sub mono">${esc(user.role)}</span></td>
          <td>${status}</td>
          <td><span class="cell-sub">${(user.permissions || []).length} permission${(user.permissions || []).length === 1 ? "" : "s"}</span></td>
          <td class="right">
            <div class="cell-actions">
              <button class="btn secondary sm" type="button" data-edit-user="${user.id}">${icon("edit", 14)} Edit</button>
              ${isSelf ? "" : `<button class="btn danger-ghost sm icon-only" type="button" title="Delete user" aria-label="Delete ${esc(user.username)}" data-delete-user="${user.id}">${icon("trash", 14)}</button>`}
            </div>
          </td>
        </tr>`;
      }).join("");

      const roleRows = roles.map((role) => {
        const granted = new Set(role.permissions || []);
        const groupNames = catalog
          .filter((group) => group.items.some((item) => granted.has(item.key)))
          .map((group) => group.group);
        const deleteDisabled = role.is_system || Number(role.user_count || 0) > 0;
        const deleteTitle = role.is_system
          ? "Built-in roles cannot be deleted"
          : Number(role.user_count || 0) > 0
            ? "Reassign users before deleting this role"
            : `Delete role ${role.name}`;
        return `<tr>
          <td>
            <span class="cell-main">${esc(role.name)} ${role.is_system ? '<span class="chip neutral sm">Built-in</span>' : '<span class="chip teal sm">Custom</span>'}</span>
            <span class="cell-sub mono">${esc(role.key)}</span>
            ${role.description ? `<span class="cell-sub">${esc(role.description)}</span>` : ""}
          </td>
          <td><span class="cell-main">${(role.permissions || []).length} / ${catalog.reduce((sum, group) => sum + group.items.length, 0)}</span><span class="cell-sub">${esc(groupNames.join(" · ") || "No permissions")}</span></td>
          <td>${Number(role.user_count || 0)} user${Number(role.user_count || 0) === 1 ? "" : "s"}</td>
          <td class="right"><div class="cell-actions">
            <button class="btn secondary sm" type="button" data-edit-role="${esc(role.key)}">${icon("edit", 14)} Permissions</button>
            <button class="btn danger-ghost sm icon-only" type="button" title="${esc(deleteTitle)}" aria-label="${esc(deleteTitle)}" data-delete-role="${esc(role.key)}" ${deleteDisabled ? "disabled" : ""}>${icon("trash", 14)}</button>
          </div></td>
        </tr>`;
      }).join("");

      view.innerHTML = `
        <div class="stat-grid">
          ${statCard("Local accounts", users.length, `<span><strong>${activeUsers}</strong> active</span><span><strong>${users.length - activeUsers}</strong> disabled</span>`, "users", "teal")}
          ${statCard("Active administrators", adminUsers, "<span>Full access, including user management</span>", "shield", "violet")}
          ${statCard("Roles", roles.length, `<span><strong>${roles.length - customRoles}</strong> built-in</span><span><strong>${customRoles}</strong> custom</span>`, "key")}
          ${statCard("Available permissions", catalog.reduce((sum, group) => sum + group.items.length, 0), "<span>Grouped by application area</span>", "check", "amber")}
        </div>
        <div class="card mb-18">
          <div class="card-header bordered">
            <div><h2 class="card-title">${icon("users", 17)} Users</h2><p class="card-sub">Each account signs in locally. Disabling an account immediately revokes its sessions; changing a role or password also signs that user out everywhere.</p></div>
          </div>
          ${users.length ? `<div class="table-wrap"><table class="table">
            <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Effective access</th><th class="right">Actions</th></tr></thead>
            <tbody>${userRows}</tbody></table></div>` : '<div class="empty"><h3 class="empty-title">No users</h3><p class="empty-text">Create the first local account.</p></div>'}
        </div>
        <div class="card">
          <div class="card-header bordered">
            <div><h2 class="card-title">${icon("shield", 17)} Roles &amp; permissions</h2><p class="card-sub">Permissions are enforced by the API. Built-in roles can be adjusted except the Administrator role, which always keeps full access.</p></div>
          </div>
          ${roles.length ? `<div class="table-wrap"><table class="table">
            <thead><tr><th>Role</th><th>Permissions</th><th>Assigned</th><th class="right">Actions</th></tr></thead>
            <tbody>${roleRows}</tbody></table></div>` : ""}
        </div>`;

      view.onclick = (event) => {
        const editUser = event.target.closest("[data-edit-user]");
        if (editUser) {
          const user = users.find((item) => item.id === Number(editUser.dataset.editUser));
          if (user) AW.actions.openUserForm(user);
          return;
        }
        const deleteUser = event.target.closest("[data-delete-user]");
        if (deleteUser) {
          const user = users.find((item) => item.id === Number(deleteUser.dataset.deleteUser));
          if (user) AW.actions.confirmDeleteUser(user);
          return;
        }
        const editRole = event.target.closest("[data-edit-role]");
        if (editRole) {
          const role = roles.find((item) => item.key === editRole.dataset.editRole);
          if (role) AW.actions.openRoleForm(role);
          return;
        }
        const deleteRole = event.target.closest("[data-delete-role]");
        if (deleteRole && !deleteRole.disabled) {
          const role = roles.find((item) => item.key === deleteRole.dataset.deleteRole);
          if (role) AW.actions.confirmDeleteRole(role);
        }
      };
    },
  };
})();
