// A demonstração é ilustrativa: não lê nem controla nenhuma luminária.
(function () {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  /* ---------- demonstração do dia ---------- */
  const colors = ["#5ea8ff", "#f2f4ec", "#a58bff", "#ffbd5e", "#6ff0c8"];
  const smooth = t => t * t * (3 - 2 * t);
  function trap(h, a, b, c, d) {
    if (h <= a || h >= d) return 0;
    if (h < b) return smooth((h - a) / (b - a));
    if (h <= c) return 1;
    return smooth(1 - (h - c) / (d - c));
  }
  function night(h) { const x = h < 12 ? h + 24 : h; return trap(x, 21, 22.5, 28, 29.5); }
  const curves = [
    h => 0.65 * trap(h, 6, 9, 18, 21),
    h => 0.65 * trap(h, 9, 12, 14, 17),
    h => 0.50 * trap(h, 8, 10.5, 15.5, 18),
    h => 0.45 * Math.max(trap(h, 5.5, 7, 8, 9.5), trap(h, 17, 18.5, 19.5, 21)),
    h => 0.18 * night(h)
  ];

  const beams = $$("#reef .beam");
  const corals = $$("#reef .coral");
  const dim = $("#dim");
  const outs = $$(".ch-val");
  const clock = $("#clock");
  const slider = $("#time");
  const playBtn = $("#play");
  const head = $("#playhead");
  const box = $("#demoBox");

  // desenha as cinco curvas no gráfico
  const g = $("#curves");
  const NS = "http://www.w3.org/2000/svg";
  curves.forEach((fn, i) => {
    let d = "";
    for (let k = 0; k <= 96; k++) {
      const h = (k / 96) * 24;
      const x = (k / 96) * 1000;
      const y = 170 - Math.min(1, fn(h) / 0.7) * 150;
      d += (k ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
    }
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    p.setAttribute("stroke", colors[i]);
    g.appendChild(p);
  });

  function render(min) {
    const h = min / 60;
    let total = 0;
    curves.forEach((fn, i) => {
      const v = fn(h);
      total += v;
      const k = Math.min(1, v * 1.4);
      beams[i].style.opacity = (k * 0.75).toFixed(3);
      corals[i].style.transform = "scale(" + (0.82 + k * 0.3).toFixed(3) + ")";
      corals[i].style.opacity = (0.5 + k * 0.5).toFixed(3);
      outs[i].textContent = Math.round(v * 100) + "%";
    });
    dim.setAttribute("opacity", Math.max(0.02, 0.62 - total * 0.4).toFixed(3));
    const x = (min / 1440) * 1000;
    head.setAttribute("x1", x); head.setAttribute("x2", x);
    clock.textContent = String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(Math.floor(min % 60)).padStart(2, "0");
    // a luz da seção acompanha o clima do dia
    box.style.boxShadow = "0 40px 120px rgba(" + (80 + Math.round(total * 120)) + ", 200, 220, " + (0.06 + total * 0.12).toFixed(3) + ")";
  }

  let playing = false, raf = 0, last = 0, visible = false;
  function tick(ts) {
    if (!playing) return;
    if (!last) last = ts;
    const dt = ts - last; last = ts;
    let m = Number(slider.value) + dt * (1440 / 24000);
    if (m >= 1440) m -= 1440;
    slider.value = m;
    render(m);
    raf = requestAnimationFrame(tick);
  }
  function setPlaying(p) {
    playing = p; last = 0;
    playBtn.textContent = p ? "Pausar" : "Reproduzir dia";
    cancelAnimationFrame(raf);
    if (p) raf = requestAnimationFrame(tick);
  }
  playBtn.addEventListener("click", () => setPlaying(!playing));
  slider.addEventListener("input", () => { setPlaying(false); render(Number(slider.value)); });
  render(Number(slider.value));

  // só anima quando a demonstração está na tela
  new IntersectionObserver(es => {
    es.forEach(e => {
      visible = e.isIntersecting;
      if (visible && !reduce && !box.dataset.touched) setPlaying(true);
      if (!visible && playing) setPlaying(false);
    });
  }, { threshold: 0.35 }).observe(box);
  ["pointerdown", "input"].forEach(ev => box.addEventListener(ev, e => { if (e.target === slider) box.dataset.touched = "1"; }));

  // balanço dos corais e nado dos peixes do recife SVG (só roda quando está visível)
  const reef = $("#reef");
  $$("#reef .sway").forEach(el => { el.style.animationDuration = el.dataset.d + "s"; el.style.animationDelay = "-" + (Math.random() * 6).toFixed(1) + "s"; });
  const fishes = $$("#reef .fish").map(el => ({
    el, cx: +el.dataset.cx, cy: +el.dataset.cy, ax: +el.dataset.ax, ay: +el.dataset.ay,
    w: +el.dataset.w, p: +el.dataset.p, s: +el.dataset.s, sx: 1, x: 0, y: 0
  }));
  function fishStep(t) {
    fishes.forEach(f => {
      const a = f.w * t + f.p;
      const x = f.cx + f.ax * Math.cos(a);
      const y = f.cy + f.ay * Math.sin(a * 2) + 10 * Math.sin(a * 5);
      const dx = -f.ax * Math.sin(a) * f.w;          // sinal do movimento horizontal
      const dir = dx >= 0 ? 1 : -1;                  // peixe desenhado olhando para a direita
      f.sx += (dir - f.sx) * 0.12;                   // vira suavemente nas pontas
      const dy = (y - f.y) / Math.max(0.001, Math.abs(x - f.x) || 1);
      const tilt = Math.max(-18, Math.min(18, Math.atan(dy) * 57.3)) * (dir);
      f.el.setAttribute("transform", "translate(" + x.toFixed(1) + " " + y.toFixed(1) + ") rotate(" + tilt.toFixed(1) + ") scale(" + (f.sx * f.s).toFixed(3) + " " + f.s + ")");
      f.x = x; f.y = y;
    });
  }
  let reefOn = false, reefRaf = 0, t0 = performance.now();
  function reefLoop(now) {
    if (!reefOn) return;
    fishStep((now - t0) / 1000);
    reefRaf = requestAnimationFrame(reefLoop);
  }
  fishStep(0);
  new IntersectionObserver(es => {
    es.forEach(e => {
      reefOn = e.isIntersecting && !reduce;
      reef.classList.toggle("off", !e.isIntersecting);
      cancelAnimationFrame(reefRaf);
      if (reefOn) reefRaf = requestAnimationFrame(reefLoop);
    });
  }, { threshold: 0 }).observe(reef);

  /* ---------- entrada ao rolar ---------- */
  const revealObs = new IntersectionObserver(es => {
    es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); revealObs.unobserve(e.target); } });
  }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
  $$(".reveal").forEach((el, i) => { el.style.transitionDelay = (i % 3) * 70 + "ms"; revealObs.observe(el); });

  /* ---------- números ---------- */
  const countObs = new IntersectionObserver(es => {
    es.forEach(e => {
      if (!e.isIntersecting) return;
      countObs.unobserve(e.target);
      const end = Number(e.target.dataset.count);
      if (reduce || end === 0) { e.target.textContent = end; return; }
      const t0 = performance.now(), dur = 1400;
      (function step(t) {
        const p = Math.min(1, (t - t0) / dur);
        e.target.textContent = Math.round(end * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(step);
      })(t0);
    });
  }, { threshold: 0.6 });
  $$("[data-count]").forEach(el => countObs.observe(el));

  if (reduce) return;

  /* ---------- brilho que segue o mouse ---------- */
  const glow = $(".glow");
  window.addEventListener("pointermove", e => {
    glow.style.setProperty("--gx", e.clientX + "px");
    glow.style.setProperty("--gy", e.clientY + "px");
  }, { passive: true });
  $$(".tile").forEach(t => t.addEventListener("pointermove", e => {
    const r = t.getBoundingClientRect();
    t.style.setProperty("--mx", e.clientX - r.left + "px");
    t.style.setProperty("--my", e.clientY - r.top + "px");
  }));
})();

/* modo leve: sem cena 3D, so o fundo simples. Guarda a escolha neste aparelho */
(function () {
  var btn = document.getElementById("liteBtn");
  if (!btn) return;
  function label() {
    var on = document.documentElement.classList.contains("lite");
    btn.textContent = on ? "Ativar cena 3D" : "Modo leve";
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.title = on ? "Voltar a mostrar o recife em 3D" : "Desliga a cena 3D para o site rodar mais leve";
  }
  label();
  btn.addEventListener("click", function () {
    var on = document.documentElement.classList.contains("lite");
    try { localStorage.setItem("lume-lite", on ? "0" : "1"); } catch (e) {}
    location.reload();
  });
  window.addEventListener("lume-lite-auto", label);
})();
