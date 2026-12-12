/* =====================================================================
   swiat_komenda.js – Komenda MO w 3D (funkcjonariusz Milicji Obywatelskiej):
   • przy istniejącym budynku komendy (punkt „mo”): niebieski pas, kogut, Nysa MO, flaga,
   • wnętrze „komenda” z pokojami k_*: dyżurka, komendant, izba zatrzymań, zbrojownia,
     kancelaria, komitet PZPR, stołówka i wyjście,
   • cywil wchodzi do Biura Paszportowego jak dotąd (menu), milicjant – do komendy (S.wejscieHook w swiat_garnizon.js).
   ===================================================================== */
(function () {
'use strict';
const T = THREE, S = window.Swiat, M = S.M;
const { box, cyl, szyld, lam, plaszczyzna } = S;
const pick = S._pick;

const MO_X = 117, MO_Z = 22, MO_W = 16, MO_D = 16;           // budynek komendy (swiat_b.js: front('mo', …))
const MUND = ['#2a4a7a', '#1f3350', '#2a3a5a'];              // mundur MO: granat, czapka garnitur

/* ================================================================ zewnątrz */
function dekoracjeZewn() {
  const g = new T.Group();
  const pas = plaszczyzna(MO_W - 0.4, 0.5, lam('#1b3c8a')); pas.position.set(MO_X, 3.6, MO_Z - MO_D / 2 - 0.07); pas.rotation.y = Math.PI; g.add(pas);
  const pas2 = plaszczyzna(MO_W - 0.4, 0.12, lam('#f2f2ee')); pas2.position.set(MO_X, 3.25, MO_Z - MO_D / 2 - 0.07); pas2.rotation.y = Math.PI; g.add(pas2);
  const kogut = new T.Mesh(new T.SphereGeometry(0.22, 10, 8), lam('#2255ff', { emissive: '#1a3aff', emissiveIntensity: 0.7 })); kogut.position.set(MO_X + 1.9, 3.1, MO_Z - MO_D / 2 - 0.3); g.add(kogut);
  const lamp = szyld('DYŻURNY – CAŁODOBOWO', 0.3, { tlo: '#1b3c8a', kolor: '#fff', szer: 2.6 }); lamp.position.set(MO_X + 3.6, 1.9, MO_Z - MO_D / 2 - 0.08); lamp.rotation.y = Math.PI; g.add(lamp);
  cyl(0.08, 0.12, 9, M.metal, MO_X - 7, 4.5, MO_Z - MO_D / 2 - 1.2, g);
  box(1.9, 0.35, 0.03, M.bialy, MO_X - 6, 8.6, MO_Z - MO_D / 2 - 1.2, g); box(1.9, 0.35, 0.03, M.czerwony, MO_X - 6, 8.25, MO_Z - MO_D / 2 - 1.2, g);
  const n = S.auto('nysa_mo'); n.position.set(106, 0, 17); n.rotation.y = 0.1; g.add(n);
  S.KOLIZJE.push([104.6, 14.6, 107.4, 19.4]);
  S.scena.add(g);
}

/* ================================================================ wnętrze: komenda */
function budujKomendeWnetrze() {
  const P = S.WN_POM, { wnetrze, sciana, podloga, sufit, mebel, punktW, MAT, DR, TK } = P;
  const W = wnetrze('komenda', 1300, 0, [0, 0, 44, 20], 4.2, 'mo');
  const nb = lam('#3f5878'), jas = lam('#ece8dc');
  const R = {
    biuro: { dol: nb, gora: jas, lam: 1.5 }, pop: { dol: MAT.lamperiaCzerw, gora: MAT.farbaBiala, lam: 1.5 },
    hala: { dol: nb, gora: lam('#d8d4c4'), lam: 1.6 }, stol: { dol: lam('#8fa8b8'), gora: MAT.farbaBiala, lam: 1.6 },
    cela: { dol: lam('#6a6a66'), gora: lam('#a8a69c'), lam: 1.8 }, bron: { dol: lam('#55624a'), gora: lam('#c4c2b2'), lam: 1.6 },
  };
  const hB = 3.0, H = W.H;
  // pasek biur: komendant, kancelaria, komitet PZPR, stołówka
  const strefy = [[0, 7, R.biuro], [7, 14, R.biuro], [14, 21, R.pop], [21, 30, R.stol]];
  for (const [x0, x1, r] of strefy) {
    sciana(W, x0, 0, x1, 0, r, null, [{ c: (x0 + x1) / 2, w: 1.6, y0: 1.0, y1: 2.2 }], hB);
    sufit(W.g, x0, 0, x1, 5, hB, MAT.sufit);
    podloga(W.g, x0, 0, x1, 5, x0 === 0 ? MAT.parkiet : MAT.lastryko, 1.0, 0.002);
  }
  sciana(W, 7, 0, 7, 5, R.biuro, R.biuro, null, hB); sciana(W, 14, 0, 14, 5, R.pop, R.biuro, null, hB); sciana(W, 21, 0, 21, 5, R.stol, R.pop, null, hB);
  sciana(W, 0, 0, 0, 5, R.biuro, null, null, hB); sciana(W, 30, 0, 30, 5, null, R.stol, null, hB);
  sciana(W, 0, 5, 30, 5, R.hala, R.biuro, [3.5, 10.5, 17.5, 25.5].map(c => ({ c, w: 1.0 })), hB);
  sciana(W, 14, 5, 21, 5, R.hala, R.pop, [{ c: 17.5, w: 1.0 }], hB);
  box(30, H - hB, 0.3, lam('#d8d4c4'), 15, hB + (H - hB) / 2, 5, W.g);
  // hol / sala dyżurna
  sciana(W, 0, 5, 0, 20, R.hala, null);
  sciana(W, 30, 5, 30, 20, null, R.hala, [{ c: 8.5, w: 1.3 }, { c: 16.3, w: 1.3 }]);
  sciana(W, 0, 20, 30, 20, null, R.hala);
  podloga(W.g, 0, 5, 30, 20, MAT.lastryko, 2.0);
  sufit(W.g, 0, 5, 30, 20, H, MAT.sufit);
  for (const x of [5, 12, 19, 26]) { W.g.add(box(0.3, 0.12, 12, lam('#f0ead0'), x, H - 0.08, 12.5)); }
  // wyjście
  box(1.6, 2.1, 0.08, lam('#3a4a5a'), 15, 1.05, 19.92, W.g);
  const wy = szyld('WYJŚCIE NA MIASTO', 0.25, { tlo: '#2a7a3a', kolor: '#fff', szer: 1.9 }); wy.position.set(15, 2.4, 19.85); wy.rotation.y = Math.PI; W.g.add(wy);
  // dyżurka: lada ze szybą, ławka dla zatrzymanych, tablice
  mebel(W, 6.0, 1.05, 0.6, lam('#4a5a6a'), 7, 0.52, 12.2, true);
  W.g.add(box(6.0, 1.1, 0.05, MAT.szyba, 7, 1.7, 12.2));
  mebel(W, 6.0, 0.05, 0.9, DR('#6a4a2e'), 7, 0.78, 10.7, false); mebel(W, 1.0, 0.45, 0.4, DR('#2a2a2a'), 5.4, 0.98, 10.6, false);
  mebel(W, 0.3, 0.2, 0.2, M.ciemny, 8.2, 0.9, 10.6, false);
  mebel(W, 3.0, 0.45, 0.5, DR('#6a4a2e'), 9, 0.23, 17.6, true);
  const pt = szyld('POSZUKIWANI', 0.4, { tlo: '#e8e0c8', kolor: '#7a1a1a', szer: 2.4 }); pt.position.set(0.1, 2.0, 9); pt.rotation.y = Math.PI / 2; W.g.add(pt);
  const dz = szyld('ZNAJ SWOJEGO DZIELNICOWEGO', 0.35, { tlo: '#1b3c8a', kolor: '#fff', szer: 3.2 }); dz.position.set(20, 2.0, 19.85); dz.rotation.y = Math.PI; W.g.add(dz);
  // meble biur
  mebel(W, 2.2, 0.76, 1.0, DR('#4a2e1a'), 3.5, 0.38, 1.7, true); mebel(W, 1.5, 0.76, 0.8, DR('#6a4a2e'), 10.5, 0.38, 1.4, true);
  mebel(W, 3.0, 0.76, 1.0, lam('#8a1a1a'), 17.5, 0.38, 1.5, true);
  mebel(W, 0.4, 2.0, 2.4, DR('#7a6a4a'), 0.4, 1.0, 2.5, true);
  mebel(W, 0.5, 2.0, 1.6, lam('#5a5e62'), 13.5, 1.0, 3.8, true);
  // stołówka
  for (let k = 0; k < 2; k++) { mebel(W, 2.4, 0.05, 0.8, DR('#7a5a3a'), 24 + k * 3.2, 0.78, 3.3, false); for (const x of [23.1, 24.9]) W.g.add(box(0.08, 0.76, 0.7, M.drewno, x + k * 3.2, 0.38, 3.3)); kol(W, 22.6 + k * 3.2, 2.8, 25.4 + k * 3.2, 3.8); }
  mebel(W, 4.6, 1.0, 0.6, MAT.stal, 25.6, 0.5, 0.5, true); W.g.add(box(0.5, 0.5, 0.4, M.alu, 24.4, 1.25, 0.5)); W.g.add(cyl(0.3, 0.3, 0.5, M.alu, 26.4, 1.25, 0.5, null));
  // skrzydło wschodnie: izba zatrzymań i zbrojownia
  const hS = 3.2;
  sufit(W.g, 30, 5, 44, 20, hS, MAT.sufit);
  podloga(W.g, 30, 5, 44, 12.5, lam('#8a8a84'), 2.0, 0.002); podloga(W.g, 30, 12.5, 44, 20, lam('#7a826e'), 2.0, 0.002);
  sciana(W, 30, 5, 44, 5, R.cela, null, null, hS);
  sciana(W, 44, 5, 44, 12.5, null, R.cela, [{ c: 6.4, w: 0.7, y0: 2.0, y1: 2.5 }], hS);
  sciana(W, 44, 12.5, 44, 20, null, R.bron, null, hS);
  sciana(W, 30, 12.5, 44, 12.5, R.bron, R.cela, null, hS);
  sciana(W, 30, 20, 44, 20, null, R.bron, null, hS);
  // kraty cel
  for (let z = 5.3; z <= 12.3; z += 0.35) { const b = box(0.05, 2.3, 0.05, M.metal, 40, 1.15, z, W.g); void b; }
  box(0.08, 0.08, 7.2, M.metal, 40, 2.3, 8.9, W.g); box(0.08, 0.08, 7.2, M.metal, 40, 0.1, 8.9, W.g);
  for (const z of [7.5, 10.0]) box(4.0, 2.3, 0.1, lam('#8a8a84'), 42, 1.15, z, W.g);
  for (const z of [6.3, 8.8, 11.3]) box(1.9, 0.12, 0.7, DR('#6a4a2e'), 43.0, 0.45, z, W.g);
  kol(W, 39.6, 5, 40.4, 12.5);
  // zbrojownia: lada z kratą i stojaki na broń
  mebel(W, 0.7, 1.05, 6.8, lam('#4a5a6a'), 40, 0.52, 16.3, true);
  for (let z = 13.1; z <= 19.5; z += 0.4) box(0.04, 1.2, 0.04, M.metal, 40, 1.65, z, W.g);
  for (let k = 0; k < 6; k++) { box(0.12, 1.0, 0.5, M.ciemny, 43.5, 1.1, 13.4 + k * 1.0, W.g); box(0.1, 0.1, 0.5, lam('#6a4a2e'), 43.4, 1.3, 13.4 + k * 1.0, W.g); }
  for (let k = 0; k < 4; k++) mebel(W, 0.5, 1.0, 0.7, lam('#4b5a37'), 33 + k * 1.3, 0.5, 19.4, true);
  for (let k = 0; k < 5; k++) W.g.add(box(0.5, 0.2, 0.35, lam('#6a6a40'), 41.8, 0.9, 13.0 + k * 0.6));
  W.swiatla.push([8, 3.8, 12], [22, 3.8, 12], [4, 2.6, 2.5], [18, 2.6, 2.5]);
  W.kolStat = W.kol.length;
  punktW(W, 'k_dyzurka', 'Dyżurka komendy', 7, 12.0, 0, 'dyżurny, zgłoszenia, książka dyżurów', { d: 1.6 });
  punktW(W, 'k_naczelnik', 'Gabinet komendanta', 3.5, 1.4, 0, 'raport o awans, rozmowa z komendantem', { d: 1.6 });
  punktW(W, 'k_kancelaria', 'Kancelaria komendy', 10.5, 1.4, 0, 'urlop, przepustka, wnioski, rozkazy', { d: 1.6 });
  punktW(W, 'k_pop', 'Komitet PZPR w komendzie', 17.5, 1.5, 0, 'organizacja partyjna w MO', { d: 1.6 });
  punktW(W, 'k_stolowka', 'Stołówka komendy', 25.6, 1.2, 0, 'obiady dla funkcjonariuszy', { d: 1.6 });
  punktW(W, 'k_izba', 'Izba zatrzymań (dołek)', 38.6, 8.9, -Math.PI / 2, 'zatrzymani, protokoły, sprawy z urzędu', { d: 1.5 });
  punktW(W, 'k_bron', 'Zbrojownia', 38.6, 16.3, -Math.PI / 2, 'broń służbowa, pałki, amunicja', { d: 1.5 });
  punktW(W, 'k_brama', 'Wejście do komendy – wyjście', 15, 19.6, Math.PI, 'wyjście na miasto', { d: 1.8 });
  return W;
}
function kol(W, x0, z0, x1, z1) { S.WN_POM.kolizja(W, x0, z0, x1, z1); }

let kluczK = '';
function wyposazKomende(st) {
  const P = S.WN_POM, W = P.WN.komenda; if (!W) return;
  P.czyscDyn(W);
  const g = W.dynGrupa;
  const mo = (x, z, rot, o) => P.postac(g, Object.assign({ x, z, rot, ubranie: MUND[0], spodnie: MUND[1], czapka: MUND[2] }, o || {}));
  for (const [c, t] of [[3.5, 'KOMENDANT'], [10.5, 'KANCELARIA'], [17.5, 'POP PZPR'], [25.5, 'STOŁÓWKA']]) {
    const s = szyld(t, 0.28, { tlo: '#1b3c8a', kolor: '#fff', szer: Math.min(3.0, t.length * 0.17 + 0.4) }); s.position.set(c, 2.45, 5.17); g.add(s);
  }
  let txt = 'MO – SŁUŻBA NARODOWI', tlo = '#1b3c8a';
  if (st.stan_wojenny) { txt = 'STAN WOJENNY – KOMENDA W PEŁNEJ GOTOWOŚCI'; tlo = '#4b5a37'; }
  else if (st.rok >= 1989) { txt = 'POLICJA? NIE – JESZCZE MILICJA OBYWATELSKA'; tlo = '#2a3a5a'; }
  const h = szyld(txt, 0.6, { tlo, kolor: '#fff', szer: Math.min(24, txt.length * 0.34 + 2), fs: 48 }); h.position.set(15, 3.5, 5.17); g.add(h);
  // ludzie
  mo(3.5, 0.7, 0, { siedzi: true, czapka: '#2e3c5a', wlosy: '#6a6a6a' });                  // komendant
  mo(10.5, 0.7, 0, { siedzi: true, okulary: true });                                       // pisarz
  P.postac(g, { x: 17.5, z: 0.7, rot: 0, siedzi: true, ubranie: '#3a3a42', wlosy: '#2a2a2a' });   // sekretarz POP
  P.postac(g, { x: 25.6, z: 0.9, rot: 0, ubranie: '#e8e8e0', chustka: '#c8c8c0' });              // kucharka
  mo(5.4, 10.6, 0, { siedzi: true });                                                      // dyżurny
  mo(20, 14, 2.6, {}); mo(21, 14.7, -2.2, { rece: true });                                 // koledzy w holu
  P.postac(g, { x: 9, z: 17.1, rot: Math.PI, siedzi: true, ubranie: '#6a5a4a' });          // zatrzymany na ławce
  P.postac(g, { x: 43.0, z: 8.8, rot: -Math.PI / 2, siedzi: true, ubranie: '#7a6a5a' });    // w celi
  mo(41.5, 16.3, -Math.PI / 2, { czapka: null, kask: '#2a3a5a' });                          // zbrojmistrz
  mo(2.2, 12, Math.PI / 2, {});
  if (st.stan_wojenny) {
    for (let k = 0; k < 3; k++) mo(26 + k * 1.1, 8 + (k % 2), Math.PI, { kask: '#1f2a1a', ubranie: '#2e3820', spodnie: '#2e3820', czapka: null, rece: true });
    for (let k = 0; k < 3; k++) box(0.6, 0.9, 0.04, lam('#bcc4c8', { transparent: true, opacity: 0.7 }), 25 + k * 1.1, 0.5, 6.4, g);
    const ob = szyld('OBWIESZCZENIE – GODZINA MILICYJNA 22:00–6:00', 0.4, { tlo: '#f0ece0', kolor: '#1a1a1a', szer: 4.4 }); ob.position.set(0.1, 1.6, 15); ob.rotation.y = Math.PI / 2; g.add(ob);
  }
  const fl = new T.Group(); box(0.9, 0.3, 0.02, M.bialy, 0.45, 0.15, 0, fl); box(0.9, 0.3, 0.02, lam('#c8202a'), 0.45, -0.15, 0, fl); fl.position.set(19.3, 2.2, 0.3); g.add(fl);
  const pz = szyld('PZPR', 0.4, { tlo: '#a31f1f', kolor: '#fff', szer: 1.2 }); pz.position.set(17.5, 2.1, 0.08); g.add(pz);
  W.dyn = null;
}

S.budujKomende = function () { budujKomendeWnetrze(); dekoracjeZewn(); };
S.stanKomendy = function (st) {
  const rola = S.rola ? S.rola(st) : 'cywil';
  const p = S.PUNKTY.find(q => q.id === 'mo');
  if (p) {
    if (!p._bazowa) p._bazowa = { nazwa: p.nazwa, opis: p.opis };
    if (rola === 'mo') { p.nazwa = 'Komenda Miejska MO'; p.opis = 'dyżurka, komendant, izba zatrzymań, zbrojownia, stołówka'; p.wejscie = 'komenda'; }
    else { p.nazwa = p._bazowa.nazwa; p.opis = p._bazowa.opis; delete p.wejscie; }
  }
  const k = [rola, st.stan_wojenny, st.rok >= 1989].join('|');
  if (k !== kluczK) { kluczK = k; wyposazKomende(st); }
};
})();
