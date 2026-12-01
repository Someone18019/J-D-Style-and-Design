// ===== ACCOUNT: sign-in, password, external logins and client project security =====
// The pages' text and layout are in the <template> tags in dashboard.html (tpl-account,
// tpl-access, tpl-lock). This file fills in values and handles clicks. It is loaded before
// js/dashboard.js and uses that file's helpers (main, dialog, toast, route) only when a
// function runs.
//
// DEMO LIMITS: passwords, recovery codes and PINs are saved as salted hashes, never as typed,
// but they live in this browser, so anyone with access to the browser's developer tools can
// get around the checks. "Connect" for Google, Apple and the others only records which
// account you mean to use; real sign-in with them needs a server and an app registered with
// each provider.

const UNLOCK_KEY = "jdsd-unlocked";
const PROVIDERS = [
  ["google", "Google", "G"],
  ["apple", "Apple", "A"],
  ["microsoft", "Microsoft", "M"],
  ["github", "GitHub", "GH"],
];

function pwProblem(pw1, pw2) {
  if (!Store.canHash()) return "Passwords need a secure page: open this app from https:// or localhost.";
  if (pw1.length < 8) return "Use at least 8 characters.";
  if (pw1 !== pw2) return "The two passwords don't match.";
  return "";
}

// Too many wrong recovery codes in a row: make the next try wait (grows each time)
const guess = { fails: 0, until: 0 };
function guessWait() {
  return Math.max(0, Math.ceil((guess.until - Date.now()) / 1000));
}
function guessFailed() {
  guess.fails++;
  if (guess.fails >= 3) guess.until = Date.now() + Math.min(300, 5 * 2 ** (guess.fails - 3)) * 1000;
}

// ===== ACCOUNT PAGE =====
function renderAccount(data) {
  const a = data.account;
  const root = tpl("tpl-account");
  root.querySelectorAll('[data-slot="pwfields"]').forEach((s) => s.append(tpl("tpl-pwfields")));

  root.querySelector("[name=name]").value = a.name;
  root.querySelector("[name=email]").value = a.email;
  root.querySelector("#requireOpen").checked = !!a.requireOnOpen;
  fill(root, { changed: a.changedAt ? niceDate(a.changedAt) : "earlier" });
  showIf(root, "has-password", !!a.password);
  showIf(root, "no-password", !a.password);

  PROVIDERS.forEach(([key, name, mark]) => {
    const l = a.logins[key];
    const row = tpl("tpl-login-row");
    fill(row, { mark, name, status: l.connected ? "Connected" + (l.email ? " as " + l.email : "") : "Not connected", button: l.connected ? "Disconnect" : "Connect" });
    const btn = row.querySelector("button");
    btn.dataset.acct = l.connected ? "login-off" : "login-on";
    btn.dataset.p = key;
    btn.classList.toggle("ghost", l.connected);
    slot(root, "logins").append(row);
  });
  main.replaceChildren(root);
}

// ===== CLIENT ACCESS PAGE =====
function renderAccess(data) {
  const rules = data.account.clientSecurity;
  const now = Date.now();
  const root = tpl("tpl-access");
  root.querySelector("[name=maxTries]").value = rules.maxTries;
  root.querySelector("[name=lockMinutes]").value = rules.lockMinutes;
  showIf(root, "no-clients", !data.clients.length);

  data.clients.forEach((c) => {
    const sec = c.security || {};
    const on = !!(sec.enabled && sec.pin);
    const locked = Store.clientLocked(c, now);
    const row = tpl("tpl-client-row");
    const state = locked ? "locked" : on ? "on" : "off";
    row.querySelectorAll("[data-status]").forEach((chip) => {
      if (chip.dataset.status !== state) chip.remove();
    });
    const lockedChip = row.querySelector('[data-status="locked"]');
    if (lockedChip) lockedChip.textContent = "Locked · " + Math.ceil((sec.lockedUntil - now) / 60000) + " min";
    fill(row, {
      label: Store.clientLabel(c),
      meta: "Client ID " + c.id + (sec.changedAt ? " · PIN set " + niceDate(sec.changedAt) : "") + (sec.failures ? " · " + sec.failures + " wrong attempt(s)" : ""),
    });
    const newBtn = row.querySelector('[data-acct="pin-new"]');
    newBtn.textContent = on ? "New PIN" : "Set a PIN";
    showIf(row, "has-pin", on);
    showIf(row, "can-unlock", locked || !!sec.failures);
    row.querySelectorAll("[data-acct]").forEach((b) => (b.dataset.id = c.id));
    slot(root, "clients").append(row);
  });
  main.replaceChildren(root);
}

