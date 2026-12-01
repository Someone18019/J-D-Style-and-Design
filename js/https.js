// Always use the secure (https) version of the site. Browsers only allow the password
// features (WebCrypto), installing the app and offline mode on https or localhost anyway.
// The Cloudflare tunnel already answers http:// with a redirect; this covers any other host.
(function () {
  const h = location.hostname;
  const local = h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h.endsWith(".localhost");
  if (location.protocol === "http:" && !local) location.replace("https://" + location.host + location.pathname + location.search + location.hash);
})();
