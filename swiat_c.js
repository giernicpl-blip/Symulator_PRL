/* Symulator PRL 3D – część C: wnętrza (mieszkanie M-3, zakład pracy), miejsca w podróży. */
(function () {
'use strict';
const T = THREE, S = window.Swiat, M = S.M;
const { box, cyl, szyld, lam, plaszczyzna, plotno, tex, szum } = S;
const rnd = S._rnd, pick = S._pick;
const WN = S.WNETRZA = {};
const PUNKTY = S.PUNKTY;

/* ================================================================ tekstury wnętrz */
function wzor(w, h, rysuj) { return tex(plotno(w, h, rysuj), [1, 1]); }
const TX = {};
function init_tekstury() {
  TX.tapeta = wzor(128, 128, (g, w, h) => {            // tapeta w brązowe romby
    g.fillStyle = '#d6c79c'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,85,40,.55)'; g.lineWidth = 3;
    for (let k = 0; k < 2; k++) { g.beginPath(); g.moveTo(32 + k * 64, 8); g.lineTo(56 + k * 64, 32); g.lineTo(32 + k * 64, 56); g.lineTo(8 + k * 64, 32); g.closePath(); g.stroke(); }
    for (let k = 0; k < 2; k++) { g.beginPath(); g.moveTo(k * 64, 72); g.lineTo(24 + k * 64, 96); g.lineTo(k * 64, 120); g.lineTo(-24 + k * 64, 96); g.closePath(); g.stroke(); }
    g.fillStyle = 'rgba(150,60,40,.5)'; for (const [x, y] of [[32, 32], [96, 32], [0, 96], [64, 96], [128, 96]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
    szum(g, w, h, 300, 0.08);
  });
  TX.tapeta2 = wzor(128, 128, (g, w, h) => {           // sypialnia: pasy i kwiatki
    g.fillStyle = '#b9c7a6'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.25)'; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 10, h);
    g.fillStyle = 'rgba(160,70,70,.55)'; for (const [x, y] of [[21, 20], [85, 84]]) for (let a = 0; a < 5; a++) { g.beginPath(); g.arc(x + Math.cos(a * 1.25) * 6, y + Math.sin(a * 1.25) * 6, 4, 0, 7); g.fill(); }
    szum(g, w, h, 200, 0.08);
  });
  TX.parkiet = wzor(128, 128, (g, w, h) => {           // klepka w jodełkę
    g.fillStyle = '#8a5a2e'; g.fillRect(0, 0, w, h);
    for (let y = -32; y < h + 32; y += 16) for (let x = 0; x < w; x += 32) {
      g.save(); g.translate(x + 16, y + (x / 32 % 2) * 8); g.rotate(((x / 32) % 2 ? 1 : -1) * Math.PI / 4);
      g.fillStyle = `hsl(28,${40 + Math.random() * 15}%,${28 + Math.random() * 10}%)`; g.fillRect(-14, -4, 28, 8);
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.strokeRect(-14, -4, 28, 8); g.restore();
    }
  });
  TX.linoleum = wzor(128, 128, (g, w, h) => {          // PCV w kratkę
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#8b3a2c' : '#c9b48e'; g.fillRect(x * 32, y * 32, 32, 32); }
    szum(g, w, h, 600, 0.12);
  });
  TX.lastryko = wzor(128, 128, (g, w, h) => {          // lastryko w łazience i na hali
    g.fillStyle = '#9d9890'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) { g.fillStyle = pick(['#6a655e', '#c8c2b8', '#4e4a45', '#b7a68e', '#ddd8cf']); g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 4, 2 + Math.random() * 3); }
  });
  TX.kafle = wzor(128, 128, (g, w, h) => {             // kafelki białe z niebieskim pasem
    g.fillStyle = '#e8ecef'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#9aa6ad'; g.lineWidth = 2; for (let k = 0; k <= 128; k += 32) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, h); g.moveTo(0, k); g.lineTo(w, k); g.stroke(); }
    g.fillStyle = 'rgba(60,110,170,.75)'; for (let x = 0; x < 128; x += 64) g.fillRect(x + 2, 66, 28, 28);
  });
  TX.kafleN = wzor(128, 128, (g, w, h) => {
    g.fillStyle = '#7fa8c6'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e8eef2'; g.lineWidth = 3; for (let k = 0; k <= 128; k += 32) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, h); g.moveTo(0, k); g.lineTo(w, k); g.stroke(); }
  });
  TX.dywan = wzor(256, 160, (g, w, h) => {             // dywan „z Kowar” na ścianę
    g.fillStyle = '#7a1d1d'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d8b46a'; g.lineWidth = 8; g.strokeRect(12, 12, w - 24, h - 24);
    g.strokeStyle = '#1f2f5a'; g.lineWidth = 5; g.strokeRect(26, 26, w - 52, h - 52);
    g.fillStyle = '#1f2f5a'; g.beginPath(); g.moveTo(w / 2, 34); g.lineTo(w - 60, h / 2); g.lineTo(w / 2, h - 34); g.lineTo(60, h / 2); g.closePath(); g.fill();
    g.fillStyle = '#d8b46a'; g.beginPath(); g.moveTo(w / 2, 56); g.lineTo(w - 100, h / 2); g.lineTo(w / 2, h - 56); g.lineTo(100, h / 2); g.closePath(); g.fill();
    g.fillStyle = '#7a1d1d'; g.beginPath(); g.arc(w / 2, h / 2, 16, 0, 7); g.fill();
    for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#d8b46a' : '#2e5a3a'; g.fillRect(30 + k * 26, 18, 12, 6); g.fillRect(30 + k * 26, h - 24, 12, 6); }
  });
  TX.jelen = wzor(160, 112, (g, w, h) => {             // obraz „Jeleń na rykowisku”
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#e9a65a'); gr.addColorStop(0.6, '#7a5a3a'); gr.addColorStop(1, '#2e3a22');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2a1e14'; g.fillRect(70, 52, 36, 18); g.fillRect(72, 68, 4, 18); g.fillRect(98, 68, 4, 18); g.fillRect(100, 38, 8, 18); g.fillRect(98, 32, 14, 8);
    g.strokeStyle = '#2a1e14'; g.lineWidth = 2; g.beginPath(); g.moveTo(102, 32); g.lineTo(94, 16); g.lineTo(90, 20); g.moveTo(108, 32); g.lineTo(116, 14); g.lineTo(122, 18); g.stroke();
    g.strokeStyle = '#a07a2a'; g.lineWidth = 8; g.strokeRect(0, 0, w, h);
  });
  TX.cerata = wzor(64, 64, (g, w, h) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#b8322c' : '#f0ead8'; g.fillRect(x * 16, y * 16, 16, 16); } });
  TX.ksiazki = wzor(128, 64, (g, w, h) => {
    g.fillStyle = '#3a2a1a'; g.fillRect(0, 0, w, h);
    let x = 2; while (x < w - 4) { const b = 5 + Math.random() * 8; g.fillStyle = pick(['#7a2a2a', '#2a4a6a', '#3a5a2a', '#8a6a2a', '#5a3a5a', '#c8b890', '#1a1a1a']); g.fillRect(x, 6 + Math.random() * 10, b, h - 8); x += b + 1; }
  });
  TX.tablica = wzor(256, 160, (g, w, h) => {           // tablica korkowa z kartkami
    g.fillStyle = '#a87c4f'; g.fillRect(0, 0, w, h); szum(g, w, h, 900, 0.25);
    for (let i = 0; i < 9; i++) { g.save(); g.translate(20 + (i % 3) * 80 + Math.random() * 10, 16 + Math.floor(i / 3) * 48 + Math.random() * 6); g.rotate(rnd(-0.08, 0.08));
      g.fillStyle = pick(['#f4f0e4', '#f8e8a8', '#e8f0f8', '#f4f0e4']); g.fillRect(0, 0, 60, 38);
      g.fillStyle = 'rgba(40,40,40,.6)'; for (let l = 0; l < 5; l++) g.fillRect(5, 6 + l * 6, 30 + Math.random() * 20, 2);
      g.fillStyle = '#c8202a'; g.beginPath(); g.arc(30, 3, 3, 0, 7); g.fill(); g.restore(); }
  });
  TX.przodownicy = wzor(256, 128, (g, w, h) => {
    g.fillStyle = '#a31f1f'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.font = `700 18px ${S.FONT}`; g.textAlign = 'center'; g.fillText('NASI PRZODOWNICY PRACY', w / 2, 22);
    for (let i = 0; i < 6; i++) { const x = 16 + i * 40; g.fillStyle = '#e8e0cc'; g.fillRect(x, 34, 32, 42); g.fillStyle = '#6a6258'; g.beginPath(); g.arc(x + 16, 50, 8, 0, 7); g.fill(); g.fillRect(x + 6, 60, 20, 16);
      g.fillStyle = '#fff'; g.fillRect(x, 82, 32, 3); g.fillRect(x + 4, 90, 24, 2); }
    g.font = `700 14px ${S.FONT}`; g.fillStyle = '#ffd860'; g.fillText('PLAN WYKONANY W 104%', w / 2, 118);
  });
  TX.krata = wzor(64, 64, (g, w, h) => { g.fillStyle = '#5a5e62'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3a3d40'; g.lineWidth = 4; for (let k = 0; k < 64; k += 16) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 64, 64); g.stroke(); } });
}

/* ================================================================ pomocnicze */
const MAT = S.MAT = {};
function uvBox(geo, w, h, d, tile) {           // skaluje UV ścian prostopadłościanu do metrów
  const uv = geo.attributes.uv, wym = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v; uv.setXY(i, uv.getX(i) * wym[f][0] / tile, uv.getY(i) * wym[f][1] / tile);
  }
  uv.needsUpdate = true;
}
function podloga(rodzic, x0, z0, x1, z1, mat, tile, y) {
  const g = new T.PlaneGeometry(x1 - x0, z1 - z0);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0) / tile, uv.getY(i) * (z1 - z0) / tile);
  const m = new T.Mesh(g, mat); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y || 0, (z0 + z1) / 2); rodzic.add(m);
  return m;
}
function sufit(rodzic, x0, z0, x1, z1, y, mat) {
  const m = plaszczyzna(x1 - x0, z1 - z0, mat || MAT.sufit); m.rotation.x = Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); rodzic.add(m); return m;
}
/* Ściana wzdłuż osi. A – pomieszczenie po stronie +z (ściana pozioma) lub +x (pionowa), B – po drugiej.
   Pomieszczenie = { dol, gora, lam (wys. lamperii) }. otwory: [{ c, w, y0, y1 }] (y0=0 – drzwi). */
