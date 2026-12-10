/* Symulator PRL 3D – część D: realistyczne pojazdy (atlas tekstur na auto), postacie (twarze, ubrania). */
(function () {
'use strict';
const T = THREE, S = window.Swiat;
const { box, cyl, lam, plaszczyzna, plotno } = S;
const rnd = S._rnd, pick = S._pick;
const M = S.M;

/* ================================================================ pomocnicze rysowanie */
function region(g, r, rysuj) {               // rysuje w prostokącie atlasu [x,y,w,h]
  const [x, y, w, h] = r;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y);
  rysuj(g, w, h);
  g.restore();
}
function lakier(g, w, h, kolor, zuzycie) {   // lakier + rysy + kurz
  g.fillStyle = kolor; g.fillRect(0, 0, w, h);
  if (!S.nalozFoto(g, 'metal_lak', w, h, Math.max(48, w / 3), 'multiply', zuzycie ?? 0.45)) {
    for (let i = 0; i < w * h / 40; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  }
  // połysk lakieru – jaśniejszy pas u góry
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, 'rgba(255,255,255,0.18)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.04)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}
function brud(g, w, h, od, sila) {            // błoto i sól na dole karoserii
  const gr = g.createLinearGradient(0, h * od, 0, h);
  gr.addColorStop(0, 'rgba(90,78,60,0)'); gr.addColorStop(1, `rgba(78,66,50,${sila ?? 0.55})`);
  g.fillStyle = gr; g.fillRect(0, h * od, w, h * (1 - od));
  for (let i = 0; i < w / 3; i++) { g.fillStyle = `rgba(70,58,42,${Math.random() * 0.35})`; g.fillRect(Math.random() * w, h * (od + Math.random() * (1 - od)), 1 + Math.random() * 3, 1 + Math.random() * 2); }
}
function rdza(g, x, y, r) {
  for (let i = 0; i < 14; i++) {
    g.fillStyle = pick(['rgba(120,58,24,0.55)', 'rgba(92,44,20,0.6)', 'rgba(150,84,40,0.45)']);
    g.beginPath(); g.ellipse(x + rnd(-r, r), y + rnd(-r / 2, r / 2), rnd(1, r / 2.5), rnd(1, r / 4), Math.random() * 3, 0, 7); g.fill();
  }
}
function szyba(g, x, y, w, h, o = {}) {      // szyba: odbicie nieba, ciemne wnętrze, refleks
  const gr = g.createLinearGradient(x, y, x, y + h);
  gr.addColorStop(0, o.jasna ? '#aebdc8' : '#8c9eab'); gr.addColorStop(0.45, '#4c5c68'); gr.addColorStop(1, '#1e262c');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  if (o.zaglowki) {                           // zagłówki / głowy w środku
    g.fillStyle = 'rgba(15,15,18,0.55)';
    for (const fx of o.zaglowki) { g.beginPath(); g.ellipse(x + w * fx, y + h * 0.72, w * 0.06, h * 0.3, 0, 0, 7); g.fill(); }
  }
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.beginPath(); g.moveTo(x + w * 0.15, y); g.lineTo(x + w * 0.38, y); g.lineTo(x + w * 0.2, y + h); g.lineTo(x - w * 0.03, y + h); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.08)';
  g.beginPath(); g.moveTo(x + w * 0.5, y); g.lineTo(x + w * 0.58, y); g.lineTo(x + w * 0.44, y + h); g.lineTo(x + w * 0.36, y + h); g.fill();
  g.restore();
  g.strokeStyle = '#141414'; g.lineWidth = o.uszczelka || 2; g.strokeRect(x, y, w, h);
}
function chrom(g, x, y, w, h) {
  const gr = g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, '#f4f4f0'); gr.addColorStop(0.5, '#8d9196'); gr.addColorStop(1, '#d8dad6');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
}
function lampa(g, e, x, y, r, kolor, prost) {  // reflektor; e – mapa świecenia
  for (const [c, jasn] of [[g, 1], [e, 0]]) {
    if (!c) continue;
    c.save();
    if (jasn) {
      chrom(c, x - r * 1.25, y - r * 1.25, r * 2.5, r * 2.5);
      const gr = c.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, kolor === 'cz' ? '#c8302a' : kolor === 'po' ? '#f0a030' : '#e8ecea'); gr.addColorStop(1, kolor === 'cz' ? '#6a1410' : kolor === 'po' ? '#9a5a10' : '#9aa4a8');
      c.fillStyle = gr;
    } else c.fillStyle = kolor === 'cz' ? '#ff2a20' : kolor === 'po' ? '#000' : '#ffffff';
    c.beginPath();
    if (prost) c.rect(x - r * 1.6, y - r * 0.8, r * 3.2, r * 1.6); else c.arc(x, y, r, 0, 7);
    c.fill();
    if (jasn) { c.strokeStyle = 'rgba(40,40,40,0.5)'; c.lineWidth = 1; c.stroke(); }
    c.restore();
  }
}
function kratka(g, x, y, w, h, kolor, poziome) {
  g.fillStyle = kolor || '#1a1a1a'; g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(200,200,200,0.35)';
  const n = poziome || 4;
  for (let i = 1; i < n; i++) g.fillRect(x, y + (h * i) / n - 0.5, w, 1);
  g.strokeStyle = '#9a9ea2'; g.lineWidth = 1.5; g.strokeRect(x, y, w, h);
}

/* Odwzorowanie ścian prostopadłościanu na prostokąty atlasu. Kolejność ścian: +x, -x, +y, -y, +z, -z. */
function mapujBox(geo, L, SW, SH) {
  const uv = geo.attributes.uv;
  const sc = [['bok', false], [L.bok2 ? 'bok2' : 'bok', !L.bok2], ['gora', false], ['dol', false], ['przod', false], ['tyl', false]];
  for (let f = 0; f < 6; f++) {
    const [x, y, w, h] = L[sc[f][0]], flip = sc[f][1];
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v; let u = uv.getX(i); const vv = uv.getY(i);
      if (flip) u = 1 - u;
      uv.setXY(i, (x + u * w) / SW, 1 - (y + (1 - vv) * h) / SH);
    }
  }
  uv.needsUpdate = true;
}
function zwezGore(geo, kx, kz, przes) {      // pochyla szyby kabiny
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * kx); p.setZ(i, p.getZ(i) * kz + przes); }
  p.needsUpdate = true; geo.computeVertexNormals();
}
function bryla(w, h, d, mat, L, SW, SH) {
  const geo = new T.BoxGeometry(w, h, d); mapujBox(geo, L, SW, SH);
  return new T.Mesh(geo, mat);
}

