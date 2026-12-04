// Home page: fills in the prices set in the dashboard (Pricing and services).
// Without saved prices, the numbers written in index.html are already correct.
document.getElementById("year").textContent = new Date().getFullYear();

if (typeof Store !== "undefined") {
  const settings = Store.load().settings;
  const cat = settings.catalog;
  const get = (path) => path.split(".").reduce((o, k) => (o == null ? o : o[k]), cat);

  document.querySelectorAll("[data-price]").forEach((el) => {
    const v = get(el.dataset.price);
    if (typeof v === "number") el.textContent = Store.money(v) + (el.dataset.suffix || "");
  });

  // Starting totals: the same lines the quiz always adds (build + HTTPS + basic SEO + domain).
  // Event sites use a free subdomain, so they have no domain charge.
  document.querySelectorAll("[data-total]").forEach((el) => {
    const type = el.dataset.total;
    const total = cat.build[type] + cat.https + cat.seo + (type === "event" ? 0 : cat.domain);
    if (Number.isFinite(total)) el.firstChild.textContent = Store.money(total);
  });

  const values = {
    communityDiscount: cat.communityDiscount,
    s0: cat.schedule[0],
    s1: cat.schedule[1],
    s2: cat.schedule[2],
    refundDays: settings.refundDays,
  };
  document.querySelectorAll("[data-pct]").forEach((el) => {
    const v = values[el.dataset.pct];
    if (v !== undefined) el.textContent = v + (el.hasAttribute("data-bare") ? "" : "%");
  });

  // Extras switched off in the dashboard disappear
  document.querySelectorAll("[data-addon]").forEach((el) => {
    const a = cat.addons[el.dataset.addon];
    if (a && !a.on) el.remove();
  });
}

// "How it goes": play the steps when the list scrolls into view (skipped if the device asks for less motion)
const how = document.querySelector(".how");
if (how && "IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  [...how.children].forEach((li, i) => li.style.setProperty("--i", i));
  how.classList.add("anim");
  new IntersectionObserver((entries, watcher) => {
    if (!entries[0].isIntersecting) return;
    how.classList.add("play");
    watcher.disconnect();
  }, { threshold: 0.25 }).observe(how);
}