function sciana(W, x0, z0, x1, z1, A, B, otwory, hMax) {
  const poz = z0 === z1, t = 0.12, Hh = hMax || W.H;
  const dl = poz ? x1 - x0 : z1 - z0, start = poz ? x0 : z0;
  const lamA = (A && A.lam) || 1.5;
  const otw = (otwory || []).map(o => ({ a: o.c - o.w / 2, b: o.c + o.w / 2, y0: o.y0 || 0, y1: o.y1 || 2.05 })).sort((p, q) => p.a - q.a);
  const kawalki = [];   // [a, b, y0, y1] w metrach wzdłuż ściany
  let s = start;
  for (const o of otw) { if (o.a > s) kawalki.push([s, o.a, 0, Hh]); if (o.y0 > 0) kawalki.push([o.a, o.b, 0, o.y0]); if (o.y1 < Hh) kawalki.push([o.a, o.b, o.y1, Hh]); s = o.b; }
  if (start + dl > s) kawalki.push([s, start + dl, 0, Hh]);
  for (const [a, b, ya, yb] of kawalki) {
    const ciecia = [ya]; if (ya < lamA && yb > lamA) ciecia.push(lamA); ciecia.push(yb);
    for (let k = 0; k < ciecia.length - 1; k++) {
      const y0 = ciecia[k], y1 = ciecia[k + 1], dolny = y1 <= lamA + 1e-6;
      const mA = A ? (dolny ? A.dol : A.gora) : MAT.zewn, mB = B ? (dolny ? B.dol : B.gora) : MAT.zewn;
      const len = b - a, hh = y1 - y0;
      const w = poz ? len : t, d = poz ? t : len;
      const geo = new T.BoxGeometry(w, hh, d); uvBox(geo, w, hh, d, 0.9);
      const mats = poz ? [MAT.kraw, MAT.kraw, MAT.kraw, MAT.kraw, mA, mB] : [mA, mB, MAT.kraw, MAT.kraw, MAT.kraw, MAT.kraw];
      const m = new T.Mesh(geo, mats);
      const c = (a + b) / 2;
      m.position.set(poz ? c : x0, (y0 + y1) / 2, poz ? z0 : c);
      W.g.add(m);
    }
    if (ya === 0) {
      const r = 0.25;
      if (poz) W.kol.push([W.ox + a - r, W.oz + z0 - t / 2 - r, W.ox + b + r, W.oz + z0 + t / 2 + r]);
      else W.kol.push([W.ox + x0 - t / 2 - r, W.oz + a - r, W.ox + x0 + t / 2 + r, W.oz + b + r]);
    }
  }
  // ościeżnice drzwi i parapety okien
  for (const o of otw) {
    const c = (o.a + o.b) / 2, w = o.b - o.a;
    if (o.y0 === 0) {
      for (const e of [o.a, o.b]) { const m = box(poz ? 0.06 : t + 0.04, o.y1, poz ? t + 0.04 : 0.06, MAT.oscieznica, poz ? e : x0, o.y1 / 2, poz ? z0 : e); W.g.add(m); }
      W.g.add(box(poz ? w + 0.12 : t + 0.04, 0.06, poz ? t + 0.04 : w + 0.12, MAT.oscieznica, poz ? c : x0, o.y1, poz ? z0 : c));
    } else {
      W.g.add(box(poz ? w + 0.1 : 0.3, 0.05, poz ? 0.3 : w + 0.1, M.bialy, poz ? c : x0, o.y0, poz ? z0 : c));
      okno(W, poz, poz ? c : x0, poz ? z0 : c, w, o.y0, o.y1);
    }
  }
}
function okno(W, poz, x, z, w, y0, y1) {          // rama, szyba i widok na blok naprzeciwko
  const h = y1 - y0, g = new T.Group();
  box(poz ? w : 0.05, 0.06, poz ? 0.05 : w, M.bialy, 0, h, 0, g);
  box(poz ? 0.06 : 0.05, h, poz ? 0.05 : 0.06, M.bialy, 0, h / 2, 0, g);
  box(poz ? w : 0.05, 0.05, poz ? 0.05 : w, M.bialy, 0, h * 0.68, 0, g);
  g.position.set(x, y0, z); W.g.add(g);
  const sz = plaszczyzna(w, h, MAT.szyba); sz.position.set(x, y0 + h / 2, z); if (!poz) sz.rotation.y = Math.PI / 2; W.g.add(sz);
  // widok: blok po drugiej stronie podwórka (kierunek „na zewnątrz” ustala W.srodek)
  const sx = x - W.srodek[0], sz2 = z - W.srodek[1];
  const nx = poz ? 0 : Math.sign(sx), nz = poz ? Math.sign(sz2) : 0;
  const v = plaszczyzna(40, 24, MAT.widok); v.position.set(x + nx * 22, 4, z + nz * 22);
  v.rotation.y = Math.atan2(-nx, -nz); W.g.add(v);
  const ziemia = plaszczyzna(40, 22, MAT.podworko); ziemia.rotation.x = -Math.PI / 2; ziemia.position.set(x + nx * 11, -8, z + nz * 11); W.g.add(ziemia);
}
function kolizja(W, x0, z0, x1, z1) { W.kol.push([W.ox + x0 - 0.22, W.oz + z0 - 0.22, W.ox + x1 + 0.22, W.oz + z1 + 0.22]); }
const _mat = {};               // fornir i obicia ze zdjęć – raz na kolor
function DR(k) { return _mat['d' + k] || (_mat['d' + k] = S.FOTO.drewno ? lam(new T.Color(k).multiplyScalar(1.35), { map: S.foto('drewno', [1, 1]) }) : lam(k)); }
function TK(k) { return _mat['t' + k] || (_mat['t' + k] = S.FOTO.tkanina ? lam(new T.Color(k).multiplyScalar(1.3), { map: S.foto('tkanina', [5, 5]) }) : lam(k)); }
function mebel(W, w, h, d, mat, x, y, z, kol) { const m = box(w, h, d, mat, x, y, z, W.dyn || W.g); if (kol) kolizja(W, x - w / 2, z - d / 2, x + w / 2, z + d / 2); return m; }

/* Postać we wnętrzu (osobna siatka – siedząca lub stojąca). */
function postac(rodzic, o) {
  const g = new T.Group(), sk = o.skala || 1;
  const ku = o.ubranie || pick(S.PLASZCZE), wariant = o.chustka || o.wlosy ? 2 : (o.okulary ? 1 : (Math.random() < 0.5 ? 0 : 1));
  const pl = S.matUbranie ? S.matUbranie(ku) : lam(ku), rk = S.matRekaw ? S.matRekaw(ku) : pl;
  const sk2 = lam(o.skora || '#d9ad88'), gl2 = S.matGlowa ? S.matGlowa(o.skora || '#d9ad88', wariant) : sk2;
  const sp = S.matSpodnie ? S.matSpodnie(o.spodnie || '#2b2a2a') : lam(o.spodnie || '#2b2a2a');
  const siedzi = !!o.siedzi, y0 = siedzi ? 0.45 : 0.85;
  if (siedzi) { box(0.3, 0.14, 0.45, sp, 0, 0.5, 0.18, g); box(0.3, 0.45, 0.14, sp, 0, 0.23, 0.38, g); }
  else box(0.3, 0.85, 0.18, sp, 0, 0.42, 0, g);
  const c = cyl(0.19, 0.24, 0.62, pl, 0, y0 + 0.31, 0, g);
  box(0.11, 0.5, 0.11, rk, -0.26, y0 + 0.32, o.rece ? 0.15 : 0, g).rotation.x = o.rece ? -0.9 : 0;
  box(0.11, 0.5, 0.11, rk, 0.26, y0 + 0.32, o.rece ? 0.15 : 0, g).rotation.x = o.rece ? -0.9 : 0;
  cyl(0.13, 0.13, 0.08, sk2, 0, y0 + 0.65, 0, g);
  const gl = new T.Mesh(new T.SphereGeometry(0.13, 14, 10), gl2); gl.position.set(0, y0 + 0.82, 0); g.add(gl);
  if (o.wlosy) { const w = new T.Mesh(new T.SphereGeometry(0.14, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), lam(o.wlosy)); w.position.set(0, y0 + 0.84, -0.01); g.add(w); }
  if (o.chustka) { const w = new T.Mesh(new T.SphereGeometry(0.145, 10, 6, 0, Math.PI * 2, 0, Math.PI / 1.8), lam(o.chustka)); w.position.set(0, y0 + 0.83, -0.01); g.add(w); }
  if (o.czapka) cyl(0.15, 0.15, 0.07, S.matCzapka ? S.matCzapka(o.czapka) : lam(o.czapka), 0, y0 + 0.95, 0, g);
  if (o.kask) { const k = new T.Mesh(new T.SphereGeometry(0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), lam(o.kask)); k.position.set(0, y0 + 0.86, 0); g.add(k); box(0.06, 0.05, 0.04, M.swiatlo, 0, y0 + 0.93, 0.15, g); }
  if (o.fartuch) box(0.36, 0.55, 0.02, lam(o.fartuch), 0, y0 + 0.2, 0.22, g);
  if (o.okulary) box(0.2, 0.04, 0.02, M.ciemny, 0, y0 + 0.84, 0.13, g);
  g.position.set(o.x, o.y || 0, o.z); g.rotation.y = o.rot || 0; g.scale.setScalar(sk);
  rodzic.add(g);
  return g;
}
S.postac = postac;
function punktW(W, id, nazwa, x, z, rot, opis, o) {
  const p = Object.assign({ id, nazwa, x: W.ox + x, z: W.oz + z, rot, opis: opis || '', obszar: W.id, d: 1.5, r: 2.4 }, o || {});
  const i = PUNKTY.findIndex(q => q.id === id); if (i >= 0) PUNKTY[i] = p; else PUNKTY.push(p);
  return p;
}
function wnetrze(id, ox, oz, gr, H, wejscie) {
  const W = { id, ox, oz, H, kol: [], g: new T.Group(), dyn: null, wejscie, gr: [ox + gr[0], oz + gr[1], ox + gr[2], oz + gr[3]], srodek: [(gr[0] + gr[2]) / 2, (gr[1] + gr[3]) / 2], swiatla: [] };
  W.g.position.set(ox, 0, oz); S.scena.add(W.g);
  W.dynGrupa = new T.Group(); W.g.add(W.dynGrupa);
  WN[id] = W;
  return W;
}
function czyscDyn(W) {
  while (W.dynGrupa.children.length) W.dynGrupa.remove(W.dynGrupa.children[0]);
  W.kol.length = W.kolStat; W.dyn = W.dynGrupa;
}

