/* =====================================================================
   swiat_i.js – samochody osobowe z prawdziwą bryłą: nadwozie z profilu
   bocznego (zaokrąglone krawędzie, nadkola, „tumblehome” kabiny), lakier
   z odbiciem nieba, szyby, chrom, lampy świecące nocą, czarne tablice PRL.
   Maluch, Polonez, Fiat 125p, Syrena 105, Trabant 601.
   ===================================================================== */
(function () {
'use strict';
const S = window.Swiat, T = THREE;

/* ------------------------------------------------------------ profile (m): z – przód +, y – w górę */
const PROF = {
  maluch: {
    d: 3.05, w: 1.38, rk: 0.27, kola: [0.93, -0.98], drzwi: [[0.74, -0.16]], slupekB: -0.16,
    dol: [[1.47, 0.24], [1.51, 0.40], [1.5, 0.56], [1.4, 0.68], [1.15, 0.75], [0.78, 0.8], [-0.98, 0.81], [-1.3, 0.77], [-1.46, 0.68], [-1.52, 0.5], [-1.48, 0.24]],
    szyby: [[0.78, 0.8], [0.36, 1.24], [0.1, 1.3], [-0.35, 1.31], [-0.55, 1.26], [-0.98, 0.81]],
    lampyP: { typ: 'prost', y: 0.585, x: 0.47, w: 0.2, h: 0.12 }, kierP: { y: 0.465, x: 0.56 },
    lampyT: { y: 0.55, x: 0.47, w: 0.15, h: 0.15 }, zderzak: { y: 0.4, h: 0.07, chrom: true },
    tabP: 0.3, tabT: 0.47, kratkaTyl: true, zaokr: 0.26,
  },
  polonez: {
    d: 4.27, w: 1.65, rk: 0.3, kola: [1.3, -1.2], drzwi: [[0.92, -0.02], [-0.06, -0.98]], slupekB: -0.04,
    dol: [[2.1, 0.26], [2.14, 0.42], [2.12, 0.62], [1.9, 0.71], [1.3, 0.79], [0.95, 0.83], [-1.55, 0.88], [-2.03, 0.86], [-2.13, 0.7], [-2.14, 0.44], [-2.08, 0.26]],
    szyby: [[0.95, 0.83], [0.15, 1.32], [-0.4, 1.37], [-0.95, 1.35], [-1.7, 1.08], [-2.02, 0.9]],
    lampyP: { typ: 'prost', y: 0.61, x: 0.57, w: 0.36, h: 0.14 }, kierP: { y: 0.5, x: 0.7 }, atrapa: { typ: 'czarna', y: 0.61, w: 0.74, h: 0.12 },
    lampyT: { y: 0.72, x: 0.52, w: 0.44, h: 0.16 }, zderzak: { y: 0.41, h: 0.13, chrom: false },
    tabP: 0.4, tabT: 0.53,
  },
  fiat125: {
    d: 4.22, w: 1.62, rk: 0.29, kola: [1.25, -1.25], drzwi: [[0.93, -0.02], [-0.06, -0.92]], slupekB: -0.04,
    dol: [[2.07, 0.27], [2.11, 0.44], [2.1, 0.7], [1.95, 0.76], [0.95, 0.8], [-1.2, 0.82], [-1.95, 0.8], [-2.08, 0.74], [-2.11, 0.46], [-2.06, 0.27]],
    szyby: [[0.95, 0.8], [0.45, 1.29], [0.25, 1.35], [-0.85, 1.35], [-1.1, 1.29], [-1.55, 0.83]],
    lampyP: { typ: 'podw', y: 0.6, x: 0.5, r: 0.075 }, kierP: { y: 0.47, x: 0.66 }, atrapa: { typ: 'chrom', y: 0.61, w: 0.72, h: 0.14 },
    lampyT: { y: 0.62, x: 0.63, w: 0.14, h: 0.2 }, zderzak: { y: 0.41, h: 0.08, chrom: true },
    tabP: 0.33, tabT: 0.6,
  },
  syrena: {
    d: 4.03, w: 1.5, rk: 0.29, kola: [1.15, -1.15], drzwi: [[0.84, -0.3]], slupekB: -0.3,
    dol: [[1.95, 0.3], [2.0, 0.48], [1.96, 0.7], [1.7, 0.81], [0.85, 0.87], [-1.25, 0.9], [-1.8, 0.84], [-1.98, 0.66], [-2.0, 0.46], [-1.94, 0.3]],
    szyby: [[0.85, 0.87], [0.4, 1.36], [-0.3, 1.44], [-0.85, 1.38], [-1.28, 1.05], [-1.42, 0.9]],
    lampyP: { typ: 'okr', y: 0.7, x: 0.56, r: 0.09 }, kierP: { y: 0.52, x: 0.6 }, atrapa: { typ: 'owal', y: 0.58, w: 0.5, h: 0.18 },
    lampyT: { y: 0.68, x: 0.58, w: 0.1, h: 0.12 }, zderzak: { y: 0.42, h: 0.08, chrom: true },
    tabP: 0.33, tabT: 0.5,
  },
  trabant: {
    d: 3.55, w: 1.5, rk: 0.27, kola: [1.05, -1.0], drzwi: [[0.88, -0.2]], slupekB: -0.2,
    dol: [[1.75, 0.28], [1.78, 0.46], [1.76, 0.68], [1.55, 0.76], [0.9, 0.8], [-1.2, 0.82], [-1.7, 0.8], [-1.78, 0.62], [-1.78, 0.44], [-1.73, 0.28]],
    szyby: [[0.9, 0.8], [0.4, 1.31], [-0.65, 1.33], [-0.85, 1.27], [-1.2, 0.83]],
    lampyP: { typ: 'okr', y: 0.64, x: 0.56, r: 0.08 }, kierP: { y: 0.5, x: 0.62 }, atrapa: { typ: 'jasna', y: 0.62, w: 0.78, h: 0.1 },
    lampyT: { y: 0.62, x: 0.6, w: 0.1, h: 0.14 }, zderzak: { y: 0.42, h: 0.08, chrom: true },
    tabP: 0.33, tabT: 0.48,
  },
};

/* ------------------------------------------------------------ geometria: pomocnicze */
const _m = new T.Matrix4(), _v = new T.Vector3(), _a = new T.Vector3(), _b = new T.Vector3();
// normalne z progiem kąta – krzywizny gładkie, ostre krawędzie ostre
function gladkie(g, prog) {
  const p = g.attributes.position, n = p.count, fn = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) {
    _a.fromBufferAttribute(p, i + 1).sub(_v.fromBufferAttribute(p, i));
    _b.fromBufferAttribute(p, i + 2).sub(_v.fromBufferAttribute(p, i));
    _a.cross(_b).normalize();
    for (let k = 0; k < 3; k++) { fn[(i + k) * 3] = _a.x; fn[(i + k) * 3 + 1] = _a.y; fn[(i + k) * 3 + 2] = _a.z; }
  }
  const grupy = new Map();
  for (let i = 0; i < n; i++) {
    const k = Math.round(p.getX(i) * 2000) + ',' + Math.round(p.getY(i) * 2000) + ',' + Math.round(p.getZ(i) * 2000);
    let gr = grupy.get(k); if (!gr) grupy.set(k, gr = []); gr.push(i);
  }
  const out = new Float32Array(n * 3);
  for (const gr of grupy.values()) for (const i of gr) {
    let x = 0, y = 0, z = 0;
    for (const j of gr) { const d = fn[i * 3] * fn[j * 3] + fn[i * 3 + 1] * fn[j * 3 + 1] + fn[i * 3 + 2] * fn[j * 3 + 2]; if (d > prog) { x += fn[j * 3]; y += fn[j * 3 + 1]; z += fn[j * 3 + 2]; } }
    const l = Math.hypot(x, y, z) || 1; out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
  }
  g.setAttribute('normal', new T.BufferAttribute(out, 3));
  return g;
}
function nieind(g) { return g.index ? g.toNonIndexed() : g; }
function przesun(g, x, y, z, rx, ry, rz) {
  if (rx || ry || rz) g.applyMatrix4(_m.makeRotationFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0)));
  g.translate(x, y, z); return g;
}
const _kol = new T.Color();
function scalProste(lista) {
  const baz = lista.map(e => Array.isArray(e) ? e[1] : null);
  const cz = lista.map(e => nieind(Array.isArray(e) ? e[0] : e));
  const out = new T.BufferGeometry();
  for (const [a, k] of [['position', 3], ['normal', 3]]) {
    let n = 0; for (const c of cz) n += c.attributes[a].count * k;
    const arr = new Float32Array(n); let o = 0;
    for (const c of cz) { arr.set(c.attributes[a].array.subarray(0, c.attributes[a].count * k), o); o += c.attributes[a].count * k; }
    out.setAttribute(a, new T.BufferAttribute(arr, k));
  }
  // kolor wierzchołków: brud na dole
  const p = out.attributes.position, c = new Float32Array(p.count * 3);
  let i = 0;
  cz.forEach((g, k) => {
    if (baz[k]) _kol.set(baz[k]); else _kol.setRGB(1, 1, 1);
    for (let j = 0; j < g.attributes.position.count; j++, i++) {
      const y = p.getY(i), t = Math.max(0, Math.min(1, (0.55 - y) / 0.3));
      c[i * 3] = _kol.r * (1 - 0.2 * t); c[i * 3 + 1] = _kol.g * (1 - 0.24 * t); c[i * 3 + 2] = _kol.b * (1 - 0.3 * t);
    }
  });
  out.setAttribute('color', new T.BufferAttribute(c, 3));
  out.computeBoundingSphere();
  return out;
}
function wytlocz(ksztalt, szer, bev, seg) {
  const g = new T.ExtrudeGeometry(ksztalt, { depth: Math.max(0.01, szer - 2 * bev), bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.8, bevelSegments: seg || 3, curveSegments: 10, steps: 1 });
  g.translate(0, 0, -(szer - 2 * bev) / 2);
  g.applyMatrix4(_m.makeRotationY(-Math.PI / 2));     // x kształtu -> z świata (przód), głębokość -> szerokość
  return nieind(g);
}
// z przodu / tyłu nadwozia na danej wysokości (z profilu)
function zNaWys(P, y, przod) {
  const d = P.dol; let best = przod ? -9 : 9;
  for (let i = 0; i + 1 < d.length; i++) {
    const [z1, y1] = d[i], [z2, y2] = d[i + 1];
    if ((y - y1) * (y - y2) > 0 || y1 === y2) continue;
    const z = z1 + (z2 - z1) * (y - y1) / (y2 - y1);
    best = przod ? Math.max(best, z) : Math.min(best, z);
  }
  return best;
}