/* Atlas 512×256: A – nadwozie, B – kabina; C – jedna bryła (bus, Nysa) */
const LA = { bok: [0, 0, 512, 96], przod: [0, 96, 160, 64], tyl: [160, 96, 160, 64], gora: [320, 96, 64, 160], dol: [0, 228, 24, 24] };
const LB = { bok: [0, 160, 256, 64], przod: [384, 96, 128, 64], tyl: [384, 160, 128, 64], gora: [256, 160, 64, 96], dol: [0, 228, 24, 24] };
const LC = { bok: [0, 0, 512, 96], bok2: [0, 96, 512, 96], przod: [0, 192, 128, 64], tyl: [128, 192, 128, 64], gora: [256, 192, 128, 64], dol: [384, 192, 24, 24] };

function atlas(rysuj) {
  const e = plotno(512, 256, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, 512, 256); });
  const ec = e.getContext('2d');
  const map = plotno(512, 256, (g) => { g.fillStyle = '#141414'; g.fillRect(0, 0, 512, 256); rysuj(g, ec); });
  const t = new T.CanvasTexture(map), te = new T.CanvasTexture(e);
  for (const x of [t, te]) { x.generateMipmaps = false; x.minFilter = T.LinearFilter; x.anisotropy = 4; }
  const m = new T.MeshLambertMaterial({ map: t, emissive: new T.Color('#fff0d0'), emissiveMap: te, emissiveIntensity: 0 });
  S.OKNA_MAT.push(m);                        // nocą świecą reflektory
  return m;
}
const ATLASY = {};

/* ---------------------------------------------------------------- osobówki */
const STYL = {
  maluch:  { drzwi: [0.36, 0.66], lampy: 'okragle', atrapa: 'brak', tylSilnik: true },
  polonez: { drzwi: [0.30, 0.52, 0.74], lampy: 'prost', atrapa: 'plastik' },
  fiat125: { drzwi: [0.30, 0.52, 0.74], lampy: 'podwojne', atrapa: 'chrom' },
  syrena:  { drzwi: [0.34, 0.62], lampy: 'okragle', atrapa: 'owal' },
  trabant: { drzwi: [0.34, 0.64], lampy: 'okragle', atrapa: 'pasek' },
};
function atlasOsobowki(typ, kolor) {
  const klucz = typ + kolor; if (ATLASY[klucz]) return ATLASY[klucz];
  const a = S.AUTA[typ], st = STYL[typ];
  const zuz = rnd(0.3, 0.65), rdzawy = Math.random() < 0.35;
  const m = atlas((g, e) => {
    // nadwozie z boku (przód z lewej)
    region(g, LA.bok, (g, w, h) => {
      lakier(g, w, h, kolor, zuz);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, w, 2);                      // krawędź
      chrom(g, 0, h * 0.42, w, 3);                                                 // listwa boczna
      g.strokeStyle = 'rgba(20,20,20,0.75)'; g.lineWidth = 1.5;
      for (const u of st.drzwi) { g.beginPath(); g.moveTo(u * w, 0); g.lineTo(u * w, h * 0.86); g.stroke(); }
      for (let k = 0; k < st.drzwi.length - 1; k++) { chrom(g, st.drzwi[k + 1] * w - 22, h * 0.18, 14, 4); }  // klamki
      const r = 0.38, cy = h * (1 + 0.04 / a.h);
      for (const u of [0.18, 0.82]) {
        g.fillStyle = '#0e0e0e'; g.beginPath(); g.ellipse(u * w, cy, r / a.d * w, r / a.h * h, 0, 0, 7); g.fill();
        g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 3; g.stroke();
        if (rdzawy) rdza(g, u * w + rnd(-20, 20), h * 0.8, 10);
      }
      if (st.tylSilnik) { g.fillStyle = '#202020'; for (let k = 0; k < 5; k++) g.fillRect(w * 0.88, h * 0.15 + k * 5, w * 0.07, 2); }  // wloty powietrza
      lampa(g, null, w * 0.05, h * 0.3, 3, 'po');                                   // kierunkowskaz
      brud(g, w, h, 0.45, 0.5);
    });
    region(g, LA.przod, (g, w, h) => {
      const off = [LA.przod[0], LA.przod[1]];
      lakier(g, w, h, kolor, zuz);
      const ee = { save() { e.save(); e.translate(off[0], off[1]); }, restore() { e.restore(); } };
      e.save(); e.translate(off[0], off[1]);
      if (st.atrapa === 'chrom') kratka(g, w * 0.27, h * 0.3, w * 0.46, h * 0.3, '#202022', 5);
      else if (st.atrapa === 'plastik') kratka(g, w * 0.3, h * 0.32, w * 0.4, h * 0.22, '#121212', 3);
      else if (st.atrapa === 'owal') { g.fillStyle = '#1a1a1a'; g.beginPath(); g.ellipse(w / 2, h * 0.45, w * 0.17, h * 0.17, 0, 0, 7); g.fill(); chrom(g, w * 0.33, h * 0.44, w * 0.34, 2); }
      else if (st.atrapa === 'pasek') { g.fillStyle = '#e8e4d8'; g.fillRect(w * 0.2, h * 0.36, w * 0.6, h * 0.14); }
      else { chrom(g, w * 0.44, h * 0.3, w * 0.12, 3); }                             // maluch: tylko znaczek
      if (st.lampy === 'okragle') for (const sx of [0.17, 0.83]) lampa(g, e, w * sx, h * 0.42, h * 0.13);
      else if (st.lampy === 'podwojne') for (const sx of [0.1, 0.2, 0.8, 0.9]) lampa(g, e, w * sx, h * 0.45, h * 0.1);
      else for (const sx of [0.15, 0.85]) lampa(g, e, w * sx, h * 0.43, h * 0.1, null, true);
      for (const sx of [0.08, 0.92]) lampa(g, null, w * sx, h * 0.7, 2.5, 'po');
      e.restore();
      brud(g, w, h, 0.55, 0.45);
    });
    region(g, LA.tyl, (g, w, h) => {
      lakier(g, w, h, kolor, zuz);
      e.save(); e.translate(LA.tyl[0], LA.tyl[1]);
      if (st.tylSilnik) { kratka(g, w * 0.3, h * 0.12, w * 0.4, h * 0.36, '#161616', 6); }
      g.strokeStyle = 'rgba(15,15,15,0.7)'; g.lineWidth = 1.5; g.strokeRect(w * 0.12, h * 0.06, w * 0.76, h * 0.56);  // klapa
      for (const sx of [0.1, 0.9]) lampa(g, e, w * sx, h * 0.42, h * 0.09, 'cz', true);
      e.restore();
      brud(g, w, h, 0.4, 0.6);
    });
    region(g, LA.gora, (g, w, h) => {
      lakier(g, w, h, kolor, zuz * 1.2);
      g.strokeStyle = 'rgba(15,15,15,0.6)'; g.lineWidth = 1.2;
      g.strokeRect(w * 0.08, 2, w * 0.84, h * 0.3); g.strokeRect(w * 0.08, h * 0.72, w * 0.84, h * 0.26);
      g.fillStyle = 'rgba(120,110,90,0.25)'; for (let i = 0; i < 60; i++) g.fillRect(Math.random() * w, Math.random() * h, 1, 1);   // liście, kurz
    });
    // kabina
    const czterodrzwiowy = st.drzwi.length > 2;
    region(g, LB.bok, (g, w, h) => {
      lakier(g, w, h, kolor, zuz);
      if (czterodrzwiowy) { szyba(g, w * 0.07, h * 0.16, w * 0.4, h * 0.76, { zaglowki: [0.75] }); szyba(g, w * 0.53, h * 0.16, w * 0.38, h * 0.76, { zaglowki: [0.4] }); }
      else { szyba(g, w * 0.07, h * 0.16, w * 0.55, h * 0.76, { zaglowki: [0.8] }); szyba(g, w * 0.66, h * 0.16, w * 0.26, h * 0.76); }
      chrom(g, w * 0.04, h * 0.92, w * 0.92, 2);
    });
    region(g, LB.przod, (g, w, h) => { lakier(g, w, h, kolor, zuz); szyba(g, w * 0.07, h * 0.1, w * 0.86, h * 0.86, { jasna: true, zaglowki: [0.3, 0.7] });
      g.strokeStyle = '#111'; g.lineWidth = 2; g.beginPath(); g.moveTo(w * 0.2, h * 0.94); g.lineTo(w * 0.42, h * 0.72); g.moveTo(w * 0.55, h * 0.94); g.lineTo(w * 0.77, h * 0.72); g.stroke(); });
    region(g, LB.tyl, (g, w, h) => { lakier(g, w, h, kolor, zuz); szyba(g, w * 0.1, h * 0.14, w * 0.8, h * 0.76, { zaglowki: [0.3, 0.7] }); });
    region(g, LB.gora, (g, w, h) => { lakier(g, w, h, kolor, zuz * 1.3); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, 3, h); g.fillRect(w - 3, 0, 3, h); });
  });
  return (ATLASY[klucz] = m);
}

