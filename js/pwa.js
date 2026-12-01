// Registers the service worker (offline mode and installing). Kept in its own file so the
// page can use a strict Content-Security-Policy with no inline scripts.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