/* ------------------------------------------------------------ bryła modelu (geometrie wspólne, raz na model) */
const GEO = {};
function bryla(typ) {
  if (GEO[typ]) return GEO[typ];
  const P = PROF[typ], h2 = P.d / 2, pas = P.dol[5][1];
  const czesci = { lakier: [], szklo: [], chrom: [], czarne: [], lampaP: [], lampaT: [] };
  // --- dół nadwozia z nadkolami
  const s = new T.Shape(), d = P.dol;
  s.moveTo(d[0][0], d[0][1]);
  for (let i = 1; i < d.length; i++) s.lineTo(d[i][0], d[i][1]);
  const ra = P.rk + 0.05, yb = d[d.length - 1][1];
  for (const zk of [P.kola[1], P.kola[0]]) { s.lineTo(zk - ra, yb); s.lineTo(zk - ra, P.rk); s.absarc(zk, P.rk, ra, Math.PI, 0, true); s.lineTo(zk + ra, yb); }
  s.lineTo(d[0][0], d[0][1]);
  const dol = wytlocz(s, P.w, 0.07, 3);
  // zaokrąglenie narożników w rzucie z góry i lekkie zwężenie progów
  const pd = dol.attributes.position;
  for (let i = 0; i < pd.count; i++) {
    const z = pd.getZ(i), y = pd.getY(i), t = Math.abs(z) / h2;
    let k = 1;
    if (t > 0.7) k *= 1 - (P.zaokr || 0.17) * Math.pow((t - 0.7) / 0.3, 2);
    if (y < 0.42) k *= 1 - 0.05 * Math.min(1, (0.42 - y) / 0.18);
    if (y > pas - 0.12) k *= 1 - 0.02 * Math.min(1, (y - pas + 0.12) / 0.12);
    pd.setX(i, pd.getX(i) * k);
  }
  czesci.lakier.push(gladkie(dol, 0.55));
  // --- kabina (szyby) z „tumblehome”
  const sz = P.szyby, gora = Math.max(...sz.map(p => p[1]));
  const ks = new T.Shape();
  ks.moveTo(sz[0][0], sz[0][1] - 0.05);
  for (const [z, y] of sz) ks.lineTo(z, y);
  ks.lineTo(sz[sz.length - 1][0], sz[sz.length - 1][1] - 0.05);
  const szerK = P.w - 0.16;
  const kab = wytlocz(ks, szerK, 0.04, 2);
  const zwez = (y) => 1 - 0.17 * Math.max(0, Math.min(1, (y - pas) / (gora - pas)));
  const pk = kab.attributes.position;
  for (let i = 0; i < pk.count; i++) pk.setX(i, pk.getX(i) * zwez(pk.getY(i)));
  czesci.szklo.push(gladkie(kab, 0.8));
  // --- dach (lakier) i słupki
  const pol = szerK / 2;
  const dach = new T.Shape();
  const dn = sz.slice(1, sz.length - 1);
  dach.moveTo(dn[0][0] + 0.02, dn[0][1] - 0.07);
  for (const [z, y] of dn) dach.lineTo(z, y + 0.012);
  dach.lineTo(dn[dn.length - 1][0] - 0.02, dn[dn.length - 1][1] - 0.07);
  const dg = wytlocz(dach, szerK * zwez(gora) + 0.03, 0.03, 2);
  czesci.lakier.push(gladkie(dg, 0.6));
  const slupek = (z1, y1, z2, y2, gr) => {
    const dl = Math.hypot(z2 - z1, y2 - y1), kat = Math.atan2(z2 - z1, y2 - y1);
    for (const sx of [-1, 1]) {
      const ym = (y1 + y2) / 2, x = sx * (pol * zwez(ym) + 0.03);
      const b = new T.BoxGeometry(0.045, dl, gr);
      przesun(b, x, ym, (z1 + z2) / 2, kat, 0, -sx * 0.17 * 0.5);
      czesci.lakier.push(b);
    }
  };
  slupek(sz[0][0], sz[0][1], sz[1][0], sz[1][1], 0.075);                               // A
  slupek(sz[sz.length - 2][0], sz[sz.length - 2][1], sz[sz.length - 1][0], sz[sz.length - 1][1], typ === 'polonez' ? 0.16 : 0.1);  // C
  slupek(P.slupekB, pas, P.slupekB + 0.02, gora - 0.02, 0.07);                       // B
  // --- linie drzwi, klamki, lusterka
  for (const [zp, zt] of P.drzwi) for (const sx of [-1, 1]) {
    const x = sx * (P.w / 2 + 0.002);
    for (const z of [zp, zt]) czesci.czarne.push(przesun(new T.BoxGeometry(0.008, pas - yb - 0.08, 0.012), x, (pas + yb) / 2, z));
    czesci.czarne.push(przesun(new T.BoxGeometry(0.008, 0.012, zp - zt), x, yb + 0.07, (zp + zt) / 2));
    czesci.chrom.push(przesun(new T.BoxGeometry(0.03, 0.03, 0.14), sx * (P.w / 2 + 0.01), pas - 0.08, zt + 0.12));
  }
  for (const sx of [-1, 1]) {
    czesci.czarne.push(przesun(new T.BoxGeometry(0.03, 0.03, 0.12), sx * (P.w / 2 + 0.05), pas + 0.03, sz[0][0] - 0.12));
    czesci.czarne.push(przesun(new T.BoxGeometry(0.11, 0.08, 0.05), sx * (P.w / 2 + 0.11), pas + 0.08, sz[0][0] - 0.12));
  }
  // --- światła
  const LP = P.lampyP, zf = (y) => zNaWys(P, y, true) + 0.05, zt = (y) => zNaWys(P, y, false) - 0.05;   // + wypukłość fazy
  const krazek = (r, x, y, z, gr) => przesun(new T.CylinderGeometry(r, r, gr, 18), x, y, z, Math.PI / 2, 0, 0);
  if (LP.typ === 'okr' || LP.typ === 'podw') {
    const xs = LP.typ === 'podw' ? [-LP.x - 0.16, -LP.x, LP.x, LP.x + 0.16] : [-LP.x, LP.x];
    for (const x of xs) { czesci.chrom.push(krazek(LP.r + 0.018, x, LP.y, zf(LP.y) - 0.005, 0.04)); czesci.lampaP.push(krazek(LP.r, x, LP.y, zf(LP.y) + 0.012, 0.03)); }
  } else {
    for (const sx of [-1, 1]) { czesci.czarne.push(przesun(new T.BoxGeometry(LP.w + 0.03, LP.h + 0.03, 0.03), sx * LP.x, LP.y, zf(LP.y) - 0.002)); czesci.lampaP.push(przesun(new T.BoxGeometry(LP.w, LP.h, 0.03), sx * LP.x, LP.y, zf(LP.y) + 0.01)); }
  }
  for (const sx of [-1, 1]) czesci.lampaP.push([przesun(new T.BoxGeometry(0.09, 0.045, 0.03), sx * P.kierP.x, P.kierP.y, zf(P.kierP.y) + 0.008), '#e08a2a']);
  const LT = P.lampyT;
  for (const sx of [-1, 1]) {
    czesci.lampaT.push([przesun(new T.BoxGeometry(LT.w, LT.h * 0.62, 0.03), sx * LT.x, LT.y + LT.h * 0.19, zt(LT.y) - 0.01), '#a01010']);
    czesci.lampaT.push([przesun(new T.BoxGeometry(LT.w, LT.h * 0.34, 0.03), sx * LT.x, LT.y - LT.h * 0.3, zt(LT.y) - 0.01), '#e08a2a']);
  }
  // --- atrapa
  const A = P.atrapa;
  if (A) {
    const z = zf(A.y) + 0.006;
    if (A.typ === 'chrom') { czesci.chrom.push(przesun(new T.BoxGeometry(A.w, A.h, 0.03), 0, A.y, z)); for (let k = 0; k < 4; k++) czesci.czarne.push(przesun(new T.BoxGeometry(A.w - 0.04, 0.012, 0.03), 0, A.y - A.h / 2 + 0.025 + k * 0.03, z + 0.01)); }
    else if (A.typ === 'czarna') czesci.czarne.push(przesun(new T.BoxGeometry(A.w, A.h, 0.03), 0, A.y, z));
    else if (A.typ === 'owal') { czesci.chrom.push(przesun(krazek(A.w / 2, 0, 0, 0, 0.03).scale(1, A.h / A.w, 1), 0, A.y, z)); czesci.czarne.push(przesun(krazek(A.w / 2 - 0.02, 0, 0, 0, 0.03).scale(1, (A.h - 0.03) / (A.w - 0.04), 1), 0, A.y, z + 0.01)); }
    else if (A.typ === 'jasna') czesci.chrom.push(przesun(new T.BoxGeometry(A.w, A.h, 0.03), 0, A.y, z));
  }
  if (P.kratkaTyl) for (let k = 0; k < 7; k++) { const y = 0.56 + k * 0.03; czesci.czarne.push(przesun(new T.BoxGeometry(0.5, 0.016, 0.03), 0, y, zt(y) + 0.004, -0.5, 0, 0)); }
  // --- zderzaki
  const Z = P.zderzak;
  for (const przod of [true, false]) {
    const z = (przod ? zf(Z.y) : zt(Z.y)) + (przod ? 0.035 : -0.035);
    const b = new T.BoxGeometry(P.w * 0.97, Z.h, 0.08, 1, 1, 1);
    czesci[Z.chrom ? 'chrom' : 'czarne'].push(przesun(b, 0, Z.y, z));
    for (const sx of [-1, 1]) czesci[Z.chrom ? 'chrom' : 'czarne'].push(przesun(new T.BoxGeometry(0.08, Z.h, 0.3), sx * P.w * 0.47, Z.y, z - (przod ? 0.12 : -0.12)));
    if (Z.chrom) czesci.czarne.push(przesun(new T.BoxGeometry(P.w * 0.9, 0.02, 0.085), 0, Z.y, z));
  }
  // rura wydechowa
  czesci.chrom.push(przesun(new T.CylinderGeometry(0.025, 0.025, 0.2, 8), -P.w * 0.3, 0.2, -h2 + 0.05, Math.PI / 2, 0, 0));
  // --- koła: opona (torus), felga, kołpak
  const kola = { opona: [], felga: [], kolpak: [] };
  for (const zk of P.kola) for (const sx of [-1, 1]) {
    const x = sx * (P.w / 2 - 0.13);
    const op = new T.TorusGeometry(P.rk - 0.075, 0.08, 10, 24); przesun(op, x, P.rk, zk, 0, Math.PI / 2, 0); kola.opona.push(op);
    kola.felga.push(przesun(new T.CylinderGeometry(P.rk - 0.08, P.rk - 0.08, 0.13, 20), x, P.rk, zk, 0, 0, Math.PI / 2));
    kola.kolpak.push(przesun(new T.CylinderGeometry(0.115, 0.13, 0.03, 20), x + sx * 0.075, P.rk, zk, 0, 0, Math.PI / 2));
  }
  czesci.czarne.push(...kola.opona);
  czesci.chrom.push(...kola.kolpak);
  for (const f of kola.felga) czesci.chrom.push([f, '#3a3b3d']);
  // --- wnętrze (ciemne siedzenia widać przez szyby)
  czesci.czarne.push([przesun(new T.BoxGeometry(P.w - 0.3, 0.32, P.d * 0.42), 0, pas + 0.02, (sz[0][0] + sz[sz.length - 1][0]) / 2), '#b0a090']);
  for (const sx of [-1, 1]) czesci.czarne.push([przesun(new T.BoxGeometry(0.42, 0.5, 0.12), sx * 0.3, pas + 0.25, P.slupekB + 0.05), '#b0a090']);
  const out = {};
  for (const [k, v] of Object.entries(czesci)) if (v.length) out[k] = scalProste(v);
  return (GEO[typ] = out);
}