/* ---------------------------------------------------------------- koła i tablice */
let KOLA = null;
function kola() {
  if (KOLA) return KOLA;
  const bieznik = plotno(64, 16, (g, w, h) => { g.fillStyle = '#1b1b1b'; g.fillRect(0, 0, w, h); g.fillStyle = '#0a0a0a'; for (let x = 0; x < w; x += 4) { g.fillRect(x, 2, 2, 5); g.fillRect(x + 2, 9, 2, 5); } });
  const felga = plotno(64, 64, (g, w) => {
    const c = w / 2;
    g.fillStyle = '#161616'; g.fillRect(0, 0, w, w);
    g.fillStyle = '#262626'; g.beginPath(); g.arc(c, c, 31, 0, 7); g.fill();
    const gr = g.createRadialGradient(c - 6, c - 6, 2, c, c, 19); gr.addColorStop(0, '#f2f2ee'); gr.addColorStop(0.6, '#9a9ea2'); gr.addColorStop(1, '#5c6064');
    g.fillStyle = gr; g.beginPath(); g.arc(c, c, 19, 0, 7); g.fill();
    g.fillStyle = '#3a3c3e'; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; g.beginPath(); g.arc(c + Math.cos(a) * 11, c + Math.sin(a) * 11, 2, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2; g.beginPath(); g.arc(c, c, 19, 0, 7); g.stroke();
  });
  const tb = new T.CanvasTexture(bieznik); tb.wrapS = T.RepeatWrapping; tb.repeat.set(3, 1);
  const mb = lam('#ffffff', { map: tb }), mf = lam('#ffffff', { map: new T.CanvasTexture(felga) });
  return (KOLA = [mb, mf, mf]);
}
function kolo(r, szer, x, y, z, g) { const k = cyl(r, r, szer, M.opona, x, y, z, g, 14); k.material = kola(); k.rotation.z = Math.PI / 2; return k; }

let TABLICE = null;
const LITERY = 'ABCDEGHKLMNPRSTWZ';
function tablice() {          // 32 czarne tablice „PRL-owskie” w jednym atlasie 256×256 (4×8)
  if (TABLICE) return TABLICE;
  const pref = ['WA', 'WB', 'WI', 'KT', 'KA', 'GD', 'GA', 'RA', 'RD', 'KR', 'PO', 'LU', 'WR', 'LD'];
  const c = plotno(256, 256, (g) => {
    for (let i = 0; i < 32; i++) {
      const x = (i % 4) * 64, y = Math.floor(i / 4) * 32;
      g.fillStyle = '#0c0c0c'; g.fillRect(x + 1, y + 2, 62, 28);
      g.strokeStyle = '#d8d8d0'; g.lineWidth = 1.5; g.strokeRect(x + 3, y + 4, 58, 24);
      g.fillStyle = '#ecece4'; g.font = 'bold 15px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const nr = pick(pref) + LITERY[Math.floor(Math.random() * LITERY.length)] + ' ' + String(1000 + Math.floor(Math.random() * 8999));
      g.fillText(nr, x + 32, y + 16.5, 54);
      g.fillStyle = 'rgba(90,80,60,0.25)'; g.fillRect(x + 1, y + 20, 62, 10);   // brud
    }
  });
  TABLICE = lam('#ffffff', { map: new T.CanvasTexture(c) });
  return TABLICE;
}
function tablica(g, x, y, z, rotY) {
  const geo = new T.PlaneGeometry(0.48, 0.12), uv = geo.attributes.uv, i = Math.floor(Math.random() * 32);
  const u0 = (i % 4) / 4, v0 = 1 - (Math.floor(i / 4) + 1) / 8;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) / 4, v0 + uv.getY(k) / 8);
  const m = new T.Mesh(geo, tablice()); m.position.set(x, y, z); m.rotation.y = rotY; g.add(m); return m;
}

