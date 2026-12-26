/* Apply the saved theme before first paint (external so CSP can stay script-src 'self'). */
(function () {
  var theme = "dark";
  try {
    var saved = localStorage.getItem("pn-theme") || localStorage.getItem("polarnet-theme");
    if (saved === "light" || saved === "dark") theme = saved;
  } catch (_err) { /* storage may be unavailable */ }
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  var meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute("content", theme);
})();