/* ------------------------------------------------------------ materiały */
const MAT = {};
function mat(k, f) { return MAT[k] || (MAT[k] = f()); }
const lakier = (kolor) => mat('lak' + kolor, () => S.jakoscG === 'wysoka'
  ? new T.MeshPhysicalMaterial({ color: kolor, roughness: 0.34, metalness: 0.12, vertexColors: true, envMapIntensity: 1.4, clearcoat: 1, clearcoatRoughness: 0.05 })
  : new T.MeshStandardMaterial({ color: kolor, roughness: 0.26, metalness: 0.18, vertexColors: true, envMapIntensity: 1.5 }));
const MSZ = () => mat('szklo', () => new T.MeshStandardMaterial({ color: '#0b1116', roughness: 0.04, metalness: 0.35, envMapIntensity: 1.4 }));
const MCH = () => mat('chrom', () => new T.MeshStandardMaterial({ color: '#eceef2', roughness: 0.18, metalness: 0.85, envMapIntensity: 2.2, vertexColors: true }));
const MCZ = () => mat('czarne', () => new T.MeshLambertMaterial({ color: '#161616', vertexColors: true }));
function MLP() { return mat('lampaP', () => { const m = new T.MeshStandardMaterial({ vertexColors: true, color: '#e8e8e0', roughness: 0.08, metalness: 0.6, emissive: new T.Color('#fff0c8'), emissiveIntensity: 0 }); S.OKNA_MAT.push(m); return m; }); }
function MLT() { return mat('lampaT', () => { const m = new T.MeshStandardMaterial({ vertexColors: true, color: '#ffffff', roughness: 0.2, metalness: 0.1, emissive: new T.Color('#ff1a0a'), emissiveIntensity: 0 }); S.OKNA_MAT.push(m); return m; }); }