/* ---------------------------------------------------------------- Nysa, Ikarus, Star */
function atlasNysa(kolor, milicja) {
  const klucz = 'nysa' + kolor + (milicja ? 'mo' : ''); if (ATLASY[klucz]) return ATLASY[klucz];
  const m = atlas((g, e) => {
    for (const nazwa of ['bok', 'bok2']) region(g, LC[nazwa], (g, w, h) => {   // przód z lewej
      lakier(g, w, h, kolor, 0.5);
      szyba(g, w * 0.03, h * 0.12, w * 0.16, h * 0.28, { zaglowki: [0.5] });
      for (let k = 0; k < 3; k++) szyba(g, w * (0.24 + k * 0.23), h * 0.12, w * 0.2, h * 0.28);
      g.strokeStyle = 'rgba(15,15,15,0.75)'; g.lineWidth = 1.5;
      for (const u of [0.21, nazwa === 'bok2' ? 0.45 : 0.99]) { g.beginPath(); g.moveTo(u * w, h * 0.06); g.lineTo(u * w, h * 0.9); g.stroke(); }
      chrom(g, w * 0.17, h * 0.46, 10, 3);
      if (milicja) { g.fillStyle = '#f2f2ee'; g.fillRect(0, h * 0.58, w, h * 0.15); }
      const cy = h * 1.02;
      for (const u of [0.174, 0.826]) { g.fillStyle = '#0e0e0e'; g.beginPath(); g.ellipse(u * w, cy, 0.44 / 4.3 * w, 0.44 / 1.95 * h, 0, 0, 7); g.fill(); }
      brud(g, w, h, 0.6, 0.5);
    });
    region(g, LC.przod, (g, w, h) => {
      lakier(g, w, h, kolor, 0.5);
      szyba(g, w * 0.05, h * 0.1, w * 0.43, h * 0.3, { jasna: true, zaglowki: [0.5] }); szyba(g, w * 0.52, h * 0.1, w * 0.43, h * 0.3, { jasna: true, zaglowki: [0.5] });
      if (milicja) { g.fillStyle = '#f2f2ee'; g.fillRect(0, h * 0.58, w, h * 0.15); }
      e.save(); e.translate(LC.przod[0], LC.przod[1]);
      kratka(g, w * 0.3, h * 0.6, w * 0.4, h * 0.14, '#161616', 4);
      for (const sx of [0.14, 0.86]) lampa(g, e, w * sx, h * 0.66, h * 0.05);
      e.restore(); brud(g, w, h, 0.7, 0.5);
    });
    region(g, LC.tyl, (g, w, h) => {
      lakier(g, w, h, kolor, 0.5);
      szyba(g, w * 0.08, h * 0.12, w * 0.38, h * 0.26); szyba(g, w * 0.54, h * 0.12, w * 0.38, h * 0.26);
      g.strokeStyle = 'rgba(15,15,15,0.75)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(w / 2, h * 0.06); g.lineTo(w / 2, h * 0.9); g.stroke();
      if (milicja) { g.fillStyle = '#f2f2ee'; g.fillRect(0, h * 0.58, w, h * 0.15); }
      e.save(); e.translate(LC.tyl[0], LC.tyl[1]); for (const sx of [0.08, 0.92]) lampa(g, e, w * sx, h * 0.8, h * 0.035, 'cz', true); e.restore();
      brud(g, w, h, 0.6, 0.55);
    });
    region(g, LC.gora, (g, w, h) => { lakier(g, w, h, kolor, 0.6); });
  });
  return (ATLASY[klucz] = m);
}
function atlasIkarus(kolor) {
  const klucz = 'ikarus' + kolor; if (ATLASY[klucz]) return ATLASY[klucz];
  const m = atlas((g, e) => {
    for (const nazwa of ['bok', 'bok2']) region(g, LC[nazwa], (g, w, h) => {
      lakier(g, w, h, kolor, 0.4);
      g.fillStyle = '#f0ece0'; g.fillRect(0, 0, w, h * 0.1);
      g.fillStyle = '#b0281f'; g.fillRect(0, h * 0.72, w, h * 0.17);                  // czerwony pas
      szyba(g, 0, h * 0.17, w, h * 0.33, { zaglowki: [0.08, 0.2, 0.31, 0.43, 0.55, 0.67, 0.78, 0.9] });
      g.fillStyle = kolor; for (let k = 1; k < 10; k++) g.fillRect(k * w / 10 - 2, h * 0.17, 4, h * 0.33);   // słupki
      if (nazwa === 'bok2') for (const u of [0.04, 0.46, 0.86]) {                     // drzwi po prawej stronie
        g.fillStyle = '#1a1a1a'; g.fillRect(u * w, h * 0.15, w * 0.08, h * 0.83);
        szyba(g, u * w + 2, h * 0.17, w * 0.08 - 4, h * 0.36); szyba(g, u * w + 2, h * 0.56, w * 0.08 - 4, h * 0.36);
        g.fillStyle = '#555'; g.fillRect(u * w + w * 0.04 - 1, h * 0.15, 2, h * 0.83);
      }
      for (const u of [0.19, 0.81]) { g.fillStyle = '#0e0e0e'; g.beginPath(); g.ellipse(u * w, h * 1.02, 0.62 / 11.5 * w, 0.62 / 2.7 * h, 0, 0, 7); g.fill(); }
      brud(g, w, h, 0.6, 0.55);
    });
    region(g, LC.przod, (g, w, h) => {
      lakier(g, w, h, kolor, 0.4);
      g.fillStyle = '#f0ece0'; g.fillRect(0, 0, w, h * 0.1);
      g.fillStyle = '#111'; g.fillRect(w * 0.08, h * 0.11, w * 0.84, h * 0.1);          // tablica kierunkowa (miejsce)
      szyba(g, w * 0.05, h * 0.23, w * 0.44, h * 0.38, { jasna: true }); szyba(g, w * 0.51, h * 0.23, w * 0.44, h * 0.38, { jasna: true, zaglowki: [0.5] });
      g.fillStyle = '#b0281f'; g.fillRect(0, h * 0.72, w, h * 0.17);
      e.save(); e.translate(LC.przod[0], LC.przod[1]);
      kratka(g, w * 0.3, h * 0.66, w * 0.4, h * 0.12, '#161616', 3);
      for (const sx of [0.08, 0.16, 0.84, 0.92]) lampa(g, e, w * sx, h * 0.8, h * 0.035);
      e.restore(); chrom(g, 0, h * 0.9, w, 4); brud(g, w, h, 0.75, 0.5);
    });
    region(g, LC.tyl, (g, w, h) => {
      lakier(g, w, h, kolor, 0.5);
      szyba(g, w * 0.15, h * 0.18, w * 0.7, h * 0.25);
      kratka(g, w * 0.2, h * 0.5, w * 0.6, h * 0.25, '#1a1a1a', 7);
      e.save(); e.translate(LC.tyl[0], LC.tyl[1]); for (const sx of [0.08, 0.92]) lampa(g, e, w * sx, h * 0.82, h * 0.03, 'cz', true); e.restore();
      g.fillStyle = 'rgba(30,30,30,0.5)'; g.fillRect(0, h * 0.4, w, h * 0.6 * 0.2);     // sadza z wydechu
      brud(g, w, h, 0.5, 0.7);
    });
    region(g, LC.gora, (g, w, h) => { lakier(g, w, h, '#d8d4c8', 0.7); });
  });
  return (ATLASY[klucz] = m);
}
function atlasStar(kolor, plandeka, wojsko) {
  const klucz = 'star' + kolor + plandeka; if (ATLASY[klucz]) return ATLASY[klucz];
  const m = atlas((g, e) => {
    region(g, LA.bok, (g, w, h) => {              // skrzynia z plandeką
      g.fillStyle = plandeka; g.fillRect(0, 0, w, h);
      S.nalozFoto(g, 'tkanina', w, h, 40, 'multiply', 0.35); S.nalozFoto(g, 'plama', w, h, 140, 'multiply', 0.5);
      g.strokeStyle = 'rgba(30,30,20,0.5)'; g.lineWidth = 2; for (let x = 20; x < w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h * 0.62); g.stroke(); }
      g.fillStyle = wojsko ? '#4c5a36' : '#6a5038'; g.fillRect(0, h * 0.62, w, h * 0.38);   // burty
      S.nalozFoto(g, 'drewno', w, h, 80, 'multiply', wojsko ? 0.3 : 0.8);
      g.fillStyle = 'rgba(0,0,0,0.4)'; for (let k = 1; k < 3; k++) g.fillRect(0, h * (0.62 + k * 0.12), w, 1.5);
      for (let k = 0; k < 6; k++) { g.fillStyle = '#2a2a2a'; g.fillRect(k * w / 6 + 4, h * 0.62, 4, h * 0.38); }
      g.fillStyle = '#0e0e0e'; g.beginPath(); g.ellipse(w * 0.74, h * 1.04, 0.6 / 5 * w, 0.6 / 2.2 * h, 0, 0, 7); g.fill();
      brud(g, w, h, 0.7, 0.6);
      if (wojsko) { g.fillStyle = '#e8e4d8'; g.font = 'bold 13px Arial'; g.fillText('WP', w * 0.05, h * 0.82); }
    });
    region(g, LA.przod, (g, w, h) => { g.fillStyle = plandeka; g.fillRect(0, 0, w, h); S.nalozFoto(g, 'tkanina', w, h, 40, 'multiply', 0.35); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, h * 0.62, w, h * 0.38); });
    region(g, LA.tyl, (g, w, h) => { g.fillStyle = plandeka; g.fillRect(0, 0, w, h); S.nalozFoto(g, 'tkanina', w, h, 40, 'multiply', 0.35);
      g.strokeStyle = 'rgba(30,30,20,0.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h * 0.62); g.stroke();
      g.fillStyle = wojsko ? '#4c5a36' : '#6a5038'; g.fillRect(0, h * 0.62, w, h * 0.38); S.nalozFoto(g, 'drewno', w, h, 60, 'multiply', 0.6);
      e.save(); e.translate(LA.tyl[0], LA.tyl[1]); for (const sx of [0.08, 0.92]) lampa(g, e, w * sx, h * 0.88, h * 0.05, 'cz', true); e.restore(); });
    region(g, LA.gora, (g, w, h) => { g.fillStyle = plandeka; g.fillRect(0, 0, w, h); S.nalozFoto(g, 'tkanina', w, h, 40, 'multiply', 0.35); S.nalozFoto(g, 'plama', w, h, 90, 'multiply', 0.5);
      g.strokeStyle = 'rgba(30,30,20,0.5)'; g.lineWidth = 2; for (let y = 10; y < h; y += 26) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } });
    // kabina (przód z lewej)
    region(g, LB.bok, (g, w, h) => {
      lakier(g, w, h, kolor, 0.55);
      szyba(g, w * 0.12, h * 0.08, w * 0.6, h * 0.36, { zaglowki: [0.4] });
      g.strokeStyle = 'rgba(15,15,15,0.75)'; g.lineWidth = 1.5; g.strokeRect(w * 0.08, h * 0.04, w * 0.7, h * 0.78);
      chrom(g, w * 0.6, h * 0.5, 14, 3);
      g.fillStyle = '#1a1a1a'; for (let k = 0; k < 3; k++) g.fillRect(w * 0.82, h * (0.62 + k * 0.1), w * 0.14, 3);   // stopnie
      g.fillStyle = '#0e0e0e'; g.beginPath(); g.ellipse(w * 0.5, h * 1.08, 0.6 / 1.9 * w, 0.6 / 1.9 * h, 0, 0, 7); g.fill();
      brud(g, w, h, 0.55, 0.6);
    });
    region(g, LB.przod, (g, w, h) => {
      lakier(g, w, h, kolor, 0.55);
      szyba(g, w * 0.05, h * 0.08, w * 0.43, h * 0.34, { jasna: true, zaglowki: [0.5] }); szyba(g, w * 0.52, h * 0.08, w * 0.43, h * 0.34, { jasna: true, zaglowki: [0.5] });
      e.save(); e.translate(LB.przod[0], LB.przod[1]);
      kratka(g, w * 0.25, h * 0.5, w * 0.5, h * 0.3, '#161616', 6);
      for (const sx of [0.12, 0.88]) lampa(g, e, w * sx, h * 0.72, h * 0.07);
      e.restore(); chrom(g, 0, h * 0.9, w, 4); brud(g, w, h, 0.7, 0.6);
    });
    region(g, LB.tyl, (g, w, h) => { lakier(g, w, h, kolor, 0.6); szyba(g, w * 0.3, h * 0.12, w * 0.4, h * 0.22); });
    region(g, LB.gora, (g, w, h) => { lakier(g, w, h, kolor, 0.7); });
  });
  return (ATLASY[klucz] = m);
}

