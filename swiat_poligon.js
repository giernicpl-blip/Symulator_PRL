/* =====================================================================
   swiat_poligon.js – miejsca służby poza garnizonem (otwarte „obszary” jak plac apelowy):
   • POLIGON (kwartalny 2 tygodnie / letni duży obóz): strzelnica, namioty, kuchnia polowa,
     dowództwo, teren marszu z okopami i lasem, brama z szlabanem (p_*),
   • PLAC ĆWICZEŃ ZOMO: tor z tarczami, barykada, armatka wodna, koszary (zc_*),
   • JEDNOSTKA KARNA w Orzyszu: mur z wieżyczkami, cele, apel, kamieniołom (o_*).
   Stan z silnika: st.lokacja_sluzby ("" | "poligon" | "poligon_zomo" | "karna"), st.poligon_rodzaj
   ("kwartalny" | "letni"), st.przepustka (bool). Zmiana lokacji teleportuje gracza do bramy miejsca,
   powrót – przed bramę garnizonu (lub komendy MO u milicjanta).
   ===================================================================== */
(function () {
'use strict';
const T = THREE, S = window.Swiat, M = S.M;
const { box, cyl, szyld, lam, plaszczyzna } = S;
const rnd = S._rnd, pick = S._pick;

const MIEJSCA = {
  poligon: { id: 'poligon', ox: 1400, brama: 'p_brama' },
  poligon_zomo: { id: 'cwiczenia_zomo', ox: 1500, brama: 'zc_brama' },
  karna: { id: 'karna', ox: 1600, brama: 'o_brama' },
};
const GR = [0, 0, 60, 40];

/* ================================================================ bryły */
function namiot(g, x, z, rot, kol, dl) {
  const sh = new T.Shape(); sh.moveTo(-1.7, 0); sh.lineTo(1.7, 0); sh.lineTo(0, 2.5); sh.lineTo(-1.7, 0);
  const geo = new T.ExtrudeGeometry(sh, { depth: dl || 5, bevelEnabled: false }); geo.translate(0, 0, -(dl || 5) / 2);
  const m = new T.Mesh(geo, new T.MeshLambertMaterial({ color: kol || '#5a6a40', side: T.DoubleSide })); m.position.set(x, 0.02, z); m.rotation.y = rot || 0; g.add(m);
  return m;
}
function drzewo(g, x, z, s) {
  cyl(0.2 * s, 0.3 * s, 2.2 * s, lam('#4a3a28'), x, 1.1 * s, z, g, 6);
  for (let k = 0; k < 3; k++) { const c = new T.Mesh(new T.ConeGeometry((2.0 - k * 0.5) * s, 2.6 * s, 7), lam(pick(['#2f4a2a', '#3a5a30', '#2a4025']))); c.position.set(x, (2.4 + k * 1.5) * s, z); g.add(c); }
}
function lasWokol(g, x0, z0, x1, z1, krok, odstep) {   // pas drzew tuż za granicą obszaru
  for (let x = x0; x <= x1; x += krok) { drzewo(g, x + rnd(-1, 1), z0 - odstep, rnd(1.2, 1.8)); drzewo(g, x + rnd(-1, 1), z1 + odstep, rnd(1.2, 1.8)); }
  for (let z = z0; z <= z1; z += krok) { drzewo(g, x0 - odstep, z + rnd(-1, 1), rnd(1.2, 1.8)); drzewo(g, x1 + odstep, z + rnd(-1, 1), rnd(1.2, 1.8)); }
}
function sylwetka(g, x, z) { box(0.5, 0.9, 0.05, lam('#8a6a3a'), x, 0.95, z, g); const h = new T.Mesh(new T.CircleGeometry(0.2, 10), lam('#8a6a3a')); h.position.set(x, 1.6, z + 0.03); g.add(h); box(0.06, 0.9, 0.06, M.drewno, x, 0.45, z - 0.06, g); const t = new T.Mesh(new T.CircleGeometry(0.15, 10), lam('#c8202a')); t.position.set(x, 1.1, z + 0.04); g.add(t); }
function szlaban(g, x, z, dl) { for (let k = 0; k < 6; k++) box(dl / 6, 0.15, 0.15, k % 2 ? M.bialy : M.czerwony, x + (k + 0.5) * dl / 6 - dl / 2, 1.05, z, g); box(0.4, 1.2, 0.4, lam('#4a4a4a'), x - dl / 2 - 0.3, 0.6, z, g); }
function wieza(g, x, z) {
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.25, 6, 0.25, M.beton, x + dx, 3, z + dz, g);
  box(3.2, 0.25, 3.2, M.beton, x, 6, z, g); box(3.4, 1.3, 3.4, lam('#7a7a70'), x, 6.9, z, g); box(3.8, 0.25, 3.8, M.dach, x, 7.65, z, g); box(2.2, 0.5, 0.06, M.szyba, x, 7.0, z + 1.72, g);
}
function mundury(rodzaj) {
  return rodzaj === 'zomo' ? { ubranie: '#2e3820', spodnie: '#2e3820', czapka: null, kask: '#1f2a1a' } : { ubranie: '#4b5a37', spodnie: '#3d4a2c', czapka: '#3d4a2c' };
}

/* ================================================================ POLIGON */
function budujPoligon() {
  const P = S.WN_POM, { wnetrze, podloga, punktW } = P, g0 = MIEJSCA.poligon;
  const W = wnetrze(g0.id, g0.ox, 0, GR, 12, 'garnizon'); W.hala = true;
  const g = W.g;
  podloga(g, -6, -6, 66, 46, lam('#6a6a42'), 4, 0.0);
  podloga(g, 20, 24, 60, 40, lam('#7a7452'), 4, 0.01);            // wydeptana ziemia
  // strzelnica: stanowiska, wał ziemny, tarcze
  box(22, 0.15, 3.5, M.drewno, 15, 0.9, 34, g);
  for (const x of [4.2, 15, 25.8]) box(0.2, 2.6, 0.2, M.drewno, x, 1.3, 34, g);
  box(22.6, 0.2, 4, lam('#5a5e52'), 15, 2.7, 34, g);
  for (let k = 0; k < 6; k++) box(0.06, 0.7, 0.9, M.drewno, 5.5 + k * 3.8, 1.3, 32.4, g);
  box(24, 1.8, 2.5, lam('#5a4a30'), 15, 0.9, 2.5, g);
  for (let k = 0; k < 6; k++) sylwetka(g, 5.5 + k * 3.8, 5.2);
  for (let k = 0; k < 6; k++) { const l = plaszczyzna(0.12, 26, M.bialy); l.rotation.x = -Math.PI / 2; l.position.set(5.5 + k * 3.8 + 1.9, 0.03, 18); g.add(l); }
  const ts = szyld('STRZELNICA – OGIEŃ TYLKO NA KOMENDĘ', 0.5, { tlo: '#a31f1f', kolor: '#fff', szer: 6 }); ts.position.set(15, 3.3, 32.2); g.add(ts);
  // dowództwo: duży namiot + maszt z flagą + radiostacja
  namiot(g, 50, 8, Math.PI / 2, '#4b5a37', 9); box(0.2, 0.2, 0.2, M.metal, 50, 0.1, 8, g);
  cyl(0.08, 0.1, 9, M.metal, 44, 4.5, 3.5, g); box(1.8, 0.3, 0.03, M.bialy, 45, 8.5, 3.5, g); box(1.8, 0.3, 0.03, M.czerwony, 45, 8.2, 3.5, g);
  const ra = S.auto('star_wp'); ra.position.set(55, 0, 14); ra.rotation.y = Math.PI; g.add(ra); box(2.4, 2.6, 3.6, lam('#4a5a37'), 55, 2.4, 11.6, g);
  // teren marszu: okopy, zasieki, przeszkody i las
  for (const [x, z] of [[8, 14], [9.2, 14], [10.4, 14]]) box(1.1, 0.5, 6, lam('#3a3020'), x, 0.02, z, g);
  box(7, 0.4, 0.4, M.drewno, 6, 0.4, 20, g); box(0.1, 1.2, 4, M.metal, 4, 0.6, 24, g);
  for (let k = 0; k < 5; k++) box(0.3, 1.4, 0.3, M.drewno, 3 + k * 2.6, 0.7, 24, g);
  for (let k = 0; k < 6; k++) { const x = 20 + (k % 3) * 3, z = 14 + Math.floor(k / 3) * 2.4; box(0.4, 0.6, 0.4, lam('#4a3a2a'), x, 0.3, z, g); }
  lasWokol(g, -6, -6, 66, 46, 3.2, 3);
  // brama poligonu z szlabanem i wartownią
  szlaban(g, 30, 38, 7); box(2.4, 2.6, 2.2, lam('#7a8060'), 36, 1.3, 38, g); box(2.8, 0.15, 2.6, lam('#4b5a37'), 36, 2.7, 38, g);
  const tb = szyld('POLIGON – WYJŚCIE TYLKO NA PRZEPUSTKĘ', 0.5, { tlo: '#3d4a2c', kolor: '#fff', szer: 6.4 }); tb.position.set(30, 3.3, 39.4); tb.rotation.y = Math.PI; g.add(tb);
  // kuchnia polowa
  box(1.8, 1.4, 1.2, M.metal, 30, 0.9, 30, g); cyl(0.12, 0.12, 2, M.metal, 30.5, 2.2, 30, g); box(0.9, 0.5, 0.9, lam('#3a3a38'), 30, 1.8, 30, g);
  for (let k = 0; k < 3; k++) { box(3.0, 0.06, 0.8, M.drewno, 34, 0.8, 28 + k * 1.6, g); box(3.0, 0.06, 0.25, M.drewno, 34, 0.45, 28.7 + k * 1.6, g); }
  W.kolStat = W.kol.length;
  punktW(W, 'p_strzelnica', 'Strzelnica poligonu', 15, 30.2, 0, 'strzelanie, kwalifikacje, dodatkowe naboje', { d: 1.6, r: 3.5 });
  punktW(W, 'p_namioty', 'Obóz namiotowy', 44, 20, 0, 'sen w namiocie, warta nocna, porządki', { d: 1.6, r: 3.5 });
  punktW(W, 'p_kuchnia', 'Kuchnia polowa', 32, 28, 0, 'wyżywienie na poligonie – karmi jednostka', { d: 1.6, r: 3 });
  punktW(W, 'p_dowodztwo', 'Namiot dowództwa ćwiczeń', 50, 14, 0, 'odprawa, meldunek, rozmowa z dowódcą', { d: 1.6, r: 3 });
  punktW(W, 'p_teren', 'Teren ćwiczeń – marsz i okopy', 8, 22, 0, 'marsz, kopanie okopów, ćwiczenia taktyczne', { d: 1.6, r: 4 });
  punktW(W, 'p_brama', 'Brama poligonu – szlaban', 30, 35.6, Math.PI, 'wyjście tylko z przepustką', { d: 1.8, r: 3.5 });
  return W;
}
function wyposazPoligon(st) {
  const P = S.WN_POM, W = P.WN.poligon; if (!W) return;
  P.czyscDyn(W); const g = W.dynGrupa, letni = st.poligon_rodzaj === 'letni', mu = mundury('wojsko');
  const zol = (x, z, rot, o) => P.postac(g, Object.assign({ x, z, rot }, mu, o || {}));
  const n = letni ? 12 : 5;
  for (let k = 0; k < n; k++) namiot(g, 38 + (k % 4) * 5.2, 12 + Math.floor(k / 4) * 6, 0, k % 3 ? '#5a6a40' : '#4b5a37', 5);
  const c = letni ? 3 : 1;
  for (let k = 0; k < c; k++) { const t = S.auto('star_wp'); t.position.set(4 + k * 8, 0, 42); t.rotation.y = Math.PI / 2; g.add(t); }
  for (let k = 0; k < 6; k++) zol(5.5 + k * 3.8, 33.2, Math.PI, { rece: true, kask: '#3d4a2c', czapka: null });
  zol(15, 34.6, 0, { czapka: '#2e3820' });
  for (let k = 0; k < 4; k++) zol(8 + k * 1.2, 14 + (k % 2), -Math.PI / 2, { rece: true, kask: '#3d4a2c', czapka: null });
  zol(30.8, 30.9, 0, { fartuch: '#e8e8e0', czapka: '#e8e8e0' }); for (let k = 0; k < 3; k++) zol(34 + k, 27, 0, { siedzi: true });
  zol(50, 12.2, 0, { czapka: '#2e3820', wlosy: '#6a6a6a' }); zol(33, 37, 0, { rece: true });
  const txt = letni ? 'DUŻE ĆWICZENIA LETNIE – OBÓZ POLIGONOWY' : 'ĆWICZENIA POLIGONOWE – DWA TYGODNIE W TERENIE';
  const h = szyld(txt, 0.6, { tlo: '#3d4a2c', kolor: '#fff', szer: 11, fs: 48 }); h.position.set(30, 4.2, -0.5); g.add(h);
  W.dyn = null;
}

/* ================================================================ PLAC ĆWICZEŃ ZOMO */
function budujZomo() {
  const P = S.WN_POM, { wnetrze, podloga, punktW, sciana, MAT } = P, g0 = MIEJSCA.poligon_zomo;
  const W = wnetrze(g0.id, g0.ox, 0, GR, 12, 'mo'); W.hala = true;
  const g = W.g;
  podloga(g, 0, 0, 60, 40, lam('#5c5e5a'), 3, 0.0);
  const R = { dol: lam('#6a6a66'), gora: lam('#b0aea0'), lam: 1.5 };
  sciana(W, 0, 0, 60, 0, R, null, null, 5); sciana(W, 0, 40, 60, 40, null, R, [{ c: 30, w: 4 }], 5);
  sciana(W, 0, 0, 0, 40, R, null, null, 5); sciana(W, 60, 0, 60, 40, null, R, null, 5);
  for (const [w, d, x, z] of [[56, 0.15, 30, 10], [56, 0.15, 30, 26], [0.15, 16, 6, 18], [0.15, 16, 54, 18]]) { const l = plaszczyzna(w, d, M.linia); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.02, z); g.add(l); }
  // barykada z płyt, opon i beczek do szturmowania
  for (let k = 0; k < 8; k++) box(1.4, 1.6, 0.25, lam('#8a8a82'), 14 + k * 1.5, 0.8, 8, g);
  for (let k = 0; k < 7; k++) { const o = cyl(0.45, 0.45, 0.35, M.opona, 15 + k * 1.6, 0.2, 9.2, g, 10); void o; cyl(0.4, 0.4, 0.9, lam(pick(['#7a3a2a', '#3a4a6a'])), 15 + k * 1.6, 0.45, 6.9, g, 10); }
  box(8, 3, 0.5, lam('#a5523a'), 44, 1.5, 8, g); for (let k = 0; k < 4; k++) box(8, 0.05, 0.52, lam('#7a3a28'), 44, 0.6 + k * 0.7, 8, g);
  // manekiny „demonstrantów” i tarcze treningowe
  for (let k = 0; k < 6; k++) { const m = new T.Group(); box(0.5, 1.0, 0.3, lam(pick(['#6a5a4a', '#4a5a6a', '#7a4a4a'])), 0, 0.8, 0, m); const h = new T.Mesh(new T.SphereGeometry(0.17, 8, 6), lam('#d9ad88')); h.position.y = 1.5; m.add(h); cyl(0.05, 0.05, 1.0, M.drewno, 0, 0.3, 0, m); m.position.set(20 + k * 3, 0, 14); g.add(m); }
  // armatka wodna (Star z wyrzutnią) i Nysa MO
  const a = S.auto('star_wp'); a.position.set(46, 0, 22); a.rotation.y = -Math.PI / 2; g.add(a); const dz = cyl(0.12, 0.16, 1.6, M.ciemny, 44, 3.4, 22, g); dz.rotation.z = Math.PI / 2 - 0.2; box(1.2, 0.9, 1.2, lam('#4a5a37'), 46.4, 3.1, 22, g);
  const n = S.auto('nysa_mo'); n.position.set(52, 0, 30); n.rotation.y = 0.5; g.add(n);
  // koszary ZOMO (zaplecze po północnej stronie)
  box(26, 5, 4, lam('#a8a498'), 14, 2.5, -2.2, g); const sk = szyld('ZMOTORYZOWANE ODWODY MILICJI OBYWATELSKIEJ', 0.5, { tlo: '#1b3c8a', kolor: '#fff', szer: 10 }); sk.position.set(14, 4.2, -0.15); g.add(sk);
  box(0.12, 10, 0.12, M.metal, 30, 5, 38.4, g);
  W.kolStat = W.kol.length;
  punktW(W, 'zc_plac', 'Plac ćwiczeń ZOMO', 30, 22, 0, 'tarcze, pałki, barykada, armatka wodna', { d: 1.6, r: 5 });
  punktW(W, 'zc_koszary', 'Koszary odwodów MO', 14, 2.6, 0, 'izba, odprawa, wyposażenie', { d: 1.6, r: 3.5 });
  punktW(W, 'zc_brama', 'Brama placu ćwiczeń', 30, 36, Math.PI, 'wyjście do komendy', { d: 1.8, r: 3.5 });
  void MAT;
  return W;
}
function wyposazZomo(st) {
  const P = S.WN_POM, W = P.WN.cwiczenia_zomo; if (!W) return;
  P.czyscDyn(W); const g = W.dynGrupa, mu = mundury('zomo');
  const z = (x, zz, rot, o) => P.postac(g, Object.assign({ x, z: zz, rot }, mu, o || {}));
  for (let r = 0; r < 2; r++) for (let c = 0; c < 8; c++) { z(12 + c * 1.5, 18 + r * 1.5, Math.PI, { rece: true }); box(0.7, 1.0, 0.05, lam('#bcc4c8', { transparent: true, opacity: 0.6 }), 12 + c * 1.5, 1.0, 17.3 + r * 1.5, g); }
  z(30, 30, 0, { czapka: '#2a3a5a', kask: null, ubranie: '#2a4a7a', spodnie: '#1f3350' });
  W.dyn = null;
}

