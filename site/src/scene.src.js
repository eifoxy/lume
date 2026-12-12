// Cena 3D do recife do Lume. A luz de cada canal segue a hora do dia, e a hora segue a rolagem.
// Ilustrativa: não lê nem controla nenhuma luminária.
// Build: veja site/src/LEIA-ME.md
import {
  WebGLRenderer, Scene, PerspectiveCamera, FogExp2, Color, Group, Mesh, PlaneGeometry,
  MeshStandardMaterial, MeshLambertMaterial, CylinderGeometry, SphereGeometry, ConeGeometry, TorusGeometry,
  IcosahedronGeometry, ShaderMaterial, AdditiveBlending, DoubleSide, AmbientLight,
  HemisphereLight, PointLight, BufferGeometry, BufferAttribute, Points, PointsMaterial,
  CanvasTexture, ACESFilmicToneMapping, MathUtils, Box3, Vector3, AnimationMixer, LoopRepeat
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

const canvas = document.getElementById("scene");
const hudTime = document.getElementById("hudTime");
const scrim = document.getElementById("scrim");
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const small = Math.min(innerWidth, innerHeight) < 700;

let renderer;
try {
  renderer = new WebGLRenderer({ canvas, antialias: !small, powerPreference: "high-performance" });
} catch (e) {
  document.documentElement.classList.add("no-webgl");
  throw e;
}
const maxDpr = Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.5);
let dpr = maxDpr;
renderer.setPixelRatio(dpr);
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new Scene();
const bgNight = new Color("#02070a"), bgDay = new Color("#0b2230");
scene.background = bgNight.clone();
scene.fog = new FogExp2(0x061a22, 0.032);

const camera = new PerspectiveCamera(48, 1, 0.1, 80);
camera.position.set(0, 1.7, 12);

/* ---------- curvas de luz (as mesmas da demonstração) ---------- */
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
const chColors = ["#5ea8ff", "#f4f5ee", "#a58bff", "#ffbd5e", "#6ff0c8"];
const coralColors = ["#f08fb5", "#9a8ae8", "#58c9a8", "#e0916a", "#7fa2f0"];

/* ---------- luzes ---------- */
const ambient = new AmbientLight(0x2a5568, 0.9);
const hemi = new HemisphereLight(0x3a6a80, 0x07151a, 0.5);
scene.add(ambient, hemi);