/* ================================================================ MIESZKANIE M-3 */
/* Plan (m): przedpokój x0–3 z3.5–8 • kuchnia x0–3 z0–3.5 • duży pokój x3–10 z0–5.2
   • łazienka x3–5.4 z5.2–8 • mały pokój x5.4–10 z5.2–8. Okna na północ i wschód. */
function zbudujMieszkanie() {
  const W = wnetrze('mieszkanie', 1000, 0, [0, 0, 10, 8], 2.6, 'blok');
  const R = {
    pokoj: { dol: MAT.tapeta, gora: MAT.tapeta, lam: 1.5 },
    sypialnia: { dol: MAT.tapeta2, gora: MAT.tapeta2, lam: 1.5 },
    przedpokoj: { dol: MAT.lamperia, gora: MAT.farbaBiala, lam: 1.5 },
    kuchnia: { dol: MAT.kafle, gora: MAT.farbaZolta, lam: 1.5 },
    lazienka: { dol: MAT.kafleN, gora: MAT.farbaBiala, lam: 1.6 },
  };
  const O = (c, w) => ({ c, w, y0: 0.9, y1: 2.15 });
  // ściany zewnętrzne
  sciana(W, 0, 0, 3, 0, R.kuchnia, null, [O(1.5, 1.2)]);
  sciana(W, 3, 0, 10, 0, R.pokoj, null, [O(5.0, 1.5), O(8.3, 1.5)]);
  sciana(W, 0, 0, 0, 3.5, R.kuchnia, null);
  sciana(W, 0, 3.5, 0, 8, R.przedpokoj, null);
  sciana(W, 10, 0, 10, 5.2, null, R.pokoj);
  sciana(W, 10, 5.2, 10, 8, null, R.sypialnia, [O(6.6, 1.2)]);
  sciana(W, 0, 8, 3, 8, null, R.przedpokoj);
  sciana(W, 3, 8, 5.4, 8, null, R.lazienka);
  sciana(W, 5.4, 8, 10, 8, null, R.sypialnia);
  // ściany działowe
  sciana(W, 0, 3.5, 3, 3.5, R.przedpokoj, R.kuchnia, [{ c: 1.5, w: 0.9 }]);
  sciana(W, 3, 0, 3, 3.5, R.pokoj, R.kuchnia);
  sciana(W, 3, 3.5, 3, 5.2, R.pokoj, R.przedpokoj, [{ c: 4.35, w: 1.2 }]);
  sciana(W, 3, 5.2, 3, 8, R.lazienka, R.przedpokoj, [{ c: 6.6, w: 0.8 }]);
  sciana(W, 3, 5.2, 5.4, 5.2, R.lazienka, R.pokoj);
  sciana(W, 5.4, 5.2, 10, 5.2, R.sypialnia, R.pokoj, [{ c: 7.7, w: 0.9 }]);
  sciana(W, 5.4, 5.2, 5.4, 8, R.sypialnia, R.lazienka);
  // podłogi, sufit, listwy
  podloga(W.g, 3, 0, 10, 5.2, MAT.parkiet, 1.2);
  podloga(W.g, 5.4, 5.2, 10, 8, MAT.parkiet, 1.2);
  podloga(W.g, 0, 0, 3, 8, MAT.linoleum, 1.0);
  podloga(W.g, 3, 5.2, 5.4, 8, MAT.lastryko, 1.0);
  sufit(W.g, 0, 0, 10, 8, W.H);
  const g = W.g;
  // --- przedpokój: drzwi obite skajem, wieszak, lustro, szafka na buty
  box(0.95, 2.05, 0.06, lam('#6b2a22'), 1.5, 1.03, 7.92, g);
  for (let k = 0; k < 4; k++) for (let j = 0; j < 7; j++) { const gw = new T.Mesh(new T.SphereGeometry(0.018, 5, 4), M.zolty); gw.position.set(1.15 + k * 0.23, 0.2 + j * 0.28, 7.88); g.add(gw); }
  box(0.06, 0.06, 0.06, M.zolty, 1.85, 1.05, 7.86, g); box(0.1, 0.1, 0.02, M.alu, 1.5, 1.6, 7.88, g); // klamka, wizjer
  box(0.08, 1.8, 1.2, M.drewno, 0.06, 0.9, 5.5, g); box(0.25, 0.04, 1.2, M.drewno, 0.15, 1.75, 5.5, g);
  for (let k = 0; k < 4; k++) { const p = cyl(0.17, 0.24, 0.9, lam(pick(['#4a3a2e', '#3a4a5c', '#6b5b45', '#5b2a2a'])), 0.25, 1.25, 5.05 + k * 0.3); g.add(p); }
  box(0.3, 0.45, 1.0, lam('#8a6a4a'), 0.2, 0.22, 6.9, g); kolizja(W, 0, 6.4, 0.35, 7.4);
  box(0.04, 0.9, 0.55, lam('#b9c6cc', { emissive: '#30383c' }), 2.96, 1.4, 4.2 - 0.0, g);
  W.telefonPoz = [0.2, 0.5, 6.9];
  // --- kuchnia: kuchenka, zlew, szafki, stół z ceratą, taborety, okno z firanką
  box(0.6, 0.85, 0.6, M.bialy, 0.32, 0.43, 0.65, g); for (const [dx, dz] of [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]]) cyl(0.08, 0.08, 0.02, M.ciemny, 0.32 + dx, 0.87, 0.65 + dz, g);
  const czajnik = cyl(0.1, 0.12, 0.2, lam('#2f6fa8'), 0.45, 0.98, 0.52, g);
  box(0.6, 0.85, 1.3, lam('#e8dfa8'), 0.32, 0.43, 1.6, g); box(0.62, 0.04, 1.32, lam('#9a9a8e'), 0.32, 0.87, 1.6, g);
  box(0.45, 0.12, 0.5, M.alu, 0.32, 0.83, 1.9, g); cyl(0.02, 0.02, 0.3, M.alu, 0.12, 1.0, 1.9, g);
  box(0.35, 0.6, 1.9, lam('#e8dfa8'), 0.18, 1.85, 1.3, g);
  for (let k = 0; k < 6; k++) { const s = cyl(0.05, 0.05, 0.12, lam(pick(['#8aa060', '#c86a40', '#d8b040'])), 0.18, 1.62, 0.5 + k * 0.12); s.material.transparent = true; s.material.opacity = 0.8; g.add(s); }
  kolizja(W, 0, 0.3, 0.65, 2.3);
  box(0.8, 0.04, 1.1, MAT.cerata, 2.0, 0.76, 1.55, g); for (const [dx, dz] of [[-0.35, -0.5], [0.35, -0.5], [-0.35, 0.5], [0.35, 0.5]]) box(0.04, 0.74, 0.04, M.drewno, 2.0 + dx, 0.37, 1.55 + dz, g);
  kolizja(W, 1.6, 1.0, 2.4, 2.1);
  for (const [x, z] of [[1.45, 1.3], [2.0, 2.35]]) { cyl(0.17, 0.17, 0.04, lam('#c84030'), x, 0.46, z, g); for (let k = 0; k < 3; k++) cyl(0.02, 0.02, 0.44, M.metal, x + Math.cos(k * 2.1) * 0.13, 0.22, z + Math.sin(k * 2.1) * 0.13, g); }
  const fir = plaszczyzna(1.3, 1.2, MAT.firanka); fir.position.set(1.5, 1.6, 0.1); g.add(fir);
  // kalendarz ścienny
  const kal = szyld('1976', 0.35, { tlo: '#f4f0e4', kolor: '#a31f1f', szer: 0.3 }); kal.position.set(2.94, 1.75, 2.6); kal.rotation.y = -Math.PI / 2; g.add(kal); W.kalendarz = kal;
  // --- duży pokój
  for (const x of [5.0, 8.3]) { const f = plaszczyzna(1.5, 1.3, MAT.firanka); f.position.set(x, 1.55, 0.1); g.add(f);
    for (const s of [-1, 1]) box(0.35, 2.3, 0.04, lam('#6a3a2a'), x + s * 0.95, 1.3, 0.12, g);
    box(1.2, 0.55, 0.08, M.bialy, x, 0.5, 0.15, g); for (let k = 0; k < 9; k++) box(0.04, 0.5, 0.1, M.bialy, x - 0.5 + k * 0.125, 0.5, 0.2, g); }
  const pal = new T.Mesh(new T.ConeGeometry(0.08, 0.14, 8), lam('#a85a2a')); pal.position.set(4.6, 0.98, 0.15); g.add(pal);
  const paprotka = new T.Mesh(new T.SphereGeometry(0.2, 8, 6), lam('#3e6a34')); paprotka.position.set(4.6, 1.15, 0.15); g.add(paprotka);
  // dywan na podłodze, żyrandol
  const dyw = plaszczyzna(3.0, 2.2, lam('#8a2a24', { map: TX.dywan })); dyw.rotation.x = -Math.PI / 2; dyw.position.set(7.1, 0.01, 2.6); g.add(dyw);
  cyl(0.01, 0.01, 0.5, M.ciemny, 6.5, W.H - 0.25, 2.6, g);
  for (let k = 0; k < 3; k++) { const a = k * 2.1; const k1 = new T.Mesh(new T.ConeGeometry(0.12, 0.16, 10, 1, true), MAT.klosz); k1.position.set(6.5 + Math.cos(a) * 0.22, W.H - 0.55, 2.6 + Math.sin(a) * 0.22); g.add(k1); }
  W.swiatla.push([6.5, 2.0, 2.6], [1.5, 2.1, 1.7], [7.7, 2.1, 6.6]);
  // kaloryfery
  box(1.0, 0.55, 0.12, lam('#ece6d4'), 9.86, 0.55, 3.8, g).rotation.y = Math.PI / 2;
  W.kolStat = W.kol.length;
  // punkty
  punktW(W, 'm_wersalka', 'Wersalka w dużym pokoju', 9.1, 2.6, -Math.PI / 2, 'odpoczynek, sen', { d: 1.3 });
  punktW(W, 'm_tv', 'Telewizor', 3.65, 2.6, Math.PI / 2, 'Dziennik Telewizyjny, Teleranek, Kobra', { d: 1.7 });
  punktW(W, 'm_meblosc', 'Meblościanka z radiem', 5.2, 4.7, Math.PI, 'radio, gazety, książki', { d: 1.5 });
  punktW(W, 'm_kuchnia', 'Kuchnia', 2.0, 1.55, 0, 'obiad, rodzina, lodówka', { d: 1.35 });
  punktW(W, 'm_lazienka', 'Łazienka', 5.2, 6.3, -Math.PI / 2, 'apteczka, pranie, kąpiel', { d: 1.25 });
  punktW(W, 'm_drzwi', 'Drzwi wejściowe', 1.5, 7.8, Math.PI, 'wyjście na klatkę i do piwnicy', { d: 1.5 });
  W.anim = (dt, t) => { if (W.ekran) W.ekran.material.color.setHSL(0.58, 0.15, 0.45 + Math.sin(t / 230) * 0.08 + Math.random() * 0.06); if (W.karp) { W.karp.position.x = 4.45 + Math.sin(t / 900) * 0.45; W.karp.rotation.y = Math.cos(t / 900) > 0 ? 0 : Math.PI; } };
  return W;
}
const NA_SCIANIE_E = -Math.PI / 2, NA_SCIANIE_W = Math.PI / 2;
function wyposazMieszkanie(st) {
  const W = WN.mieszkanie; czyscDyn(W);
  const g = W.dynGrupa, ma = new Set(st.trwale || []);
  const rodzice = st.mieszkanie === 'rodzice', m = st.mies, dzm = st.dzien_m;
  // meblościanka lub stary regał (ściana południowa pokoju)
  if (ma.has('meblosc')) {
    const pol = lam('#4a2a18', { emissive: '#120804' });
    mebel(W, 3.8, 2.1, 0.5, pol, 5.15, 1.05, 4.92, true);
    for (const x of [3.95, 6.35]) mebel(W, 0.9, 1.1, 0.02, MAT.szybaGablota, x, 1.5, 4.66);
    const ks = plaszczyzna(1.0, 0.45, lam('#fff', { map: TX.ksiazki })); ks.position.set(5.15, 1.75, 4.655); ks.rotation.y = Math.PI; g.add(ks);
    if (ma.has('krysztaly')) for (let k = 0; k < 5; k++) { const kr = cyl(0.05, 0.08, 0.22, MAT.krysztal, 3.65 + k * 0.15, 1.15, 4.8); g.add(kr); }
  } else {
    mebel(W, 1.8, 1.8, 0.4, M.drewno, 4.2, 0.9, 4.98, true);
    const ks = plaszczyzna(1.6, 0.5, lam('#fff', { map: TX.ksiazki })); ks.position.set(4.2, 1.45, 4.77); ks.rotation.y = Math.PI; g.add(ks);
    mebel(W, 1.2, 0.9, 0.45, DR('#7a5a3a'), 6.3, 0.45, 4.95, true);
    if (ma.has('krysztaly')) g.add(cyl(0.07, 0.1, 0.28, MAT.krysztal, 6.3, 1.04, 4.95));
  }
  // radio / magnetofon na meblościance
  mebel(W, 0.5, 0.22, 0.2, DR('#3a2a1e'), 5.2, ma.has('meblosc') ? 1.25 : 1.0, ma.has('meblosc') ? 4.75 : 4.85);
  if (ma.has('magnetofon')) mebel(W, 0.4, 0.12, 0.25, M.ciemny, 6.0, ma.has('meblosc') ? 1.2 : 1.0, 4.8);
  // telewizor na szafce RTV (zachodnia ściana)
  mebel(W, 0.5, 0.6, 0.9, DR('#5a3a24'), 3.3, 0.3, 2.6, true);
  W.ekran = null;
  if (ma.has('tv_kol') || ma.has('tv_cb')) {
    const kol = ma.has('tv_kol');
    mebel(W, 0.5, 0.5, 0.65, lam(kol ? '#2a2420' : '#6a4a2e'), 3.32, 0.85, 2.6);
    const e = plaszczyzna(0.5, 0.36, new T.MeshBasicMaterial({ color: kol ? '#7aa0c0' : '#a0a8a8' })); e.position.set(3.58, 0.87, 2.55); e.rotation.y = Math.PI / 2; g.add(e);
    W.ekran = st.godzina >= 17 && st.godzina < 23.5 ? e : null; if (!W.ekran) e.material.color.set('#2a302e');
    g.add(cyl(0.01, 0.01, 0.35, M.metal, 3.3, 1.25, 2.5)); g.add(cyl(0.01, 0.01, 0.35, M.metal, 3.3, 1.25, 2.7));
    const naz = szyld(kol ? 'RUBIN' : 'UNITRA', 0.05, { tlo: '#222', kolor: '#ddd', szer: 0.16, ramka: false }); naz.position.set(3.58, 0.65, 2.6); naz.rotation.y = Math.PI / 2; g.add(naz);
  } else {
    const s = szyld('(tu stanie telewizor)', 0.12, { tlo: '#efe6cc', kolor: '#6a5a4a', szer: 0.7, ramka: false }); s.position.set(3.3, 0.85, 2.6); s.rotation.y = Math.PI / 2; g.add(s);
  }
  // wersalka + dywan (albo obraz z jeleniem) na ścianie
  mebel(W, 0.85, 0.42, 2.1, TK('#5a6a3a'), 9.55, 0.21, 2.6, true);
  mebel(W, 0.22, 0.45, 2.1, TK('#4e5c32'), 9.86, 0.62, 2.6);
  if (ma.has('dywan')) { const d = plaszczyzna(2.4, 1.5, lam('#fff', { map: TX.dywan })); d.position.set(9.93, 1.6, 2.6); d.rotation.y = NA_SCIANIE_E; g.add(d); }
  else { const o = plaszczyzna(0.9, 0.63, lam('#fff', { map: TX.jelen })); o.position.set(9.93, 1.7, 2.6); o.rotation.y = NA_SCIANIE_E; g.add(o); }
  // ława z serwetką + fotele
  mebel(W, 0.8, 0.45, 1.1, DR('#6a4428'), 7.0, 0.22, 2.6, true);
  const serw = new T.Mesh(new T.CircleGeometry(0.25, 14), M.bialy); serw.rotation.x = -Math.PI / 2; serw.position.set(7.0, 0.455, 2.6); g.add(serw);
  if (ma.has('krysztaly')) g.add(cyl(0.06, 0.09, 0.22, MAT.krysztal, 7.0, 0.57, 2.6));
  else g.add(cyl(0.05, 0.04, 0.14, lam('#c8c0a0'), 7.0, 0.52, 2.6));
  for (const z of [1.2, 4.0]) mebel(W, 0.75, 0.75, 0.75, DR('#7a5a3a'), 6.0, 0.38, z, true);
  // choinka w święta
  if ((m === 12 && dzm >= 20) || (m === 1 && dzm <= 6) || st.choinka) {
    const ch = new T.Mesh(new T.ConeGeometry(0.55, 1.7, 8), lam('#2d5a32')); ch.position.set(9.5, 1.05, 4.6); g.add(ch); kolizja(W, 9.0, 4.1, 10, 5.1);
    g.add(cyl(0.18, 0.2, 0.25, lam('#a31f1f'), 9.5, 0.12, 4.6));
    for (let k = 0; k < 14; k++) { const b = new T.Mesh(new T.SphereGeometry(0.05, 6, 5), new T.MeshBasicMaterial({ color: pick(['#ff4040', '#ffd040', '#40a0ff', '#ffffff']) })); const a = k * 2.3, y = 0.5 + (k % 7) * 0.2, r = 0.5 * (1 - (y - 0.2) / 1.7); b.position.set(9.5 + Math.sin(a) * r, y, 4.6 + Math.cos(a) * r); g.add(b); }
  }
  // kuchnia: lodówka „Mińsk” albo szafka pod oknem
  if (ma.has('lodowka')) { mebel(W, 0.6, 1.45, 0.6, M.bialy, 0.32, 0.73, 3.1, true); const n = szyld('MIŃSK', 0.06, { tlo: '#ddd', kolor: '#444', szer: 0.22, ramka: false }); n.position.set(0.63, 1.3, 3.1); n.rotation.y = Math.PI / 2; g.add(n); }
  else { mebel(W, 0.9, 0.55, 0.3, lam('#e8dfa8'), 1.5, 0.6, 0.18); }
  // łazienka: wanna (z karpiem przed Wigilią), umywalka, piecyk gazowy, pralka
  mebel(W, 1.7, 0.55, 0.72, M.bialy, 4.45, 0.28, 7.6, true);
  const woda = plaszczyzna(1.55, 0.6, lam('#8ab8d0', { transparent: true, opacity: 0.8 })); woda.rotation.x = -Math.PI / 2; woda.position.set(4.45, 0.5, 7.6); g.add(woda);
  W.karp = null;
  if (st.karp) { const k = new T.Mesh(new T.SphereGeometry(0.1, 8, 6), lam('#7a6a3a')); k.scale.set(2.4, 0.8, 1); k.position.set(4.45, 0.48, 7.6); g.add(k); W.karp = k; }
  mebel(W, 0.5, 0.12, 0.38, M.bialy, 5.15, 0.82, 6.3); g.add(cyl(0.04, 0.04, 0.7, M.bialy, 5.2, 0.38, 6.3));
  const lust = plaszczyzna(0.5, 0.6, lam('#c0ccd2', { emissive: '#283034' })); lust.position.set(5.33, 1.45, 6.3); lust.rotation.y = NA_SCIANIE_E; g.add(lust);
  mebel(W, 0.12, 0.4, 0.35, M.bialy, 5.33, 1.95, 6.3); box(0.02, 0.08, 0.08, M.czerwony, 5.26, 1.98, 6.3, g);
  mebel(W, 0.45, 0.7, 0.3, M.bialy, 3.6, 1.8, 7.82); g.add(cyl(0.015, 0.015, 0.7, M.alu, 3.6, 1.25, 7.82)); // „junkers”
  if (ma.has('pralka_auto')) mebel(W, 0.6, 0.85, 0.6, M.bialy, 4.95, 0.43, 5.6, true);
  else if (ma.has('pralka')) { const f = cyl(0.27, 0.27, 0.75, lam('#d8d4c8'), 4.95, 0.38, 5.6); g.add(f); kolizja(W, 4.65, 5.3, 5.25, 5.9); g.add(cyl(0.29, 0.29, 0.06, lam('#6a8aa0'), 4.95, 0.78, 5.6)); }
  // mały pokój: tapczan, szafa, maszyna do szycia „Łucznik”
  mebel(W, 1.4, 0.45, 2.0, lam('#7a4a3a'), 9.25, 0.22, 7.0, true);
  mebel(W, 1.4, 0.2, 0.3, DR('#6a3a2a'), 9.25, 0.7, 7.95);
  mebel(W, 1.6, 2.0, 0.55, DR('#6e5236'), 6.4, 1.0, 7.7, true);
  mebel(W, 0.9, 0.75, 0.5, DR('#5a3a24'), 7.5, 0.38, 5.6, false); mebel(W, 0.35, 0.25, 0.18, lam('#1a1a1a'), 7.5, 0.88, 5.6);
  const krz = new T.Group(); box(0.04, 0.3, 0.02, lam('#3a2a1a'), 0, 0, 0, krz); box(0.16, 0.04, 0.02, lam('#3a2a1a'), 0, 0.06, 0, krz); krz.position.set(8.4, 2.0, 7.93); g.add(krz);
  // telefon (jeśli jest)
  if (st.telefon) { const [x, y, z] = W.telefonPoz; mebel(W, 0.22, 0.1, 0.18, lam('#2a2a2a'), x, y, z); g.add(box(0.2, 0.05, 0.06, lam('#2a2a2a'), x, y + 0.1, z)); }
  if (st.bimber_ap) { const s = szyld('(aparatura w piwnicy)', 0.1, { tlo: '#efe6cc', kolor: '#5a4a3a', szer: 0.6, ramka: false }); s.position.set(1.5, 2.25, 7.85); s.rotation.y = Math.PI; g.add(s); }
  // domownicy
  const godz = st.godzina;
  if (rodzice) {
    postac(g, { x: 0.85, z: 1.3, rot: -Math.PI / 2, ubranie: '#7a4a5a', fartuch: '#e8e0c8', wlosy: '#6a6058', rece: true });
    if (godz >= 15.5) postac(g, { x: 6.0, z: 1.25, rot: Math.PI / 2, siedzi: true, ubranie: '#4a4a52', spodnie: '#3a3a42', wlosy: '#8a8580', okulary: true, y: 0.2 });
  }
  if (st.malzonek) postac(g, { x: 2.55, z: 2.25, rot: Math.PI - 0.6, siedzi: true, ubranie: st.plec === 'M' ? '#8a3a4a' : '#3a4a5c', wlosy: st.plec === 'M' ? '#5a3a24' : '#3a2a1a' });
  for (let k = 0; k < Math.min(2, st.dzieci || 0); k++) postac(g, { x: 7.4 + k * 0.7, z: 3.9, rot: Math.PI * 0.8 + k, skala: 0.62, ubranie: pick(['#c8402a', '#2a6aa8', '#d8a020']), wlosy: '#6a4a2a' });
  if (W.kalendarz && W.kalendarz.parent) W.kalendarz.parent.remove(W.kalendarz);
  const kal = szyld(String(st.rok), 0.35, { tlo: '#f4f0e4', kolor: '#a31f1f', szer: 0.3 }); kal.position.set(2.94, 1.75, 2.6); kal.rotation.y = -Math.PI / 2; g.add(kal); W.kalendarz = kal;
  W.dyn = null;
}

