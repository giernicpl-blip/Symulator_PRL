/* =====================================================================
   swiat_h.js – roślinność i krajobraz: drzewa z listowiem (lipa, brzoza,
   topola, świerk), kępy trawy, pola uprawne za miastem, drogi z aleją
   topolową, słupy z drutami, znaki i las na horyzoncie. Pory roku.
   ===================================================================== */
(function () {
'use strict';
const S = window.Swiat, T = THREE;
const plotno = S.plotno;

/* ------------------------------------------------------------ losowość powtarzalna */
function rng(z) { let a = z >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let R = rng(1976);
const r = (a, b) => a + R() * (b - a);
const wybierz = (a) => a[Math.floor(R() * a.length)];

/* ------------------------------------------------------------ łączenie geometrii */
function scal(lista) {
  const czesci = lista.map(g => {
    const n = g.index ? g.toNonIndexed() : g;
    if (!n.attributes.normal) n.computeVertexNormals();
    if (!n.attributes.color) { const c = new Float32Array(n.attributes.position.count * 3).fill(1); n.setAttribute('color', new T.BufferAttribute(c, 3)); }
    if (!n.attributes.uv) n.setAttribute('uv', new T.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
    return n;
  });
  const out = new T.BufferGeometry();
  for (const [a, k] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
    let n = 0; for (const c of czesci) n += c.attributes[a].count * k;
    const arr = new Float32Array(n); let o = 0;
    for (const c of czesci) { arr.set(c.attributes[a].array.subarray(0, c.attributes[a].count * k), o); o += c.attributes[a].count * k; }
    out.setAttribute(a, new T.BufferAttribute(arr, k));
  }
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
}
function kolorujGeo(g, f) {     // f(x,y,z) -> mnożnik jasności (vertex color)
  const p = g.attributes.position, c = g.attributes.color;
  for (let i = 0; i < p.count; i++) { const v = f(p.getX(i), p.getY(i), p.getZ(i)); c.setXYZ(i, v[0], v[1], v[2]); }
}
const tex = (c, rep) => { const t = new T.CanvasTexture(c); t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); } return t; };

/* ------------------------------------------------------------ instancje w komórkach (odcinanie poza kamerą działa) */
// lista: [x, z, ...]; ustaw(item, m4, kolor) -> wypełnia macierz i kolor; zwraca siatki
function wKomorkach(geo, mat, lista, komorka, promien, ustaw, nazwa) {
  const kom = new Map();
  for (const it of lista) { const k = Math.floor(it[0] / komorka) + ',' + Math.floor(it[1] / komorka); if (!kom.has(k)) kom.set(k, []); kom.get(k).push(it); }
  const wynik = [], c = new T.Color();
  for (const el of kom.values()) {
    const g = geo.clone();
    const M = new T.InstancedMesh(g, mat, el.length);
    let sx = 0, sz = 0; for (const it of el) { sx += it[0]; sz += it[1]; }
    const cx = sx / el.length, cz = sz / el.length; let rad = 0;
    el.forEach((it, i) => { c.setRGB(1, 1, 1); ustaw(it, _m, c, i); M.setMatrixAt(i, _m); M.setColorAt(i, c); rad = Math.max(rad, Math.hypot(it[0] - cx, it[1] - cz)); });
    g.boundingSphere = new T.Sphere(new T.Vector3(cx, promien * 0.5, cz), rad + promien);
    M.name = nazwa; M.userData.poz = el;
    S.scena.add(M); wynik.push(M);
  }
  return wynik;
}

/* ------------------------------------------------------------ tekstury: liście, kora, trawa */
function hsl(h, s, l, a) { return `hsla(${h},${s}%,${l}%,${a ?? 1})`; }
function texListowie(rodz) {
  const N = 512;
  const c = plotno(N, N, (g) => {
    const brz = rodz === 'brzoza', igly = rodz === 'igly';
    const skupiska = [];
    for (let i = 0; i < (igly ? 9 : 14); i++) { const a = R() * 6.28, d = Math.sqrt(R()) * N * 0.3; skupiska.push([N / 2 + Math.cos(a) * d, N / 2 + Math.sin(a) * d, N * r(0.11, 0.19)]); }
    const n = igly ? 2600 : brz ? 2600 : 1700;
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n * (pass ? 0.55 : 1); i++) {
      const [cx, cy, cr] = skupiska[Math.floor(R() * skupiska.length)];
      const a = R() * 6.28, d = Math.pow(R(), 0.7) * cr;
      const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.9;
      const gora = 1 - y / N, od = d / cr;
      // ciemniej w środku i na dole, jaśniej na wierzchu – głębia korony
      const L = (igly ? 16 : brz ? 30 : 22) + gora * (igly ? 12 : 16) + od * 8 + (pass ? 9 : 0) + r(-5, 5);
      const H = igly ? r(118, 135) : brz ? r(68, 92) : r(78, 104);
      g.fillStyle = hsl(H, igly ? 34 : brz ? 52 : 46, L);
      g.save(); g.translate(x, y); g.rotate(R() * 6.28);
      if (igly) { g.fillRect(-7, -0.9, 14, 1.8); }
      else { const s = brz ? r(4, 7) : r(7, 12); g.beginPath(); g.ellipse(0, 0, s, s * 0.55, 0, 0, 7); g.fill(); }
      g.restore();
    }
    // gałązki prześwitujące
    g.strokeStyle = 'rgba(60,45,30,0.5)'; g.lineWidth = 2;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(N / 2 + r(-20, 20), N * 0.85); g.quadraticCurveTo(N / 2 + r(-90, 90), N * 0.5, N / 2 + r(-170, 170), N * r(0.15, 0.4)); g.stroke(); }
  });
  const t = tex(c);
  return t;
}
function texKora(rodz) {
  return tex(plotno(128, 256, (g, w, h) => {
    if (rodz === 'brzoza') {
      g.fillStyle = '#e6e2d6'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(30,28,26,${r(0.4, 0.9)})`; g.fillRect(R() * w, R() * h, r(6, 26), r(1.5, 4)); }
      for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(150,140,120,${R() * 0.25})`; g.fillRect(R() * w, R() * h, 2, 1); }
    } else {
      g.fillStyle = rodz === 'swierk' ? '#6a5442' : '#7a6a5a'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${r(20, 40)},${r(16, 30)},${r(10, 22)},${r(0.4, 0.8)})`; g.lineWidth = r(1.5, 4);
        g.beginPath(); let x = R() * w; g.moveTo(x, 0); for (let y = 0; y <= h; y += 16) { x += r(-4, 4); g.lineTo(x, y); } g.stroke(); }
      for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(160,150,130,${R() * 0.18})`; g.fillRect(R() * w, R() * h, 2, 3); }
      for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(90,110,60,${R() * 0.3})`; g.fillRect(R() * w, h * 0.7 + R() * h * 0.3, r(3, 8), r(3, 8)); }   // mech u dołu
    }
  }), 1);
}
function texTrawa() {
  const t = tex(plotno(256, 128, (g, w, h) => {
    for (let i = 0; i < 260; i++) {
      const x = r(4, w - 4), wys = h * r(0.35, 0.98), sz = r(1.5, 3.2), wyg = r(-14, 14);
      const L = r(30, 44), H = r(72, 98);
      const gr = g.createLinearGradient(0, h, 0, h - wys); gr.addColorStop(0, hsl(H, 42, L * 0.75)); gr.addColorStop(1, hsl(H - 6, 50, L + 10));
      g.fillStyle = gr; g.beginPath(); g.moveTo(x - sz, h); g.quadraticCurveTo(x + wyg * 0.3, h - wys * 0.6, x + wyg, h - wys); g.quadraticCurveTo(x + wyg * 0.3 + sz * 0.4, h - wys * 0.55, x + sz, h); g.fill();
    }
    for (let i = 0; i < 6; i++) { const x = r(10, w - 10), y = h * r(0.05, 0.35); g.fillStyle = wybierz(['#f4f0e0', '#f0d64a', '#e8e8f8', '#d86ab0']); g.beginPath(); g.arc(x, y, r(1.8, 3), 0, 7); g.fill(); }
  }));
  return t;
}
function texMakro() {
  const t = tex(plotno(256, 256, (g, w, h) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const x = R() * w, y = R() * h, rr = r(8, 50);
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      const v1 = Math.floor(r(60, 200)), v2 = Math.floor(r(60, 200));
      gr.addColorStop(0, `rgba(${v1},${v2},128,0.35)`); gr.addColorStop(1, `rgba(${v1},${v2},128,0)`);
      g.fillStyle = gr;
      for (const [dx, dy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { g.save(); g.translate(dx, dy); g.fillRect(x - rr, y - rr, rr * 2, rr * 2); g.restore(); }
    }
  }), 1);
  t.encoding = T.LinearEncoding; t.prlDane = true;
  return t;
}
// cały drzewostan na jednej karcie (las w oddali)
function texDrzewoKarta(iglaste) {
  return tex(plotno(256, 512, (g, w, h) => {
    g.fillStyle = '#3a2c20'; g.fillRect(w / 2 - 5, h * 0.55, 10, h * 0.45);
    const n = iglaste ? 1500 : 1800;
    for (let i = 0; i < n; i++) {
      let x, y;
      if (iglaste) { y = r(0.02, 0.86) * h; const sz = (y / h) * w * 0.42; x = w / 2 + r(-1, 1) * sz; }
      else { const a = R() * 6.28, d = Math.sqrt(R()); x = w / 2 + Math.cos(a) * d * w * 0.46; y = h * 0.36 + Math.sin(a) * d * h * 0.32; }
      const L = (iglaste ? 14 : 20) + (1 - y / h) * 14 + r(-4, 4);
      g.fillStyle = hsl(iglaste ? r(115, 140) : r(78, 104), iglaste ? 32 : 44, L);
      g.beginPath(); g.ellipse(x, y, iglaste ? 7 : 9, 4, R() * 3, 0, 7); g.fill();
    }
  }));
}

/* ------------------------------------------------------------ materiały roślin (wiatr, przycięcie alfa) */
const wiatr = { value: 0 };
const obieStrony = (f) => f.replace('( gl_FrontFacing ) ? vLightFront : vLightBack', 'vLightFront').replace('( gl_FrontFacing ) ? vIndirectFront : vIndirectBack', 'vIndirectFront');
function zWiatrem(m, sila, odWys) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = obieStrony(sh.fragmentShader);
    sh.uniforms.uWiatr = wiatr;
    sh.vertexShader = 'uniform float uWiatr;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 wsp = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
      #else
        vec3 wsp = vec3(0.0);
      #endif
      float wy = max(position.y - ${odWys.toFixed(2)}, 0.0);
      transformed.x += sin(uWiatr * 1.3 + wsp.x * 0.21 + position.y * 0.5) * ${sila.toFixed(3)} * wy;
      transformed.z += cos(uWiatr * 1.05 + wsp.z * 0.17 + position.x * 0.4) * ${(sila * 0.8).toFixed(3)} * wy;`);
  };
  m.customProgramCacheKey = () => 'wiatr' + sila + odWys;
  return m;
}
function matListowie(t) {
  return zWiatrem(new T.MeshLambertMaterial({ map: t, alphaTest: 0.42, side: T.DoubleSide, vertexColors: true }), 0.022, 2.5);
}
function glebia(t) { return new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: t, alphaTest: 0.42 }); }