/* ---------------------------------------------------------------- nowa funkcja auta */
function lusterka(g, w, y, z) { for (const sx of [-1, 1]) { box(0.04, 0.14, 0.04, M.ciemny, sx * (w / 2 + 0.06), y, z, g); box(0.1, 0.09, 0.03, M.ciemny, sx * (w / 2 + 0.11), y + 0.08, z, g); } }
function auto(typ, kolor) {
  const g = new T.Group();
  const a = S.AUTA[typ];
  if (a) {
    const kol = kolor || pick(a.kol), mat = atlasOsobowki(typ, kol);
    const y0 = 0.32;
    const nad = bryla(a.w, a.h, a.d, mat, LA, 512, 256); nad.position.set(0, y0 + a.h / 2, 0); g.add(nad);
    const [kw, kh, kd, kz] = a.kab;
    const kgeo = new T.BoxGeometry(kw, kh, kd); mapujBox(kgeo, LB, 512, 256);
    zwezGore(kgeo, 0.86, typ === 'polonez' ? 0.72 : 0.78, typ === 'maluch' ? -0.12 : -0.04);
    const kab = new T.Mesh(kgeo, mat); kab.position.set(0, y0 + a.h + kh / 2, kz); g.add(kab);
    for (const sz of [1, -1]) { const zd = box(a.w * 0.92, 0.12, 0.07, M.alu, 0, 0.5, sz * (a.d / 2 + 0.03), g); tablica(g, 0, 0.42, sz * (a.d / 2 + 0.075), sz > 0 ? 0 : Math.PI); }
    lusterka(g, kw * 0.95, y0 + a.h + 0.05, kz + kd / 2 - 0.15);
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) kolo(0.3, 0.19, sx * (a.w / 2 - 0.08), 0.3, sz * a.d * 0.32, g);
    if ((typ === 'maluch' || typ === 'fiat125' || typ === 'syrena') && Math.random() < 0.22) {   // bagażnik dachowy z tobołkiem
      const yr = y0 + a.h + kh + 0.04;
      for (const sx of [-1, 1]) box(0.04, 0.04, kd * 0.7, M.metal, sx * kw * 0.38, yr, kz, g);
      for (const sz of [-1, 1]) box(kw * 0.8, 0.04, 0.04, M.metal, 0, yr, kz + sz * kd * 0.3, g);
      if (Math.random() < 0.6) box(kw * 0.6, 0.22, kd * 0.45, lam(pick(['#5a6a7a', '#6a5a3a', '#3a4a3a'])), 0, yr + 0.13, kz, g);
    }
  } else if (typ === 'nysa' || typ === 'nysa_mo') {
    const mo = typ === 'nysa_mo', kol = mo ? '#2b4f8a' : (kolor || '#d0c8a8');
    const b = bryla(1.85, 1.95, 4.3, atlasNysa(kol, mo), LC, 512, 256); b.position.set(0, 1.3, 0); g.add(b);
    for (const sz of [1, -1]) { box(1.7, 0.14, 0.08, M.alu, 0, 0.45, sz * 2.18, g); tablica(g, 0, 0.6, sz * 2.19, sz > 0 ? 0 : Math.PI); }
    lusterka(g, 1.85, 1.75, 1.9);
    if (mo) {
      box(0.9, 0.15, 0.3, lam('#2255ff', { emissive: '#1a3aff', emissiveIntensity: 0.6 }), 0, 2.35, 1.2, g);
      for (const sx of [1, -1]) { const s = S.szyld('MILICJA', 0.26, { tlo: '#f2f2ee', kolor: '#1b3c8a', ramka: false }); s.position.set(sx * 0.935, 1.0, -0.4); s.rotation.y = sx * Math.PI / 2; g.add(s); }
    }
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) kolo(0.36, 0.24, sx * 0.82, 0.36, sz * 1.4, g);
  } else if (typ === 'ikarus') {
    const b = bryla(2.5, 2.7, 11.5, atlasIkarus(kolor || '#d9a520'), LC, 512, 256); b.position.set(0, 1.75, 0); g.add(b);
    const s = S.szyld('MZK  •  LINIA 7', 0.3, { tlo: '#111', kolor: '#ffb347', ramka: false }); s.position.set(0, 2.85, 5.77); g.add(s);
    tablica(g, 0, 0.75, 5.77, 0); tablica(g, 0, 0.75, -5.77, Math.PI);
    lusterka(g, 2.5, 2.4, 5.3);
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) kolo(0.5, 0.3, sx * 1.15, 0.5, sz * 3.6, g);
    for (const sx of [-1, 1]) kolo(0.5, 0.3, sx * 0.9, 0.5, -3.6, g);   // bliźniacze koła z tyłu
  } else if (typ === 'star' || typ === 'star_wp') {
    const wp = typ === 'star_wp', kol = wp ? '#4a5a36' : (kolor || '#4d6b85');
    const mat = atlasStar(kol, wp ? '#56663f' : '#6b6450', wp);
    const kab = bryla(2.3, 1.9, 1.9, mat, LB, 512, 256); kab.position.set(0, 1.6, 2.6); g.add(kab);
    const skr = bryla(2.4, 2.2, 5.0, mat, LA, 512, 256); skr.position.set(0, 1.9, -1.2); g.add(skr);
    box(2.0, 0.6, 1.2, M.ciemny, 0, 0.75, 2.6, g);   // rama pod kabiną
    for (const sz of [1, -1]) tablica(g, 0, 0.62, sz > 0 ? 3.56 : -3.71, sz > 0 ? 0 : Math.PI);
    box(2.36, 0.18, 0.12, M.metal, 0, 0.62, 3.55, g);
    lusterka(g, 2.3, 2.2, 3.3);
    for (const [sx, sz] of [[-1, 2.6], [1, 2.6], [-1, -2.5], [1, -2.5]]) kolo(0.5, 0.35, sx * 1.05, 0.5, sz, g);
  }
  g.traverse(o => { if (o.isMesh) o.userData.auto = true; });
  return g;
}
S.auto = auto;