/* ================================================================ ZAKŁAD PRACY */
/* Plan: pasek biur z0–5 (kadry, kierownik, rada, POP, świetlica po 6 m), hala x0–30 z5–20, wyjście (portiernia) na południu. */
function zbudujZaklad() {
  const W = wnetrze('zaklad', 1100, 0, [0, 0, 30, 20], 8, 'zaklad');
  const R = {
    biuro: { dol: MAT.lamperiaZiel, gora: MAT.farbaBiala, lam: 1.5 },
    pop: { dol: MAT.lamperiaCzerw, gora: MAT.farbaBiala, lam: 1.5 },
    hala: { dol: MAT.lamperiaHala, gora: MAT.halaSciana, lam: 1.8 },
  };
  const hB = 3.0;
  for (const [x0, x1, r] of [[0, 6, R.biuro], [6, 12, R.biuro], [12, 18, R.biuro], [18, 24, R.pop], [24, 30, R.biuro]]) {
    sciana(W, x0, 0, x1, 0, r, null, [{ c: (x0 + x1) / 2, w: 1.6, y0: 1.0, y1: 2.2 }], hB);
    sufit(W.g, x0, 0, x1, 5, hB, MAT.sufit);
    podloga(W.g, x0, 0, x1, 5, x0 === 6 ? MAT.parkiet : MAT.lastryko, 1.0, 0.002);
  }
  for (const x of [6, 12, 18, 24]) sciana(W, x, 0, x, 5, x === 18 ? R.pop : R.biuro, x === 24 ? R.pop : R.biuro, null, hB);
  sciana(W, 0, 0, 0, 5, R.biuro, null, null, hB);
  sciana(W, 30, 0, 30, 5, null, R.biuro, null, hB);
  // ściana biur od strony hali (wysoka) z drzwiami
  sciana(W, 0, 5, 30, 5, R.hala, R.biuro, [3, 9, 15, 21, 27].map(c => ({ c, w: 1.0 })), hB);
  box(30, W.H - hB, 0.3, MAT.halaSciana, 15, hB + (W.H - hB) / 2, 5, W.g);
  // ściany hali
  sciana(W, 0, 5, 0, 20, R.hala, null);
  sciana(W, 30, 5, 30, 20, null, R.hala);
  sciana(W, 0, 20, 30, 20, null, R.hala);
  podloga(W.g, 0, 5, 30, 20, MAT.posadzka, 4.0);
  sufit(W.g, 0, 5, 30, 20, W.H, MAT.halaSciana);
  // świetliki dachowe i dźwigary
  for (let z = 7; z < 20; z += 3.2) { W.g.add(box(29.6, 0.06, 1.0, MAT.swietlik, 15, W.H - 0.04, z)); W.g.add(box(29.6, 0.35, 0.18, MAT.stal, 15, W.H - 0.4, z + 1.6)); }
  // suwnica
  for (const z of [5.6, 19.4]) W.g.add(box(30, 0.3, 0.3, MAT.stal, 15, 6.3, z));
  W.suwnica = new T.Group(); box(0.6, 0.5, 14, lam('#d9a520'), 0, 0, 0, W.suwnica); box(0.9, 0.5, 0.9, lam('#c09018'), 0, -0.45, 2, W.suwnica);
  W.hak = cyl(0.02, 0.02, 3.5, M.ciemny, 0, -2.4, 2, W.suwnica); W.suwnica.add(W.hak);
  W.suwnica.position.set(18, 6.65, 12.5); W.g.add(W.suwnica);
  // portiernia i zegar do odbijania kart
  box(2.2, 2.4, 2.0, lam('#c8bea4'), 12.4, 1.2, 18.8, W.g); box(1.6, 0.8, 0.05, MAT.szyba, 12.4, 1.6, 17.78, W.g); kolizja(W, 11.3, 17.8, 13.5, 20);
  box(0.5, 0.7, 0.25, lam('#6a6a62'), 17.2, 1.4, 19.85, W.g);
  const tarcza = new T.Mesh(new T.CircleGeometry(0.17, 20), M.bialy); tarcza.position.set(17.2, 1.55, 19.72); tarcza.rotation.y = Math.PI; W.g.add(tarcza);
  for (let k = 0; k < 2; k++) for (let j = 0; j < 12; j++) W.g.add(box(0.06, 0.12, 0.02, lam('#e8e0c8'), 18.0 + k * 0.4 + (j % 3) * 0.1, 1.0 + Math.floor(j / 3) * 0.2, 19.88));
  box(1.6, 2.1, 0.08, lam('#5a5e62'), 15, 1.05, 19.92, W.g);
  const wy = szyld('WYJŚCIE', 0.25, { tlo: '#2a7a3a', kolor: '#fff', szer: 0.9 }); wy.position.set(15, 2.4, 19.85); wy.rotation.y = Math.PI; W.g.add(wy);
  // tablica przodowników na zachodniej ścianie hali
  const tp = plaszczyzna(3.2, 1.6, lam('#fff', { map: TX.przodownicy })); tp.position.set(0.1, 2.4, 9); tp.rotation.y = Math.PI / 2; W.g.add(tp);
  // biura – meble stałe
  const biurko = (cx, z, mat) => { mebel(W, 1.5, 0.76, 0.8, mat || DR('#6a4a2e'), cx, 0.38, z, true); };
  biurko(3, 1.4); biurko(9, 1.4, DR('#4a2e1a')); mebel(W, 3.6, 0.76, 1.1, TK('#4a5a3a'), 15, 0.38, 1.6, true); mebel(W, 3.0, 0.76, 1.0, lam('#8a1a1a'), 21, 0.38, 1.5, true);
  mebel(W, 1.0, 0.76, 1.0, DR('#6a4a2e'), 26, 0.38, 3.0, true);
  mebel(W, 0.4, 2.0, 2.4, DR('#7a6a4a'), 0.4, 1.0, 2.5, true);
  const seg = plaszczyzna(2.2, 1.6, lam('#fff', { map: TX.ksiazki })); seg.position.set(0.62, 1.1, 2.5); seg.rotation.y = Math.PI / 2; W.g.add(seg);
  mebel(W, 0.18, 0.12, 0.22, M.ciemny, 9.5, 0.82, 1.2); // telefon kierownika
  const tb = plaszczyzna(2.2, 1.4, lam('#fff', { map: TX.tablica })); tb.position.set(27.3, 1.6, 0.08); W.g.add(tb);
  mebel(W, 0.6, 0.45, 0.35, lam('#3a3a3a'), 29.5, 2.2, 1.0); // telewizor w świetlicy
  const szach = plaszczyzna(0.4, 0.4, lam('#fff', { map: TX.cerata })); szach.rotation.x = -Math.PI / 2; szach.position.set(26, 0.77, 3.0); W.g.add(szach);
  W.g.add(cyl(0.15, 0.15, 0.45, M.alu, 29.5, 0.98, 4.5)); mebel(W, 0.6, 0.76, 0.6, DR('#6a4a2e'), 29.5, 0.38, 4.5, true); // termos z herbatą
  // magazyn: regały i okienko
  for (const z of [13, 15.5]) { mebel(W, 3.2, 2.4, 0.6, MAT.stal, 28.2, 1.2, z, true); for (let k = 0; k < 8; k++) W.g.add(box(0.3, 0.25, 0.35, lam(pick(['#6a5a3a', '#4a5a6a', '#7a3a2a'])), 26.9 + (k % 4) * 0.8, 0.5 + Math.floor(k / 4) * 0.9, z)); }
  mebel(W, 0.2, 1.1, 3.0, DR('#8a7a5a'), 26.5, 0.55, 17.9, true);
  const mg = szyld('MAGAZYN NARZĘDZIOWY', 0.3, { tlo: '#d9a520', kolor: '#222', szer: 2.8 }); mg.position.set(27.9, 2.6, 19.85); mg.rotation.y = Math.PI; W.g.add(mg);
  W.swiatla.push([8, 5.5, 12], [22, 5.5, 12], [9, 2.6, 2.5], [21, 2.6, 2.5]);
  W.kolStat = W.kol.length;
  punktW(W, 'z_kadry', 'Kadry i płace', 3, 1.4, 0, 'urlop, nieobecność, świadectwo pracy', { d: 1.6 });
  punktW(W, 'z_kierownik', 'Pokój kierownika wydziału', 9, 1.4, 0, 'podwyżka, premia, „rozmowa”', { d: 1.6 });
  punktW(W, 'z_rada', 'Rada Zakładowa', 15, 1.6, 0, 'wczasy, przydziały, zapomogi, talony', { d: 1.6 });
  punktW(W, 'z_pop', 'POP PZPR', 21, 1.5, 0, 'podstawowa organizacja partyjna', { d: 1.6 });
  punktW(W, 'z_swietlica', 'Świetlica i tablica ogłoszeń', 27, 1.4, 0, 'związki zawodowe, ogłoszenia, herbata', { d: 1.6, r: 2.0 });
  punktW(W, 'z_magazyn', 'Magazyn narzędziowy', 26.4, 17.9, -Math.PI / 2, 'magazynier, części – i to, co „samo wychodzi”', { d: 1.5 });
  punktW(W, 'z_brama', 'Portiernia – wyjście', 15, 19.6, Math.PI, 'odbij kartę i wyjdź na miasto', { d: 1.8 });
  punktW(W, 'z_stanowisko', 'Twoje stanowisko pracy', 8.5, 12.5, 0, 'nadgodziny, fucha', { d: 1.6 });
  W.anim = (dt, t) => {
    W.suwnica.position.x = 15 + Math.sin(t / 9000) * 10;
    if (W.linia) for (const a of W.linia) { a.position.x += dt * 0.35; if (a.position.x > 27) a.position.x = 3; }
    if (W.iskry) { W.iskry.visible = Math.random() < 0.7; W.iskry.scale.setScalar(0.6 + Math.random() * 0.8); }
  };
  return W;
}
const NAZWY_PUNKTOW = {
  cywil: { z_kadry: ['Kadry i płace', 'urlop, nieobecność, świadectwo pracy'], z_kierownik: ['Pokój kierownika wydziału', 'podwyżka, premia, „rozmowa”'],
    z_rada: ['Rada Zakładowa', 'wczasy, przydziały, zapomogi, talony'], z_pop: ['POP PZPR', 'podstawowa organizacja partyjna'],
    z_swietlica: ['Świetlica i tablica ogłoszeń', 'związki zawodowe, ogłoszenia, herbata'], z_magazyn: ['Magazyn narzędziowy', 'magazynier, części – i to, co „samo wychodzi”'],
    z_brama: ['Portiernia – wyjście', 'odbij kartę i wyjdź na miasto'] },
  wojsko: { z_kadry: ['Kancelaria jednostki', 'urlop, przepustka, wnioski, rozkazy dzienne'], z_kierownik: ['Gabinet dowódcy jednostki', 'raport o awans, rozmowa z dowódcą'],
    z_rada: ['Kwatermistrz', 'kwatera, wczasy w domu wypoczynkowym, talon'], z_pop: ['Zastępca dowódcy ds. politycznych (POP PZPR)', 'organizacja partyjna w jednostce'],
    z_swietlica: ['Świetlica żołnierska', 'gazety, szachy, telewizor, herbata'], z_magazyn: ['Magazyn mundurowo-żywnościowy', 'magazynier – i to, co „spisane na straty”'],
    z_brama: ['Wartownia – wyjście', 'przepustka i wyjście z jednostki'] },
};
function nazwyPunktow(wj) {
  const N = NAZWY_PUNKTOW[wj ? 'wojsko' : 'cywil'];
  for (const id in N) { const p = PUNKTY.find(q => q.id === id); if (p) { p.nazwa = N[id][0]; p.opis = N[id][1]; } }
}
function wyposazJednostke(W, st) {
  const g = W.dynGrupa;
  const zol = (x, z, rot, o) => postac(g, Object.assign({ x, z, rot, ubranie: '#4b5a37', spodnie: '#3d4a2c', czapka: '#3d4a2c' }, o || {}));
  nazwyPunktow(true);
  // napisy nad drzwiami
  for (const [c, t] of [[3, 'KANCELARIA JEDNOSTKI'], [9, 'DOWÓDCA JEDNOSTKI'], [15, 'KWATERMISTRZ'], [21, 'POP PZPR'], [27, 'ŚWIETLICA ŻOŁNIERSKA']]) {
    const s = szyld(t, 0.28, { tlo: '#3d4a2c', kolor: '#fff', szer: Math.min(3.6, t.length * 0.17 + 0.4) }); s.position.set(c, 2.45, 5.17); g.add(s);
  }
  // hala: park sprzętu – ciężarówki Star, żołnierze przy konserwacji
  const kolor = '#4b5a37';
  for (const [x, z, rot] of [[6, 10, 0], [12.5, 10, 0], [19, 10, 0], [6, 16, Math.PI], [12.5, 16, Math.PI]]) {
    const t = new T.Group();
    box(2.3, 1.7, 1.9, lam(kolor), 0, 1.65, 2.5, t); box(2.3, 0.45, 5.4, lam('#3a3a32'), 0, 0.8, -0.3, t); box(2.4, 1.5, 4.6, lam('#5a6a40'), 0, 2.1, -0.9, t);
    for (const [wx, wz] of [[-1.1, 2.3], [1.1, 2.3], [-1.1, -1.5], [1.1, -1.5], [-1.1, -2.6], [1.1, -2.6]]) { const k = cyl(0.5, 0.5, 0.35, M.ciemny, wx, 0.5, wz, t); k.rotation.z = Math.PI / 2; }
    t.position.set(x, 0, z); t.rotation.y = rot + Math.PI / 2; g.add(t);
  }
  zol(9.4, 13, 1, { rece: true }); zol(16, 13, 4, { rece: true }); zol(22, 13.5, 2, { kask: '#3d4a2c' });
  zol(8.5, 12.65, 0, { czapka: null, kask: '#3d4a2c', rece: true });   // Ty/kolega przy stanowisku
  const s = szyld('JEDNOSTKA WOJSKOWA – PARK SPRZĘTU', 0.5, { tlo: '#3d4a2c', kolor: '#fff', szer: 8 }); s.position.set(15, 5.2, 19.85); s.rotation.y = Math.PI; g.add(s);
  let txt = st.haslo, tlo = '#a31f1f', kol = '#fff';
  if (st.stan_wojenny) { txt = 'STAN WOJENNY – ALARM BOJOWY – ZAKAZ OPUSZCZANIA JEDNOSTKI'; tlo = '#4b5a37'; }
  else if (st.rok >= 1989) { txt = 'WOJSKO POLSKIE – WIERNE OJCZYŹNIE'; tlo = '#3d4a2c'; }
  else if (!/WOJ|ARMI|ŻOŁNIER|OBRON|POKOJ|PRZYJA/i.test(txt || '')) txt = 'ŻOŁNIERZU! STRAŻ POKOJU I SOCJALIZMU W TWOICH RĘKACH';
  const h = szyld(txt, 0.7, { tlo, kolor: kol, szer: Math.min(27, txt.length * 0.36 + 2), fs: 48 }); h.position.set(15, 4.2, 5.17); g.add(h);
  // ludzie w biurach
  postac(g, { x: 3, z: 0.6, rot: 0, siedzi: true, ubranie: '#4b5a37', czapka: '#3d4a2c', okulary: true });          // pisarz kancelaryjny
  postac(g, { x: 9, z: 0.6, rot: 0, siedzi: true, ubranie: '#4b5a37', czapka: '#2e3820', wlosy: '#6a6a6a' });       // dowódca (podpułkownik)
  postac(g, { x: 15, z: 0.7, rot: 0, siedzi: true, ubranie: '#4b5a37', czapka: '#3d4a2c' });                       // kwatermistrz
  postac(g, { x: 21, z: 0.6, rot: 0, siedzi: true, ubranie: '#3a3a42', wlosy: '#2a2a2a' });                         // zastępca ds. politycznych
  zol(12.4, 19.2, 0, { siedzi: true });                                                                              // dyżurny przy wartowni
  zol(27.6, 17.9, -Math.PI / 2, { fartuch: '#8a7a5a' });                                                             // magazynier
  zol(2.2, 6.4, Math.PI / 2, { rece: true }); zol(29, 6.4, -Math.PI / 2);                                              // wartownicy
  const fl = new T.Group(); box(0.9, 0.3, 0.02, M.bialy, 0.45, 0.15, 0, fl); box(0.9, 0.3, 0.02, lam('#c8202a'), 0.45, -0.15, 0, fl); fl.position.set(18.3, 2.2, 0.3); g.add(fl);
  const pz = szyld('PZPR', 0.4, { tlo: '#a31f1f', kolor: '#fff', szer: 1.2 }); pz.position.set(21, 2.1, 0.08); g.add(pz);
  const pl = szyld('WARTA – GRAFIK DYŻURÓW', 0.3, { tlo: '#e8e0c8', kolor: '#1a1a1a', szer: 2.2 }); pl.position.set(25.1, 1.5, 0.09); g.add(pl);
  const rz = szyld('KWATERY • WCZASY • TALONY', 0.3, { tlo: '#e8e0c8', kolor: '#2a4a2a', szer: 3.0 }); rz.position.set(15, 2.2, 0.08); g.add(rz);
  const ps = PUNKTY.find(p => p.id === 'z_stanowisko');
  if (ps) { ps.x = W.ox + 8.5; ps.z = W.oz + 12.65; ps.nazwa = 'Twoje stanowisko – park sprzętu'; ps.opis = 'dodatkowa służba, fucha w warsztacie'; ps.rot = 0; ps.d = 1.6; }
  W.dyn = null;
}
function wyposazZaklad(st, miasto) {
  const W = WN.zaklad; czyscDyn(W);
  const g = W.dynGrupa;
  W.linia = null; W.iskry = null;
  if (st.wojsko) { wyposazJednostke(W, st); return; }
  nazwyPunktow(false);
  for (const [c, t] of [[3, 'KADRY I PŁACE'], [9, 'KIEROWNIK WYDZIAŁU'], [15, 'RADA ZAKŁADOWA'], [21, 'POP PZPR'], [27, 'ŚWIETLICA']]) {
    const s = szyld(t, 0.28, { tlo: '#1d3f7a', kolor: '#fff', szer: Math.min(3.4, t.length * 0.17 + 0.4) }); s.position.set(c, 2.45, 5.17); g.add(s);
  }
  const robotnik = (x, z, rot, o) => postac(g, Object.assign({ x, z, rot, ubranie: '#3a4f7a', spodnie: '#2e3f62', czapka: pick(['#2e3f62', '#4a4a4a', null]) }, o || {}));
  const gornik = miasto === 'Katowice', stocznia = miasto === 'Gdańsk', fso = miasto === 'Warszawa';
  let stan = [8.5, 12.5, 'Twoje stanowisko pracy', 'nadgodziny, fucha'];
  if (fso) {               // linia montażowa FSO
    mebel(W, 24, 0.45, 2.4, lam('#2e2e30'), 15, 0.22, 12.5, true);
    for (let x = 3; x <= 27; x += 1.5) { const r = cyl(0.08, 0.08, 2.3, M.alu, x, 0.47, 12.5); r.rotation.x = Math.PI / 2; g.add(r); }
    W.linia = [];
    for (let k = 0; k < 5; k++) { const a = S.auto(k % 2 ? 'polonez' : 'fiat125', pick(['#6f1f24', '#d8d2c2', '#2c3e5a', '#b8a070'])); a.rotation.y = Math.PI / 2; a.position.set(3 + k * 5, 0.45, 12.5); g.add(a); W.linia.push(a); }
    for (let k = 0; k < 6; k++) robotnik(5 + k * 4, k % 2 ? 10.6 : 14.4, k % 2 ? 0 : Math.PI, { rece: true });
    const s = szyld('FSO – LINIA MONTAŻU POLONEZA', 0.5, { tlo: '#a31f1f', kolor: '#fff', szer: 7 }); s.position.set(15, 5.2, 19.85); s.rotation.y = Math.PI; g.add(s);
    stan = [10, 10.2, 'Twoje stanowisko na linii', 'montaż, nadgodziny, fucha'];
  } else if (stocznia) {   // sekcja kadłuba
    mebel(W, 13, 5.0, 6, lam('#7a2a1e'), 16, 2.5, 12.5, true);
    for (let x = 10; x <= 22; x += 1.2) g.add(box(0.1, 5.1, 6.1, lam('#5a1e14'), x, 2.5, 12.5));
    W.iskry = new T.Mesh(new T.SphereGeometry(0.12, 6, 5), new T.MeshBasicMaterial({ color: '#ffd27a' })); W.iskry.position.set(9.4, 1.3, 11.6); g.add(W.iskry);
    robotnik(9.0, 11.6, -Math.PI / 2, { ubranie: '#5a4a3a', czapka: '#2a2a2a', rece: true }); box(0.3, 0.3, 0.05, M.ciemny, 9.15, 1.7, 11.6, g); // przyłbica
    for (const [x, z] of [[14, 8.6], [19, 16.4], [23.4, 11]]) robotnik(x, z, rnd(0, 6), { ubranie: '#5a4a3a' });
    const s = szyld('STOCZNIA GDAŃSKA – WYDZIAŁ K-3', 0.5, { tlo: '#1d3f7a', kolor: '#fff', szer: 7 }); s.position.set(15, 5.2, 19.85); s.rotation.y = Math.PI; g.add(s);
    stan = [8.2, 13.5, 'Twoje stanowisko – spawanie sekcji', 'nadgodziny, fucha'];
  } else if (gornik) {     // cechownia, łaźnia łańcuszkowa, szola
    for (let x = 3; x <= 21; x += 1.5) for (let z = 8; z <= 17; z += 1.8) {
      g.add(cyl(0.006, 0.006, 5.6, M.metal, x, 5.0, z));
      g.add(box(0.45, 0.7, 0.3, lam(pick(['#3a3530', '#4a4238', '#2e2a26', '#5a5048'])), x, 7.4, z));
    }
    for (const z of [9, 15]) mebel(W, 14, 0.45, 0.4, M.drewno, 12, 0.23, z, true);
    mebel(W, 0.3, 3.2, 3.2, lam('#5a5e62', { map: TX.krata }), 29.8, 1.6, 9, true);
    const sz = szyld('SZYB „WUJEK” – ZJAZD', 0.4, { tlo: '#2a2a2a', kolor: '#f0d040', szer: 3.4 }); sz.position.set(29.82, 3.6, 9); sz.rotation.y = NA_SCIANIE_E; g.add(sz);
    for (let k = 0; k < 4; k++) robotnik(25.6 + (k % 2) * 1.2, 11.8 + Math.floor(k / 2) * 1.2, Math.PI / 2 - 0.4, { ubranie: '#2e2a26', spodnie: '#2e2a26', czapka: null, kask: pick(['#e8e4d8', '#e0a030']) });
    const s = szyld('KWK „WUJEK” – CECHOWNIA', 0.5, { tlo: '#2a2a2a', kolor: '#f0d040', szer: 6 }); s.position.set(15, 5.2, 19.85); s.rotation.y = Math.PI; g.add(s);
    const sb = szyld('SZCZĘŚĆ BOŻE', 0.45, { tlo: '#e8e0c8', kolor: '#1a1a1a', szer: 4 }); sb.position.set(0.12, 3.6, 15); sb.rotation.y = Math.PI / 2; g.add(sb);
    stan = [28.2, 9, 'Szola – zjazd na przodek', 'nadgodziny („szychta w sobotę”), fucha'];
  } else {                 // Łucznik: hala obrabiarek
    for (const z of [9.2, 13.4]) for (let x = 4; x <= 22; x += 4.5) {
      mebel(W, 2.2, 1.0, 0.75, M.blacha('#5e7e5e'), x, 0.6, z, true);
      g.add(box(0.5, 0.5, 0.6, lam('#3e5a3e'), x - 1.0, 1.3, z)); { const u = cyl(0.12, 0.12, 0.2, M.alu, x - 0.65, 1.3, z); u.rotation.z = Math.PI / 2; g.add(u); }
      if (Math.random() < 0.6 && !(x === 8.5 && z === 13.4)) robotnik(x, z + 0.75, Math.PI, { rece: true });
    }
    const s = szyld('Z.M. „ŁUCZNIK” – WYDZIAŁ NARZĘDZIOWNI', 0.5, { tlo: '#a31f1f', kolor: '#fff', szer: 8 }); s.position.set(15, 5.2, 19.85); s.rotation.y = Math.PI; g.add(s);
    stan = [8.5, 12.65, 'Twoja tokarka', 'nadgodziny, fucha na zakładowej maszynie'];
  }
  const ps = PUNKTY.find(p => p.id === 'z_stanowisko');
  if (ps) { ps.x = W.ox + stan[0]; ps.z = W.oz + stan[1]; ps.nazwa = stan[2]; ps.opis = stan[3]; ps.rot = gornik ? -Math.PI / 2 : fso ? Math.PI : 0; ps.d = gornik ? 2.8 : 1.6; }
  // hasło na ścianie hali
  let txt = st.haslo, tlo = '#a31f1f', kol = '#fff';
  const sierpien80 = st.rok === 1980 && st.mies === 8 && st.dzien_m >= 14;
  if (sierpien80) { txt = 'STRAJK OKUPACYJNY! 21 × TAK'; tlo = '#ffffff'; kol = '#c8102e'; }
  else if (st.solidarnosc_legalna) { txt = 'NSZZ «SOLIDARNOŚĆ» – KOMISJA ZAKŁADOWA'; tlo = '#ffffff'; kol = '#c8102e'; }
  else if (st.stan_wojenny) { txt = 'ZAKŁAD ZMILITARYZOWANY – KOMISARZ WOJSKOWY'; tlo = '#4b5a37'; }
  const h = szyld(txt, 0.7, { tlo, kolor: kol, szer: Math.min(27, txt.length * 0.36 + 2), fs: 48 }); h.position.set(15, 4.2, 5.17); g.add(h);
  if (sierpien80) for (let k = 0; k < 8; k++) robotnik(6 + k * 2.4, 17 + (k % 2) * 0.8, Math.PI + rnd(-0.5, 0.5), { siedzi: true });
  if (st.stan_wojenny) { postac(g, { x: 16.4, z: 18.6, rot: Math.PI, ubranie: '#4b5a37', spodnie: '#3d4a2c', czapka: '#3d4a2c' }); }
  // ludzie w biurach
  postac(g, { x: 3, z: 0.6, rot: 0, siedzi: true, ubranie: '#8a5a6a', wlosy: '#8a5a2a', okulary: true });           // kadrowa
  postac(g, { x: 9, z: 0.6, rot: 0, siedzi: true, ubranie: '#4a4a4a', wlosy: '#3a3a3a' });                          // kierownik
  postac(g, { x: 15, z: 0.7, rot: 0, siedzi: true, ubranie: '#5a5a62', wlosy: '#6a6a6a' });                         // przewodniczący RZ
  if (!st.stan_wojenny || st.rok >= 1983) postac(g, { x: 21, z: 0.6, rot: 0, siedzi: true, ubranie: '#3a3a42', wlosy: '#2a2a2a' }); // sekretarz POP
  postac(g, { x: 12.4, z: 19.2, rot: 0, siedzi: true, ubranie: '#4a5a6a', czapka: '#2e3c4c' });                     // portier
  postac(g, { x: 27.6, z: 17.9, rot: -Math.PI / 2, ubranie: '#6a5a3a', fartuch: '#8a7a5a' });                       // magazynier
  // POP: flaga i czerwone sukno; świetlica: plakat Solidarności lub obwieszczenie
  const fl = new T.Group(); box(0.9, 0.3, 0.02, M.bialy, 0.45, 0.15, 0, fl); box(0.9, 0.3, 0.02, lam('#c8202a'), 0.45, -0.15, 0, fl); fl.position.set(18.3, 2.2, 0.3); g.add(fl);
  const pz = szyld('PZPR', 0.4, { tlo: '#a31f1f', kolor: '#fff', szer: 1.2 }); pz.position.set(21, 2.1, 0.08); g.add(pz);
  const plakat = st.solidarnosc_legalna ? ['SOLIDARNOŚĆ', '#ffffff', '#c8102e'] : st.stan_wojenny ? ['OBWIESZCZENIE', '#f0ece0', '#1a1a1a'] : ['CZYN SPOŁECZNY – SOBOTA', '#e8c040', '#1a1a1a'];
  const pl = szyld(plakat[0], 0.3, { tlo: plakat[1], kolor: plakat[2], szer: 1.5 }); pl.position.set(25.1, 1.5, 0.09); g.add(pl);
  const rz = szyld('WCZASY FWP • TALONY • ZAPOMOGI', 0.3, { tlo: '#e8e0c8', kolor: '#2a4a2a', szer: 3.4 }); rz.position.set(15, 2.2, 0.08); g.add(rz);
  W.dyn = null;
}