/* ------------------------------------------------------------ geometrie drzew */
const _v = new T.Vector3(), _q = new T.Quaternion(), _e = new T.Euler(), _s = new T.Vector3(), _m = new T.Matrix4(), _y = new T.Vector3(0, 1, 0);
function konar(r0, r1, dl, skad, kier, seg) {
  const g = new T.CylinderGeometry(r1, r0, dl, seg || 6, 1, true); g.translate(0, dl / 2, 0);
  _q.setFromUnitVectors(_y, kier.clone().normalize());
  g.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(_q)); g.translate(skad.x, skad.y, skad.z);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * dl / 1.6);
  return g;
}
function pienGeo(o) {
  const lista = [konar(o.r0, o.r1, o.h, new T.Vector3(0, 0, 0), new T.Vector3(0, 1, 0), 8)];
  for (let i = 0; i < o.gal; i++) {
    const a = i / o.gal * 6.28 + r(-0.3, 0.3), y = o.h * r(0.62, 0.98);
    const kier = new T.Vector3(Math.cos(a) * o.roz, r(0.8, 1.3), Math.sin(a) * o.roz);
    lista.push(konar(o.r1 * 0.8, o.r1 * 0.25, o.dl * r(0.65, 0.95), new T.Vector3(0, y, 0), kier, 5));
    // drugie piętro gałązek (zimą widać szkielet korony)
    const k2 = kier.clone().normalize().multiplyScalar(o.dl * 0.6).add(new T.Vector3(0, y, 0));
    for (let j = 0; j < 2; j++) lista.push(konar(o.r1 * 0.22, 0.015, o.dl * 0.45, k2, new T.Vector3(kier.x + r(-0.8, 0.8), r(0.6, 1.4), kier.z + r(-0.8, 0.8)), 4));
  }
  const g = scal(lista);
  kolorujGeo(g, (x, y) => { const v = Math.min(1.25, 0.85 + y * 0.08); return [v, v, v]; });
  return g;
}
function koronaGeo(o) {
  const lista = [];
  const c = new T.Vector3(0, o.cy, 0);
  for (let i = 0; i < o.n; i++) {
    const p = new T.PlaneGeometry(1, 1);
    const s = o.roz * r(0.75, 1.25);
    let pos;
    if (o.stozek) {
      const t = i / o.n, y = o.y0 + t * (o.cy * 2 - o.y0) * 0.95, rad = o.rx * (1 - t) + 0.25;
      const a = i * 2.39996 + r(-0.3, 0.3);
      pos = new T.Vector3(Math.cos(a) * rad * 0.6, y, Math.sin(a) * rad * 0.6);
      _e.set(r(0.25, 0.6), a + Math.PI / 2, 0); _q.setFromEuler(_e);
      _s.set(s * (0.6 + rad * 0.45), s * 0.8, 1);
    } else {
      const a = R() * 6.28, b = Math.acos(r(-0.75, 1)), d = Math.pow(R(), 0.45);
      pos = new T.Vector3(Math.sin(b) * Math.cos(a) * o.rx * d, Math.cos(b) * o.ry * d + o.cy, Math.sin(b) * Math.sin(a) * o.rz * d);
      _e.set(r(-0.7, 0.7), R() * 6.28, r(-0.4, 0.4)); _q.setFromEuler(_e);
      _s.set(s, s, 1);
    }
    _m.compose(pos, _q, _s); p.applyMatrix4(_m);
    // normalne „kuliste” – korona cieniowana jak bryła, a nie płaskie karty
    const nr = p.attributes.normal, ps = p.attributes.position;
    for (let k = 0; k < ps.count; k++) {
      _v.set(ps.getX(k) - c.x, (ps.getY(k) - c.y) * (o.stozek ? 0.5 : 1), ps.getZ(k) - c.z).normalize();
      _v.y += 0.35; _v.normalize(); nr.setXYZ(k, _v.x, _v.y, _v.z);
    }
    lista.push(p);
  }
  const g = scal(lista);
  // środek i spód korony ciemniejsze (cień własny)
  kolorujGeo(g, (x, y, z) => {
    const dy = (y - (o.cy - o.ry)) / (2 * o.ry), dr = Math.min(1, Math.hypot(x / o.rx, z / o.rz));
    const v = 0.42 + 0.38 * Math.max(0, Math.min(1, dy)) + 0.28 * dr;
    return [v, v, v * 0.95];
  });
  return g;
}