/* ================================================================ JEDNOSTKA KARNA – ORZYSZ */
function budujKarna() {
  const P = S.WN_POM, { wnetrze, podloga, punktW, sciana } = P, g0 = MIEJSCA.karna;
  const W = wnetrze(g0.id, g0.ox, 0, [0, 0, 60, 40], 12, 'garnizon'); W.hala = true;
  const g = W.g, szary = lam('#7a7a74');
  podloga(g, 0, 0, 60, 40, lam('#6a6a66'), 3, 0.0);
  podloga(g, 0, 24, 60, 40, lam('#7c7a70'), 3, 0.01);                       // żwir apelowy
  const R = { dol: lam('#5a5a56'), gora: lam('#8a8880'), lam: 2.0 };
  sciana(W, 0, 0, 60, 0, R, null, null, 4.6); sciana(W, 0, 40, 60, 40, null, R, [{ c: 30, w: 3 }], 4.6);
  sciana(W, 0, 0, 0, 40, R, null, null, 4.6); sciana(W, 60, 0, 60, 40, null, R, null, 4.6);
  for (const x of [0, 60]) for (const z of [0, 40]) wieza(g, x, z);
  for (let x = 0; x <= 60; x += 3) { box(0.05, 0.05, 0.05, M.metal, x, 4.6, 0, g); }
  for (const z of [0, 40]) for (const y of [4.8, 5.1]) box(60, 0.03, 0.03, M.metal, 30, y, z, g);
  // blok cel
  box(22, 3.4, 10, lam('#8a8678'), 14, 1.7, 8, g);
  for (let k = 0; k < 10; k++) box(0.9, 0.7, 0.1, M.ciemny, 5 + k * 2, 2.4, 13.05, g);
  for (let k = 0; k < 10; k++) for (let j = 0; j < 4; j++) box(0.03, 0.7, 0.03, M.metal, 4.7 + k * 2 + j * 0.2, 2.4, 13.1, g);
  box(3, 2.2, 0.15, lam('#3a3a38'), 14, 1.1, 13.07, g);
  const tc = szyld('BLOK CEL – CELA KARNA', 0.4, { tlo: '#2a2a2a', kolor: '#e8e0c8', szer: 4.2 }); tc.position.set(14, 3.0, 13.2); g.add(tc);
  // dowództwo
  box(14, 3.4, 8, lam('#a8a290'), 46, 1.7, 8, g); const sd = szyld('JEDNOSTKA KARNA – ORZYSZ', 0.6, { tlo: '#3a3a30', kolor: '#fff', szer: 7.5 }); sd.position.set(46, 3.0, 12.05); g.add(sd);
  // apel: maszt, tablica regulaminu
  cyl(0.1, 0.14, 10, M.metal, 30, 5, 28, g); box(1.8, 0.3, 0.03, M.bialy, 31, 9.4, 28, g); box(1.8, 0.3, 0.03, M.czerwony, 31, 9.1, 28, g);
  const reg = szyld('REGULAMIN: POSŁUSZEŃSTWO • PORZĄDEK • PRACA', 0.5, { tlo: '#e8e0c8', kolor: '#2a2a2a', szer: 6.5 }); reg.position.set(30, 2.6, 24.2); g.add(reg); box(0.2, 2.8, 0.2, M.drewno, 27, 1.4, 24.1, g); box(0.2, 2.8, 0.2, M.drewno, 33, 1.4, 24.1, g);
  // kamieniołom: wykop, hałdy, taczki, szczyty
  const kop = plaszczyzna(18, 12, lam('#3a3a36')); kop.rotation.x = -Math.PI / 2; kop.position.set(46, 0.02, 30); g.add(kop);
  for (let k = 0; k < 9; k++) { const h = new T.Mesh(new T.ConeGeometry(rnd(0.8, 1.6), rnd(0.9, 1.7), 6), lam(pick(['#8a8a82', '#9a968a', '#777770']))); h.position.set(40 + rnd(0, 12), 0.6, 26 + rnd(0, 8)); g.add(h); }
  for (let k = 0; k < 3; k++) { box(0.7, 0.35, 1.1, lam('#6a5a3a'), 42 + k * 3, 0.5, 33, g); cyl(0.25, 0.25, 0.1, M.opona, 42 + k * 3, 0.25, 33.7, g, 8).rotation.z = Math.PI / 2; }
  W.kolStat = W.kol.length;
  punktW(W, 'o_cela', 'Cela karna', 14, 14.2, 0, 'areszt, izolatka, chleb i woda', { d: 1.6, r: 3.5 });
  punktW(W, 'o_apel', 'Plac apelowy jednostki karnej', 30, 33, 0, 'apel, musztra bez końca, kontrola szeregu', { d: 1.6, r: 4 });
  punktW(W, 'o_kamieniolom', 'Kamieniołom', 40, 28, -Math.PI / 2, 'ciężka praca, kilof, taczka', { d: 1.6, r: 4 });
  punktW(W, 'o_dowodztwo', 'Dowództwo jednostki karnej', 46, 12.8, 0, 'raport, kara, możliwość powrotu do macierzystej', { d: 1.6, r: 3 });
  punktW(W, 'o_brama', 'Brama jednostki karnej', 30, 36.5, Math.PI, 'wyjście dopiero po odbyciu kary', { d: 1.8, r: 3.5 });
  return W;
}
function wyposazKarna() {
  const P = S.WN_POM, W = P.WN.karna; if (!W) return;
  P.czyscDyn(W); const g = W.dynGrupa, mu = { ubranie: '#6a6a54', spodnie: '#4a4a3c', czapka: '#3a3a30' };
  const z = (x, zz, rot, o) => P.postac(g, Object.assign({ x, z: zz, rot }, mu, o || {}));
  for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) z(24 + c * 1.1, 28 + r * 1.4, Math.PI, { czapka: null });
  z(30, 25.6, 0, { ubranie: '#4b5a37', spodnie: '#3d4a2c', czapka: '#2e3820' });
  for (let k = 0; k < 5; k++) z(41 + k * 2, 29 + (k % 3) * 2, rnd(0, 6), { czapka: null, rece: true });
  z(14, 15.2, 0, { ubranie: '#4b5a37', czapka: '#2e3820' });
  z(46, 9, 0, { siedzi: true, ubranie: '#4b5a37', czapka: '#2e3820', wlosy: '#6a6a6a' });
  W.dyn = null;
}

