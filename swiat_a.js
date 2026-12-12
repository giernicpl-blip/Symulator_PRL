/* Symulator PRL 3D – świat osiedla (Three.js r128). Część A: tekstury i klocki. */
(function () {
'use strict';
const T = THREE;
const S = window.Swiat = {};
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
let seed = 1976;
const srnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
S._rnd = rnd; S._pick = pick; S._srnd = srnd;

/* ---------------------------------------------------------------- tekstury */
function plotno(w, h, rysuj) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  rysuj(c.getContext('2d'), w, h);
  return c;
}
function tex(c, rep) {
  const t = new T.CanvasTexture(c);
  if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  t.anisotropy = 4;
  return t;
}
function szum(g, w, h, n, alfa, jasny) {
  for (let i = 0; i < n; i++) {
    const v = jasny ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${Math.random() * alfa})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}
S.plotno = plotno; S.tex = tex; S.szum = szum;

/* Tekstury fotograficzne (ambientCG.com, CC0) – zdjęcia osadzone w tekstury.js. */
const FOTO = S.FOTO = {};
S.wczytajTekstury = function () {
  const src = window.TEKSTURY || {};
  const wszystkie = Promise.all(Object.keys(src).map(k => new Promise(res => {
    const im = new Image();
    im.onload = () => { FOTO[k] = im; res(); };
    im.onerror = () => res();
    im.src = src[k];
  })));
  return Promise.race([wszystkie, new Promise(r => setTimeout(r, 6000))]);
};
/* Tekstura ze zdjęcia; gdy zdjęcia brak – zapasowa z płótna (albo null). */
function foto(nazwa, rep, zapas) {
  const im = FOTO[nazwa];
  if (!im) return zapas || null;
  const t = new T.Texture(im);
  t.needsUpdate = true;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  if (rep) t.repeat.set(rep[0], rep[1]);
  t.anisotropy = 8;
  return t;
}
S.foto = foto;
/* Nakłada zdjęcie kafelkami na płótno (np. tynk pod oknami elewacji). */
const _wzory = {};
function nalozFoto(g, nazwa, W, H, kafel, tryb, alfa) {
  const im = FOTO[nazwa]; if (!im) return false;
  const k = Math.max(8, Math.round(kafel)), klucz = nazwa + k;
  if (!_wzory[klucz]) _wzory[klucz] = plotno(k, k, (c) => { c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, k, k); });
  g.save(); g.globalCompositeOperation = tryb || 'multiply'; g.globalAlpha = alfa ?? 1;
  g.fillStyle = g.createPattern(_wzory[klucz], 'repeat');
  g.translate(0, H % k); g.fillRect(0, -k, W, H + k);   // fugi płyt wyrównane do ziemi
  g.restore(); return true;
}
S.nalozFoto = nalozFoto;
S.FONT = '"Oswald", "Arial Narrow", Arial, sans-serif';