/* ---------- fundo do mar ---------- */
const floorGeo = new PlaneGeometry(70, 36, 46, 24);
floorGeo.rotateX(-Math.PI / 2);
{
  const p = floorGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, Math.sin(x * 0.35) * 0.28 + Math.cos(z * 0.5 + x * 0.1) * 0.22 + Math.sin(x * 0.9 + z * 0.7) * 0.06);
  }
  floorGeo.computeVertexNormals();
}
const causU = { uTime: { value: 0 }, uCaus: { value: 0 } };
const floorMat = new MeshLambertMaterial({ color: 0x215260, flatShading: true });
floorMat.onBeforeCompile = sh => {
  sh.uniforms.uTime = causU.uTime; sh.uniforms.uCaus = causU.uCaus;
  sh.vertexShader = sh.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <common>", `#include <common>
      varying vec3 vWP; uniform float uTime; uniform float uCaus;
      float caustic(vec2 uv, float time) {
        vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
        vec2 i = p; float c = 1.0; float inten = .005;
        for (int n = 0; n < 4; n++) {
          float t = time * (1.0 - (3.5 / float(n + 1)));
          i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
          c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));
        }
        c /= 4.0; c = 1.17 - pow(c, 1.4);
        return pow(abs(c), 8.0);
      }`)
    .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(0.35, 0.8, 0.9) * caustic(vWP.xz * 0.07, uTime * 0.5) * uCaus;");
};
const floor = new Mesh(floorGeo, floorMat);
floor.position.set(0, -0.3, -4);
scene.add(floor);

const rockMat = new MeshLambertMaterial({ color: 0x143039, flatShading: true });
[[-11, 0.1, -3, 1.6], [10.5, 0.05, -2, 1.3], [-2, -0.1, -7, 2.4], [6.5, 0, -6, 1.8], [-7, 0, -6, 1.5]].forEach(([x, y, z, s]) => {
  const m = new Mesh(new IcosahedronGeometry(1, 0), rockMat);
  m.scale.set(s, s * 0.7, s * 0.9); m.position.set(x, y, z); m.rotation.set(x, z, 0);
  scene.add(m);
});

/* ---------- horizonte: formas distantes, escurecidas pela neblina ---------- */
const farMat = new MeshLambertMaterial({ color: 0x0f2b35, flatShading: true });
[[-22, 2.2, -24, 9, 5], [-9, 2.8, -28, 11, 6.5], [6, 2.4, -26, 10, 5.6], [20, 2.6, -25, 9, 5.8], [32, 2, -22, 8, 4.8], [-33, 2.4, -22, 9, 5]].forEach(([x, y, z, w, h]) => {
  const m = new Mesh(new IcosahedronGeometry(1, 1), farMat);
  m.scale.set(w, h, w * 0.8); m.position.set(x, y - 2, z);
  scene.add(m);
});

/* ---------- corais ---------- */
// Cada coral expõe glow(k): k de 0 a 1 é a luz do canal que o ilumina.
const xs = [-8, -4, 0, 4, 8], zs = [-1.2, 0.8, -2.4, 0.4, -1.6];
const corals = [];          // os cinco principais, um por canal
const fillers = [];         // corais menores de enfeite, ligados ao canal mais próximo

function makeProceduralCoral(hex, count, seed) {
  const g = new Group();
  const stem = new MeshStandardMaterial({ color: new Color(hex).multiplyScalar(0.6), roughness: 0.7 });
  const tip = new MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.1, roughness: 0.4 });
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1) - 0.5;
    const len = 1.5 + ((seed * 7 + i * 13) % 10) / 10 * 1.1;
    const branch = new Group();
    const geo = new CylinderGeometry(0.035, 0.1, len, 8);
    geo.translate(0, len / 2, 0);
    branch.add(new Mesh(geo, stem));
    const ball = new Mesh(new SphereGeometry(0.13, 12, 10), tip);
    ball.position.y = len;
    branch.add(ball);
    branch.rotation.z = -t * 1.35;
    branch.rotation.x = Math.sin(seed + i) * 0.35;
    g.add(branch);
  }
  return { g, glow: k => { tip.emissiveIntensity = 0.12 + k * 1.5; } };
}

function placeCoral(entry, x, z, scale, rotY, channel) {
  entry.g.position.set(x, 0, z);
  entry.g.rotation.y = rotY;
  entry.base = scale;
  entry.ch = channel;
  scene.add(entry.g);
}

function buildFallbackCorals() {
  coralColors.forEach((c, i) => {
    const e = makeProceduralCoral(c, i === 3 ? 3 : 5, i + 1);
    placeCoral(e, xs[i], zs[i], 1, 0, i);
    corals.push(e);
  });
}

const loader = new GLTFLoader();
loader.load("models/coral-set.glb", gltf => {
  const nodes = [];
  gltf.scene.traverse(o => { if (o.isMesh) nodes.push(o); });
  const make = (idx, scale) => {
    const src = nodes[idx % nodes.length];
    const inner = src.clone();
    inner.position.set(0, 0, 0);
    inner.material = src.material.clone();
    inner.material.emissiveIntensity = 0.3;
    const g = new Group();
    g.add(inner);
    return { g, glow: k => { inner.material.emissiveIntensity = 0.3 + k * 0.8; } };
  };
  const order = [5, 2, 0, 3, 6];                       // um coral diferente por canal
  order.forEach((n, i) => {
    const e = make(n, 1);
    placeCoral(e, xs[i], zs[i], 2.6, i * 1.3, i);
    corals.push(e);
  });
  [[-11, 2.2, 1, 1.5], [-6, 3.4, 4, 1.2], [-2, 4, 7, 1.6], [2.2, 3.2, 1, 1.3], [6, 2.6, 6, 1.7], [10.5, 1.6, 3, 1.4], [-9.8, -3.5, 0, 1.2], [8.4, -3.8, 7, 1.5]]
    .forEach(([x, z, n, sc], j) => {
      const e = make(n, 1);
      const ch = Math.max(0, Math.min(4, Math.round((x + 8) / 4)));
      placeCoral(e, x, z, sc, j * 2.1, ch);
      fillers.push(e);
    });
}, undefined, buildFallbackCorals);

/* ---------- feixes e luzes de cada canal ---------- */
const beamMat = (hex) => new ShaderMaterial({
  uniforms: { uColor: { value: new Color(hex) }, uOpacity: { value: 0 }, uTime: { value: 0 } },
  vertexShader: `
    varying float vT; varying vec3 vN; varying vec3 vV; varying float vA;
    void main(){
      vA = atan(position.x, position.z);
      vT = (position.y + 6.0) / 12.0;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vN = normalize(normalMatrix * normal);
      vV = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    uniform vec3 uColor; uniform float uOpacity; uniform float uTime;
    varying float vT; varying vec3 vN; varying vec3 vV; varying float vA;
    void main(){
      float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.5);
      float fade = pow(clamp(vT, 0.0, 1.0), 1.25);
      float shimmer = 0.9 + 0.1 * sin(uTime * 1.4 + vT * 16.0);
      float streak = 0.72 + 0.28 * sin(vA * 7.0 + uTime * 0.35 + vT * 3.0) * sin(vA * 13.0 - uTime * 0.2);
      gl_FragColor = vec4(uColor, edge * fade * uOpacity * shimmer * streak);
    }`,
  transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide
});
const beams = chColors.map((c, i) => {
  const m = new Mesh(new ConeGeometry(2.7, 12, 24, 1, true), beamMat(c));
  m.position.set(xs[i], 5, zs[i]);
  scene.add(m);
  const light = new PointLight(c, 0, 18, 2);
  light.position.set(xs[i], 4.5, zs[i] + 1.5);
  scene.add(light);
  return { m, light };
});

/* ---------- peixes (modelos GLB, Quaternius, CC0) ---------- */
const fishDefs = [
  { m: "clownfish", len: 1.6, c: [0, 3.0, -1], a: [6.2, 0.9, 2.2], w: 0.22, p: 0 },
  { m: "bluetang", len: 2.0, c: [2, 2.1, 0], a: [5.0, 0.6, 2.8], w: -0.3, p: 2.1 },
  { m: "yellowtang", len: 1.7, c: [-3, 4.0, -2], a: [4.4, 0.7, 1.6], w: 0.36, p: 4.0 },
  { m: "butterflyfish", len: 1.4, c: [3, 3.5, -3], a: [5.5, 0.8, 1.5], w: 0.27, p: 1.0 },
  { m: "clownfish", len: 1.0, c: [-1, 2.2, 1], a: [4.0, 0.5, 2.0], w: -0.41, p: 5.2 }
].slice(0, small ? 3 : 5).map(d => small ? { ...d, len: d.len * 0.62, c: [d.c[0], d.c[1], d.c[2] - 3], a: [d.a[0], d.a[1], d.a[2] * 0.5] } : d);
const fishes = [];
const mixers = [];
const cache = {};
const eyeDir = new Vector3(), tmpV = new Vector3(), bbox = new Box3(), bsize = new Vector3(), bcen = new Vector3();

function setupFish(def, gltf) {
  const obj = cloneSkinned(gltf.scene);
  obj.updateMatrixWorld(true);
  obj.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  bbox.setFromObject(obj); bbox.getSize(bsize); bbox.getCenter(bcen);
  const length = Math.max(bsize.x, bsize.z);

  // descobre para onde fica a cabeça: o lado onde estão os olhos (o GLTFLoader cria um mesh por material)
  let n = 0; eyeDir.set(0, 0, 0);
  obj.traverse(o => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.length === 1 && mats[0].name === "Eyes") {
      for (let k = 0; k < pos.count; k++) { tmpV.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld); eyeDir.add(tmpV); n++; }
    }
  });
  let yaw = 0;
  if (n) { eyeDir.divideScalar(n).sub(bcen); yaw = -Math.atan2(-eyeDir.z, eyeDir.x); }
  if (location.search.includes("debug")) console.log("peixe", def.m, "olhos:", n, "yaw:", yaw.toFixed(2), "dir:", eyeDir.x.toFixed(2), eyeDir.z.toFixed(2));

  const pivot = new Group();   // gira o modelo para a cabeça apontar para +x
  obj.position.sub(bcen);
  const inner = new Group(); inner.add(obj); inner.rotation.y = yaw;
  pivot.add(inner);
  const root = new Group();
  root.add(pivot);
  root.scale.setScalar((def.len * 1.35) / length);
  scene.add(root);

  const mixer = new AnimationMixer(obj);
  const clip = gltf.animations.find(c => /Swimming_Normal/.test(c.name)) || gltf.animations[0];
  if (clip) {
    const act = mixer.clipAction(clip);
    act.setLoop(LoopRepeat, Infinity);
    act.timeScale = 0.9 + Math.random() * 0.5;
    act.time = Math.random() * clip.duration;
    act.play();
    mixers.push(mixer);
  }
  fishes.push({ g: root, d: def });
}
fishDefs.forEach(def => {
  const go = gltf => setupFish(def, gltf);
  if (cache[def.m]) { cache[def.m].then(go); return; }
  cache[def.m] = new Promise(res => loader.load("models/" + def.m + ".glb", gltf => { res(gltf); }, undefined, () => res(null)))
    .then(g => g);
  cache[def.m].then(g => { if (g) go(g); });
});
function fishPos(d, t, out) {
  const a = d.w * t + d.p;
  out[0] = d.c[0] + d.a[0] * Math.cos(a);
  out[1] = d.c[1] + d.a[1] * Math.sin(a * 2.0);
  out[2] = d.c[2] + d.a[2] * Math.sin(a);
}

/* ---------- bolhas ---------- */
function dotTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d");
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, "rgba(220,255,245,.9)"); g.addColorStop(0.5, "rgba(190,245,232,.25)"); g.addColorStop(1, "rgba(190,245,232,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}
const N = small ? 120 : 260;
const bPos = new Float32Array(N * 3), bSpd = new Float32Array(N), bSeed = new Float32Array(N);
for (let i = 0; i < N; i++) {
  bPos[i * 3] = (Math.random() - 0.5) * 30;
  bPos[i * 3 + 1] = Math.random() * 10;
  bPos[i * 3 + 2] = (Math.random() - 0.5) * 14;
  bSpd[i] = 0.25 + Math.random() * 0.6; bSeed[i] = Math.random() * 6.28;
}
const bGeo = new BufferGeometry();
bGeo.setAttribute("position", new BufferAttribute(bPos, 3));
const bubbles = new Points(bGeo, new PointsMaterial({ size: 0.18, map: dotTexture(), transparent: true, depthWrite: false, opacity: 0.8, blending: AdditiveBlending }));
scene.add(bubbles);

/* ---------- estado e laço ---------- */
let mx = 0, my = 0, smx = 0, smy = 0;
window.addEventListener("pointermove", e => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; }, { passive: true });

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 0.8 ? 62 : 48;
  camera.updateProjectionMatrix();
}
resize();
window.addEventListener("resize", resize);

let target = 0, prog = 0, lastLabel = "";
function readScroll() {
  const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  target = MathUtils.clamp(scrollY / max, 0, 1);
}
readScroll();
window.addEventListener("scroll", readScroll, { passive: true });

const tmp = [0, 0, 0], tmp2 = [0, 0, 0], kk = [0, 0, 0, 0, 0];
const dayC = new Color();

function frame(time, dt) {
  prog += (target - prog) * Math.min(1, dt * 4);
  const hour = (10 + prog * 26) % 24;

  let total = 0;
  for (let i = 0; i < 5; i++) {
    const v = curves[i](hour);
    total += v;
    const k = Math.min(1, v * 1.5);
    const b = beams[i];
    b.m.material.uniforms.uOpacity.value = k * 0.6;
    b.m.material.uniforms.uTime.value = time;
    b.light.intensity = 140 * k;
    kk[i] = k;
  }
  corals.forEach(c => {
    const k = kk[c.ch];
    c.glow(k);
    const sc = c.base * (0.88 + k * 0.22);
    c.g.scale.set(sc, sc, sc);
    c.g.rotation.z = Math.sin(time * 0.6 + c.ch) * 0.03;
  });
  fillers.forEach(c => { c.glow(kk[c.ch] * 0.8); const sc = c.base * (0.92 + kk[c.ch] * 0.12); c.g.scale.set(sc, sc, sc); });
  const lum = Math.min(1, total);
  causU.uTime.value = time; causU.uCaus.value = 0.2 + lum * 1.1;
  ambient.intensity = 0.7 + lum * 0.9;
  hemi.intensity = 0.3 + lum * 0.5;
  dayC.copy(bgNight).lerp(bgDay, lum);
  scene.background.copy(dayC);
  scene.fog.color.copy(dayC);

  // peixes
  fishes.forEach(f => {
    fishPos(f.d, time, tmp); fishPos(f.d, time + 0.05, tmp2);
    f.g.position.set(tmp[0], tmp[1], tmp[2]);
    f.g.rotation.y = Math.atan2(-(tmp2[2] - tmp[2]), tmp2[0] - tmp[0]);
    f.g.rotation.z = (tmp2[1] - tmp[1]) * 3;
  });
  mixers.forEach(m => m.update(dt));

  // bolhas
  const p = bGeo.attributes.position;
  for (let i = 0; i < N; i++) {
    let y = p.getY(i) + bSpd[i] * dt;
    if (y > 10) y = 0;
    p.setY(i, y);
    p.setX(i, p.getX(i) + Math.sin(time * 0.8 + bSeed[i]) * 0.0025);
  }
  p.needsUpdate = true;

  // camera: parallax do mouse + avanço pela rolagem
  smx += (mx - smx) * Math.min(1, dt * 2.5);
  smy += (my - smy) * Math.min(1, dt * 2.5);
  const z = 12 - prog * 4.5;
  camera.position.set(smx * 2.6 + Math.sin(time * 0.17) * 0.35, 1.7 - smy * 1.1 + Math.sin(prog * 6.28) * 0.35 + Math.sin(time * 0.23) * 0.12, z);
  const portrait = camera.aspect < 0.8;
  camera.lookAt(smx * 0.8, (portrait ? 3.9 : 2.7) + prog * 0.4, 0);

  // véu para dar leitura ao texto conforme a página desce
  const veil = MathUtils.clamp(scrollY / (innerHeight * 0.9), 0, 1);
  scrim.style.opacity = (veil * 0.8).toFixed(3);

  // relógio
  const hh = String(Math.floor(hour)).padStart(2, "0");
  const mm = String(Math.floor((hour % 1) * 60)).padStart(2, "0");
  const label = hh + ":" + mm;
  if (label !== lastLabel) { hudTime.textContent = label; lastLabel = label; }

  renderer.render(scene, camera);
}

// limite de 60 quadros por segundo e resolução dinâmica: se o aparelho sofre, a cena baixa a nitidez
let last = performance.now(), running = true, acc = 0, slow = 0, fast = 0, frames = 0, lowRes = 0;
const STEP_FULL = 1000 / 58, STEP_COVERED = 1000 / 30;
function loop(now) {
  if (!running) return;
  requestAnimationFrame(loop);
  const elapsed = now - last;
  if (elapsed < (scrollY > innerHeight * 1.1 ? STEP_COVERED : STEP_FULL)) return;
  last = now;
  const t0 = performance.now();
  frame(now / 1000, Math.min(0.05, elapsed / 1000));
  const cost = performance.now() - t0;
  frames++;
  if (cost > 9 || elapsed > 26) { slow++; fast = 0; } else if (cost < 4 && elapsed < 20) { fast++; slow = 0; } else { slow = 0; fast = 0; }
  if (dpr <= 0.7 && (cost > 9 || elapsed > 40)) lowRes++; else if (cost < 6) lowRes = 0;
  if (lowRes >= 90) {
    // mesmo na menor resolucao o aparelho nao acompanha: desliga a cena e lembra a escolha
    running = false;
    document.documentElement.classList.add("lite", "no-webgl");
    document.documentElement.classList.remove("webgl-ready");
    try { localStorage.setItem("lume-lite", "auto"); } catch (e) {}
    window.dispatchEvent(new Event("lume-lite-auto"));
    return;
  }
  if (slow >= 20 && dpr > 0.7) { dpr = Math.max(0.7, dpr - 0.2); renderer.setPixelRatio(dpr); resize(); slow = 0; }
  else if (fast >= 240 && dpr < maxDpr) { dpr = Math.min(maxDpr, dpr + 0.15); renderer.setPixelRatio(dpr); resize(); fast = 0; }
}
document.addEventListener("visibilitychange", () => {
  running = !document.hidden;
  if (running) { last = performance.now(); requestAnimationFrame(loop); }
});

document.documentElement.classList.add("webgl-ready");
if (reduce) {
  // sem animação contínua: um quadro estático, atualizado só ao rolar
  frame(2, 0.016);
  window.addEventListener("scroll", () => { prog = target; frame(2, 0.016); }, { passive: true });
  window.addEventListener("resize", () => frame(2, 0.016));
} else {
  requestAnimationFrame(loop);
}