/* ------------------------------------------------------------ gatunki */
const GAT = {
  lipa:   { kora: 'lipa', lisc: 'lisc', pien: { h: 3.6, r0: 0.27, r1: 0.17, gal: 6, roz: 0.9, dl: 2.6 }, korona: { n: 62, cy: 6.4, rx: 3.4, ry: 3.0, rz: 3.4, roz: 2.5 } },
  dab:    { kora: 'lipa', lisc: 'lisc', pien: { h: 3.0, r0: 0.36, r1: 0.22, gal: 7, roz: 1.3, dl: 3.0 }, korona: { n: 70, cy: 6.0, rx: 4.0, ry: 2.9, rz: 4.0, roz: 2.7 } },
  brzoza: { kora: 'brzoza', lisc: 'brzoza', pien: { h: 5.4, r0: 0.16, r1: 0.09, gal: 5, roz: 0.6, dl: 2.0 }, korona: { n: 44, cy: 6.6, rx: 2.1, ry: 3.1, rz: 2.1, roz: 1.8 } },
  topola: { kora: 'lipa', lisc: 'lisc', pien: { h: 3.0, r0: 0.3, r1: 0.2, gal: 5, roz: 0.25, dl: 4.0 }, korona: { n: 50, cy: 8.6, rx: 1.7, ry: 5.8, rz: 1.7, roz: 2.2 } },
  swierk: { kora: 'swierk', lisc: 'igly', iglaste: true, pien: { h: 2.0, r0: 0.22, r1: 0.12, gal: 0, roz: 0, dl: 0 }, korona: { n: 56, cy: 6.0, rx: 2.8, ry: 6, rz: 2.8, roz: 2.2, stozek: true, y0: 1.2 } },
};
const DRZEWA = {};          // gatunek -> { P, K, lista }
const TEX = {};
function texLisci(k) { return TEX['l' + k] || (TEX['l' + k] = texListowie(k)); }
function texKory(k) { return TEX['k' + k] || (TEX['k' + k] = texKora(k)); }
const BARWA = {             // odcień liści (mnożnik) w porach roku
  lato:   ['#ffffff', '#f2fff0', '#fffbe6'],
  wiosna: ['#e6ffb8', '#f0ffc4', '#ddf5a6'],
  jesien: ['#ffb24a', '#ffd25a', '#e9873a', '#c9d070', '#ff9a3a'],
};
function zasadz(lista, komorka) {       // lista: [x, z, skala, gatunek]
  const grupy = {};
  for (const d of lista) (grupy[d[3]] = grupy[d[3]] || []).push(d);
  for (const [gat, poz] of Object.entries(grupy)) {
    const o = GAT[gat];
    const pg = pienGeo(o.pien), kg = koronaGeo(o.korona);
    const mp = new T.MeshLambertMaterial({ map: texKory(o.kora), vertexColors: true });
    const tl = texLisci(o.lisc);
    const mk = matListowie(tl), gl = glebia(tl);
    const wys = (o.korona.cy + o.korona.ry) * 1.3;
    const ustaw = (it, m4) => {
      const s = it[2], kat = (it[0] * 12.9898 + it[1] * 78.233) % 6.28;
      _e.set(0, kat, 0); _q.setFromEuler(_e); _s.set(s, s * (0.95 + (kat % 0.2)), s); _v.set(it[0], 0, it[1]);
      m4.compose(_v, _q, _s);
    };
    const P = wKomorkach(pg, mp, poz, komorka || 135, wys, ustaw, 'pnie_' + gat);
    const K = wKomorkach(kg, mk, poz, komorka || 135, wys, ustaw, 'korony_' + gat);
    for (const k of K) k.customDepthMaterial = gl;
    if (!DRZEWA[gat]) DRZEWA[gat] = { P: [], K: [] };
    DRZEWA[gat].P.push(...P); DRZEWA[gat].K.push(...K);
  }
}