/* Elewacja budynku: mapa koloru + mapa świecących okien (noc). */
function fasada(wM, hM, o) {
  const ppm = o.ppm || (o.cegla ? 28 : 14);
  const W = Math.min(1024, Math.ceil(wM * ppm)), H = Math.min(1024, Math.ceil(hM * ppm));
  const sx = W / wM, sy = H / hM;
  const okna = [];
  const fh = o.fh || 2.8, ww = o.ww || 1.5, wh = o.wh || 1.4, ws = o.ws || 3.0;
  const parter = o.parter || 0;
  const pietra = Math.floor((hM - parter - 0.4) / fh);
  const kol = Math.max(1, Math.floor(wM / ws));
  const off = (wM - kol * ws) / 2;
  const mapa = plotno(W, H, (g) => {
    g.fillStyle = o.kolor || '#bdb6a8';
    g.fillRect(0, 0, W, H);
    let zdj = false;
    if (o.cegla) zdj = nalozFoto(g, 'cegla', W, H, 2.2 * sx, 'source-over');
    else zdj = nalozFoto(g, o.plyta ? 'plyta' : 'tynk', W, H, (o.plyta ? 3.6 : 3) * sx, 'multiply');
    if (zdj && !o.cegla) nalozFoto(g, 'plama', W, H, 7 * sx, 'multiply', 0.35);  // brud i zacieki
    if (!zdj) {
      szum(g, W, H, W * H / 25, 0.10, false);
      szum(g, W, H, W * H / 60, 0.08, true);
    }
    if (o.plyta) {                         // wielka płyta – fugi
      g.strokeStyle = 'rgba(60,55,50,0.45)'; g.lineWidth = 1;
      for (let f = 0; f <= pietra; f++) { const y = H - (parter + f * fh) * sy; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      for (let x = 0; x < wM; x += ws) { g.beginPath(); g.moveTo(x * sx + off * sx, 0); g.lineTo(x * sx + off * sx, H - parter * sy); g.stroke(); }
      // zacieki
      for (let i = 0; i < kol * 2; i++) {
        const x = Math.random() * W, y = Math.random() * H * 0.5;
        const gr = g.createLinearGradient(0, y, 0, y + H * 0.4);
        gr.addColorStop(0, 'rgba(70,65,55,0.18)'); gr.addColorStop(1, 'rgba(70,65,55,0)');
        g.fillStyle = gr; g.fillRect(x, y, 2 + Math.random() * 5, H * 0.4);
      }
    }
    if (o.pasy && !o.bezPasow) {          // kolorowe pasy balkonów (gdy nie ma balkonów 3D)
      for (let f = 0; f < pietra; f++) {
        const y0 = H - (parter + f * fh) * sy;
        for (let c = 0; c < kol; c++) {
          if (c % o.pasy.co !== o.pasy.od) continue;
          const x = (off + c * ws) * sx;
          g.fillStyle = o.pasy.kolor;
          g.fillRect(x + 1, y0 - 1.0 * sy, ws * sx - 2, 1.0 * sy);
          g.fillStyle = 'rgba(0,0,0,0.25)';
          for (let k = 0; k < ws * sx; k += 3) g.fillRect(x + k, y0 - 1.0 * sy, 1, 1.0 * sy);
        }
      }
    }
    if (o.witryna) {                       // parter ze szklanymi witrynami
      g.fillStyle = '#8f8a80'; g.fillRect(0, H - parter * sy, W, parter * sy);
      const wy = H - (parter - 0.3) * sy, wh2 = (parter - 1.2) * sy;
      g.fillStyle = '#2d3a44'; g.fillRect(0.3 * sx, wy, W - 0.6 * sx, wh2);
      const gr = g.createLinearGradient(0, wy, 0, wy + wh2);
      gr.addColorStop(0, 'rgba(180,200,210,0.35)'); gr.addColorStop(1, 'rgba(180,200,210,0.05)');
      g.fillStyle = gr; g.fillRect(0.3 * sx, wy, W - 0.6 * sx, wh2);
      g.fillStyle = '#b8b8b0';
      for (let x = 0; x < wM; x += 2.2) g.fillRect(x * sx, wy, Math.max(1, 0.08 * sx), wh2);
    }
    // okna
    for (let f = 0; f < pietra; f++) {
      for (let c = 0; c < kol; c++) {
        const x = (off + c * ws + (ws - ww) / 2) * sx;
        const y = H - (parter + f * fh + (o.parapet || 0.9) + wh) * sy;
        const W2 = ww * sx, H2 = wh * sy, ram = o.ramy || '#e8e2d2', rg = Math.max(1, W2 * 0.06);
        g.fillStyle = 'rgba(0,0,0,0.32)'; g.fillRect(x - rg, y - rg, W2 + rg * 2.5, H2 + rg * 2);          // wnęka – cień ościeży
        g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x - rg, y + H2 + rg * 0.4, W2 + rg * 2, rg * 0.6);
        g.fillStyle = '#d8d4cc'; g.fillRect(x - rg * 1.4, y + H2 + rg, W2 + rg * 2.8, Math.max(1, rg * 0.9));   // parapet
        g.fillStyle = 'rgba(60,50,40,0.22)'; g.fillRect(x - rg, y + H2 + rg * 1.9, W2 + rg * 2, H2 * 0.25);    // zaciek pod parapetem
        g.fillStyle = ram; g.fillRect(x, y, W2, H2);
        const sz = g.createLinearGradient(x, y, x + W2 * 0.4, y + H2);                                        // odbicie nieba
        const ciem = ['#2e3a44', '#36424c', '#3e4a54', '#2a333b'][Math.floor(Math.random() * 4)];
        sz.addColorStop(0, '#8c9cab'); sz.addColorStop(0.45, ciem); sz.addColorStop(1, '#1e252b');
        const p = Math.max(1, rg * 0.8);
        for (const [qx, qw] of [[x + p, W2 / 2 - p * 1.5], [x + W2 / 2 + p * 0.5, W2 / 2 - p * 1.5]]) {
          g.fillStyle = sz; g.fillRect(qx, y + p, qw, H2 - p * 2);
          const r = Math.random();
          if (r < 0.5) { g.fillStyle = 'rgba(238,230,210,0.62)'; g.fillRect(qx, y + p, qw * (0.4 + Math.random() * 0.6), H2 - p * 2);    // firanka
            g.fillStyle = 'rgba(255,255,255,0.25)'; for (let k = qx + 1; k < qx + qw; k += 2) g.fillRect(k, y + p, 0.6, H2 - p * 2); }
          else if (r < 0.62) { g.fillStyle = pick(['rgba(140,60,40,0.55)', 'rgba(90,110,70,0.5)', 'rgba(150,130,60,0.5)']); g.fillRect(qx, y + p, qw * 0.35, H2 - p * 2); }  // zasłona
          if (Math.random() < 0.15) { g.fillStyle = 'rgba(40,90,40,0.8)'; g.beginPath(); g.ellipse(qx + qw * 0.6, y + H2 - p * 2, qw * 0.18, H2 * 0.12, 0, 0, 7); g.fill(); }   // kwiatek
          g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(qx, y + p, qw * 0.2, H2 * 0.4);
        }
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, y + H2 - 1, W2, 1);
        okna.push([x, y, ww * sx, wh * sy]);
      }
    }
  });
  const emi = plotno(W, H, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    for (const [x, y, w, h] of okna) {
      if (Math.random() < (o.swiatla ?? 0.4)) {
        g.fillStyle = pick(['#ffd88a', '#ffe7b0', '#cfe0ff', '#ffc070', '#9fb4ff']);
        g.fillRect(x, y, w, h);
      }
    }
    if (o.witryna) { g.fillStyle = '#ffeec8'; g.fillRect(0.3 * sx, H - (o.parter - 0.3) * sy, W - 0.6 * sx, (o.parter - 1.2) * sy); }
  });
  // mapa chropowatości (dla grafiki „wysokiej”): szyby gładkie i odbijają niebo, ściany matowe
  const szk = plotno(Math.max(32, W >> 1), Math.max(32, H >> 1), (g, w2, h2) => {
    const kx = w2 / W, ky = h2 / H;
    g.fillStyle = '#fff'; g.fillRect(0, 0, w2, h2);
    g.fillStyle = '#1c1c1c';
    for (const [x, y, w, h] of okna) g.fillRect(x * kx, y * ky, w * kx, h * ky);
    if (o.witryna) g.fillRect(0.3 * sx * kx, (H - (o.parter - 0.3) * sy) * ky, (W - 0.6 * sx) * kx, (o.parter - 1.2) * sy * ky);
  });
  const tSzk = tex(szk); tSzk.prlDane = true; tSzk.encoding = T.LinearEncoding;
  const uklad = { szer: wM, wys: hM, pietra, kol, off, ws, ww, wh, fh, parter, parapet: o.parapet || 0.9, pasy: o.pasy || null, witryna: !!o.witryna, plyta: !!o.plyta, cegla: !!o.cegla, kolor: o.kolor };
  return { map: tex(mapa), emi: tex(emi), szk: tSzk, uklad };
}
S.fasada = fasada;