/* ================================================================ postacie */
const ODZ = {};
function texOdz(c, rep) { const t = new T.CanvasTexture(c); t.anisotropy = 4; if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; } return t; }
function welna(g, w, h, sila) {               // faktura wełny / sukna
  for (let i = 0; i < w * h / 6; i++) { const v = Math.random() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${Math.random() * (sila || 0.07)})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1); }
}
/* Płaszcz na walcu: u=0 i u=1 to przód (szew w środku zapięcia), u=0.25/0.75 – boki. */
function texPlaszcz() {
  if (ODZ.plaszcz) return ODZ.plaszcz;
  const c = plotno(256, 256, (g, w, h) => {
    g.fillStyle = '#e2e2e2'; g.fillRect(0, 0, w, h);
    welna(g, w, h, 0.09);
    S.nalozFoto(g, 'tkanina', w, h, 32, 'multiply', 0.12);
    // fałdy
    for (let k = 0; k < 9; k++) { const x = Math.random() * w; const gr = g.createLinearGradient(x - 8, 0, x + 8, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - 8, h * 0.45, 16, h * 0.55); }
    // rękawy – ciemniejsze pasy po bokach, mankiety
    for (const u of [0.25, 0.75]) {
      const gr = g.createLinearGradient(u * w - 18, 0, u * w + 18, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.2, 'rgba(0,0,0,0.12)'); gr.addColorStop(0.8, 'rgba(0,0,0,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(u * w - 18, h * 0.04, 36, h * 0.5);
    }
    // zapięcie, guziki
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, 0, 2, h); g.fillRect(w - 2, 0, 2, h);
    for (let k = 0; k < 4; k++) { g.fillStyle = '#1a1a1a'; g.beginPath(); g.arc(7, h * (0.12 + k * 0.13), 3.2, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(6, h * (0.12 + k * 0.13) - 2, 2, 1); }
    // kołnierz (w kształcie V z przodu), szalik
    g.fillStyle = 'rgba(0,0,0,0.32)'; g.fillRect(0, 0, w, h * 0.05);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(26, 0); g.lineTo(0, h * 0.14); g.fill();
    g.beginPath(); g.moveTo(w, 0); g.lineTo(w - 26, 0); g.lineTo(w, h * 0.14); g.fill();
    g.fillStyle = 'rgba(240,236,226,0.85)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(10, 0); g.lineTo(0, h * 0.09); g.fill(); g.beginPath(); g.moveTo(w, 0); g.lineTo(w - 10, 0); g.lineTo(w, h * 0.09); g.fill();
    // pasek, kieszenie
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, h * 0.5, w, 6);
    for (const u of [0.13, 0.87]) { g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2; g.strokeRect(u * w - 14, h * 0.62, 28, 22); g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(u * w - 14, h * 0.62, 28, 5); }
    // dół płaszcza i błoto
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, h - 5, w, 5);
    const gr = g.createLinearGradient(0, h * 0.8, 0, h); gr.addColorStop(0, 'rgba(90,75,55,0)'); gr.addColorStop(1, 'rgba(90,75,55,0.3)'); g.fillStyle = gr; g.fillRect(0, h * 0.8, w, h * 0.2);
  });
  return (ODZ.plaszcz = texOdz(c));
}
/* Głowa: u=0.25 – twarz (przód +z), góra płótna – czubek głowy. */
function texTwarz(wariant) {
  const k = 'twarz' + wariant; if (ODZ[k]) return ODZ[k];
  const c = plotno(256, 128, (g, w, h) => {
    g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(150,80,60,${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    const fx = w * 0.25;
    // policzki
    for (const dx of [-0.07, 0.07]) { const gr = g.createRadialGradient(fx + dx * w, h * 0.6, 1, fx + dx * w, h * 0.6, 12); gr.addColorStop(0, 'rgba(210,90,80,0.22)'); gr.addColorStop(1, 'rgba(210,90,80,0)'); g.fillStyle = gr; g.fillRect(fx + dx * w - 12, h * 0.6 - 12, 24, 24); }
    // włosy
    const wl = wariant === 1 ? '#6a6460' : wariant === 2 ? '#5a4030' : '#3a2e26';
    g.fillStyle = wl; g.fillRect(0, 0, w, h * 0.3);
    g.beginPath(); g.moveTo(0, h * 0.3);
    for (let x = 0; x <= w; x += 4) { const d = Math.abs(((x / w - 0.25 + 1.5) % 1) - 0.5) * 2; g.lineTo(x, h * (0.28 + d * d * (wariant === 2 ? 0.5 : 0.32)) + Math.random() * 3); }
    g.lineTo(w, 0); g.lineTo(0, 0); g.fill();
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.25})`; g.fillRect(Math.random() * w, Math.random() * h * 0.35, 1, 3); }
    // uszy
    for (const u of [0.0, 0.5, 1.0]) { g.fillStyle = 'rgba(180,110,90,0.35)'; g.beginPath(); g.ellipse(u * w, h * 0.5, 5, 9, 0, 0, 7); g.fill(); }
    // brwi, oczy
    for (const dx of [-0.045, 0.045]) {
      const ex = fx + dx * w;
      g.strokeStyle = wl; g.lineWidth = 2.5; g.beginPath(); g.moveTo(ex - 7, h * 0.4); g.quadraticCurveTo(ex, h * 0.37, ex + 7, h * 0.41); g.stroke();
      g.fillStyle = '#f8f6f0'; g.beginPath(); g.ellipse(ex, h * 0.48, 5, 3, 0, 0, 7); g.fill();
      g.fillStyle = pick(['#4a3a2a', '#3a5a7a', '#5a6a4a']); g.beginPath(); g.arc(ex, h * 0.48, 2.4, 0, 7); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.arc(ex, h * 0.48, 1.2, 0, 7); g.fill();
      g.strokeStyle = 'rgba(90,50,40,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(ex - 6, h * 0.455); g.quadraticCurveTo(ex, h * 0.43, ex + 6, h * 0.455); g.stroke();
    }
    // nos
    g.fillStyle = 'rgba(150,80,60,0.25)'; g.beginPath(); g.moveTo(fx, h * 0.47); g.lineTo(fx - 4, h * 0.6); g.lineTo(fx + 4, h * 0.6); g.fill();
    g.fillStyle = 'rgba(90,40,30,0.4)'; g.fillRect(fx - 4, h * 0.6, 3, 2); g.fillRect(fx + 1, h * 0.6, 3, 2);
    // wąsy (lata 70./80. – obowiązkowe) albo usta
    if (wariant === 0) { g.fillStyle = wl; g.beginPath(); g.moveTo(fx - 10, h * 0.68); g.quadraticCurveTo(fx, h * 0.6, fx + 10, h * 0.68); g.lineTo(fx + 8, h * 0.7); g.quadraticCurveTo(fx, h * 0.65, fx - 8, h * 0.7); g.fill(); }
    g.strokeStyle = wariant === 2 ? 'rgba(170,40,50,0.85)' : 'rgba(120,50,45,0.7)'; g.lineWidth = wariant === 2 ? 2.5 : 1.6;
    g.beginPath(); g.moveTo(fx - 6, h * 0.72); g.quadraticCurveTo(fx, h * 0.74, fx + 6, h * 0.72); g.stroke();
    // podbródek, cień pod spodem
    const gr = g.createLinearGradient(0, h * 0.8, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(60,30,20,0.35)'); g.fillStyle = gr; g.fillRect(0, h * 0.8, w, h * 0.2);
  });
  return (ODZ[k] = texOdz(c));
}
function texSpodnie() {
  if (ODZ.spodnie) return ODZ.spodnie;
  const c = plotno(64, 96, (g, w, h) => {
    g.fillStyle = '#e0e0e0'; g.fillRect(0, 0, w, h); welna(g, w, h, 0.1);
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(w / 2 - 2, h * 0.1, 4, h * 0.9);         // przerwa między nogawkami
    g.fillStyle = 'rgba(0,0,0,0.15)'; for (const x of [w * 0.25, w * 0.75]) g.fillRect(x - 0.5, 0, 1, h * 0.75);   // kanty
    g.fillStyle = '#2a2622'; g.fillRect(0, h * 0.78, w / 2 - 2, h * 0.22); g.fillRect(w / 2 + 2, h * 0.78, w / 2 - 2, h * 0.22);   // buty
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(3, h * 0.8, w / 2 - 8, 2); g.fillRect(w / 2 + 5, h * 0.8, w / 2 - 8, 2);
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(0, h - 3, w, 3);
  });
  return (ODZ.spodnie = texOdz(c));
}
function texCzapka() {
  if (ODZ.czapka) return ODZ.czapka;
  const c = plotno(128, 32, (g, w, h) => {
    g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 4) for (let y = 0; y < h; y += 4) { g.fillStyle = `rgba(0,0,0,${0.08 + Math.random() * 0.1})`; g.beginPath(); g.ellipse(x + 2, y + 2, 1.5, 2, 0.5, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, h - 8, w, 8);    // wywinięty brzeg
    g.fillStyle = 'rgba(255,255,255,0.25)'; for (let x = 0; x < w; x += 3) g.fillRect(x, h - 8, 1, 8);
  });
  return (ODZ.czapka = texOdz(c));
}
function texRekaw() {
  if (ODZ.rekaw) return ODZ.rekaw;
  const c = plotno(32, 64, (g, w, h) => { g.fillStyle = '#e0e0e0'; g.fillRect(0, 0, w, h); welna(g, w, h, 0.1); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, h * 0.84, w, 3); g.fillStyle = '#2a2622'; g.fillRect(0, h * 0.87, w, h * 0.13); });   // rękawiczki
  return (ODZ.rekaw = texOdz(c));
}

// materiały dla postaci we wnętrzach (kolor × faktura), z pamięcią
const PM = {};
S.matUbranie = (k) => PM['u' + k] || (PM['u' + k] = lam(k, { map: texPlaszcz() }));
S.matRekaw = (k) => PM['r' + k] || (PM['r' + k] = lam(k, { map: texRekaw() }));
S.matGlowa = (k, w) => PM['g' + k + (w || 0)] || (PM['g' + k + (w || 0)] = lam(k, { map: texTwarz(w || 0) }));
S.matSpodnie = (k) => PM['s' + k] || (PM['s' + k] = lam(k, { map: texSpodnie() }));
S.matCzapka = (k) => PM['c' + k] || (PM['c' + k] = lam(k, { map: texCzapka() }));

// przechodnie (instancje): dokładamy faktury do istniejących materiałów
const initLudzie = S.init_ludzie;
S.init_ludzie = function () {
  initLudzie();
  const L = S.LUD;
  L.cialo.material.map = texPlaszcz();
  L.glowa.material.map = texTwarz(0); L.glowa.material.color.set('#ffffff');
  L.nogi.material.map = texSpodnie(); L.nogi.material.color.set('#ffffff');
  L.czapka.material.map = texCzapka();
  L.rekaL.material.map = texRekaw();
  for (const k of ['cialo', 'glowa', 'nogi', 'czapka', 'rekaL']) L[k].material.needsUpdate = true;
};
})();