/* ------------------------------------------------------------ maska: gdzie jest goła trawa (rzut z góry) */
const MASKA = { N: 1024, Z: 170, dane: null };
function zrobMaske() {
  const Rr = S.renderer, sc = S.scena, N = MASKA.N, Z = MASKA.Z;
  const rt = new T.WebGLRenderTarget(N, N);
  const cam = new T.OrthographicCamera(-Z, Z, Z, -Z, 1, 300);
  cam.up.set(0, 0, -1); cam.position.set(0, 150, 0); cam.lookAt(0, 0, 0);
  const ukryte = [];
  sc.traverse(o => { if (o.visible && (o === S.grunt || o.isInstancedMesh || o.isSprite || o.isPoints || o.name === 'niebo')) { ukryte.push(o); } });
  for (const o of ukryte) o.visible = false;
  const tlo = sc.background, mgla = sc.fog;
  sc.background = null; sc.fog = null;
  sc.overrideMaterial = new T.MeshBasicMaterial({ color: '#000000', side: T.DoubleSide });
  const stare = Rr.getClearColor(new T.Color()), alfa = Rr.getClearAlpha();
  Rr.setRenderTarget(rt); Rr.setClearColor(0xffffff, 1); Rr.clear(); Rr.render(sc, cam);
  const px = new Uint8Array(N * N * 4); Rr.readRenderTargetPixels(rt, 0, 0, N, N, px);
  Rr.setRenderTarget(null); Rr.setClearColor(stare, alfa);
  sc.overrideMaterial = null; sc.background = tlo; sc.fog = mgla;
  for (const o of ukryte) o.visible = true;
  rt.dispose();
  MASKA.dane = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) MASKA.dane[i] = px[i * 4] > 128 ? 1 : 0;
}
// 1 = trawa (nic nad gruntem); ok(x, z, margines w metrach)
function wolne(x, z, marg) {
  const { N, Z, dane } = MASKA; if (!dane) return false;
  if (Math.abs(x) > Z - 1 || Math.abs(z) > Z - 1) return true;
  if (x > -76 && x < 42 && z < -68) return false;          // teren zakładu i dojazd do garnizonu (swiat_garnizon.js)
  if ((Math.abs(x) > 124 || Math.abs(z) > 124) && (Math.abs(x) < 10 || Math.abs(z) < 10)) return false;   // drogi wylotowe
  if (Math.abs(x) > 140 || Math.abs(z) > 140) return false;  // dalej są pola
  const k = N / (2 * Z), m = Math.ceil((marg || 0) * k);
  const i0 = Math.floor((x + Z) * k), j0 = Math.floor((Z - z) * k);
  for (let dj = -m; dj <= m; dj += Math.max(1, m)) for (let di = -m; di <= m; di += Math.max(1, m)) {
    const i = i0 + di, j = j0 + dj;
    if (i < 0 || j < 0 || i >= N || j >= N || !dane[j * N + i]) return false;
  }
  return true;
}
S.wolneMiejsce = wolne;

/* ------------------------------------------------------------ drzewa w mieście (zamiast dawnych „kulek”) */
S.init_drzewa = function (pozycje) {
  R = rng(1976);
  zrobMaske();
  const lista = [];
  for (const [x, z, s] of pozycje) lista.push([x, z, s * r(0.85, 1.0), R() < 0.7 ? 'lipa' : R() < 0.5 ? 'brzoza' : 'dab']);
  // dosadzamy na trawnikach: z dala od budynków i chodników
  const juz = lista.map(d => [d[0], d[1]]);
  const blisko = (x, z, d) => juz.some(([a, b]) => (a - x) * (a - x) + (b - z) * (b - z) < d * d);
  for (let k = 0; k < 2600 && lista.length < 260; k++) {
    const x = r(-128, 128), z = r(-128, 128);
    if (!wolne(x, z, 3.2) || blisko(x, z, 6.5)) continue;
    const gat = R() < 0.45 ? 'lipa' : R() < 0.45 ? 'brzoza' : R() < 0.5 ? 'dab' : 'swierk';
    lista.push([x, z, r(0.75, 1.15), gat]); juz.push([x, z]);
  }
  zasadz(lista);
  S.drzewa = { lista };
};
S.pora_drzew = function (pora) {          // 'lato' | 'jesien' | 'zima' | 'wiosna'
  const c = new T.Color();
  for (const [gat, d] of Object.entries(DRZEWA)) {
    const igl = GAT[gat] && GAT[gat].iglaste;
    const pal = BARWA[igl ? 'lato' : pora] || BARWA.lato;
    for (const K of d.K) {
      K.visible = igl || pora !== 'zima';
      if (!K.visible) continue;
      K.userData.poz.forEach((it, i) => {
        c.set(pal[Math.floor(Math.abs(it[0] * 3.1 + it[1] * 7.7)) % pal.length]);
        if (igl && pora === 'zima') c.set('#dfe4e8');
        K.setColorAt(i, c);
      });
      K.instanceColor.needsUpdate = true;
    }
  }
  poraTrawy(pora);
};

/* ------------------------------------------------------------ trawa */
let TRAWA = [], TRAWA_POZ = [];
function zrobTrawe(ile) {
  for (const m of TRAWA) { S.scena.remove(m); m.geometry.dispose(); }
  TRAWA = [];
  if (!ile) return;
  if (!TRAWA_POZ.length) {
    const R2 = rng(77);
    for (let k = 0; k < 160000 && TRAWA_POZ.length < 32000; k++) {
      const x = -150 + R2() * 300, z = -150 + R2() * 300;
      if (wolne(x, z, 0.4)) TRAWA_POZ.push([x, z, R2(), R2()]);
    }
  }
  const a = new T.PlaneGeometry(0.9, 0.5); a.translate(0, 0.25, 0);
  const b = a.clone(); b.rotateY(Math.PI / 2);
  const c3 = a.clone(); c3.rotateY(Math.PI / 4);
  const g = scal([a, b, c3]);
  const nr = g.attributes.normal; for (let i = 0; i < nr.count; i++) nr.setXYZ(i, 0, 1, 0);     // oświetlona jak grunt
  kolorujGeo(g, (x, y) => { const v = 0.8 + y * 0.5; return [v, v, v]; });
  const t = texTrawa();
  const m = zWiatrem(new T.MeshLambertMaterial({ map: t, alphaTest: 0.38, side: T.DoubleSide, vertexColors: true }), 0.12, 0.05);
  const lista = TRAWA_POZ.slice(0, Math.min(ile, TRAWA_POZ.length));
  TRAWA = wKomorkach(g, m, lista, 50, 1, (it, m4, col) => {
    const [x, z, u, w] = it;
    _e.set(0, u * 6.28, 0); _q.setFromEuler(_e); const s = 0.6 + w * 0.6; _s.set(s, s * (0.55 + u * 0.5), s); _v.set(x, 0, z);
    m4.compose(_v, _q, _s);
    col.setRGB(0.85 + u * 0.3, 0.9 + w * 0.2, 0.8 + u * 0.2);
  }, 'trawa');
  for (const k of TRAWA) { k.receiveShadow = true; k.castShadow = false; k.userData.bezCienia = true; k.userData.przyjmuje = true; }
  S.trawaKepy = TRAWA;
  poraTrawy(poraT);
}
let poraT = 'lato';
function poraTrawy(pora) {
  poraT = pora;
  if (!TRAWA.length) return;
  for (const k of TRAWA) k.visible = pora !== 'zima';
  TRAWA[0].material.color.set(pora === 'jesien' ? '#d8c890' : pora === 'wiosna' ? '#e8ffd0' : '#ffffff');
}

