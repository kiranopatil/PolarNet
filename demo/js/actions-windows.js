/* PolarNet — Windows scanning tab actions. */
(function () {
  "use strict";

  const AW = window.AW;
  const { $, api, setButtonBusy, toast, refreshShell } = AW;

  AW.actions.submitWindowsScan = async function submitWindowsScan(form, event) {
    if (event) event.preventDefault();
    const errEl = $("#windows-scan-error", form);
    const showError = (message) => {
      errEl.textContent = message;
      errEl.classList.remove("hidden");
      errEl.scrollIntoView({ block: "nearest" });
    };
    errEl.classList.add("hidden");

    const el = form.elements;
    const modeInput = form.querySelector('input[name="auth_mode"]:checked');
    const authMode = modeInput ? modeInput.value : "domain_password";
    const savedRaw = el.credential_profile_id ? String(el.credential_profile_id.value || "").trim() : "";
    const useSaved = authMode === "domain_password" && Boolean(savedRaw);
    const payload = {
      name: String(el.name.value || "").trim(),
      cidr: String(el.cidr.value || "").trim(),
      description: String(el.description.value || "").trim(),
      authorized: Boolean(el.authorized.checked),
      auth_mode: authMode,
      credential_profile_id: useSaved ? Number(savedRaw) : null,
      domain: useSaved ? "" : String(el.domain ? el.domain.value : "").trim(),
      username: useSaved ? "" : String(el.username ? el.username.value : "").trim(),
      password: useSaved ? "" : String(el.password ? el.password.value : ""),
      method: String(el.method ? el.method.value : "ntlm") === "kerberos" ? "kerberos" : "ntlm",
      start_scan: true,
    };

    if (!payload.name) return showError("Windows target name is required.");
    if (!payload.cidr) return showError("Enter a Windows machine IPv4 address or CIDR range.");
    if (!payload.authorized) return showError("You must confirm that you own or are authorized to scan these Windows machines.");
    if (authMode === "domain_password" && !useSaved) {
      if (!payload.username) return showError("Enter the domain username or choose a saved credential profile.");
      if (!payload.password) return showError("Enter the domain password or choose a saved credential profile.");
    }

    const button = $("#win-scan-submit", form);
    setButtonBusy(button, true, "Queuing scan…");
    try {
      const result = await api("/api/windows/scan", { method: "POST", body: payload });
      const workerAlive = Boolean(AW.state.dashboard?.background?.worker_alive);
      const queued = result?.scan && ["queued", "running"].includes(result.scan.status);
      toast(
        queued
          ? `Windows scan queued for ${payload.name}.${workerAlive ? "" : " The background worker is not running."}`
          : `Windows target ${payload.name} saved.`,
        queued && workerAlive ? "success" : "info",
      );
      await refreshShell();
      AW.rerender();
    } catch (err) {
      showError(AW.errorMessage(err));
      setButtonBusy(button, false);
    }
  };
})();