/* ------------------------------------------------------------ tablice rejestracyjne (czarne, PRL) */
let TABL = null;
const LIT = 'ABCDEGHKLMNPRSTWZ';
function tablice() {
  if (TABL) return TABL;
  const pref = ['WA', 'WB', 'WI', 'WP', 'SK', 'SC', 'GD', 'GA', 'RA', 'RD', 'KR', 'PO', 'LU', 'WR', 'LD', 'ZE'];
  const c = S.plotno(512, 512, (g) => {
    for (let i = 0; i < 32; i++) {
      const x = (i % 4) * 128, y = Math.floor(i / 4) * 64;
      g.fillStyle = '#0a0a0a'; g.fillRect(x + 2, y + 4, 124, 56);
      g.strokeStyle = '#d8d8d0'; g.lineWidth = 3; g.strokeRect(x + 6, y + 8, 116, 48);
      g.fillStyle = '#eeeee6'; g.font = 'bold 30px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const nr = pref[i % pref.length] + LIT[(i * 7) % LIT.length] + ' ' + String(1000 + ((i * 7919) % 8999));
      g.fillText(nr, x + 64, y + 34, 108);
      g.fillStyle = 'rgba(90,80,60,0.22)'; g.fillRect(x + 2, y + 40, 124, 20);
    }
  });
  TABL = new T.MeshLambertMaterial({ map: new T.CanvasTexture(c) });
  return TABL;
}
function tablice2(g, P) {
  const i = Math.floor(Math.random() * 32), u0 = (i % 4) / 4, v0 = 1 - (Math.floor(i / 4) + 1) / 8;
  const czesci = [];
  for (const [y, z, ry] of [[P.tabP, zNaWys(P, P.tabP + 0.02, true) + 0.095, 0], [P.tabT, zNaWys(P, P.tabT, false) - 0.085, Math.PI]]) {
    const geo = new T.PlaneGeometry(0.52, 0.12), uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) / 4, v0 + uv.getY(k) / 8);
    przesun(geo, 0, y, z, 0, ry, 0);
    czesci.push(nieind(geo));
  }
  const out = new T.BufferGeometry();
  for (const [a, k] of [['position', 3], ['normal', 3], ['uv', 2]]) {
    const arr = new Float32Array(czesci[0].attributes[a].array.length * 2);
    arr.set(czesci[0].attributes[a].array, 0); arr.set(czesci[1].attributes[a].array, czesci[0].attributes[a].array.length);
    out.setAttribute(a, new T.BufferAttribute(arr, k));
  }
  g.add(new T.Mesh(out, tablice()));
}