// ===== LOCK SCREEN =====
function showLock() {
  return new Promise((resolve) => {
    const back = tpl("tpl-lock").firstElementChild;
    document.body.append(back);
    document.body.classList.add("locked");
    back.querySelector("input").focus();
    let fails = 0;
    let waitUntil = 0;
    const done = () => {
      try { sessionStorage.setItem(UNLOCK_KEY, "1"); } catch (e) {}
      document.body.classList.remove("locked");
      back.classList.add("closing");
      setTimeout(() => back.remove(), 250);
      resolve();
    };
    back.querySelector("#lockForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = e.target.querySelector(".form-error");
      if (Date.now() < waitUntil) return (err.textContent = "Too many tries. Wait " + Math.ceil((waitUntil - Date.now()) / 1000) + " seconds.");
      if (await Store.checkSecret(e.target.elements.pw.value, Store.load().account.password)) return done();
      fails++;
      if (fails >= 3) waitUntil = Date.now() + Math.min(60, 5 * 2 ** (fails - 3)) * 1000; // waits grow: 5s, 10s, 20s…
      err.textContent = "That password isn't right.";
      e.target.elements.pw.select();
    });
    back.querySelector("#lockReset").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.target.elements;
      const err = e.target.querySelector(".form-error");
      if (guessWait()) return (err.textContent = "Too many tries. Wait " + guessWait() + " seconds.");
      const problem = pwProblem(f.pw1.value, f.pw2.value);
      if (problem) return (err.textContent = problem);
      const code = await resetWithCode(f.code.value, f.pw1.value);
      if (!code) return (err.textContent = "That recovery code isn't right, or was already used.");
      done();
      showSecretOnce("Your new recovery code", code);
    });
  });
}
// Called at start-up: waits for the password if one is set and "ask every time" is on
async function requireUnlock() {
  const a = Store.load().account;
  let open = false;
  try { open = !!sessionStorage.getItem(UNLOCK_KEY); } catch (e) {}
  if (!a.password || !a.requireOnOpen || open) return;
  await showLock();
}

// Check a recovery code, set the new password, and return a fresh recovery code (or "")
async function resetWithCode(code, newPassword) {
  const clean = String(code).trim().toUpperCase();
  const a = Store.load().account;
  if (!(await Store.checkSecret(clean, a.recovery))) {
    guessFailed();
    return "";
  }
  guess.fails = 0;
  return setPassword(newPassword);
}
async function setPassword(newPassword) {
  const pw = await Store.makeSecret(newPassword);
  const code = Store.newRecoveryCode();
  const rec = await Store.makeSecret(code);
  Store.update((d) => {
    d.account.password = pw;
    d.account.recovery = rec;
    d.account.changedAt = new Date().toISOString();
  });
  return code;
}
function showSecretOnce(title, secret, note) {
  return dialog({
    title,
    text: note || "Write this down or save it somewhere safe. It won't be shown again.",
    secret,
    ok: "I've saved it",
  });
}