function szyldTex(tekst, o = {}) {
  const lit = String(tekst);
  const h = 128, fs = o.fs || 84;
  const c0 = document.createElement('canvas').getContext('2d');
  c0.font = `700 ${fs}px ${S.FONT}`;
  const w = Math.min(2048, Math.max(256, Math.ceil(c0.measureText(lit).width + 80)));
  const c = plotno(w, h, (g) => {
    g.fillStyle = o.tlo || '#a31f1f'; g.fillRect(0, 0, w, h);
    if (o.ramka !== false) { g.strokeStyle = o.ramka || 'rgba(255,255,255,0.6)'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12); }
    g.font = `700 ${fs}px ${S.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (o.neon) { g.shadowColor = o.kolor || '#fff'; g.shadowBlur = 18; }
    g.fillStyle = o.kolor || '#fff';
    g.fillText(lit, w / 2, h / 2 + 4);
  });
  return { t: tex(c), prop: w / h };
}
S.szyldTex = szyldTex;

/* ---------------------------------------------------------------- materiały wspólne */
const M = S.M = {};
function lam(kolor, extra) { return new T.MeshLambertMaterial(Object.assign({ color: kolor }, extra || {})); }
S.lam = lam;
function init_materialy() {
  const asf = plotno(256, 256, (g, w, h) => { g.fillStyle = '#4a4a4c'; g.fillRect(0, 0, w, h); szum(g, w, h, 9000, 0.25, false); szum(g, w, h, 4000, 0.12, true);
    g.strokeStyle = 'rgba(20,20,20,0.5)'; g.lineWidth = 2; for (let i = 0; i < 5; i++) { g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += rnd(-30, 30); y += rnd(-30, 30); g.lineTo(x, y); } g.stroke(); } });
  M.ulica = lam('#ffffff', { map: foto('asfalt', [1, 1], tex(asf, [1, 1])) });
  const chod = plotno(128, 128, (g, w, h) => { g.fillStyle = '#9d988e'; g.fillRect(0, 0, w, h); szum(g, w, h, 3000, 0.15, false);
    g.strokeStyle = 'rgba(60,58,52,0.6)'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, h); g.stroke(); g.beginPath(); g.moveTo(0, i * 32); g.lineTo(w, i * 32); g.stroke(); }
    g.fillStyle = 'rgba(40,40,40,0.5)'; for (let i = 0; i < 3; i++) g.fillRect(Math.floor(Math.random() * 4) * 32 + 2, Math.floor(Math.random() * 4) * 32 + 2, 28, 28 * Math.random()); });
  M.chodnik = lam(FOTO.chodnik ? '#c9c3b7' : '#ffffff', { map: foto('chodnik', [1, 1], tex(chod, [1, 1])) });
  const traw = plotno(256, 256, (g, w, h) => { g.fillStyle = '#6f7a4a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6000; i++) { g.fillStyle = pick(['#5f6b3c', '#7d8754', '#857a55', '#6a6a45', '#8a8060']); g.fillRect(Math.random() * w, Math.random() * h, 2, 3); }
    for (let i = 0; i < 25; i++) { g.fillStyle = 'rgba(130,115,85,0.5)'; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, rnd(6, 30), rnd(4, 14), Math.random() * 3, 0, 7); g.fill(); } });
  M.trawaTex = foto('trawa', [110, 110], tex(traw, [60, 60]));
  M.trawa = lam('#ffffff', { map: M.trawaTex });
  const sn = plotno(256, 256, (g, w, h) => { g.fillStyle = '#eef1f4'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) { g.fillStyle = pick(['#e2e6ec', '#f8fafc', '#dfe4ea', '#d6dbe2']); g.fillRect(Math.random() * w, Math.random() * h, 3, 2); }
    for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(150,140,120,0.25)'; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, rnd(4, 18), rnd(2, 6), Math.random() * 3, 0, 7); g.fill(); } });
  M.sniegTex = foto('snieg', [90, 90], tex(sn, [60, 60]));
  M.dach = FOTO.papa ? lam('#9a9894', { map: foto('papa', [3, 3]) }) : lam('#6b6a66');
  M.beton = FOTO.beton ? lam('#c6c1b6', { map: foto('beton', [1, 1]) }) : lam('#a9a59b');
  M.plama = FOTO.plama ? lam('#bcb6a8', { map: foto('plama', [1, 1]) }) : lam('#a8a296');
  M.blacha = (kolor) => FOTO.metal_lak ? lam(kolor, { map: foto('metal_lak', [1, 1]) }) : lam(kolor);
  M.ciemny = lam('#2a2a2c');
  M.szyba = lam('#2c3a46');
  M.drzwi = lam('#ffffff', { map: tex(plotno(128, 192, (g, w, h) => {
    g.fillStyle = '#6a4a30'; g.fillRect(0, 0, w, h);
    nalozFoto(g, 'drewno', w, h, 96, 'multiply', 0.9);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(w / 2 - 1, 0, 2, h);                       // dwuskrzydłowe
    for (const x0 of [8, w / 2 + 6]) {
      const gw = w / 2 - 14;
      g.fillStyle = '#2a3036'; g.fillRect(x0, 12, gw, h * 0.5);                             // szyby zbrojone
      const gr = g.createLinearGradient(x0, 12, x0 + gw, 12 + h * 0.5); gr.addColorStop(0, 'rgba(170,190,200,0.5)'); gr.addColorStop(1, 'rgba(60,70,80,0.1)');
      g.fillStyle = gr; g.fillRect(x0, 12, gw, h * 0.5);
      g.strokeStyle = 'rgba(200,200,200,0.35)'; g.lineWidth = 0.6;
      for (let k = 0; k < gw + h * 0.5; k += 6) { g.beginPath(); g.moveTo(x0 + k, 12); g.lineTo(x0 + k - h * 0.5, 12 + h * 0.5); g.stroke(); }
      g.strokeStyle = '#3a2818'; g.lineWidth = 3; g.strokeRect(x0, 12, gw, h * 0.5);
      g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 2; g.strokeRect(x0, h * 0.62, gw, h * 0.3);
    }
    g.fillStyle = '#b8b8b0'; g.fillRect(w / 2 - 8, h * 0.55, 5, 18); g.fillRect(w / 2 + 3, h * 0.55, 5, 18);   // klamki
    g.fillStyle = 'rgba(240,240,230,0.9)'; g.fillRect(w * 0.2, h * 0.67, 22, 14); g.fillStyle = '#333'; g.fillRect(w * 0.2 + 3, h * 0.67 + 4, 16, 1); g.fillRect(w * 0.2 + 3, h * 0.67 + 8, 12, 1);  // kartka od administracji
    const gr = g.createLinearGradient(0, h * 0.85, 0, h); gr.addColorStop(0, 'rgba(60,50,40,0)'); gr.addColorStop(1, 'rgba(60,50,40,0.5)'); g.fillStyle = gr; g.fillRect(0, h * 0.85, w, h * 0.15);
  })) });
  M.alu = lam('#9a9a96');
  M.drewno = FOTO.drewno ? lam('#8a6848', { map: foto('drewno', [1, 1]) }) : lam('#6e5236');
  M.metal = lam('#5b5f63');
  M.czerwony = lam('#a31f1f');
  M.bialy = lam('#e9e6dc');
  M.zolty = lam('#d9a520');
  M.zielony = lam('#3e5a34');
  M.opona = lam('#1d1d1d');
  M.swiatlo = new T.MeshBasicMaterial({ color: '#fff4cc' });
  M.ogien = new T.MeshBasicMaterial({ color: '#ff8a2a' });
  M.linia = new T.MeshBasicMaterial({ color: '#d9d6c8' });
}
S.init_materialy = init_materialy;

/* ---------------------------------------------------------------- klocki */
function box(w, h, d, mat, x, y, z, rodzic) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (rodzic) rodzic.add(m);
  return m;
}
S.box = box;
function cyl(r1, r2, h, mat, x, y, z, rodzic, seg) {
  const m = new T.Mesh(new T.CylinderGeometry(r1, r2, h, seg || 10), mat);
  m.position.set(x, y, z);
  if (rodzic) rodzic.add(m);
  return m;
}
S.cyl = cyl;
function plaszczyzna(w, h, mat) { return new T.Mesh(new T.PlaneGeometry(w, h), mat); }
S.plaszczyzna = plaszczyzna;

/* Szyld: płaszczyzna z napisem. Zwraca mesh; neonowe świecą nocą. */
const SZYLDY = S.SZYLDY = [];
function szyld(tekst, wys, o = {}) {
  const { t, prop } = szyldTex(tekst, o);
  const szer = o.szer || wys * prop;
  const mat = new T.MeshBasicMaterial({ map: t, transparent: !!o.przezr });
  const m = plaszczyzna(szer, wys, mat);
  m.userData.neon = !!o.neon;
  SZYLDY.push(m);
  return m;
}
S.szyld = szyld;

/* Budynek: prostopadłościan z elewacjami. front: 'N'|'S'|'E'|'W' (kierunek, w który patrzy wejście). */
const KOLIZJE = S.KOLIZJE = [];
const OKNA_MAT = S.OKNA_MAT = [];
function budynek(o) {
  const g = new T.Group();
  const { w, d, h } = o;
  const fo = Object.assign({ kolor: o.kolor }, o.fas || {});
  if (S.detaleBudynku && fo.pasy) fo.bezPasow = true;       // balkony będą w 3D (swiat_k.js)
  const fWZ = fasada(w, h, fo), fWX = fasada(d, h, Object.assign({}, fo, { witryna: fo.witrynaBok ? fo.witryna : false, parter: fo.witrynaBok ? fo.parter : (fo.witryna ? 0 : fo.parter) }));
  const mk = (f) => { const m = new T.MeshLambertMaterial({ map: f.map, emissive: new T.Color('#ffd890'), emissiveMap: f.emi, emissiveIntensity: 0 }); m.userData.szyby = f.szk; OKNA_MAT.push(m); return m; };
  const mz = mk(fWZ), mx = mk(fWX);
  const dach = o.dachMat || M.dach;
  const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), [mx, mx, dach, M.beton, mz, mz]);
  mesh.position.set(0, h / 2, 0);
  g.add(mesh);
  if (o.attyka !== false) { // gzyms
    box(w + 0.4, 0.5, d + 0.4, M.beton, 0, h + 0.1, 0, g);
  }
  if (S.detaleBudynku) { try { S.detaleBudynku(g, o, w, d, h, fWZ.uklad, fWX.uklad); } catch (e) { console.error('detale', e); } }
  g.position.set(o.x, 0, o.z);
  KOLIZJE.push([o.x - w / 2 - 0.3, o.z - d / 2 - 0.3, o.x + w / 2 + 0.3, o.z + d / 2 + 0.3]);
  S.scena.add(g);
  return g;
}
S.budynek = budynek;

/* Punkt na fasadzie frontowej: pozycja w świecie (x,z) przy ścianie i kąt patrzenia na zewnątrz. */
function naFroncie(b, front, wzdluz, odsun) {
  const { x, z, w, d } = b;
  switch (front) {
    case 'S': return { x: x + wzdluz, z: z + d / 2 + odsun, rot: 0 };
    case 'N': return { x: x - wzdluz, z: z - d / 2 - odsun, rot: Math.PI };
    case 'E': return { x: x + w / 2 + odsun, z: z - wzdluz, rot: Math.PI / 2 };
    default:  return { x: x - w / 2 - odsun, z: z + wzdluz, rot: -Math.PI / 2 };
  }
}
S.naFroncie = naFroncie;
function przyczep(mesh, b, front, wzdluz, y, odsun = 0.06) {
  const p = naFroncie(b, front, wzdluz, odsun);
  mesh.position.set(p.x, y, p.z);
  mesh.rotation.y = p.rot;
  S.scena.add(mesh);
  return mesh;
}
S.przyczep = przyczep;
function drzwi(b, front, wzdluz, o = {}) {
  const w = o.w || 1.8, h = o.h || 2.4;
  const m = plaszczyzna(w, h, o.mat || M.drzwi);
  przyczep(m, b, front, wzdluz, h / 2, 0.05);
  const r = plaszczyzna(w + 0.3, 0.18, M.alu); przyczep(r, b, front, wzdluz, h + 0.09, 0.055);
  if (o.daszek) { const p = naFroncie(b, front, wzdluz, 0.8); const dk = box(w + 1.2, 0.15, 1.6, M.beton, p.x, h + 0.5, p.z); dk.rotation.y = p.rot; S.scena.add(dk); }
  return naFroncie(b, front, wzdluz, 2.2);
}
S.drzwi = drzwi;

/* ---------------------------------------------------------------- ludzie (instancje) */
const LUD_MAX = 460;
const LUD = S.LUD = { n: 0 };
function init_ludzie() {
  const cialo = new T.CylinderGeometry(0.17, 0.25, 1.0, 12); cialo.translate(0, 0.95, 0);   // płaszcz do kolan
  const glowa = new T.SphereGeometry(0.12, 14, 10); glowa.scale(1, 1.12, 1.02); glowa.translate(0, 1.58, 0);
  const czapka = new T.CylinderGeometry(0.13, 0.135, 0.11, 12); czapka.translate(0, 1.7, 0);
  const nogi = new T.BoxGeometry(0.3, 0.52, 0.17); nogi.translate(0, 0.26, 0);
  const rekaL = new T.BoxGeometry(0.1, 0.62, 0.12); rekaL.rotateZ(-0.08); rekaL.translate(-0.235, 1.1, 0.01);
  const rekaP = new T.BoxGeometry(0.1, 0.62, 0.12); rekaP.rotateZ(0.08); rekaP.translate(0.235, 1.1, 0.01);
  LUD.cialo = new T.InstancedMesh(cialo, new T.MeshLambertMaterial({ color: '#ffffff' }), LUD_MAX);
  LUD.glowa = new T.InstancedMesh(glowa, new T.MeshLambertMaterial({ color: '#d9ad88' }), LUD_MAX);
  LUD.czapka = new T.InstancedMesh(czapka, new T.MeshLambertMaterial({ color: '#ffffff' }), LUD_MAX);
  LUD.nogi = new T.InstancedMesh(nogi, new T.MeshLambertMaterial({ color: '#2b2a2a' }), LUD_MAX);
  LUD.rekaL = new T.InstancedMesh(rekaL, new T.MeshLambertMaterial({ color: '#ffffff' }), LUD_MAX);
  LUD.rekaP = new T.InstancedMesh(rekaP, LUD.rekaL.material, LUD_MAX);
  LUD.kol = new T.Color('#ffffff');
  for (const k of ['cialo', 'glowa', 'czapka', 'nogi', 'rekaL', 'rekaP']) {
    for (let i = 0; i < LUD_MAX; i++) LUD[k].setColorAt(i, LUD.kol);   // instanceColor musi istnieć przed 1. renderem
    LUD[k].instanceMatrix.setUsage(T.DynamicDrawUsage); LUD[k].count = 0; S.scena.add(LUD[k]);
  }
  LUD.lista = [];
}
S.init_ludzie = init_ludzie;
const PLASZCZE = ['#4a4a52', '#5b4636', '#3f4a5c', '#6b5b45', '#38452f', '#7a3b33', '#57534e', '#8a7a62', '#2e2e34', '#6a5d7a', '#7b6a4f'];
const CZAPKI = ['#7b2d4a', '#5d3a6e', '#8c3b3b', '#4a3a2a', '#3a3a3a', '#6b4a2e'];
S.PLASZCZE = PLASZCZE;
const _m = new T.Matrix4(), _q = new T.Quaternion(), _v = new T.Vector3(), _s = new T.Vector3(), _e = new T.Euler();
function osoba(i, x, z, rot, o) {
  _e.set(0, rot, 0); _q.setFromEuler(_e);
  const sk = o.skala || 1;
  _s.set(sk, sk, sk); _v.set(x, o.y || 0, z);
  _m.compose(_v, _q, _s);
  LUD.cialo.setMatrixAt(i, _m); LUD.glowa.setMatrixAt(i, _m); LUD.nogi.setMatrixAt(i, _m); LUD.rekaL.setMatrixAt(i, _m); LUD.rekaP.setMatrixAt(i, _m);
  LUD.cialo.setColorAt(i, LUD.kol.set(o.plaszcz)); LUD.rekaL.setColorAt(i, LUD.kol); LUD.rekaP.setColorAt(i, LUD.kol);
  LUD.glowa.setColorAt(i, LUD.kol.set(o.skora || '#d9ad88'));
  LUD.nogi.setColorAt(i, LUD.kol.set(o.nogi || '#2b2a2a'));
  if (o.czapka) { LUD.czapka.setMatrixAt(i, _m); LUD.czapka.setColorAt(i, LUD.kol.set(o.czapka)); }
  else { _s.set(0, 0, 0); _m.compose(_v, _q, _s); LUD.czapka.setMatrixAt(i, _m); LUD.czapka.setColorAt(i, LUD.kol.set('#000')); }
}
S.osoba = osoba;
function ludzie_zatwierdz(n) {
  for (const k of ['cialo', 'glowa', 'czapka', 'nogi', 'rekaL', 'rekaP']) {
    LUD[k].count = n;
    LUD[k].instanceMatrix.needsUpdate = true;
    if (LUD[k].instanceColor) LUD[k].instanceColor.needsUpdate = true;
  }
}
S.ludzie_zatwierdz = ludzie_zatwierdz;
S.losowaOsoba = function (o = {}) {
  return Object.assign({ plaszcz: pick(PLASZCZE), czapka: Math.random() < 0.45 ? pick(CZAPKI) : null,
    nogi: pick(['#2b2a2a', '#3a3530', '#2c3140', '#4a4038']), skala: rnd(0.92, 1.06),
    skora: pick(['#d9ad88', '#e0b896', '#c9a07e']) }, o);
};

/* ---------------------------------------------------------------- pojazdy */
const AUTA = {
  maluch:  { d: 3.05, w: 1.4, h: 0.72, kab: [1.25, 0.58, 1.55, -0.15], kol: ['#c9b48a', '#b02a20', '#8aa05a', '#e8e0c8', '#3c6e8a', '#d6a21e', '#7a2a2a'] },
  polonez: { d: 4.3, w: 1.72, h: 0.78, kab: [1.55, 0.62, 2.3, 0.25], kol: ['#6f1f24', '#d8d2c2', '#3a4a3a', '#2c3e5a', '#b8a070'] },
  fiat125: { d: 4.2, w: 1.62, h: 0.74, kab: [1.5, 0.58, 2.0, 0.0], kol: ['#e0dccb', '#2f4d6b', '#8a2525', '#5a6b4a', '#c0b090'] },
  syrena:  { d: 4.0, w: 1.55, h: 0.8, kab: [1.4, 0.6, 1.9, 0.1], kol: ['#6d8a9e', '#d9cfae', '#8b3a2a', '#556b4f'] },
  trabant: { d: 3.55, w: 1.5, h: 0.75, kab: [1.38, 0.58, 1.7, 0.05], kol: ['#d8d4b8', '#9ab0b8', '#6e7d52', '#c4a35a'] },
};
S.AUTA = AUTA;
function auto(typ, kolor, napis) {
  const g = new T.Group();
  const a = AUTA[typ];
  if (a) {
    const k = lam(kolor || pick(a.kol));
    box(a.w, a.h, a.d, k, 0, 0.32 + a.h / 2, 0, g);
    const [kw, kh, kd, kz] = a.kab;
    box(kw, kh, kd, M.szyba, 0, 0.32 + a.h + kh / 2, kz, g);
    box(kw + 0.02, 0.06, kd * 0.92, k, 0, 0.32 + a.h + kh, kz, g);
    box(a.w * 0.8, 0.12, 0.05, M.alu, 0, 0.55, a.d / 2 + 0.02, g);
    box(a.w * 0.8, 0.12, 0.05, M.alu, 0, 0.55, -a.d / 2 - 0.02, g);
    for (const sx of [-1, 1]) {
      box(0.25, 0.14, 0.03, M.swiatlo, sx * a.w * 0.33, 0.75, a.d / 2 + 0.02, g);
      box(0.2, 0.12, 0.03, M.czerwony, sx * a.w * 0.36, 0.75, -a.d / 2 - 0.02, g);
    }
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const kl = cyl(0.3, 0.3, 0.2, M.opona, sx * (a.w / 2 - 0.05), 0.3, sz * a.d * 0.32, g, 10);
      kl.rotation.z = Math.PI / 2;
    }
  } else if (typ === 'nysa' || typ === 'nysa_mo') {
    const k = lam(typ === 'nysa_mo' ? '#2b4f8a' : (kolor || '#d0c8a8'));
    box(1.85, 1.95, 4.3, k, 0, 1.3, 0, g);
    box(1.87, 0.55, 3.2, M.szyba, 0, 1.75, -0.3, g);
    box(1.6, 0.6, 0.05, M.szyba, 0, 1.75, 2.16, g);
    if (typ === 'nysa_mo') {
      box(1.88, 0.3, 4.32, M.bialy, 0, 1.0, 0, g);
      box(0.9, 0.15, 0.3, lam('#2255ff'), 0, 2.35, 1.2, g);
      const s = szyld('MILICJA', 0.4, { tlo: '#ffffff', kolor: '#1b3c8a', ramka: false }); s.position.set(0.95, 1.0, 0); s.rotation.y = Math.PI / 2; g.add(s);
    }
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const kl = cyl(0.36, 0.36, 0.25, M.opona, sx * 0.85, 0.36, sz * 1.4, g); kl.rotation.z = Math.PI / 2; }
  } else if (typ === 'ikarus') {
    const k = lam('#d9a520'), k2 = lam('#b0281f');
    box(2.5, 2.7, 11.5, k, 0, 1.75, 0, g);
    box(2.52, 0.9, 10.6, M.szyba, 0, 2.3, 0, g);
    box(2.53, 0.5, 11.52, k2, 0, 0.9, 0, g);
    box(2.2, 1.2, 0.05, M.szyba, 0, 2.2, 5.76, g);
    const s = szyld('MZK  •  LINIA 7', 0.35, { tlo: '#111', kolor: '#ffb347', ramka: false }); s.position.set(0, 3.0, 5.78); g.add(s);
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const kl = cyl(0.5, 0.5, 0.3, M.opona, sx * 1.2, 0.5, sz * 3.6, g); kl.rotation.z = Math.PI / 2; }
  } else if (typ === 'star' || typ === 'star_wp') {
    const k = lam(typ === 'star_wp' ? '#4a5a36' : (kolor || '#4d6b85'));
    box(2.3, 1.9, 1.9, k, 0, 1.6, 2.6, g);
    box(2.32, 0.7, 1.0, M.szyba, 0, 2.05, 3.2, g);
    box(2.4, 2.2, 5.0, typ === 'star_wp' ? lam('#56663f') : lam('#6b6450'), 0, 1.9, -1.2, g);
    for (const [sx, sz] of [[-1, 2.6], [1, 2.6], [-1, -2.5], [1, -2.5]]) { const kl = cyl(0.5, 0.5, 0.35, M.opona, sx * 1.1, 0.5, sz, g); kl.rotation.z = Math.PI / 2; }
  }
  return g;
}
S.auto = auto;

/* ---------------------------------------------------------------- drzewa i latarnie (instancje) */
S.init_drzewa = function (pozycje) {
  const pien = new T.CylinderGeometry(0.16, 0.24, 3.2, 6); pien.translate(0, 1.6, 0);
  const korona = new T.IcosahedronGeometry(2.1, 0); korona.translate(0, 4.6, 0);
  const n = pozycje.length;
  const P = new T.InstancedMesh(pien, lam('#4b3a2b'), n);
  const K = new T.InstancedMesh(korona, new T.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), n);
  const c = new T.Color();
  pozycje.forEach(([x, z, s], i) => {
    _e.set(0, Math.random() * 6, 0); _q.setFromEuler(_e); _s.set(s, s * rnd(0.9, 1.25), s); _v.set(x, 0, z);
    _m.compose(_v, _q, _s); P.setMatrixAt(i, _m); K.setMatrixAt(i, _m);
    K.setColorAt(i, c.setHSL(0.24 + rnd(-0.03, 0.04), 0.35, 0.3 + rnd(-0.05, 0.06)));
  });
  S.scena.add(P); S.scena.add(K);
  S.drzewa = { P, K, poz: pozycje };
};
S.pora_drzew = function (pora) {      // 'lato' | 'jesien' | 'zima' | 'wiosna'
  const { K, poz } = S.drzewa; const c = new T.Color();
  poz.forEach(([x, z, s], i) => {
    K.getMatrixAt(i, _m); _m.decompose(_v, _q, _s);
    const sk = pora === 'zima' ? s * 0.55 : s;
    _s.set(sk, sk * 1.1, sk); _m.compose(_v, _q, _s); K.setMatrixAt(i, _m);
    const h = (i * 0.618) % 1;
    if (pora === 'zima') c.setHSL(0.08, 0.12, 0.28 + h * 0.06);
    else if (pora === 'jesien') c.setHSL(0.05 + h * 0.09, 0.6, 0.38 + h * 0.08);
    else if (pora === 'wiosna') c.setHSL(0.22 + h * 0.04, 0.45, 0.42);
    else c.setHSL(0.24 + h * 0.06, 0.38, 0.28 + h * 0.08);
    K.setColorAt(i, c);
  });
  K.instanceMatrix.needsUpdate = true; K.instanceColor.needsUpdate = true;
  K.material.opacity = pora === 'zima' ? 0.55 : 1; K.material.transparent = pora === 'zima';
};
S.init_latarnie = function (pozycje) {
  const slup = new T.CylinderGeometry(0.08, 0.12, 6, 6); slup.translate(0, 3, 0);
  const glow = new T.BoxGeometry(0.4, 0.18, 0.9); glow.translate(0, 6.0, 0.35);
  const n = pozycje.length;
  const A = new T.InstancedMesh(slup, M.metal, n);
  const B = new T.InstancedMesh(glow, new T.MeshBasicMaterial({ color: '#8a8670' }), n);
  pozycje.forEach(([x, z, r], i) => { _e.set(0, r, 0); _q.setFromEuler(_e); _s.set(1, 1, 1); _v.set(x, 0, z); _m.compose(_v, _q, _s); A.setMatrixAt(i, _m); B.setMatrixAt(i, _m); });
  S.scena.add(A); S.scena.add(B);
  S.latarnie = B;
};
})();