/* ================================================================ światło wnętrz */
const swiatla = [];
function init_swiatla() {
  for (let k = 0; k < 4; k++) { const l = new T.PointLight('#ffd8a0', 0, 9, 1.4); l.position.set(0, -50, 0); S.scena.add(l); swiatla.push(l); }
  MAT.widok.emissiveIntensity = 0;
}
S.onObszar = function (W) {
  for (let k = 0; k < swiatla.length; k++) {
    const s = W && W.swiatla[k];
    if (s) { swiatla[k].position.set(W.ox + s[0], s[1], W.oz + s[2]); swiatla[k].color.set(W.id === 'zaklad' ? '#e8f4ff' : '#ffd49a'); swiatla[k].distance = W.id === 'zaklad' ? 22 : 8; }
    else swiatla[k].position.set(0, -50, 0);
  }
};
S.swiatloWnetrza = function (L, niebo) {
  if (!S.wnetrze) { for (const l of swiatla) l.intensity = 0; return; }
  const zak = S.wnetrze.id === 'zaklad';
  S.hemi.intensity = zak ? 0.45 + 0.2 * L : 0.42 + 0.38 * L;
  S.slonce.intensity = zak ? 0.12 + 0.2 * L : 0.15 + 0.35 * L;
  const zar = zak ? 0.5 : (1 - L) * 1.1 + 0.15;
  for (const l of swiatla) l.intensity = l.position.y > 0 ? zar : 0;
  MAT.szyba.color.copy(niebo).lerp(new T.Color('#ffffff'), 0.15);
  MAT.swietlik.color.copy(niebo).lerp(new T.Color('#ffffff'), 0.35 + 0.3 * L);
  MAT.podworko.color.set(L > 0.4 ? '#7a8a6a' : '#1a1e22');
  MAT.klosz.emissiveIntensity = (1 - L) * 0.9;
};

