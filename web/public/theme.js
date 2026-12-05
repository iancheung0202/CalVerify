// Runs before first paint so the page never flashes the wrong theme.
(function () {
  var mode = "system";
  try {
    var saved = localStorage.getItem("sathergate_theme");
    if (saved === "light" || saved === "dark") mode = saved;
  } catch (e) {}
  var dark = mode === "dark" || (mode === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
})();
