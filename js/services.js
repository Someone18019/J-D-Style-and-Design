// ===== FINANCES > SERVICES GUIDE =====
// The guide's text (the earlier projects, each service, costs, setup steps) is written in
// dashboard.html inside <template id="tpl-services">, so edit it there. This file only
// converts US$ costs to J$, restores the ticked steps, and saves new ticks in this browser.
// Prices were checked in December 2026 from public pages and articles; they change, so
// confirm with each provider before quoting a client.

function setProgress(card) {
  const boxes = card.querySelectorAll("[data-step]");
  const n = [...boxes].filter((b) => b.checked).length;
  card.querySelector(".svc-prog i").style.width = Math.round((n / boxes.length) * 100) + "%";
  card.querySelector(".svc-prog").title = n + " of " + boxes.length + " steps done";
}

function renderServices(data) {
  const done = data.servicesDone || {};
  const rate = data.settings.usdRate || 157;
  const open = new Set((location.hash.split("/")[1] || "").split(","));
  const root = tpl("tpl-services");

  fill(root, { rate: String(rate) });
  // <td data-usd="7" data-per="user / month"> becomes "US$7 (about J$1,100) user / month"
  root.querySelectorAll("[data-usd]").forEach((td) => {
    const usd = Number(td.dataset.usd);
    td.textContent = "US$" + usd + " (about J$" + (Math.round((usd * rate) / 100) * 100).toLocaleString() + ") " + (td.dataset.per || "");
  });
  root.querySelectorAll(".svc-guide").forEach((card) => {
    card.querySelectorAll("[data-step]").forEach((b) => (b.checked = !!done[b.dataset.step]));
    setProgress(card);
    card.open = open.has(card.dataset.svc);
  });
  main.replaceChildren(root);
}

function registerServicesHandlers() {
  main.addEventListener("change", (e) => {
    const key = e.target.dataset && e.target.dataset.step;
    if (!key) return;
    Store.update((d) => {
      d.servicesDone = d.servicesDone || {};
      if (e.target.checked) d.servicesDone[key] = true;
      else delete d.servicesDone[key];
    });
    setProgress(e.target.closest(".svc-guide")); // update the bar without redrawing, so the card stays open
  });
}