/* ================================================================ materiały, start */
function init_materialy() {
  const L = (k, o) => lam(k, o);
  const F = (n) => S.foto(n, [1, 1]);           // zdjęcie (ambientCG) albo null
  const FL = (k, n, zapas) => { const t = F(n); return t ? L(k, { map: t }) : (zapas || L(k)); };
  MAT.zewn = FL('#c4beb0', 'tynk'); MAT.kraw = FL('#e4ded0', 'tynk');
  MAT.tapeta = L('#ffffff', { map: TX.tapeta }); MAT.tapeta2 = L('#ffffff', { map: TX.tapeta2 });
  MAT.lamperia = FL('#a8bc94', 'lamperia'); MAT.lamperiaZiel = FL('#8aa684', 'lamperia'); MAT.lamperiaCzerw = FL('#a8523f', 'lamperia'); MAT.lamperiaHala = FL('#557262', 'lamperia');
  MAT.farbaBiala = FL('#f2eee2', 'tynk'); MAT.farbaZolta = FL('#f0e2a6', 'tynk'); MAT.halaSciana = FL('#c4c0b4', 'beton');
  MAT.kafle = FL('#f6f3ea', 'kafle', L('#ffffff', { map: TX.kafle })); MAT.kafleN = FL('#b4d0dc', 'kafle', L('#ffffff', { map: TX.kafleN }));
  MAT.parkiet = FL('#ffffff', 'parkiet', L('#ffffff', { map: TX.parkiet })); MAT.linoleum = L('#ffffff', { map: TX.linoleum });
  MAT.lastryko = FL('#ffffff', 'lastryko', L('#ffffff', { map: TX.lastryko }));
  MAT.posadzka = FL('#d0ccc2', 'posadzka', MAT.lastryko);
  MAT.sufit = FL('#f6f2ea', 'sufit'); MAT.oscieznica = L('#e8e2d0');
  MAT.tkanina = (k) => FL(k, 'tkanina');
  MAT.cerata = L('#ffffff', { map: TX.cerata });
  MAT.firanka = L('#f4f0e6', { transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false });
  MAT.szyba = new T.MeshBasicMaterial({ color: '#a9b9c6', transparent: true, opacity: 0.35, depthWrite: false });
  MAT.szybaGablota = L('#a8c0c8', { transparent: true, opacity: 0.35 });
  MAT.krysztal = L('#d8eef4', { transparent: true, opacity: 0.7, emissive: '#223038' });
  MAT.klosz = L('#e8d8a8', { emissive: '#ffd890', emissiveIntensity: 0, side: T.DoubleSide });
  MAT.swietlik = new T.MeshBasicMaterial({ color: '#dfe8f0' });
  MAT.stal = L('#5a5e62');
  MAT.podworko = new T.MeshBasicMaterial({ color: '#7a8a6a' });
  const f = S.fasada(40, 24, { plyta: true, swiatla: true });
  MAT.widok = new T.MeshLambertMaterial({ map: f.map, emissive: new T.Color('#ffd890'), emissiveMap: f.emi, emissiveIntensity: 0 });
  S.OKNA_MAT.push(MAT.widok);
}
S.init_wnetrza = function () {
  init_tekstury();
  init_materialy();
  zbudujMieszkanie();
  zbudujZaklad();
  init_swiatla();
  // drzwi z zewnątrz prowadzą do środka
  const b = PUNKTY.find(p => p.id === 'blok'); if (b) b.wejscie = 'mieszkanie';
  // przystanek MZK – w podróży jedziesz „do centrum”
  PUNKTY.push({ id: 'atrakcja', nazwa: 'Przystanek MZK – do centrum', x: 20, z: 9.4, rot: 0, d: 2.4, opis: '', ukryty: true });
};
const _ustawMiasto = S.ustawMiasto;
S.ustawMiasto = function (miasto, zaklad, wojsko) {
  _ustawMiasto(miasto, zaklad, wojsko);
  const z = PUNKTY.find(p => p.id === 'zaklad'); if (z) z.wejscie = 'zaklad';
};
const ATRAKCJE = {
  Warszawa: ['Przystanek MZK – do Śródmieścia', 'Pałac Kultury, Stare Miasto, Zamek'],
  'Gdańsk': ['Przystanek – tramwaj do Śródmieścia', 'Długi Targ, port, pomnik stoczniowców'],
  Katowice: ['Przystanek – tramwaj pod Spodek', 'Spodek, sklep górniczy'],
  Radom: ['Przystanek MZK – do centrum', 'ul. Żeromskiego, „Radoskór”'],
};
let kluczM = '', kluczZ = '';
S.stanWnetrz = function (st) {
  const tu = st.w_podrozy || st.miasto;
  const b = PUNKTY.find(p => p.id === 'blok');
  if (b) {
    if (st.w_podrozy) { b.nazwa = 'Hotel robotniczy „Metalowiec”'; b.opis = 'nocleg (albo u kuzyna)'; }
    else { b.nazwa = 'Twój blok – klatka B'; b.opis = 'wejdź do mieszkania'; }
  }
  const a = PUNKTY.find(p => p.id === 'atrakcja');
  if (a) { a.ukryty = !st.w_podrozy; const at = ATRAKCJE[tu] || ATRAKCJE.Radom; a.nazwa = at[0]; a.opis = at[1]; }
  const ma = new Set(st.trwale || []);
  const km = [st.trwale.join(','), st.mieszkanie, st.malzonek, st.dzieci, st.karp, st.choinka, st.telefon, st.bimber_ap, st.rok, st.mies, st.dzien_m >= 20, st.dzien_m <= 6, st.godzina >= 15.5, st.godzina >= 17 && st.godzina < 23.5, st.plec].join('|');
  if (km !== kluczM) { kluczM = km; wyposazMieszkanie(st); }
  const kz = [st.wojsko, st.stopien, st.miasto, st.haslo, st.stan_wojenny, st.solidarnosc_legalna, st.rok, st.mies, st.dzien_m >= 14, st.rok >= 1983].join('|');
  if (kz !== kluczZ) { kluczZ = kz; wyposazZaklad(st, st.miasto); }
  void ma;
};
})();
