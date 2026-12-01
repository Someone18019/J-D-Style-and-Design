// ===== SMALL DOM HELPERS =====
// Page text and structure live in the <template> tags in dashboard.html. The scripts copy a
// template, put values in with textContent / .value (never as HTML), and show or hide parts.
//   <x data-fill="name">   gets its text set from fill(root, { name: "..." })
//   <x data-slot="name">   is an empty spot to append things into
//   <x data-show="name">   is removed unless showIf(root, "name", true)

const tpl = (id) => document.getElementById(id).content.cloneNode(true);

function fill(root, values) {
  root.querySelectorAll("[data-fill]").forEach((el) => {
    if (el.dataset.fill in values) el.textContent = values[el.dataset.fill];
  });
}
function showIf(root, name, on) {
  root.querySelectorAll('[data-show="' + name + '"]').forEach((el) => {
    if (on) el.removeAttribute("data-show");
    else el.remove();
  });
}
const slot = (root, name) => root.querySelector('[data-slot="' + name + '"]');