/* ------------------------------------------------------------ grunt: większy i z plamami */
const makro = { value: null };
function zPlamami(m, skala) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uMakro = makro;
    sh.vertexShader = 'varying vec2 vWspM;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWspM = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = 'uniform sampler2D uMakro;\nvarying vec2 vWspM;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      vec4 mk1 = texture2D(uMakro, vWspM / ${(90 * skala).toFixed(1)});
      vec4 mk2 = texture2D(uMakro, vWspM / ${(21 * skala).toFixed(1)} + 0.37);
      diffuseColor.rgb *= mix(0.72, 1.2, mk1.r * 0.65 + mk2.g * 0.35);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.18, 1.08, 0.72), smoothstep(0.55, 0.85, mk1.g) * 0.45);`);
  };
  m.customProgramCacheKey = () => 'plamy' + skala;
  return m;
}

/* ------------------------------------------------------------ paczki prostokątów (jedna siatka na materiał) */
const PACZKI = new Map();
function prostokat(mat, x0, z0, x1, z1, y, rep, typ) {
  const k = mat.uuid;
  if (!PACZKI.has(k)) PACZKI.set(k, { mat, typ, p: [], uv: [] });
  const P = PACZKI.get(k), w = x1 - x0, d = z1 - z0, su = rep ? w / rep : 1, sv = rep ? d / rep : 1;
  P.p.push(x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0);
  P.uv.push(0, 0, su, 0, su, sv, 0, 0, su, sv, 0, sv);
}
function zamknijPaczki(grp) {
  const siatki = [];
  for (const P of PACZKI.values()) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P.p, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(P.uv, 2));
    const n = new Float32Array(P.p.length); for (let i = 1; i < n.length; i += 3) n[i] = 1;
    g.setAttribute('normal', new T.BufferAttribute(n, 3));
    g.computeBoundingSphere();
    const m = new T.Mesh(g, P.mat); m.userData.bezCienia = true; m.userData.przyjmuje = true;
    if (P.typ) m.userData.typPola = P.typ;
    m.name = 'paczka'; grp.add(m); siatki.push(m);
  }
  PACZKI.clear();
  return siatki;
}

/* ------------------------------------------------------------ pola, drogi, słupy, las */
function texPole(typ) {
  return tex(plotno(256, 256, (g, w, h) => {
    const P = {
      pszenica: ['#c9a856', '#d8b862', '#b89648', '#e0c470'], zyto: ['#b8a45c', '#a8984e', '#c4b26a'],
      zielone: ['#6f8a3a', '#7d9a44', '#62803a', '#86a24c'], oranie: ['#6e5640', '#5e4836', '#7a614a'],
      laka: ['#748a42', '#829848', '#6a7e3c', '#8ea052'], rzepak: ['#d8c832', '#e6d63c', '#c8bc30'],
      scierń: ['#b8a878', '#a8986a', '#c4b484'], snieg: ['#e8ecf0', '#dde3ea', '#f2f4f6'],
    }[typ];
    g.fillStyle = P[0]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = P[Math.floor(R() * P.length)]; g.globalAlpha = 0.5; g.fillRect(R() * w, R() * h, r(1, 3), r(1, 3)); }
    g.globalAlpha = 1;
    if (typ !== 'laka' && typ !== 'snieg') {          // rzędy siewu / bruzdy
      for (let y = 0; y < h; y += typ === 'oranie' ? 6 : 4) { g.fillStyle = `rgba(0,0,0,${typ === 'oranie' ? 0.22 : 0.08})`; g.fillRect(0, y, w, typ === 'oranie' ? 2 : 1); }
    }
    if (typ === 'laka') for (let i = 0; i < 160; i++) { g.fillStyle = wybierz(['#f0e8c0', '#e8d040', '#f4f4f4', '#c070c0']); g.fillRect(R() * w, R() * h, 2, 2); }
  }), 1);
}
const POLA = { mat: {}, siatki: [] };
function materialPola(typ) {
  if (POLA.mat[typ]) return POLA.mat[typ];
  const t = texPole(typ);
  const m = zPlamami(new T.MeshLambertMaterial({ map: t, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 1.6);
  m.userData.typ = typ;
  return (POLA.mat[typ] = m);
}
function pole(x0, z0, x1, z1, typ) { prostokat(materialPola(typ), x0, z0, x1, z1, 0.012, 14, typ); }
const TYPY_LATEM = ['pszenica', 'pszenica', 'zyto', 'zielone', 'laka', 'laka', 'oranie', 'rzepak'];
function krajobraz() {
  const grp = new T.Group(); grp.name = 'krajobraz';
  R = rng(1980);
  const DROGA = 5.5;               // pół szerokości drogi poza miastem (z poboczem)
  // pola: siatka prostokątów do 1100 m, wycięte: miasto i pasy dróg (z poboczem i miedzą)
  const odejmij = (a, b) => {
    if (b[0] >= a[2] || b[2] <= a[0] || b[1] >= a[3] || b[3] <= a[1]) return [a];
    const out = [];
    if (a[0] < b[0]) out.push([a[0], a[1], b[0], a[3]]);
    if (a[2] > b[2]) out.push([b[2], a[1], a[2], a[3]]);
    const x0 = Math.max(a[0], b[0]), x1 = Math.min(a[2], b[2]);
    if (a[1] < b[1]) out.push([x0, a[1], x1, b[1]]);
    if (a[3] > b[3]) out.push([x0, b[3], x1, a[3]]);
    return out;
  };
  const PRZESZKODY = [[-145, -145, 145, 145], [-11, -1200, 11, 1200], [-1200, -11, 1200, 11]];
  for (let x = -1100; x < 1100;) {
    const dx = r(60, 150);
    for (let z = -1100; z < 1100;) {
      const dz = r(40, 120);
      let kaw = [[x, z, Math.min(1100, x + dx), Math.min(1100, z + dz)]];
      for (const p of PRZESZKODY) kaw = kaw.flatMap(k => odejmij(k, p));
      const typ = wybierz(TYPY_LATEM);
      for (const k of kaw) if (k[2] - k[0] > 4 && k[3] - k[1] > 4) pole(k[0], k[1], k[2], k[3], typ);
      z += dz;
    }
    x += dx;
  }
  // drogi wylotowe: asfalt, linie, pobocze ze żwiru
  const asf = S.M.ulica.map ? S.M.ulica : S.M.ulica;
  const zwirTex = tex(plotno(256, 256, (g, w, h) => {
    g.fillStyle = '#8f8676'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const v = Math.floor(r(90, 190)); g.fillStyle = `rgb(${v},${v - 6},${v - 16})`; g.beginPath(); g.ellipse(R() * w, R() * h, r(0.8, 2.6), r(0.6, 1.8), R() * 3, 0, 7); g.fill(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(90,110,50,0.35)'; g.fillRect(R() * w, R() * h, r(4, 14), r(3, 9)); }
  }), 1);
  const zwir = new T.MeshLambertMaterial({ color: '#d8cfbe', map: zwirTex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const linia = new T.MeshLambertMaterial({ color: '#e6e4da', polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -16 });
  const asfM = asf.clone(); asfM.map = asf.map.clone(); asfM.map.needsUpdate = true; asfM.polygonOffset = true; asfM.polygonOffsetFactor = -3; asfM.polygonOffsetUnits = -6;
  const pas = (x0, z0, x1, z1, mat, y, rep) => prostokat(mat, x0, z0, x1, z1, y, rep);
  asfM.map.wrapS = asfM.map.wrapT = T.RepeatWrapping;
  for (const s of [-1, 1]) {
    // N–S (wzdłuż z)
    const za = s > 0 ? 130 : -1150, zb = s > 0 ? 1150 : -130;
    pas(-3.6, za, 3.6, zb, asfM, 0.02, 8);
    pas(-5.4, za, -3.6, zb, zwir, 0.018, 3); pas(3.6, za, 5.4, zb, zwir, 0.018, 3);
    pas(-3.35, za, -3.2, zb, linia, 0.03); pas(3.2, za, 3.35, zb, linia, 0.03);
    for (let z = za + 2; z < zb; z += 12) pas(-0.06, z, 0.06, z + 3, linia, 0.03);
    // W–E (wzdłuż x)
    const xa = s > 0 ? 130 : -1150, xb = s > 0 ? 1150 : -130;
    pas(xa, -3.6, xb, 3.6, asfM, 0.02, 8);
    pas(xa, -5.4, xb, -3.6, zwir, 0.018, 3); pas(xa, 3.6, xb, 5.4, zwir, 0.018, 3);
    pas(xa, -3.35, xb, -3.2, linia, 0.03); pas(xa, 3.2, xb, 3.35, linia, 0.03);
    for (let x = xa + 2; x < xb; x += 12) pas(x, -0.06, x + 3, 0.06, linia, 0.03);
  }
  // przejście miasto -> droga (zwężenie jezdni)
  for (const [a, b] of [[[-7, 128], [7, 140]], [[-7, -140], [7, -128]], [[128, -7], [140, 7]], [[-140, -7], [-128, 7]]]) pas(a[0], a[1], b[0], b[1], asfM, 0.019, 8);
  S.krajobrazSiatki = zamknijPaczki(grp);       // trzymane w S – S.scal ich nie rusza
  S.scena.add(grp);

  // aleje topolowe i lipowe wzdłuż dróg, zadrzewienia śródpolne, lasy
  const drzewa = [];
  for (const s of [-1, 1]) for (let t = 150; t < 650; t += r(10, 14)) {
    if (R() < 0.12) continue;
    const gat = t < 500 ? 'topola' : (R() < 0.5 ? 'lipa' : 'topola');
    drzewa.push([r(-0.6, 0.6) + 9 * (R() < 0.5 ? 1 : -1), s * t, r(0.85, 1.15), gat]);
    drzewa.push([s * t, r(-0.6, 0.6) + 9 * (R() < 0.5 ? 1 : -1), r(0.85, 1.15), gat]);
  }
  // śródpolne kępy i miedze
  for (let k = 0; k < 70; k++) {
    let x = r(-620, 620), z = r(-620, 620);
    if (Math.abs(x) < 175 && Math.abs(z) < 175) continue;
    if (Math.abs(x) < 16 || Math.abs(z) < 16) continue;
    const n = Math.floor(r(3, 12)), dl = R() < 0.5;
    for (let i = 0; i < n; i++) { drzewa.push([x + (dl ? i * 7 : r(-8, 8)), z + (dl ? r(-2, 2) : r(-8, 8)), r(0.8, 1.25), wybierz(['lipa', 'dab', 'brzoza', 'brzoza', 'topola'])]); }
  }
  const q = S.q();
  const las = [];
  // lasy (karty) w oddali – kilka dużych kompleksów
  const R2 = rng(4242);
  const r2 = (a, b) => a + R2() * (b - a);
  for (let k = 0; k < 16; k++) {
    const kat = k / 16 * 6.28 + r2(-0.15, 0.15), odl = r2(460, 820);
    const cx = Math.cos(kat) * odl, cz = Math.sin(kat) * odl;
    if (Math.abs(cx) < 30 || Math.abs(cz) < 30) continue;
    const rx = r2(80, 220), rz = r2(60, 160), igl = R2() < 0.6;
    const ile = Math.floor(rx * rz / 70 * q.las);
    for (let i = 0; i < ile; i++) {
      const a = R2() * 6.28, d = Math.sqrt(R2());
      const x = cx + Math.cos(a) * rx * d, z = cz + Math.sin(a) * rz * d;
      if (Math.abs(x) < 14 || Math.abs(z) < 14) continue;
      las.push([x, z, r2(0.8, 1.3), igl ? (R2() < 0.85) : (R2() < 0.3)]);
    }
  }
  zasadz(drzewa, 650);
  lasKarty(las);
  // słupy energetyczne z drutami wzdłuż drogi południowej i wschodniej
  slupy(grp);
  znaki(grp);
}
let LAS = [];
function lasKarty(lista) {
  for (const m of LAS) { S.scena.remove(m); m.geometry.dispose(); }
  LAS = [];
  for (const igl of [true, false]) {
    const poz = lista.filter(d => d[3] === igl); if (!poz.length) continue;
    const a = new T.PlaneGeometry(1, 1); a.translate(0, 0.5, 0);
    const b = a.clone(); b.rotateY(Math.PI / 2);
    const g = scal([a, b]);
    const nr = g.attributes.normal, ps = g.attributes.position;
    for (let i = 0; i < nr.count; i++) { _v.set(ps.getX(i) * 2, 0.8, ps.getZ(i) * 2).normalize(); nr.setXYZ(i, _v.x, _v.y, _v.z); }
    kolorujGeo(g, (x, y) => { const v = 0.6 + y * 0.5; return [v, v, v]; });
    const t = texDrzewoKarta(igl);
    const m = new T.MeshLambertMaterial({ map: t, alphaTest: 0.4, side: T.DoubleSide, vertexColors: true });
    m.onBeforeCompile = (sh) => { sh.fragmentShader = obieStrony(sh.fragmentShader); };
    const M = wKomorkach(g, m, poz, 400, 18, (it, m4, c) => {
      const [x, z, s] = it, h = (igl ? 17 : 15) * s, w = (igl ? 7 : 10) * s, kat = (x * 0.37 + z * 0.11) % 3.14;
      _e.set(0, kat, 0); _q.setFromEuler(_e); _s.set(w, h, w); _v.set(x, 0, z);
      m4.compose(_v, _q, _s);
      c.setRGB(0.85 + (s % 0.2), 0.9 + (s % 0.15), 0.86);
    }, 'las');
    for (const k of M) { k.userData.bezCienia = true; k.userData.iglaste = igl; }
    LAS.push(...M);
  }
}
function slupy(grp) {
  const beton = new T.MeshLambertMaterial({ color: '#b4b0a6', map: S.M.beton.map });
  const izol = new T.MeshLambertMaterial({ color: '#d8d4c4' });
  const pozycje = [];
  for (let t = 140; t < 1100; t += 42) { pozycje.push([-7.8, t]); pozycje.push([t, 7.8]); }
  const slup = new T.CylinderGeometry(0.09, 0.15, 9, 6); slup.translate(0, 4.5, 0);
  const trawers = new T.BoxGeometry(1.8, 0.12, 0.12); trawers.translate(0, 8.4, 0);
  const iz = new T.CylinderGeometry(0.05, 0.05, 0.22, 6);
  const izol3 = scal([iz.clone().translate(-0.8, 8.58, 0), iz.clone().translate(0, 8.58, 0), iz.clone().translate(0.8, 8.58, 0)]);
  const n = pozycje.length;
  const A = new T.InstancedMesh(slup, beton, n), B = new T.InstancedMesh(trawers, beton, n), C3 = new T.InstancedMesh(izol3, izol, n);
  pozycje.forEach(([x, z], i) => {
    const wzdluzZ = Math.abs(x) < 20;
    _e.set(0, wzdluzZ ? Math.PI / 2 : 0, 0); _q.setFromEuler(_e); _s.set(1, 1, 1); _v.set(x, 0, z);
    _m.compose(_v, _q, _s); A.setMatrixAt(i, _m); B.setMatrixAt(i, _m); C3.setMatrixAt(i, _m);
  });
  for (const m of [A, B, C3]) { m.name = 'slupy'; m.frustumCulled = false; S.scena.add(m); }
  // druty – zwisające łuki
  const pkt = [];
  const druty = (lista, wzdluzZ) => {
    for (let i = 0; i + 1 < lista.length; i++) {
      const [x1, z1] = lista[i], [x2, z2] = lista[i + 1];
      for (const o of [-0.8, 0, 0.8]) {
        for (let k = 0; k < 8; k++) {
          const t0 = k / 8, t1 = (k + 1) / 8;
          const P = (t) => [x1 + (x2 - x1) * t + (wzdluzZ ? o : 0), 8.62 - Math.sin(Math.PI * t) * 0.55, z1 + (z2 - z1) * t + (wzdluzZ ? 0 : o)];
          pkt.push(...P(t0), ...P(t1));
        }
      }
    }
  };
  druty(pozycje.filter(p => Math.abs(p[0]) < 20).sort((a, b) => a[1] - b[1]), true);
  druty(pozycje.filter(p => Math.abs(p[0]) >= 20).sort((a, b) => a[0] - b[0]), false);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pkt, 3));
  const L = new T.LineSegments(g, new T.LineBasicMaterial({ color: '#2a2a2a', transparent: true, opacity: 0.7 }));
  L.name = 'druty'; S.scena.add(L);
}
function znaki(grp) {
  const tarcza = (rysuj) => { const t = new T.CanvasTexture(plotno(128, 128, rysuj)); t.anisotropy = 4; return new T.MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.5 }); };
  const z70 = tarcza((g) => { g.fillStyle = '#c8102e'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(64, 64, 46, 0, 7); g.fill();
    g.fillStyle = '#111'; g.font = '700 50px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('70', 64, 67); });
  const tab = (txt) => { const t = new T.CanvasTexture(plotno(256, 96, (g) => { g.fillStyle = '#f2f2ea'; g.fillRect(0, 0, 256, 96); g.strokeStyle = '#111'; g.lineWidth = 6; g.strokeRect(6, 6, 244, 84);
    g.fillStyle = '#111'; g.font = '700 44px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 128, 50); })); return new T.MeshLambertMaterial({ map: t }); };
  const slupek = new T.MeshLambertMaterial({ color: '#8a8a86' });
  const postaw = (x, z, rot, mat, w, h) => {
    const g = new T.Group();
    const s = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 2.4, 6), slupek); s.position.y = 1.2; g.add(s);
    const t = new T.Mesh(new T.PlaneGeometry(w, h), mat); t.position.set(0, 2.2, 0.04); g.add(t);
    const ty = new T.Mesh(new T.PlaneGeometry(w, h), slupek); ty.position.set(0, 2.2, 0.03); ty.rotation.y = Math.PI; g.add(ty);
    g.position.set(x, 0, z); g.rotation.y = rot; grp.add(g);
  };
  postaw(6.2, 175, Math.PI, z70, 0.62, 0.62); postaw(-6.2, -175, 0, z70, 0.62, 0.62);
  postaw(175, -6.2, -Math.PI / 2, z70, 0.62, 0.62); postaw(-175, 6.2, Math.PI / 2, z70, 0.62, 0.62);
  postaw(6.6, 150, Math.PI, tab('KONIEC'), 1.1, 0.42);
}

/* ------------------------------------------------------------ pory roku: pola, trawa, las */
let kluczPory = '';
S.poraKrajobrazu = function (st) {
  const m = st.mies, k = m + '|' + (S.pogoda && S.pogoda.snieg ? 's' : '');
  if (k === kluczPory) return;
  kluczPory = k;
  const zima = m === 12 || m <= 2 || (S.pogoda && S.pogoda.snieg) || m === 3 && st.dzien_m < 10;
  const mapa = (typ) => {
    if (zima) return 'snieg';
    if (typ === 'laka') return 'laka';
    if (m <= 4 || m >= 10) return { pszenica: 'zielone', zyto: 'zielone', rzepak: 'zielone', zielone: 'oranie', oranie: 'oranie' }[typ] || typ;
    if (m === 5) return { pszenica: 'zielone', zyto: 'zielone', rzepak: 'rzepak', zielone: 'zielone', oranie: 'zielone' }[typ] || typ;
    if (m === 6) return { pszenica: 'zielone', zyto: 'zyto', rzepak: 'zielone', zielone: 'zielone', oranie: 'zielone' }[typ] || typ;
    if (m === 9) return { pszenica: 'scierń', zyto: 'scierń', rzepak: 'oranie', zielone: 'zielone', oranie: 'oranie' }[typ] || typ;
    return typ;                                     // lipiec–sierpień: żniwa
  };
  for (const m of S.krajobrazSiatki || []) if (m.userData.typPola) m.material = materialPola(mapa(m.userData.typPola));
  for (const M of LAS) if (!M.userData.iglaste) M.visible = !zima;
  const sn = st.mies === 12 || st.mies <= 2 || (st.rok === 1979 && st.mies <= 2);
  S.M.trawa.color.set(sn ? '#ffffff' : m >= 10 || m <= 3 ? '#c2c79a' : m === 8 || m === 9 ? '#c8d08e' : '#b4cf86');
  if (!sn) for (const mm of (S._kopie || [])) {
    if (mm.map && S.M.chodnik.map && mm.map.image === S.M.chodnik.map.image) mm.color.set('#f2e8d8');
    else if (mm.map && S.M.ulica.map && mm.map.image === S.M.ulica.map.image) mm.color.set('#ece6dc');
  }
};

/* ------------------------------------------------------------ latarnie nocą: plamy światła na ziemi i poświata kloszy */
let LAMPY = null;
function zrobLampy() {
  const B = S.latarnie; if (!B) return;
  const glowa = new T.Vector3(), poz = [];
  for (let i = 0; i < B.count; i++) {
    B.getMatrixAt(i, _m);
    glowa.set(0, 6.0, 0.35).applyMatrix4(_m);
    poz.push([glowa.x, glowa.z]);
  }
  // plama: ciepły, miękki krąg światła (dodawany do koloru podłoża)
  const tPl = tex(plotno(128, 128, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,214,150,1)'); gr.addColorStop(0.35, 'rgba(255,196,120,0.55)'); gr.addColorStop(0.7, 'rgba(255,180,100,0.16)'); gr.addColorStop(1, 'rgba(255,170,90,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  }));
  const mPl = new T.MeshBasicMaterial({ map: tPl, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -20 });
  const gPl = new T.PlaneGeometry(15, 15); gPl.rotateX(-Math.PI / 2); gPl.translate(0, 0.04, 0);
  const pl = wKomorkach(gPl, mPl, poz, 140, 8, (it, m4) => { _v.set(it[0], 0, it[1]); m4.makeTranslation(it[0], 0, it[1]); }, 'lampy_plamy');
  for (const m of pl) { m.userData.bezCienia = true; m.renderOrder = 2; }
  // poświata wokół klosza – jeden obiekt punktów dla wszystkich latarni
  const tGl = tex(plotno(64, 64, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,240,205,1)'); gr.addColorStop(0.25, 'rgba(255,214,150,0.6)'); gr.addColorStop(1, 'rgba(255,190,110,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  }));
  const pk = []; for (const [x, z] of poz) pk.push(x, 5.9, z);
  const gPk = new T.BufferGeometry(); gPk.setAttribute('position', new T.Float32BufferAttribute(pk, 3));
  const mPk = new T.PointsMaterial({ map: tGl, size: 2.6, sizeAttenuation: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 });
  const P = new T.Points(gPk, mPk); P.name = 'lampy_poswiata'; P.frustumCulled = false;
  S.scena.add(P);
  LAMPY = { plamy: pl, mPl, mPk, P };
}
S.nocneLampy = function (noc) {
  if (!LAMPY) return;
  const k = Math.max(0, Math.min(1, (noc - 0.35) / 0.4));
  const wid = k > 0.01 && !S.wnetrze;
  LAMPY.mPl.opacity = 0.8 * k; LAMPY.mPk.opacity = 0.9 * k;
  for (const m of LAMPY.plamy) m.visible = wid;
  LAMPY.P.visible = wid;
};

/* ------------------------------------------------------------ start, jakość, wiatr */
S.zrobKrajobraz = function () {
  // grunt 3 × 3 km z plamami
  const g = S.grunt;
  if (g) {
    g.geometry.dispose(); g.geometry = new T.PlaneGeometry(3000, 3000);
    const k = 3000 / 600;
    S.M.trawaTex.repeat.set(S.M.trawaTex.repeat.x * k, S.M.trawaTex.repeat.y * k);
    S.M.sniegTex.repeat.set(S.M.sniegTex.repeat.x * k, S.M.sniegTex.repeat.y * k);
    makro.value = texMakro();
    zPlamami(S.M.trawa, 1); S.M.trawa.needsUpdate = true;
    g.userData.bezCienia = true; g.userData.przyjmuje = true;
  }
  krajobraz();
  zrobLampy();
  zrobTrawe(S.q().trawa);
  poraTrawy(poraT);
};
S.jakoscKrajobrazu = function (q) { zrobTrawe(q.trawa); poraTrawy(poraT); };
const _dod = S.dodatkoweOsoby;
S.dodatkoweOsoby = function (i, dt) { wiatr.value += dt; return _dod ? _dod(i, dt) : i; };
})();