/* ================================================================ podpięcie */
const _bud = S.budujMundurowe;
S.budujMundurowe = function () { if (_bud) _bud(); budujPoligon(); budujZomo(); budujKarna(); };

let kluczL = '', kluczD = '', ostLok = null;
const _stan = S.stanMundurowe;
S.stanMundurowe = function (st) {
  if (_stan) _stan(st);
  if (!st) return;
  const lok = st.lokacja_sluzby || '';
  const kd = [lok, st.poligon_rodzaj, st.rok].join('|');
  if (kd !== kluczD) { kluczD = kd; try { wyposazPoligon(st); wyposazZomo(st); wyposazKarna(st); } catch (e) { console.error(e); } }
  if (ostLok === null) { ostLok = lok; if (lok && MIEJSCA[lok]) S.teleport(MIEJSCA[lok].brama, true); return; }
  if (lok !== ostLok) {
    const poprzednia = ostLok; ostLok = lok;
    if (lok && MIEJSCA[lok]) S.teleport(MIEJSCA[lok].brama, true);
    else if (poprzednia) S.teleport(S.rola && S.rola(st) === 'mo' ? 'mo' : 'garnizon', true);
  }
};
void kluczL;

/* wyjście z miejsca służby: bez przepustki nie wyjdziesz z poligonu; z karnej – dopiero po karze */
const WYJSCIA = { p_brama: 'garnizon', zc_brama: 'mo', o_brama: 'garnizon' };
const _wz = S.wyjscieZ;
S.wyjscieZ = function (id) { return WYJSCIA[id] || (_wz ? _wz(id) : null); };
S.wyjscieMozliwe = function (id, st) {
  if (id === 'p_brama' && !(st && st.przepustka)) return { tekst: 'Wartownik zagradza szlaban: „Bez przepustki nie wyjdziesz z poligonu. Dowódca ćwiczeń wydaje je tylko za zasługi albo po zakończeniu ćwiczeń”.' };
  if (id === 'o_brama' && st && st.lokacja_sluzby === 'karna') return { tekst: 'Wartownik jednostki karnej: „Wyjdziesz, gdy odsiedzisz swoje. Zgłoś się do dowództwa”.' };
  if (id === 'zc_brama' && st && st.lokacja_sluzby === 'poligon_zomo' && !st.przepustka) return { tekst: 'Dyżurny: „Ćwiczenia trwają. Bez przepustki z placu nie wychodzisz”.' };
  if (id === 'g_brama' && st && (st.zamkniecie === 'areszt' || st.zamkniecie === 'gotowosc') && !st.przepustka) return { tekst: st.zamkniecie === 'areszt' ? 'Dyżurny: „Jesteś w areszcie koszarowym. Z jednostki nie wychodzisz”.' : 'Dyżurny: „Stan gotowości. Nikt nie opuszcza jednostki, żadnych przepustek”.' };
  return null;
};
const OP = {
  p_strzelnica: () => 'Strzelnica poligonu: stanowiska pod daszkiem, sylwetki na wale ziemnym i prowadzący z gwizdkiem. „Ogień tylko na komendę!”',
  p_namioty: () => 'Obóz namiotowy: rzędy olbrzymich namiotów, pryczki i koce. Wieczorem warta, a rano apel z termosem w ręku.',
  p_kuchnia: () => 'Kuchnia polowa – kocioł na kołach, kasza z gulaszem i herbata w menażce. Wikt zapewnia jednostka.',
  p_dowodztwo: () => 'Namiot dowództwa ćwiczeń: mapa sztabowa, radiostacja i oficer, który zapisuje wszystko w notesie.',
  p_teren: () => 'Teren ćwiczeń: okopy, zasieki, las i marsz z pełnym oporządzeniem. Błoto do kolan.',
  p_brama: () => 'Szlaban poligonu. Bez przepustki dalej nie pójdziesz – wartownik ma rozkaz.',
  zc_plac: () => 'Plac ćwiczeń ZOMO: szereg z tarczami, barykada z płyt i opon, armatka wodna i manekiny „demonstrantów”.',
  zc_koszary: () => 'Koszary odwodów MO: izba, szafki i hełmy w rzędzie. Plutonowy sprawdza pałki.',
  zc_brama: () => 'Brama placu ćwiczeń. Dyżurny spisuje każdego, kto wchodzi i wychodzi.',
  o_cela: () => 'Cela karna: dwie prycze, wiadro i okienko pod sufitem. Zimno, głucho i bardzo długo.',
  o_apel: () => 'Plac apelowy jednostki karnej. Musztra od świtu, a podoficer nie lubi, jak ktoś się „stawia”.',
  o_kamieniolom: () => 'Kamieniołom: kilof, taczka i hałdy kamienia. Praca, która uczy posłuszeństwa.',
  o_dowodztwo: () => 'Dowództwo jednostki karnej w Orzyszu. Tu zdecydują, czy wrócisz do macierzystej.',
  o_brama: () => 'Brama jednostki karnej. Mur, drut i wieżyczki z wartownikami.',
};
const _om = S.opisMiejsca;
S.opisMiejsca = function (id, st) { const f = OP[id]; return f ? f(st || {}) : (_om ? _om(id, st) : ''); };
})();
