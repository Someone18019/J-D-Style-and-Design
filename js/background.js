// ===== REACTIVE BACKGROUND =====
// Slow contour lines in the site's green and gold. They bend around the mouse or finger and
// ripple where you tap. Drawn on a canvas behind the glass panels.
// People who ask their device for less motion get one still picture. It stops while the tab is hidden.
(function () {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none";
  document.body.prepend(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let paused = false;
  try { paused = localStorage.getItem("jdsd-bg-paused") === "1"; } catch (e) {}
  // "still" is true when the device asks for less motion, or the visitor pressed Pause
  const still = { get matches() { return lessMotion.matches || paused; } };
  const pointer = { x: -9999, y: -9999, tx: -9999, ty: -9999 };
  let ripples = [];
  let w = 0;
  let h = 0;
  let frame = 0;
  let last = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(performance.now());
  }

  // How far a point on a line is pushed by the pointer and by any ripples
  function push(x, y, now) {
    let dy = 0;
    const dx = x - pointer.x;
    const py = y - pointer.y;
    const near = Math.exp(-(dx * dx + py * py) / 26000);
    dy += (py >= 0 ? 1 : -1) * near * 42;
    for (const r of ripples) {
      const age = (now - r.start) / 1000;
      const dist = Math.hypot(x - r.x, y - r.y) - age * 320;
      dy += Math.sin(dist / 14) * Math.exp(-(dist * dist) / 3200) * 22 * Math.max(0, 1 - age / 1.8);
    }
    return dy;
  }

  function draw(now) {
    const t = still.matches ? 0 : now / 1000;
    ctx.fillStyle = "#06261a";
    ctx.fillRect(0, 0, w, h);
    const gap = w < 700 ? 34 : 44;
    const step = w < 700 ? 14 : 18;
    for (let i = 0, base = -gap; base < h + gap * 2; i++, base += gap) {
      ctx.beginPath();
      for (let x = -step; x <= w + step; x += step) {
        const y =
          base +
          Math.sin(x / 230 + i * 0.42 + t * 0.22) * 26 +
          Math.sin(x / 97 - i * 0.27 - t * 0.15) * 11;
        const py = y + push(x, y, now);
        if (x === -step) ctx.moveTo(x, py);
        else ctx.lineTo(x, py);
      }
      const gold = i % 5 === 2;
      ctx.strokeStyle = gold ? "rgba(212,169,55,0.55)" : "rgba(95,190,130,0.22)";
      ctx.lineWidth = gold ? 1.6 : 1;
      ctx.stroke();
    }
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (now - last < 32) return; // about 30 frames a second is plenty, and kinder to phone batteries
    last = now;
    pointer.x += (pointer.tx - pointer.x) * 0.18;
    pointer.y += (pointer.ty - pointer.y) * 0.18;
    ripples = ripples.filter((r) => now - r.start < 1800);
    draw(now);
  }
  function start() {
    cancelAnimationFrame(frame);
    if (!still.matches && !document.hidden) frame = requestAnimationFrame(tick);
    else draw(performance.now());
  }

  function moveTo(e) {
    // jump straight there the first time, so lines don't sweep in from off screen
    if (pointer.tx === -9999) { pointer.x = e.clientX; pointer.y = e.clientY; }
    pointer.tx = e.clientX;
    pointer.ty = e.clientY;
  }
  function leave() {
    pointer.x = pointer.y = pointer.tx = pointer.ty = -9999;
  }
  window.addEventListener("pointermove", moveTo, { passive: true });
  window.addEventListener("pointerdown", (e) => {
    if (still.matches) return;
    moveTo(e);
    ripples.push({ x: e.clientX, y: e.clientY, start: performance.now() });
    if (ripples.length > 4) ripples.shift();
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", leave);
  window.addEventListener("pointerup", (e) => e.pointerType === "touch" && leave());
  window.addEventListener("pointercancel", leave);
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", start);
  lessMotion.addEventListener("change", start);
  const toggle = document.getElementById("bgToggle");
  if (toggle) {
    const label = () => (toggle.textContent = paused ? "Play background motion" : "Pause background motion");
    toggle.hidden = false;
    label();
    toggle.addEventListener("click", () => {
      paused = !paused;
      try { localStorage.setItem("jdsd-bg-paused", paused ? "1" : "0"); } catch (e) {}
      label();
      start();
    });
  }
  resize();
  start();
})();