// ===== EVENTS (the page is redrawn by dashboard.js, so these listen on #main) =====
function registerAccountHandlers() {
  // Password strength meter while typing
  main.addEventListener("input", (e) => {
    if (!e.target.hasAttribute || !e.target.hasAttribute("data-meter")) return;
    const form = e.target.closest("form");
    const n = Store.passwordStrength(e.target.value);
    const meter = form.querySelector(".meter");
    meter.dataset.level = e.target.value ? n : "";
    [...meter.children].forEach((bar, i) => bar.classList.toggle("on", i < n));
    form.querySelector(".meter-note").textContent = e.target.value
      ? ["Too weak", "Weak", "Okay", "Good", "Strong"][n]
      : "At least 8 characters. A longer phrase with mixed letters, numbers and symbols is stronger.";
  });

  main.addEventListener("change", (e) => {
    if (e.target.id === "requireOpen") {
      Store.update((d) => (d.account.requireOnOpen = e.target.checked));
      toast(e.target.checked ? "You'll be asked for your password when the dashboard opens" : "Password no longer asked on open");
    }
  });

  main.addEventListener("submit", async (e) => {
    const form = e.target;
    const f = form.elements;
    if (form.id === "acctProfile") {
      Store.update((d) => { d.account.name = f.name.value.trim(); d.account.email = f.email.value.trim(); });
      toast("Profile saved");
    } else if (form.id === "pwSet") {
      const problem = pwProblem(f.pw1.value, f.pw2.value);
      if (problem) return toast(problem);
      const code = await setPassword(f.pw1.value);
      toast("Password set");
      route();
      showSecretOnce("Your recovery code", code, "This is the only way back in if you forget your password. Write it down or save it somewhere safe.");
    } else if (form.id === "pwChange") {
      const problem = pwProblem(f.pw1.value, f.pw2.value);
      if (problem) return toast(problem);
      if (!(await Store.checkSecret(f.current.value, Store.load().account.password))) return toast("Your current password isn't right");
      const code = await setPassword(f.pw1.value);
      toast("Password changed");
      route();
      showSecretOnce("Your new recovery code", code, "Changing your password made a new recovery code. The old one no longer works.");
    } else if (form.id === "pwReset") {
      if (guessWait()) return toast("Too many tries. Wait " + guessWait() + " seconds.");
      const problem = pwProblem(f.pw1.value, f.pw2.value);
      if (problem) return toast(problem);
      const code = await resetWithCode(f.code.value, f.pw1.value);
      if (!code) return toast("That recovery code isn't right, or was already used");
      toast("Password reset");
      route();
      showSecretOnce("Your new recovery code", code, "Your old recovery code was used up. Keep this new one safe.");
    } else if (form.id === "accessRules") {
      Store.update((d) => {
        d.account.clientSecurity.maxTries = Math.min(10, Math.max(3, parseInt(f.maxTries.value, 10) || 5));
        d.account.clientSecurity.lockMinutes = Math.min(120, Math.max(1, parseInt(f.lockMinutes.value, 10) || 5));
      });
      toast("Client login rules saved");
    }
  });

  main.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-acct]");
    if (!btn) return;
    const act = btn.dataset.acct;
    if (act === "lock") {
      try { sessionStorage.removeItem(UNLOCK_KEY); } catch (err) {}
      if (!Store.load().account.requireOnOpen) toast("Locked until you reload");
      await showLock();
    } else if (act === "recovery") {
      const v = await dialog({ title: "Make a new recovery code", text: "Enter your password to confirm. The old code stops working.", fields: [{ name: "pw", label: "Password", type: "password" }], ok: "Make code" });
      if (!v) return;
      if (!(await Store.checkSecret(v.pw, Store.load().account.password))) return toast("That password isn't right");
      const code = Store.newRecoveryCode();
      const rec = await Store.makeSecret(code);
      Store.update((d) => (d.account.recovery = rec));
      showSecretOnce("Your new recovery code", code);
    } else if (act === "login-on") {
      const name = PROVIDERS.find((p) => p[0] === btn.dataset.p)[1];
      const v = await dialog({ title: "Connect " + name, text: "Demo: enter the " + name + " account you want to use. No sign-in happens yet.", fields: [{ name: "email", label: "Account email", type: "email" }], ok: "Connect" });
      if (!v || !v.email) return;
      Store.update((d) => (d.account.logins[btn.dataset.p] = { connected: true, email: v.email }));
      toast(name + " connected");
      route();
    } else if (act === "login-off") {
      if (!(await askConfirm("Disconnect this login?", "You can connect it again later.", "Disconnect", true))) return;
      Store.update((d) => (d.account.logins[btn.dataset.p] = { connected: false, email: "" }));
      route();
    } else if (act === "pin-new") {
      if (!Store.canHash()) return toast("PINs need a secure page: open this app from https:// or localhost");
      const pin = Store.newPin();
      const rec = await Store.makeSecret(pin);
      let label = "";
      Store.update((d) => {
        const c = d.clients.find((x) => x.id === btn.dataset.id);
        label = Store.clientLabel(c);
        c.security = { enabled: true, pin: rec, failures: 0, lockedUntil: 0, changedAt: new Date().toISOString() };
      });
      route();
      showSecretOnce("PIN for " + label, pin, "Send this to your client in a separate message from the portal link. It won't be shown again.");
    } else if (act === "pin-off") {
      if (!(await askConfirm("Turn off the PIN?", "This client will log in with only their client ID and phone digits.", "Turn off", true))) return;
      Store.update((d) => { const c = d.clients.find((x) => x.id === btn.dataset.id); if (c.security) c.security.enabled = false; });
      route();
    } else if (act === "pin-unlock") {
      Store.update((d) => { const c = d.clients.find((x) => x.id === btn.dataset.id); if (c.security) { c.security.failures = 0; c.security.lockedUntil = 0; } });
      toast("Unlocked");
      route();
    } else if (act === "copy-link") {
      const link = new URL("portal.html", location.href).href;
      try { await navigator.clipboard.writeText(link); toast("Portal link copied"); } catch (err) { toast(link); }
    }
  });
}