/* ------------------------------------------------------------ auto */
const _auto = S.auto;
S.auto = function (typ, kolor, napis) {
  const P = PROF[typ];
  if (!P) return _auto(typ, kolor, napis);
  const kol = kolor || S._pick(S.AUTA[typ].kol);
  const G = bryla(typ), g = new T.Group();
  const dodaj = (geo, m) => { const x = new T.Mesh(geo, m); g.add(x); return x; };
  dodaj(G.lakier, lakier(kol));
  dodaj(G.szklo, MSZ());
  dodaj(G.chrom, MCH());
  dodaj(G.czarne, MCZ());
  if (G.lampaP) dodaj(G.lampaP, MLP());
  if (G.lampaT) dodaj(G.lampaT, MLT());
  tablice2(g, P);
  if ((typ === 'maluch' || typ === 'fiat125' || typ === 'syrena') && Math.random() < 0.18) {    // bagażnik dachowy
    const gy = Math.max(...P.szyby.map(p => p[1])) + 0.05, zm = (P.szyby[1][0] + P.szyby[P.szyby.length - 2][0]) / 2;
    const b = new T.Mesh(new T.BoxGeometry(P.w * 0.62, 0.22, 0.8), new T.MeshLambertMaterial({ color: S._pick(['#5a6a7a', '#6a5a3a', '#3a4a3a']) }));
    b.position.set(0, gy + 0.13, zm); g.add(b);
    for (const sx of [-1, 1]) { const r = new T.Mesh(new T.BoxGeometry(0.03, 0.03, 1.0), MCZ()); r.position.set(sx * P.w * 0.33, gy, zm); g.add(r); }
  }
  g.traverse(o => { if (o.isMesh) { o.userData.auto = true; o.castShadow = true; o.receiveShadow = true; } });
  return g;
};
S.PROF_AUT = PROF;

/* ------------------------------------------------------------ przechodnie: zgrabniejsze bryły (te same faktury) */
function scalUV(lista) {
  const cz = lista.map(e => { const g = nieind(Array.isArray(e) ? e[0] : e); const k = Array.isArray(e) ? e[1] : 1;
    const c = new Float32Array(g.attributes.position.count * 3).fill(k); g.setAttribute('color', new T.BufferAttribute(c, 3)); return g; });
  const out = new T.BufferGeometry();
  for (const [a, k] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
    let n = 0; for (const c of cz) n += c.attributes[a].count * k;
    const arr = new Float32Array(n); let o = 0;
    for (const c of cz) { arr.set(c.attributes[a].array.subarray(0, c.attributes[a].count * k), o); o += c.attributes[a].count * k; }
    out.setAttribute(a, new T.BufferAttribute(arr, k));
  }
  out.computeBoundingSphere();
  return out;
}
const _il = S.init_ludzie;
S.init_ludzie = function () {
  _il();
  const L = S.LUD;
  const V = (r, y) => new T.Vector2(r, y);
  // płaszcz: od kolan po szyję, z ramionami
  const plaszcz = new T.LatheGeometry([V(0.0, 0.44), V(0.245, 0.44), V(0.24, 0.52), V(0.215, 0.8), V(0.195, 1.0), V(0.2, 1.18), V(0.225, 1.33), V(0.2, 1.42), V(0.1, 1.48), V(0.065, 1.5)], 16);
  const kolnierz = new T.CylinderGeometry(0.075, 0.1, 0.08, 12); kolnierz.translate(0, 1.5, 0);
  // nogi: dwie nogawki i buty
  const nogi = [];
  for (const sx of [-1, 1]) {
    const n = new T.CylinderGeometry(0.068, 0.062, 0.48, 10); n.translate(sx * 0.09, 0.3, 0); nogi.push(n);
    const b = new T.BoxGeometry(0.11, 0.07, 0.24); b.translate(sx * 0.09, 0.035, 0.04); nogi.push([b, 0.25]);
  }
  // ręce: rękawy z dłonią
  const reka = (sx) => {
    const r = new T.CylinderGeometry(0.058, 0.05, 0.58, 10); r.translate(0, -0.29, 0);
    const d = new T.SphereGeometry(0.045, 8, 6); d.translate(0, -0.6, 0.01);
    const g = scalUV([r, [d, 0.35]]);
    g.applyMatrix4(new T.Matrix4().makeRotationZ(sx * 0.1)); g.translate(sx * 0.235, 1.4, 0.01);
    return g;
  };
  const zamien = (im, geo) => { im.geometry.dispose(); im.geometry = geo; im.material.vertexColors = true; im.material.needsUpdate = true; im.frustumCulled = false; };
  zamien(L.cialo, scalUV([plaszcz, kolnierz]));
  zamien(L.nogi, scalUV(nogi));
  zamien(L.rekaL, reka(-1));
  L.rekaP.geometry.dispose(); L.rekaP.geometry = reka(1); L.rekaP.frustumCulled = false;
  const gl = new T.SphereGeometry(0.115, 16, 12); gl.scale(1, 1.12, 1.04); gl.translate(0, 1.64, 0);
  const nos = new T.ConeGeometry(0.022, 0.05, 6); nos.rotateX(Math.PI / 2); nos.translate(0, 1.63, 0.12);
  zamien(L.glowa, scalUV([gl, [nos, 0.95]]));
  const cz = new T.CylinderGeometry(0.125, 0.13, 0.12, 14); cz.translate(0, 1.76, 0);
  const daszek = new T.CylinderGeometry(0.16, 0.16, 0.015, 14); daszek.translate(0, 1.705, 0.02);
  zamien(L.czapka, scalUV([cz, daszek]));
};

/* ------------------------------------------------------------ instancje bez własnej kuli otaczającej – bez odcinania */
const _init = S.init;
S.init = async function (k) {
  await _init(k);
  S.scena.traverse(o => { if (o.isInstancedMesh && !(o.userData && o.userData.poz) && o.name !== 'trawa') o.frustumCulled = false; });
};
})();
