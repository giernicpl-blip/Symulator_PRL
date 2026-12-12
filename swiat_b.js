/* Symulator PRL 3D – część B: plan osiedla, stan świata, pętla, sterowanie. */
(function () {
'use strict';
const T = THREE, S = window.Swiat, M = S.M;
const { box, cyl, szyld, budynek, przyczep, drzwi, naFroncie, lam, plaszczyzna } = S;
const rnd = S._rnd, pick = S._pick;

const PUNKTY = S.PUNKTY = [];     // miejsca, do których można wejść
const MAPA = S.MAPA = [];         // prostokąty na mapę 2D
const DRZWI_SKLEPOW = S.DRZWI_SKLEPOW = {};
function punkt(id, nazwa, p, opis) { PUNKTY.push({ id, nazwa, x: p.x, z: p.z, rot: p.rot, opis: opis || '' }); }
function naMape(b, nazwa, kolor) { MAPA.push({ x: b.x - b.w / 2, z: b.z - b.d / 2, w: b.w, d: b.d, nazwa, kolor }); }

/* Pas ulicy / chodnika / trawnika */
function pas(x0, z0, x1, z1, mat, y, rep) {
  const w = x1 - x0, d = z1 - z0;
  const m = plaszczyzna(w, d, mat.clone ? mat : mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  if (mat.map && rep) {
    m.material = mat.clone();
    m.material.map = mat.map.clone(); m.material.map.needsUpdate = true;
    m.material.map.repeat.set(w / rep, d / rep);
    (S._kopie = S._kopie || []).push(m.material);
  }
  S.scena.add(m);
  return m;
}

function sklepowyPawilon() {
  const b = { x: -40, z: -20, w: 44, d: 12, h: 4.6 };
  budynek(Object.assign({ kolor: '#c9c3b5', fas: { witryna: true, parter: 4.6, fh: 10 } }, b));
  const fascia = box(b.w + 0.2, 0.95, 0.5, lam('#d8d2c2'), b.x, 5.0, b.z + b.d / 2 + 0.25); S.scena.add(fascia);
  box(b.w + 2, 0.15, 2.0, M.beton, b.x, 4.5, b.z + b.d / 2 + 1.0, S.scena);       // daszek
  const sklepy = [
    ['spozywczy', 'Sklep spożywczy „Społem”', -16, 'SPOŁEM • SPOŻYWCZY', '#a31f1f', '#fff'],
    ['miesny', 'Sklep mięsny', -5, 'MIĘSO • WĘDLINY', '#7d1d27', '#fff'],
    ['rybny', 'Sklep rybny', 6, 'CENTRALA RYBNA', '#1f5a7a', '#fff'],
    ['monopolowy', 'Sklep monopolowy', 17, 'MONOPOLOWY', '#2d4a2d', '#f2e6b0'],
  ];
  for (const [id, nazwa, wz, napis, tlo, kol] of sklepy) {
    const p = drzwi(b, 'S', wz, { mat: M.szyba });
    const s = szyld(napis, 0.72, { tlo, kolor: kol, szer: 9.4, neon: true });
    przyczep(s, b, 'S', wz, 5.0, 0.52);
    punkt(id, nazwa, p);
    DRZWI_SKLEPOW[id] = { x: p.x, z: p.z - 1.4, rot: p.rot, kier: wz < 0 ? 1 : -1 };
  }
  naMape(b, 'Pawilon handlowy', '#c9a46a');
}

function budynki() {
  sklepowyPawilon();
  // kiosk „Ruch”
  { const g = new T.Group(); box(2.8, 2.3, 2.2, lam('#cdb26b'), 0, 1.15, 0, g); box(3.2, 0.2, 2.6, M.beton, 0, 2.4, 0, g);
    box(2.3, 0.9, 0.05, M.szyba, 0, 1.5, 1.11, g);
    const s = szyld('RUCH', 0.45, { tlo: '#c9a227', kolor: '#7a1a1a', szer: 2.6 }); s.position.set(0, 2.05, 1.13); g.add(s);
    for (let i = 0; i < 5; i++) { const gz = plaszczyzna(0.35, 0.45, lam(pick(['#e8d8b0', '#d8e0e8', '#f0c8b0', '#c8d8b8']))); gz.position.set(-1.0 + i * 0.5, 1.45, 1.14); g.add(gz); }
    g.position.set(-16, 0, -10.0); S.scena.add(g);
    S.KOLIZJE.push([-17.6, -11.3, -14.4, -8.7]);
    punkt('kiosk', 'Kiosk „Ruch” i kolektura Totalizatora', { x: -16, z: -7.6, rot: 0 });
    DRZWI_SKLEPOW.kiosk = { x: -16, z: -8.4, rot: 0, kier: -1 };
    MAPA.push({ x: -17.4, z: -11.1, w: 2.8, d: 2.2, nazwa: 'Ruch', kolor: '#cdb26b' }); }
  // Dom Towarowy
  { const b = { x: -96, z: -28, w: 40, d: 28, h: 14 };
    budynek(Object.assign({ kolor: '#d6d0c0', fas: { witryna: true, parter: 4.5, fh: 4.2, ww: 3.2, wh: 2.6, ws: 4, swiatla: 0.75 } }, b));
    const p = drzwi(b, 'S', 0, { mat: M.szyba, w: 3.2, daszek: true });
    przyczep(szyld('DOM TOWAROWY «CENTRUM»', 1.4, { tlo: '#1a1a1a', kolor: '#ff5a4a', neon: true, szer: 22 }), b, 'S', 0, 11.6, 0.1);
    punkt('dt', 'Dom Towarowy „Centrum”', p, 'RTV, AGD, meble – i listy społeczne');
    DRZWI_SKLEPOW.dt = { x: p.x, z: p.z - 1.4, rot: p.rot, kier: 1 };
    naMape(b, 'Dom Towarowy', '#d6d0c0'); }
  // Apteka, PKO, Poczta
  const kam = (id, nazwa, b, kolor, napis, tlo, kol, opis) => {
    budynek(Object.assign({ kolor, fas: { fh: 3.4, ws: 3.4, parter: 3.8, witryna: true, ww: 1.4, wh: 1.7 } }, b));
    const p = drzwi(b, 'S', 0, { daszek: true });
    przyczep(szyld(napis, 0.8, { tlo, kolor: kol, neon: true, szer: Math.min(b.w - 1, napis.length * 0.62 + 1.5) }), b, 'S', 0, 4.4, 0.08);
    punkt(id, nazwa, p, opis);
    naMape(b, nazwa.split(' –')[0], kolor);
    return p;
  };
  const pa = kam('apteka', 'Apteka', { x: 23, z: -21, w: 14, d: 14, h: 9 }, '#c7b89a', 'APTEKA', '#1f6b3a', '#fff');
  DRZWI_SKLEPOW.apteka = { x: pa.x, z: pa.z - 1.4, rot: pa.rot, kier: -1 };
  { const k = new T.Group(); box(0.9, 0.3, 0.1, lam('#2fbf5a'), 0, 0, 0, k); box(0.3, 0.9, 0.1, lam('#2fbf5a'), 0, 0, 0, k); k.position.set(29, 6.3, -13.9); S.scena.add(k); }
  kam('pko', 'PKO – Powszechna Kasa Oszczędności', { x: 42, z: -21, w: 16, d: 14, h: 10 }, '#b7b2a6', 'PKO  •  POWSZECHNA KASA OSZCZĘDNOŚCI', '#1d3f7a', '#fff', 'książeczki, wypłaty, wkłady');
  kam('poczta', 'Poczta i Urząd Telekomunikacji', { x: 63, z: -22, w: 18, d: 16, h: 11 }, '#c9a985', 'POCZTA • TELEGRAF • TELEFON', '#c9a227', '#3b2f2a', 'wniosek o telefon');
  // Pewex
  { const b = { x: 86, z: -20, w: 16, d: 12, h: 5 };
    budynek(Object.assign({ kolor: '#5c6670', fas: { witryna: true, parter: 5, fh: 10 } }, b));
    const p = drzwi(b, 'S', -3, { mat: M.szyba });
    przyczep(szyld('PEWEX', 1.1, { tlo: '#24543a', kolor: '#ffffff', neon: true, szer: 7 }), b, 'S', 2, 5.6, 0.1);
    przyczep(szyld('Przedsiębiorstwo Eksportu Wewnętrznego • sprzedaż za dewizy', 0.35, { tlo: '#24543a', kolor: '#e8f0e0', ramka: false, fs: 60 }), b, 'S', 0, 4.7, 0.08);
    punkt('pewex', 'Pewex', p, 'za dolary i bony – a obok cinkciarz');
    DRZWI_SKLEPOW.pewex = { x: p.x, z: p.z - 1.4, rot: p.rot, kier: -1 };
    naMape(b, 'Pewex', '#3d7a58'); }
  // Bar mleczny
  { const b = { x: 110, z: -20, w: 20, d: 12, h: 5 };
    budynek(Object.assign({ kolor: '#d9d2c0', fas: { witryna: true, parter: 5, fh: 10 } }, b));
    const p = drzwi(b, 'S', -4, { mat: M.szyba });
    przyczep(szyld('BAR MLECZNY', 0.9, { tlo: '#f2ede0', kolor: '#2a4a8a', szer: 9, neon: true }), b, 'S', 3, 5.6, 0.1);
    punkt('bar', 'Bar mleczny', p, 'pomidorowa, pyzy, naleśniki z serem');
    naMape(b, 'Bar mleczny', '#e0d8c0'); }
  // Bazar
  { const g = new T.Group();
    const kolory = ['#6d7f8a', '#8a6d4f', '#5a6e5a', '#8a5a5a', '#9a8a6a', '#6a6a8a'];
    for (let i = 0; i < 12; i++) { // „szczęki”
      const x = 20 + i * 4.2;
      box(3.8, 2.5, 2.6, lam(pick(kolory)), x, 1.25, -48, g);
      box(4.0, 0.12, 3.6, M.metal, x, 2.55, -47.4, g);
      box(3.4, 0.9, 0.6, M.drewno, x, 0.45, -46.3, g);
      for (let k = 0; k < 4; k++) box(0.5, 0.3, 0.4, lam(pick(['#c8502a', '#e0c040', '#7aa03a', '#d0d0c8', '#8a4a8a'])), x - 1.2 + k * 0.8, 1.05, -46.3, g);
    }
    for (let i = 0; i < 8; i++) { // stoły z parasolami
      const x = 22 + i * 6;
      box(2.4, 0.08, 1.2, M.drewno, x, 0.85, -39, g);
      for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.06, 0.85, 0.06, M.drewno, x + a * 1.1, 0.42, -39 + c * 0.5, g);
      for (let k = 0; k < 5; k++) box(0.35, 0.22, 0.3, lam(pick(['#c8502a', '#e0c040', '#7aa03a', '#e8e0d0', '#5a3a2a'])), x - 0.9 + k * 0.45, 1.0, -39, g);
      cyl(0.03, 0.03, 2.4, M.metal, x, 1.2, -39, g);
      const p = new T.Mesh(new T.ConeGeometry(1.7, 0.6, 8), lam(pick(['#b03030', '#3050a0', '#e0e0d0', '#309050', '#d0a030'])));
      p.position.set(x, 2.5, -39); g.add(p);
    }
    S.scena.add(g);
    const brama = new T.Group(); box(0.3, 4, 0.3, M.metal, 0, 2, -3, brama); box(0.3, 4, 0.3, M.metal, 0, 2, 3, brama);
    const s = szyld('TARGOWISKO MIEJSKIE', 0.8, { tlo: '#e8e0c8', kolor: '#7a1a1a', szer: 6.3 }); s.position.set(-0.2, 3.6, 0); s.rotation.y = -Math.PI / 2; brama.add(s);
    brama.position.set(15, 0, -42); S.scena.add(brama);
    punkt('bazar', 'Bazar – targowisko', { x: 13.5, z: -42, rot: -Math.PI / 2 }, '„prywatna inicjatywa” – wszystko bez kartek, ale drożej');
    MAPA.push({ x: 16, z: -50, w: 54, d: 16, nazwa: 'Bazar', kolor: '#b8935a' }); }
  // Dworzec PKS
  { const b = { x: 55, z: -80, w: 30, d: 16, h: 7 };
    budynek(Object.assign({ kolor: '#c8c2b0', fas: { witryna: true, parter: 4, fh: 3, ws: 3, ww: 2.4, wh: 1.4 } }, b));
    const p = drzwi(b, 'S', 0, { mat: M.szyba, w: 3, daszek: true });
    przyczep(szyld('DWORZEC PKS  •  ORBIS', 0.9, { tlo: '#e0d8c0', kolor: '#a31f1f', szer: 14, neon: true }), b, 'S', 0, 5.6, 0.1);
    punkt('pks', 'Dworzec PKS i biuro Orbis', p, 'wyjazdy na wieś, wczasy, saksy, wycieczki');
    for (let i = 0; i < 2; i++) { const a = S.auto('ikarus', '#e3dcc6'); a.position.set(76 + i * 4.5, 0, -82); S.scena.add(a); }
    naMape(b, 'Dworzec PKS', '#c8c2b0'); }
  // Polmozbyt
  { const b = { x: -102, z: -82, w: 32, d: 18, h: 7 };
    budynek(Object.assign({ kolor: '#cfcabd', fas: { witryna: true, parter: 7, fh: 10 } }, b));
    const p = drzwi(b, 'S', 6, { mat: M.szyba, w: 3 });
    przyczep(szyld('POLMOZBYT', 1.0, { tlo: '#1d3f7a', kolor: '#fff', szer: 9, neon: true }), b, 'S', -6, 7.7, 0.1);
    for (let i = 0; i < 3; i++) { const a = S.auto(pick(['maluch', 'polonez', 'fiat125'])); a.position.set(-112 + i * 7, 0, -78); a.rotation.y = 0.4; S.scena.add(a); }
    punkt('polmozbyt', 'Polmozbyt', p, 'przedpłaty, talony – i lata czekania');
    naMape(b, 'Polmozbyt', '#cfcabd'); }
  // Giełda samochodowa
  { for (let x = 88; x <= 126; x += 3) box(0.12, 1.4, 0.12, M.metal, x, 0.7, -70, S.scena);
    box(38, 0.05, 0.05, M.metal, 107, 1.3, -70, S.scena);
    const s = szyld('GIEŁDA SAMOCHODOWA', 0.7, { tlo: '#e8e0c8', kolor: '#222', szer: 7 }); s.position.set(100, 2.1, -69.9); S.scena.add(s);
    box(0.15, 2.6, 0.15, M.metal, 96.3, 1.3, -70, S.scena); box(0.15, 2.6, 0.15, M.metal, 103.7, 1.3, -70, S.scena);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { if (Math.random() < 0.25) continue; const a = S.auto(pick(['maluch', 'maluch', 'polonez', 'fiat125', 'syrena', 'trabant'])); a.position.set(92 + i * 5.6, 0, -78 - r * 12); a.rotation.y = Math.PI / 2 + rnd(-0.1, 0.1); S.scena.add(a); }
    punkt('gielda', 'Giełda samochodowa', { x: 100, z: -67.5, rot: Math.PI }, 'używane – drożej niż nowe!');
    MAPA.push({ x: 88, z: -122, w: 38, d: 52, nazwa: 'Giełda', kolor: '#a0a098' }); }

  // ---------------- południe: osiedle
  { const b = { x: -45, z: 28, w: 50, d: 12, h: 31 };
    budynek(Object.assign({ kolor: '#bfb8a8', fas: { plyta: true, fh: 2.8, ws: 3.6, ww: 1.6, wh: 1.4, parter: 0.6, pasy: { co: 2, od: 0, kolor: '#8a5a3a' }, swiatla: 0.45 } }, b));
    const klatki = [['A', -18], ['B', -6], ['C', 6], ['D', 18]];
    for (const [lit, wz] of klatki) {
      const p = drzwi(b, 'N', wz, { daszek: true });
      const s = szyld(lit, 0.5, { tlo: '#e8e4d8', kolor: '#1d3f7a', szer: 0.5 }); przyczep(s, b, 'N', wz, 2.95, 0.07);
      if (lit === 'B') punkt('blok', 'Twój blok – klatka B', p, 'dom: odpoczynek, telewizor, sen');
    }
    const t = szyld('ul. Świerczewskiego 12', 0.45, { tlo: '#1d3f7a', kolor: '#fff', szer: 4.4 }); przyczep(t, b, 'N', 0, 3.2, 0.07);
    naMape(b, 'Twój blok', '#e0b050'); }
  { const b = { x: -100, z: 30, w: 36, d: 12, h: 15 };
    budynek(Object.assign({ kolor: '#c9c0ae', fas: { plyta: true, fh: 2.8, ws: 3.6, ww: 1.6, wh: 1.4, parter: 0.6, pasy: { co: 3, od: 1, kolor: '#4e6e80' }, swiatla: 0.5 } }, b));
    const p = drzwi(b, 'N', 0, { daszek: true });
    punkt('blok2', 'Blok znajomych', p, 'odwiedziny, brydż, imieniny');
    naMape(b, 'Blok znajomych', '#c9c0ae'); }
  { // garaże
    const drzwiG = ['#5a6e5a', '#7a4a3a', '#4e5e7a', '#8a7a4a', '#6a6a6a'].map(k => M.blacha(k));
    for (let i = 0; i < 11; i++) { const x = -119 + i * 4.6; box(4.4, 2.4, 5, M.plama, x, 1.2, 47, S.scena);
      const dr = plaszczyzna(3.4, 2.0, pick(drzwiG)); dr.position.set(x, 1.0, 49.52); S.scena.add(dr); }
    S.KOLIZJE.push([-121.6, 44.2, -70.4, 49.8]);
    punkt('garaze', 'Garaże za blokiem', { x: -96, z: 51.2, rot: 0 }, 'tu się załatwia „lewe interesy”');
    MAPA.push({ x: -121.3, z: 44.5, w: 50.6, d: 5, nazwa: 'Garaże', kolor: '#a8a296' }); }
  { // ławka z emerytami, trzepak, piaskownica, śmietnik
    box(2.4, 0.08, 0.5, M.drewno, -31, 0.48, 17.5, S.scena); box(2.4, 0.5, 0.08, M.drewno, -31, 0.78, 17.8, S.scena);
    for (const dx of [-1, 1]) box(0.08, 0.48, 0.45, M.metal, -31 + dx, 0.24, 17.5, S.scena);
    punkt('lawka', 'Ławka pod blokiem', { x: -31, z: 15.6, rot: Math.PI }, 'emeryci wiedzą wszystko – i postoją za Ciebie w kolejce');
    for (const x of [-48, -46]) box(0.08, 1.6, 0.08, M.metal, x, 0.8, 40, S.scena);
    box(2.2, 0.08, 0.08, M.metal, -47, 1.6, 40, S.scena); box(2.0, 0.05, 0.05, M.metal, -47, 1.2, 40, S.scena);
    box(4, 0.3, 4, M.drewno, -34, 0.15, 40, S.scena); box(3.6, 0.32, 3.6, lam('#d9c99a'), -34, 0.16, 40, S.scena);
    for (let i = 0; i < 3; i++) box(1.2, 1.3, 1.0, M.metal, -60 + i * 1.4, 0.65, 40, S.scena); }
  // usługi po południowej stronie
  const front = (id, nazwa, b, kolor, napis, so, fas, opis) => {
    budynek(Object.assign({ kolor, fas: Object.assign({ fh: 3.4, ws: 3.4, parter: 3.6, ww: 1.5, wh: 1.6 }, fas || {}) }, b));
    const p = drzwi(b, 'N', 0, { daszek: true });
    przyczep(szyld(napis, so.wys || 0.8, Object.assign({ szer: Math.min(b.w - 1, napis.length * 0.6 + 1.5) }, so)), b, 'N', 0, so.y || 4.2, 0.08);
    punkt(id, nazwa, p, opis);
    naMape(b, nazwa.split(' –')[0], kolor);
    return p;
  };
  front('restauracja', 'Restauracja „Smakosz”', { x: 26, z: 21, w: 20, d: 14, h: 8 }, '#b9a58a', 'RESTAURACJA «SMAKOSZ»', { tlo: '#3a1414', kolor: '#ffcf5a', neon: true }, { witryna: true, parter: 3.8 }, 'schabowy z kapustą, setka i śledzik');
  front('przychodnia', 'Przychodnia rejonowa', { x: 50, z: 23, w: 18, d: 18, h: 10 }, '#d8d4c8', 'PRZYCHODNIA REJONOWA', { tlo: '#f0f0ea', kolor: '#1f5a8a' }, null, 'lekarz, L4, Polopiryna');
  front('urzad', 'Urząd Dzielnicy', { x: 75, z: 24, w: 20, d: 20, h: 14 }, '#a8a090', 'URZĄD DZIELNICY', { tlo: '#f0ece0', kolor: '#1a1a1a' }, { fh: 3.8 }, 'biuro pośrednictwa pracy');
  front('spoldzielnia', 'Spółdzielnia Mieszkaniowa', { x: 97, z: 21, w: 12, d: 14, h: 7 }, '#bcb4a2', 'SPÓŁDZIELNIA MIESZKANIOWA', { tlo: '#e8e0c8', kolor: '#3b2f2a', wys: 0.55, szer: 10.5 }, null, 'koperta dla prezesa, wkład dewizowy');
  front('mo', 'Komenda MO – Biuro Paszportowe', { x: 117, z: 22, w: 16, d: 16, h: 9 }, '#9aa0a0', 'MILICJA OBYWATELSKA', { tlo: '#ffffff', kolor: '#1b3c8a' }, null, 'wniosek o paszport');
  { const n = S.auto('nysa_mo'); n.position.set(112, 0, 11.3); n.rotation.y = Math.PI / 2; S.scena.add(n); }
  // flagi na urzędzie
  S.maszty = [];
  for (const dx of [-6, 6]) { const m = cyl(0.06, 0.06, 5, M.bialy, 75 + dx, 14 + 2.5, 13.6); S.scena.add(m);
    const f = new T.Group(); box(1.6, 0.5, 0.03, M.bialy, 0.8, 0.25, 0, f); box(1.6, 0.5, 0.03, lam('#c8202a'), 0.8, -0.25, 0, f); f.position.set(75 + dx, 18.4, 13.6); S.scena.add(f); }
  // przystanek, budka telefoniczna, słup ogłoszeniowy
  { const g = new T.Group(); box(4, 0.12, 1.6, M.metal, 0, 2.5, 0, g); box(4, 2.3, 0.05, lam('#8aa0a8', { transparent: true, opacity: 0.45 }), 0, 1.3, 0.75, g);
    for (const x of [-1.95, 1.95]) box(0.08, 2.5, 0.08, M.metal, x, 1.25, 0.7, g);
    box(2.6, 0.08, 0.4, M.drewno, 0, 0.5, 0.45, g);
    const s = szyld('MZK  7  •  23', 0.35, { tlo: '#f0e8d0', kolor: '#a31f1f', szer: 1.6 }); s.position.set(2.3, 2.3, 0); s.rotation.y = -Math.PI / 2; g.add(s);
    g.position.set(20, 0, 9.6); S.scena.add(g); }
  { const g = new T.Group(); box(1.0, 2.3, 1.0, lam('#c9521f'), 0, 1.15, 0, g); box(0.8, 1.2, 1.02, M.szyba, 0, 1.4, 0, g); box(1.02, 1.2, 0.8, M.szyba, 0, 1.4, 0, g);
    const s = szyld('TELEFON', 0.18, { tlo: '#c9521f', kolor: '#fff', szer: 0.85, ramka: false }); s.position.set(0, 2.15, 0.52); g.add(s);
    g.position.set(-8.6, 0, 10.4); S.scena.add(g); S.KOLIZJE.push([-9.4, 9.6, -7.8, 11.2]); }
  { S.slup = cyl(0.65, 0.65, 3.2, M.bialy, 9.6, 1.6, -9.6); S.scena.add(S.slup); S.KOLIZJE.push([8.8, -10.4, 10.4, -8.8]);
    const k = cyl(0.8, 0.7, 0.3, M.metal, 9.6, 3.35, -9.6); S.scena.add(k); }
  // tabliczki z nazwami ulic
  { const s1 = szyld('ul. gen. K. Świerczewskiego', 0.35, { tlo: '#1d3f7a', kolor: '#fff', szer: 3.4 }); s1.position.set(12.5, 2.6, -12.6); S.scena.add(s1);
    const s2 = szyld('al. Zwycięstwa', 0.35, { tlo: '#1d3f7a', kolor: '#fff', szer: 2.0 }); s2.position.set(13.8, 2.2, -12.6); s2.rotation.y = -Math.PI / 2; S.scena.add(s2);
    box(0.08, 3, 0.08, M.metal, 12.5, 1.5, -12.7, S.scena); }

  // ---------------- za ul. Osiedlową
  { // park
    for (let z = 70; z < 122; z += 9) for (let x = -58; x < -10; x += 7) if (Math.abs(x + 35) > 4 && Math.abs(z - 95) > 4) S._drzewa.push([x + rnd(-2, 2), z + rnd(-2, 2), rnd(0.9, 1.3)]);
    pas(-37, 64, -33, 122, M.chodnik, 0.02, 2); pas(-60, 93, -10, 97, M.chodnik, 0.02, 2);
    box(3, 1.2, 3, M.beton, -35, 0.6, 95, S.scena); box(1.4, 6, 1.4, lam('#b8b0a0'), -35, 4.2, 95, S.scena);
    const gw = new T.Mesh(new T.OctahedronGeometry(0.9, 0), M.czerwony); gw.position.set(-35, 7.9, 95); S.scena.add(gw);
    S.KOLIZJE.push([-36.8, 93.2, -33.2, 96.8]);
    for (const [x, z] of [[-39, 80], [-31, 80], [-39, 108], [-31, 108]]) { box(2, 0.08, 0.5, M.drewno, x, 0.48, z, S.scena); box(2, 0.45, 0.08, M.drewno, x, 0.75, z + (x < -35 ? 0 : 0), S.scena); }
    const s = szyld('PARK MIEJSKI', 0.6, { tlo: '#2d4a2d', kolor: '#f0e8c8', szer: 4 }); s.position.set(-35, 2.6, 64.8); S.scena.add(s);
    box(0.1, 2.3, 0.1, M.metal, -37, 1.15, 64.9, S.scena); box(0.1, 2.3, 0.1, M.metal, -33, 1.15, 64.9, S.scena);
    punkt('park', 'Park miejski', { x: -35, z: 63.6, rot: 0 }, 'spacery, randki, ławki');
    MAPA.push({ x: -62, z: 66, w: 54, d: 56, nazwa: 'Park', kolor: '#7a9a5a' }); }
  { // działki ROD
    for (let x = -124; x <= -68; x += 2.5) box(0.08, 1.1, 0.08, M.drewno, x, 0.55, 66.5, S.scena);
    box(56, 0.06, 0.04, M.drewno, -96, 0.95, 66.5, S.scena);
    for (let i = 0; i < 8; i++) { const x = -118 + (i % 4) * 14, z = 78 + Math.floor(i / 4) * 24;
      box(3.2, 2.2, 2.6, lam(pick(['#8a6a4a', '#6a7a5a', '#9a8a6a', '#5a6a7a'])), x, 1.1, z, S.scena);
      const d = new T.Mesh(new T.ConeGeometry(2.6, 1.2, 4), lam('#6b3a2a')); d.rotation.y = Math.PI / 4; d.position.set(x, 2.8, z); S.scena.add(d);
      for (let k = 0; k < 3; k++) S._drzewa.push([x + rnd(-5, 5), z + rnd(5, 10), rnd(0.55, 0.75)]);
      for (let k = 0; k < 6; k++) box(0.5, 0.25, 4, lam('#5a4a32'), x - 4 + k * 1.2, 0.12, z - 6, S.scena); }
    const s = szyld('ROD «JUTRZENKA»', 0.55, { tlo: '#e8e0c8', kolor: '#2d4a2d', szer: 4 }); s.position.set(-96, 2.2, 66.3); S.scena.add(s);
    punkt('dzialki', 'Ogródki działkowe ROD', { x: -96, z: 64.2, rot: 0 }, 'pomidory, altanka, grill i ploteczki');
    MAPA.push({ x: -125, z: 66, w: 57, d: 58, nazwa: 'Działki', kolor: '#8aa060' }); }
  { // kościół
    const b = { x: 28, z: 92, w: 16, d: 30, h: 14 };
    budynek(Object.assign({ kolor: '#a5523a', dachMat: lam('#7a4a3a'), fas: { cegla: true, fh: 7, ws: 5, ww: 1.4, wh: 4.2, parter: 1.5, swiatla: 0.3, ramy: '#c8bfa8' } }, b));
    const ksz = new T.Shape(); ksz.moveTo(-8.6, 0); ksz.lineTo(8.6, 0); ksz.lineTo(0, 7); ksz.lineTo(-8.6, 0);
    const dg = new T.ExtrudeGeometry(ksz, { depth: 30.4, bevelEnabled: false }); dg.translate(0, 0, -15.2);
    const ceg = S.foto('cegla', [0.45, 0.45]); const dach = new T.Mesh(dg, [lam('#7a4a3a'), ceg ? lam('#ffffff', { map: ceg }) : lam('#d9d1bf')]); dach.position.set(28, 14.2, 92); S.scena.add(dach);
    const wb = { x: 28, z: 74, w: 7, d: 7, h: 34 };
    budynek(Object.assign({ kolor: '#a5523a', attyka: false, fas: { cegla: true, fh: 8, ws: 7, ww: 1.2, wh: 3, parter: 6, swiatla: 0.1 } }, wb));
    const h = new T.Mesh(new T.ConeGeometry(4.6, 10, 4), lam('#4a6a5a')); h.rotation.y = Math.PI / 4; h.position.set(28, 39, 74); S.scena.add(h);
    box(0.25, 2.4, 0.25, M.zolty, 28, 45.2, 74, S.scena); box(1.3, 0.25, 0.25, M.zolty, 28, 45.6, 74, S.scena);
    const p = drzwi(wb, 'N', 0, { w: 2.4, h: 3.4, mat: M.drewno });
    punkt('kosciol', 'Kościół parafialny', p, 'msza, pielgrzymki – i bibuła w zakrystii');
    naMape(b, 'Kościół', '#d9d1bf'); MAPA.push({ x: 24.5, z: 70.5, w: 7, d: 7, nazwa: '', kolor: '#d9d1bf' }); }
  front('kino', 'Kino „Wisła”', { x: 60, z: 76, w: 22, d: 20, h: 11 }, '#bcb2a0', 'KINO «WISŁA»', { tlo: '#111111', kolor: '#7ad7ff', neon: true, wys: 1.1, y: 6 }, { fh: 20, parter: 4, witryna: true }, 'seanse 16:00, 18:00, 20:00');
  front('domkultury', 'Dom Kultury', { x: 100, z: 78, w: 36, d: 22, h: 10 }, '#d0c6ae', 'DOM KULTURY', { tlo: '#a31f1f', kolor: '#fff' }, { fh: 4.4, ws: 4, ww: 3, wh: 2.4, parter: 1 }, 'dancingi, wesela, koło gospodyń');
  S.plakatyKino = [];
  for (const dx of [-7, 7]) { const p = plaszczyzna(2.4, 3.2, lam('#d0c0a0')); p.position.set(60 + dx, 2.2, 65.93); p.rotation.y = Math.PI; S.scena.add(p); S.plakatyKino.push(p); }
}

/* -------------------------------------------------------------- jednostka wojskowa (ścieżka żołnierza zawodowego) */
function jednostkaWojskowa(add, L) {
  // dwa bloki koszar
  for (let i = 0; i < 2; i++) {
    const w = 34, h = 10, d = 12, x = -54 + i * 42, z = -116;
    const f = S.fasada(w, h, { kolor: '#b4ae90', fh: 3.3, ws: 3.2, ww: 1.8, wh: 1.5, parter: 1, swiatla: 0.4 });
    const mat = new T.MeshLambertMaterial({ map: f.map, emissive: new T.Color('#ffd890'), emissiveMap: f.emi, emissiveIntensity: 0 }); S.OKNA_MAT.push(mat);
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), [M.beton, M.beton, M.dach, M.beton, mat, mat]); m.position.set(x, h / 2, z); add(m);
  }
  // wiaty parku sprzętu z ciężarówkami Star 266
  for (let i = 0; i < 2; i++) {
    const x0 = -66 + i * 22;
    add(box(20, 0.3, 8, L('#5a5e52'), x0 + 10, 4.2, -96));
    for (const sx of [0, 10, 20]) for (const sz of [-99.8, -92.2]) add(box(0.25, 4.2, 0.25, M.metal, x0 + sx, 2.1, sz));
    for (let k = 0; k < 3; k++) {
      const t = new T.Group(), o = L('#4b5a37');
      box(2.4, 1.8, 2.0, o, 0, 1.7, 2.6, t); box(2.4, 0.5, 5.2, L('#3a3a32'), 0, 0.85, -0.4, t); box(2.5, 1.6, 4.6, L('#5a6a40'), 0, 2.2, -0.9, t);
      box(2.0, 0.7, 0.05, M.szyba, 0, 2.2, 3.61, t);
      for (const [wx, wz] of [[-1.15, 2.4], [1.15, 2.4], [-1.15, -1.6], [1.15, -1.6], [-1.15, -2.7], [1.15, -2.7]]) { const kk = cyl(0.5, 0.5, 0.35, M.ciemny, wx, 0.5, wz, t); kk.rotation.z = Math.PI / 2; }
      t.position.set(x0 + 3.5 + k * 6.5, 0, -96); add(t);
    }
  }
  // plac apelowy z trybunką
  add(box(26, 0.04, 9, L('#8a8a82'), -38, 0.03, -80 + 0));
  add(box(6, 0.8, 2.5, L('#7a7a70'), -38, 0.4, -84.5));
  const h = szyld('LUDOWE WOJSKO POLSKIE – NA STRAŻY POKOJU', 0.7, { tlo: '#a31f1f', kolor: '#fff', szer: 15, fs: 56 });
  h.position.set(-54, 8.6, -109.9); add(h);
  // płot z drutem kolczastym od tyłu i boków
  for (let x = -72; x <= 12; x += 3) add(box(0.12, 2.6, 0.12, M.metal, x, 1.3, -126));
  for (let z = -126; z <= -71; z += 3) { add(box(0.12, 2.6, 0.12, M.metal, -72, 1.3, z)); add(box(0.12, 2.6, 0.12, M.metal, 12, 1.3, z)); }
  for (const y of [2.0, 2.4]) { add(box(84, 0.03, 0.03, M.metal, -30, y, -126)); add(box(0.03, 0.03, 55, M.metal, -72, y, -98.5)); add(box(0.03, 0.03, 55, M.metal, 12, y, -98.5)); }
}

/* -------------------------------------------------------------- zakład pracy (zależny od miasta) */
let grZaklad = null;
S.ustawMiasto = function (miasto, zaklad, wojsko) {
  if (grZaklad) { S.scena.remove(grZaklad); }
  grZaklad = new T.Group();
  const add = (m) => { grZaklad.add(m); return m; };
  const L = (c) => lam(c);
  S.jednostka = !!wojsko;
  if (wojsko) jednostkaWojskowa(add, L);
  // hale z dachem szedowym
  if (!wojsko) for (let i = 0; i < 2; i++) {
    const x0 = -70 + i * 42, g = new T.Group();
    box(38, 10, 36, L(i ? '#a8a294' : '#b3ad9e'), 19, 5, 0, g);
    for (let k = 0; k < 6; k++) { const s = box(38.2, 0.25, 6.6, L('#7a7a76'), 19, 11.4, -15 + k * 6); s.rotation.x = 0.42; g.add(s); box(38, 2.6, 0.08, M.szyba, 19, 11.3, -12.2 + k * 6, g); }
    for (let k = 0; k < 8; k++) box(3, 4, 0.06, M.szyba, 2 + k * 4.6, 6, 18.03, g);
    g.position.set(x0, 0, -106); add(g);
  }
  S.KOLIZJE_ZAKLAD = [[-72, -126, 12, -86]];
  // budynek dyrekcji z bramą
  const b = { x: -30, z: -78, w: 30, d: 12, h: 12 };
  const adm = new T.Group();
  const f = S.fasada(b.w, b.h, { kolor: wojsko ? '#a9a98a' : '#b9b2a2', fh: 3.4, ws: 3, ww: 2, wh: 1.6, parter: 1, swiatla: 0.35 });
  const mat = new T.MeshLambertMaterial({ map: f.map, emissive: new T.Color('#ffd890'), emissiveMap: f.emi, emissiveIntensity: 0 }); S.OKNA_MAT.push(mat);
  const mb = new T.Mesh(new T.BoxGeometry(b.w, b.h, b.d), [M.beton, M.beton, M.dach, M.beton, mat, mat]); mb.position.set(b.x, b.h / 2, b.z); add(mb);
  const brama = plaszczyzna(4.4, 3.2, wojsko ? lam('#3d5a2c') : M.metal); brama.position.set(b.x, 1.6, b.z + b.d / 2 + 0.06); add(brama);
  if (wojsko) {   // orzeł na bramie, wartownia, szlaban, maszt z flagą
    for (const sx of [-1, 1]) { const g = new T.Mesh(new T.CircleGeometry(0.55, 20), lam('#c8202a')); g.position.set(b.x + sx * 1.1, 1.9, b.z + b.d / 2 + 0.08); add(g); }
    const sx0 = b.x + 7, sz0 = b.z + b.d / 2 + 3;
    add(box(2.4, 2.6, 2.2, L('#7a8060'), sx0 + 3, 1.3, sz0 - 0.4)); add(box(2.0, 0.8, 0.05, M.szyba, sx0 + 3, 1.7, sz0 + 0.72));
    add(box(2.7, 0.15, 2.5, L('#4b5a37'), sx0 + 3, 2.68, sz0 - 0.4));
    for (let k = 0; k < 6; k++) add(box(0.9, 0.14, 0.14, k % 2 ? M.bialy : M.czerwony, sx0 - 2.5 + k * 0.9, 1.0, sz0 + 0.3));
    add(box(0.3, 1.1, 0.3, L('#4a4a4a'), sx0 - 3.1, 0.55, sz0 + 0.3));
    const wart = { ubranie: '#4b5a37', spodnie: '#3d4a2c', czapka: '#3d4a2c' };
    if (S.postac) S.postac(grZaklad, Object.assign({ x: sx0 + 1.4, z: sz0 + 1.0, rot: 0 }, wart));
    const mx = b.x - 9, mz = b.z + b.d / 2 + 4;
    cyl(0.09, 0.12, 11, M.metal, mx, 5.5, mz, grZaklad);
    add(box(0.02, 0.8, 2.4, M.bialy, mx, 10.4, mz + 1.25)); add(box(0.02, 0.8, 2.4, M.czerwony, mx, 9.6, mz + 1.25));
  }
  const napis = wojsko ? szyld(zaklad.toUpperCase(), 0.9, { tlo: '#3d4a2c', kolor: '#ffffff', szer: Math.min(29, zaklad.length * 0.55 + 2), fs: 72 })
    : szyld(zaklad.toUpperCase(), 0.9, { tlo: '#e8e2d2', kolor: '#a31f1f', szer: Math.min(29, zaklad.length * 0.55 + 2), fs: 72 });
  napis.position.set(b.x, b.h - 1.2, b.z + b.d / 2 + 0.08); add(napis);
  S.transparentZaklad = { x: b.x, y: 6.4, z: b.z + b.d / 2 + 0.1 };
  // płot
  for (let x = -72; x <= 12; x += 3) if (Math.abs(x - b.x) > 16) box(0.1, 2.2, 0.1, M.metal, x, 1.1, -70.5, grZaklad);
  add(box(32, 0.08, 0.06, M.metal, -72 + 16 + 0, 2.0, -70.5)).position.x = -56;
  add(box(26, 0.08, 0.06, M.metal, 0, 2.0, -70.5)).position.x = -1;
  // charakterystyczny element miasta
  if (wojsko) { /* jednostka – bez hal i komina zakładu */ }
  else if (miasto === 'Gdańsk') {
    for (const [x, z, k] of [[-8, -118, '#c8a020'], [8, -100, '#b03020']]) { const d = new T.Group();
      box(1.2, 34, 1.2, L(k), 0, 17, 0, d); box(1.5, 1.5, 26, L(k), 0, 34, 6, d); box(2.5, 2.5, 3, L(k), 0, 33, -4, d);
      cyl(0.04, 0.04, 14, M.metal, 0, 27, 18, d); d.position.set(x, 0, z); d.rotation.y = 0.5; add(d); }
  } else if (miasto === 'Katowice') {
    const d = new T.Group(); const k = L('#5a5a5a');
    for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) { const n = box(0.5, 32, 0.5, k, x * 0.6, 16, z * 0.6, d); }
    for (let y = 4; y < 32; y += 5) box(4.2, 0.3, 4.2, k, 0, y, 0, d);
    for (const s of [-1.2, 1.2]) { const kolo = new T.Mesh(new T.TorusGeometry(2.4, 0.18, 6, 18), k); kolo.position.set(s, 33, 0); kolo.rotation.y = Math.PI / 2; d.add(kolo); }
    const z1 = box(0.4, 0.4, 26, k, 0, 22, 11, d); z1.rotation.x = 0.85;
    d.position.set(-50, 0, -112); add(d);
    const h = box(14, 6, 8, L('#2a2a2a'), -20, 3, -122); add(h);
  } else if (miasto === 'Warszawa') {
    const s = szyld('FSO', 4, { tlo: '#1d3f7a', kolor: '#fff', szer: 10 }); s.position.set(-51, 13.5, -87.9); add(s);
    for (let i = 0; i < 5; i++) { const a = S.auto(i % 2 ? 'polonez' : 'fiat125'); a.position.set(-60 + i * 5, 0, -86 + 3); add(a); }
  } else {
    const s = szyld('Ł', 3, { tlo: '#1a1a1a', kolor: '#c9a227', szer: 3 }); s.position.set(-51, 13, -87.9); add(s);
  }
  // komin (w jednostce – niski komin kotłowni)
  const k = new T.Group();
  const nk = wojsko ? 3 : 9;
  for (let i = 0; i < nk; i++) cyl(1.9 - i * 0.07, 1.95 - i * 0.07, 5, wojsko ? M.beton : i % 2 ? M.czerwony : M.bialy, 0, 2.5 + i * 5, 0, k);
  k.position.set(-64, 0, -120); add(k);
  S.komin = new T.Vector3(-64, nk * 5 + 1, -120);
  S.scena.add(grZaklad);
  S.KOLIZJE_DYN = [[b.x - b.w / 2 - 0.3, b.z - b.d / 2 - 0.3, b.x + b.w / 2 + 0.3, b.z + b.d / 2 + 0.3], [-72, -126, 12, -86]];
  const i = PUNKTY.findIndex(p => p.id === 'zaklad');
  const pz = { id: 'zaklad', nazwa: zaklad, x: b.x, z: b.z + b.d / 2 + 2.2, rot: 0, opis: wojsko ? 'brama jednostki – dowódca, kwatermistrz, kancelaria, park sprzętu' : 'brama zakładu – kierownik, Rada Zakładowa, POP PZPR' };
  if (i >= 0) PUNKTY[i] = pz; else PUNKTY.push(pz);
  const mi = MAPA.findIndex(m => m.id === 'zaklad');
  const me = { id: 'zaklad', x: -72, z: -126, w: 84, d: 54, nazwa: wojsko ? 'Jednostka wojskowa' : 'Zakład pracy', kolor: wojsko ? '#6a7a50' : '#9a8a7a' };
  if (mi >= 0) MAPA[mi] = me; else MAPA.push(me);
};

/* -------------------------------------------------------------- ulice */
function ulice() {
  const g = pas(-300, -300, 300, 300, M.trawa, 0, 0);
  S.grunt = g;
  const U = [[-130, -7, 130, 7], [-7, -130, 7, 130], [-130, -62, 130, -52], [-130, 52, 130, 62]];
  for (const [a, b, c, d] of U) pas(a, b, c, d, M.ulica, 0.01, 8);
  const C = [[-130, -12, 130, -7], [-130, 7, 130, 12], [-12, -130, -7, 130], [7, -130, 12, 130],
    [-130, -66, 130, -62], [-130, -52, 130, -48], [-130, 48, 130, 52], [-130, 62, 130, 66],
    [-130, -14, -18, -12], [16, -14, 122, -12], [-118, -14, -76, -12], [-70, 12, -20, 22], [16, 12, 126, 14], [-118, 12, -82, 24],
    [12, -48, 16, -34], [-36, -70, -24, -66]];
  for (const [a, b, c, d] of C) pas(a, b, c, d, M.chodnik, 0.015, 2);
  // pasy środkowe i zebry
  for (let x = -128; x < 128; x += 6) if (Math.abs(x) > 14) { const l = plaszczyzna(3, 0.15, M.linia); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.02, 0); S.scena.add(l); }
  for (let z = -128; z < 128; z += 6) if (Math.abs(z) > 14) { const l = plaszczyzna(0.15, 3, M.linia); l.rotation.x = -Math.PI / 2; l.position.set(0, 0.02, z); S.scena.add(l); }
  for (let i = -6; i <= 6; i++) { const z = plaszczyzna(0.5, 4, M.linia); z.rotation.x = -Math.PI / 2; z.position.set(i * 1.0, 0.021, -10 + 0); z.position.set(i * 1.0, 0.021, 9.2 + 0); S.scena.add(z);
    const z2 = plaszczyzna(4, 0.5, M.linia); z2.rotation.x = -Math.PI / 2; z2.position.set(-9.5, 0.021, i * 1.0); S.scena.add(z2); }
  // latarnie
  const lat = [];
  for (let x = -124; x <= 124; x += 22) { lat.push([x, -7.6, 0]); lat.push([x + 11, 7.6, Math.PI]); lat.push([x, -51.6, 0]); lat.push([x + 11, 51.6, Math.PI]); }
  for (let z = -120; z <= 120; z += 22) if (Math.abs(z) > 14) { lat.push([-7.6, z, Math.PI / 2]); lat.push([7.6, z + 11, -Math.PI / 2]); }
  S.init_latarnie(lat);
  // drzewa wzdłuż ulic i między blokami
  for (let x = -120; x <= 120; x += 13) { if (Math.abs(x) > 15) { S._drzewa.push([x + 4, -48.5 + 0, 0.8]); } }
  for (let z = 70; z <= 120; z += 12) { S._drzewa.push([-4 - 6, z, 0.9]); S._drzewa.push([14, z, 0.9]); }
  for (const [x, z] of [[-75, 40], [-14, 30], [-14, 44], [-80, 48], [-125, 40], [-125, 10], [12, -30], [72, -30], [-130, -30], [-66, -40], [-125, -60]])
    S._drzewa.push([x, z, rnd(0.9, 1.3)]);
}

/* -------------------------------------------------------------- inicjalizacja */
S.init = async function (kontener) {
  try { await Promise.race([document.fonts.load('700 40px Oswald'), new Promise(r => setTimeout(r, 2500))]); } catch (e) { /* trudno */ }
  const r = S.renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  r.setSize(kontener.clientWidth, kontener.clientHeight);
  kontener.appendChild(r.domElement);
  const sc = S.scena = new T.Scene();
  sc.background = new T.Color('#a9b9c6');
  sc.fog = new T.Fog('#a9b9c6', 40, 190);
  const cam = S.kamera = new T.PerspectiveCamera(70, kontener.clientWidth / kontener.clientHeight, 0.1, 500);
  S.hemi = new T.HemisphereLight('#dfe8f0', '#6b6450', 0.8); sc.add(S.hemi);
  S.slonce = new T.DirectionalLight('#fff1d8', 0.7); S.slonce.position.set(60, 100, 40); sc.add(S.slonce);
  await S.wczytajTekstury();
  S.init_materialy();
  S._drzewa = [];
  ulice();
  budynki();
  S.ustawMiasto('Radom', 'Zakłady Metalowe „Łucznik”');
  S.init_drzewa(S._drzewa);
  S.init_ludzie();
  init_ruch();
  init_snieg();
  S.dyn = new T.Group(); sc.add(S.dyn);
  if (S.init_wnetrza) S.init_wnetrza();
  window.addEventListener('resize', () => {
    const w = kontener.clientWidth, h = kontener.clientHeight;
    r.setSize(w, h); cam.aspect = w / h; fov();
  });
  klawiatura();
  fov();
  S.teleport('blok');
  requestAnimationFrame(petla);
};

/* -------------------------------------------------------------- gracz i sterowanie */
const G = S.gracz = { x: -39, z: 18, yaw: 0, pitch: -0.02, bob: 0, y: 0, vy: 0, dip: 0 };
S.wej = { przod: 0, bok: 0, bieg: false, sprint: false };
/* kondycja (0..1): sprint ją zużywa, odpoczynek odnawia; po wyczerpaniu – zadyszka, aż wróci ponad 30% */
S.kond = 1; S.zadyszka = false; S.sprintuje = false;
const SKOK_V = 3.9, GRAWITACJA = 12, SPRINT_V = 11.5, SPRINT_CZAS = 5, KOSZT_SKOKU = 0.06;
S.wPowietrzu = () => G.y > 0 || G.vy !== 0;
S.skocz = function () {
  if (!S.aktywny || S.demo || S.wPowietrzu() || S.kond < KOSZT_SKOKU) return false;
  G.vy = SKOK_V; S.kond = Math.max(0, S.kond - KOSZT_SKOKU); return true;
};
const klaw = {};
function klawiatura() {
  addEventListener('keydown', e => {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    klaw[e.code] = true;
    // spacja = skok; nie przeszkadzamy w oknach i przyciskach (wtedy S.aktywny jest wyłączone albo cel to przycisk)
    if (e.code === 'Space' && S.aktywny && !S.demo && (!e.target || e.target === document.body || e.target.tagName === 'CANVAS')) e.preventDefault();
  });
  addEventListener('keyup', e => { klaw[e.code] = false; });
  addEventListener('blur', () => { for (const k in klaw) klaw[k] = false; });
}
S.wyczyscKlawisze = () => { for (const k in klaw) klaw[k] = false; };
S.patrz = function (dx, dy) {
  G.yaw -= dx; G.pitch = Math.max(-1.2, Math.min(1.0, G.pitch - dy));
};
function kolizja(x, z) {
  const W = S.wnetrze;
  const lista = W ? W.kol : S.KOLIZJE.concat(S.KOLIZJE_DYN || []);
  for (const [x0, z0, x1, z1] of lista) {
    if (x > x0 && x < x1 && z > z0 && z < z1) {
      const dl = x - x0, dr = x1 - x, dt = z - z0, db = z1 - z, m = Math.min(dl, dr, dt, db);
      if (m === dl) x = x0; else if (m === dr) x = x1; else if (m === dt) z = z0; else z = z1;
    }
  }
  if (W) return [Math.max(W.gr[0], Math.min(W.gr[2], x)), Math.max(W.gr[1], Math.min(W.gr[3], z))];
  return [Math.max(-128, Math.min(128, x)), Math.max(-128, Math.min(128, z))];
}
S.kolizja = kolizja;
S.teleport = function (id, naZewnatrz) {
  const p = PUNKTY.find(q => q.id === id); if (!p) return;
  const d = p.d || 3.2;
  S.wnetrze = (p.obszar && S.WNETRZA && S.WNETRZA[p.obszar]) || null;
  G.x = p.x + Math.sin(p.rot) * d; G.z = p.z + Math.cos(p.rot) * d; G.y = 0; G.vy = 0; G.dip = 0;
  G.yaw = p.rot + (naZewnatrz ? Math.PI : 0); G.pitch = naZewnatrz ? 0.08 : (p.obszar ? -0.12 : -0.05);
  [G.x, G.z] = kolizja(G.x, G.z);
  if (S.onObszar) S.onObszar(S.wnetrze);
};
function fov() { const c = S.kamera; c.fov = c.aspect < 1 ? 82 : 70; c.updateProjectionMatrix(); }
S.najblizszy = function () {
  let best = null, bd = 99;
  const ob = S.wnetrze ? S.wnetrze.id : undefined;
  for (const p of PUNKTY) {
    if (p.ukryty || p.obszar !== ob) continue;
    const d = Math.hypot(p.x - G.x, p.z - G.z); if (d < (p.r || 4.4) && d < bd) { bd = d; best = p; }
  }
  return best;
};
S.aktywny = true;
S.demo = false;

/* -------------------------------------------------------------- ruch uliczny i przechodnie */
const POJAZDY = [];
function init_ruch() {
  const typy = ['ikarus', 'maluch', 'maluch', 'polonez', 'fiat125', 'maluch', 'syrena', 'trabant', 'nysa', 'star', 'fiat125', 'maluch'];
  typy.forEach((t, i) => {
    const g = S.auto(t); S.scena.add(g);
    const pas = i % 4; // 0: wsch., 1: zach., 2: płd., 3: płn.
    const wym = S.AUTA[t] ? [S.AUTA[t].d, S.AUTA[t].w] : t === 'ikarus' ? [11.5, 2.5] : t === 'star' ? [7.2, 2.4] : [4.3, 1.85];
    POJAZDY.push({ g, t, pas, poz: rnd(-130, 130), v: t === 'ikarus' ? 9 : rnd(8, 13), stoj: 0, dl: wym[0], sz: wym[1], trab: 0 });
  });
  // parkujące
  const miejsca = [-100, -88, -70, -62, -28, -20, 30, 38, 52, 70, 96, 104, 118];
  for (const x of miejsca) { if (Math.random() < 0.3) continue; const a = S.auto(pick(['maluch', 'maluch', 'fiat125', 'polonez', 'syrena', 'trabant'])); a.position.set(x + rnd(-1, 1), 0, Math.random() < 0.5 ? 5.8 : -5.8); a.rotation.y = Math.PI / 2; S.scena.add(a); }
}
S.POJAZDY = POJAZDY;
const PRZECHODNIE = [];
const TRASY = [[-125, -9.6, 125, -9.6], [-125, 9.6, 125, 9.6], [-9.6, -125, -9.6, 125], [9.6, -125, 9.6, 125], [-125, 50, 125, 50], [-125, -64, 125, -64], [-35, 66, -35, 120]];
function init_przechodniow(n) {
  PRZECHODNIE.length = 0;
  for (let i = 0; i < n; i++) {
    const tr = pick(TRASY);
    PRZECHODNIE.push({ tr, t: Math.random(), v: rnd(0.008, 0.013) * (tr[0] === tr[2] ? 1 : 1) * (Math.random() < 0.5 ? 1 : -1), o: S.losowaOsoba(), off: rnd(-1.2, 1.2) });
  }
}
function aktualizujRuch(dt) {
  for (const p of POJAZDY) {
    const kier = (p.pas === 0 || p.pas === 2) ? 1 : -1;
    let x, z, rot;
    const lane = 2.6;
    if (p.pas < 2) { x = p.poz; z = p.pas === 0 ? lane : -lane; rot = kier > 0 ? Math.PI / 2 : -Math.PI / 2; }
    else { z = p.poz; x = p.pas === 2 ? -lane : lane; rot = kier > 0 ? 0 : Math.PI; }
    let jedz = true;
    // gracz we współrzędnych pojazdu: wzdłuż (przód +) i w poprzek
    const wzdl = (p.pas < 2 ? (G.x - x) : (G.z - z)) * kier;
    const wpop = p.pas < 2 ? (G.z - z) : (G.x - x);
    const naPasie = Math.abs(wpop) < p.sz / 2 + 0.35;
    if (naPasie && wzdl > p.dl / 2 && wzdl < p.dl / 2 + 16 && p.trab <= 0 && !S.demo && S.aktywny) { p.trab = 2.5; S.klakson && S.klakson(p.t); }
    p.trab -= dt;
    if (p.g.visible && naPasie && Math.abs(wzdl) < p.dl / 2 + 0.25 && !S.demo && S.aktywny && performance.now() > (S._poWypadku || 0)) {
      S._poWypadku = performance.now() + 15000;
      if (S.onPotracenie) S.onPotracenie(p.t + '|' + (p.pas < 2 ? 'ul. Świerczewskiego' : 'al. Zwycięstwa'));
    }
    if (p.t === 'ikarus' && p.pas === 0 && p.stoj <= 0 && Math.abs(x - 14) < 0.3) p.stoj = 6;
    if (p.stoj > 0) { p.stoj -= dt; jedz = false; if (p.stoj <= 0) p.poz += 0.5 * kier; }
    if (jedz) p.poz += p.v * kier * dt;
    if (p.poz > 140) p.poz = -140; if (p.poz < -140) p.poz = 140;
    p.g.position.set(x, 0, z); p.g.rotation.y = rot;
    p.g.visible = !S.nocnaCisza || p.t === 'nysa' || POJAZDY.indexOf(p) < 4;
  }
}
let lud_stat = 0;
function aktualizujPrzechodniow(dt) {
  let i = lud_stat;
  for (const p of PRZECHODNIE) {
    p.t += p.v * dt * 10 / Math.max(10, Math.hypot(p.tr[2] - p.tr[0], p.tr[3] - p.tr[1])) * 10;
    if (p.t > 1) { p.t = 1; p.v = -p.v; } if (p.t < 0) { p.t = 0; p.v = -p.v; }
    const [x0, z0, x1, z1] = p.tr;
    const pion = x0 === x1;
    const x = x0 + (x1 - x0) * p.t + (pion ? p.off : 0), z = z0 + (z1 - z0) * p.t + (pion ? 0 : p.off);
    const rot = pion ? (p.v > 0 ? 0 : Math.PI) : (p.v > 0 ? Math.PI / 2 : -Math.PI / 2);
    const k = Math.sin(performance.now() / 160 + p.off * 9) * 0.03;
    p.o.y = Math.abs(k);
    S.osoba(i++, x, z, rot, p.o);
  }
  if (S.dodatkoweOsoby) i = S.dodatkoweOsoby(i, dt);
  S.ludzie_zatwierdz(i);
}

/* -------------------------------------------------------------- śnieg */
let snieg = null;
function init_snieg() {
  const n = 1800, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = rnd(-40, 40); pos[i * 3 + 1] = rnd(0, 30); pos[i * 3 + 2] = rnd(-40, 40); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3));
  snieg = new T.Points(g, new T.PointsMaterial({ color: '#ffffff', size: 0.07, transparent: true, opacity: 0.85 }));
  snieg.visible = false; S.scena.add(snieg);
}
function aktualizujSnieg(dt) {
  if (!snieg.visible) return;
  if (S.wnetrze) { snieg.position.set(0, -200, 0); return; }
  const a = snieg.geometry.attributes.position, p = a.array;
  for (let i = 0; i < p.length; i += 3) {
    p[i + 1] -= dt * 1.8; p[i] += Math.sin((p[i + 1] + i) * 0.3) * dt * 0.4;
    if (p[i + 1] < 0) { p[i + 1] = 30; p[i] = rnd(-40, 40); p[i + 2] = rnd(-40, 40); }
  }
  a.needsUpdate = true;
  snieg.position.set(G.x, 0, G.z);
}

/* -------------------------------------------------------------- światło */
const SWIT = [7.7, 7.0, 6.0, 5.0, 4.3, 3.9, 4.2, 4.9, 5.7, 6.5, 6.6, 7.5];
const ZMIERZCH = [15.9, 16.8, 17.7, 18.7, 19.6, 20.2, 20.1, 19.3, 18.1, 17.0, 16.0, 15.5];
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
S.cel = { L: 1, zmierzch: 0, zima: false, smog: 0 };
S.akt = { L: 1, zmierzch: 0 };
S.ustawCzas = function (godz, mies) {
  const w = SWIT[mies - 1], z = ZMIERZCH[mies - 1];
  const L = Math.min(ss(w - 0.5, w + 0.7, godz), 1 - ss(z - 0.4, z + 0.9, godz));
  const zm = Math.max(0, 1 - Math.abs(godz - z) / 1.2) * (godz > 12 ? 1 : 0) + Math.max(0, 1 - Math.abs(godz - w) / 1.0) * 0.6;
  S.cel.L = L; S.cel.zmierzch = Math.min(1, zm);
};
const cDzien = new T.Color(), cNoc = new T.Color('#0d1322'), cZm = new T.Color('#d0875e'), cTmp = new T.Color();
function aktualizujSwiatlo(dt) {
  const k = Math.min(1, dt * 1.2);
  S.akt.L += (S.cel.L - S.akt.L) * k; S.akt.zmierzch += (S.cel.zmierzch - S.akt.zmierzch) * k;
  const L = S.akt.L, zm = S.akt.zmierzch * 0.7;
  cDzien.set(S.cel.smog ? '#b5ae98' : (S.cel.zima ? '#b8c0c8' : '#a3b8c9'));
  const wz = Math.max(0, Math.min(0.65, zm * (1.1 - Math.abs(L - 0.45) * 1.4)));
  cTmp.copy(cNoc).lerp(cDzien, L).lerp(cZm, wz);
  S.scena.background.copy(cTmp); S.scena.fog.color.copy(cTmp);
  S.scena.fog.far = (S.cel.smog ? 120 : 190) * (0.55 + 0.45 * L); S.scena.fog.near = S.cel.smog ? 15 : 35;
  S.hemi.intensity = 0.22 + 0.68 * L; S.slonce.intensity = 0.05 + 0.75 * L;
  S.slonce.color.setHSL(0.09, 0.6, 0.6 + 0.35 * L);
  const noc = 1 - L;
  for (const m of S.OKNA_MAT) m.emissiveIntensity = noc * 0.95;
  const vn = S.jasnoscNeonu ? S.jasnoscNeonu(noc) : 1;
  for (const s of S.SZYLDY) { const v = s.userData.neon ? Math.max(0.28 + 0.72 * L, vn) : 0.28 + 0.72 * L; s.material.color.setRGB(v, v, v); }
  if (S.latarnie) S.latarnie.material.color.set(noc > 0.4 ? '#fff0c4' : '#8a8670');
  if (S.swiatloWnetrza) S.swiatloWnetrza(L, cTmp);
}

/* -------------------------------------------------------------- pętla */
let tPrev = performance.now(), demoKat = 0;
function petla(t) {
  requestAnimationFrame(petla);
  const dt = Math.min(0.05, (t - tPrev) / 1000); tPrev = t;
  if (S.demo) {
    demoKat += dt * 0.05;
    S.kamera.position.set(Math.sin(demoKat) * 95 - 20, 38, Math.cos(demoKat) * 95);
    S.kamera.lookAt(-20, 4, 0);
  } else {
    let pr = S.wej.przod, bk = S.wej.bok;
    if (S.aktywny) {
      if (klaw.KeyW || klaw.ArrowUp) pr = 1; if (klaw.KeyS || klaw.ArrowDown) pr = -1;
      if (klaw.KeyA) bk = -1; if (klaw.KeyD) bk = 1;
      if (klaw.ArrowLeft || klaw.KeyQ) G.yaw += dt * 2; if (klaw.ArrowRight) G.yaw -= dt * 2;
    } else { pr = 0; bk = 0; }
    const dl = Math.hypot(pr, bk);
    const rusza = dl > 0.05;
    // sprint (Shift / przycisk) zużywa kondycję; zadyszka = tylko zwykły marsz
    const chceSprint = S.aktywny && (klaw.ShiftLeft || klaw.ShiftRight || S.wej.sprint);
    let sprint = false;
    if (chceSprint && rusza && !S.zadyszka && S.kond > 0) {
      sprint = true; S.kond -= dt / SPRINT_CZAS;
      if (S.kond <= 0) { S.kond = 0; S.zadyszka = true; }
    } else {
      S.kond = Math.min(1, S.kond + dt * (rusza ? 0.12 : 0.3));
      if (S.zadyszka && S.kond > 0.3) S.zadyszka = false;
    }
    S.sprintuje = sprint;
    const vmax = sprint ? (S.wnetrze ? 8 : SPRINT_V) : (S.wej.bieg ? 9 : 5.2);
    const v = vmax * dt;
    // skok: spacja przytrzymana skacze znowu po wylądowaniu
    if (klaw.Space && S.aktywny) S.skocz();
    if (S.wPowietrzu()) {
      G.vy -= GRAWITACJA * dt; G.y += G.vy * dt;
      const sufit = S.wnetrze && S.wnetrze.H ? S.wnetrze.H - 0.3 - 1.65 : 99;
      if (G.y > sufit) { G.y = sufit; if (G.vy > 0) G.vy = 0; }
      if (G.y <= 0) { G.dip = Math.min(0.14, -G.vy * 0.02); G.y = 0; G.vy = 0; }
    }
    G.dip *= Math.exp(-dt * 9);
    if (rusza) {
      const n = Math.min(1, dl);
      const fx = -Math.sin(G.yaw), fz = -Math.cos(G.yaw);
      const rx = Math.cos(G.yaw), rz = -Math.sin(G.yaw);
      let nx = G.x + (fx * pr + rx * bk) / dl * n * v, nz = G.z + (fz * pr + rz * bk) / dl * n * v;
      [nx, nz] = kolizja(nx, nz);
      G.x = nx; G.z = nz; if (!S.wPowietrzu()) G.bob += v * (sprint ? 1.25 : 1.6);
    }
    const kolys = S.wPowietrzu() ? 0 : Math.sin(G.bob) * (sprint ? 0.055 : 0.035);
    S.kamera.position.set(G.x, 1.65 + kolys + G.y - G.dip, G.z);
    S.kamera.rotation.set(G.pitch, G.yaw, 0, 'YXZ');
    // przy sprincie szersze pole widzenia (wrażenie prędkości)
    const fb = S.kamera.aspect < 1 ? 82 : 70, ft = fb + (sprint ? 7 : 0);
    if (Math.abs(S.kamera.fov - ft) > 0.05) { S.kamera.fov += (ft - S.kamera.fov) * Math.min(1, dt * 7); S.kamera.updateProjectionMatrix(); }
  }
  aktualizujRuch(dt);
  aktualizujPrzechodniow(dt);
  aktualizujSnieg(dt);
  aktualizujSwiatlo(dt);
  if (S.dym) for (const d of S.dym) { d.position.y += dt * 1.5; d.position.x += dt * 0.8; d.scale.multiplyScalar(1 + dt * 0.12); if (d.position.y > S.komin.y + 25) { d.position.copy(S.komin); d.scale.set(1, 1, 1); } }
  if (S.ogien) S.ogien.scale.setScalar(0.9 + Math.random() * 0.25);
  if (S.wnetrze && S.wnetrze.anim) S.wnetrze.anim(dt, t);
  S.renderer.render(S.scena, S.kamera);
}

/* -------------------------------------------------------------- stan gry -> wygląd świata */
let kluczDyn = '', kluczPora = '', kluczKol = '';
S.stan = function (st) {
  S.ustawCzas(st.godzina, st.mies);
  const m = st.mies;
  const zimaStulecia = (st.rok === 1978 && m === 12) || (st.rok === 1979 && m <= 2);
  const zima = m === 12 || m <= 2 || zimaStulecia;
  S.cel.zima = zima; S.cel.smog = (st.w_podrozy || st.miasto) === 'Katowice' ? 1 : 0;
  const pora = zima ? 'zima' : (m === 3 || m === 11) ? 'zima_bez' : (m <= 5) ? 'wiosna' : (m <= 8) ? 'lato' : 'jesien';
  if (pora !== kluczPora) {
    kluczPora = pora;
    S.pora_drzew(pora === 'zima_bez' ? 'zima' : pora);
    const sn = zima;
    M.trawa.map = sn ? M.sniegTex : M.trawaTex; M.trawa.needsUpdate = true;
    M.dach.color.set(sn ? '#eef0f2' : '#6b6a66');
    for (const mm of (S._kopie || [])) { if (mm.map && mm.map.image === M.chodnik.map.image) { mm.color.set(sn ? '#e8eaee' : '#ffffff'); } else if (mm.map && mm.map.image === M.ulica.map.image) { mm.color.set(sn ? '#c8c8cc' : '#ffffff'); } }
  }
  snieg.visible = zima && (zimaStulecia || (st.dzien_m % 3 !== 0));
  if (snieg.visible) snieg.material.size = zimaStulecia ? 0.11 : 0.07;
  S.nocnaCisza = st.godzina >= 21.5 || (st.stan_wojenny && st.godzina >= 21);
  // ludzie: kolejki + postacie stałe
  const L = Math.max(0.15, S.cel.L);
  const kk = JSON.stringify(st.kolejki) + st.stan_wojenny + st.godzina.toFixed(1) + st.dow;
  if (kk !== kluczKol) {
    kluczKol = kk;
    let i = 0;
    for (const [sid, q] of Object.entries(st.kolejki)) {
      const d = DRZWI_SKLEPOW[sid]; if (!d) continue;
      if (sid === 'pewex' || sid === 'bazar') continue;
      let n = Math.round(Math.min(30, q * 8 + (q > 0 ? 1 : 0)) * (st.godzina > 19 ? 0.5 : 1));
      if (st.godzina >= 21) n = 0;
      const nx = Math.sin(d.rot), nz = Math.cos(d.rot), tx = Math.cos(d.rot) * d.kier, tz = -Math.sin(d.rot) * d.kier;
      for (let k = 0; k < n; k++) {
        const rzad = Math.floor(k / 9), wr = k % 9, wz = rzad % 2 ? 8 - wr : wr;
        const x = d.x + tx * (wz * 0.72 + 0.8) + nx * (0.6 + rzad * 0.9) + S._rnd(-0.08, 0.08);
        const z = d.z + tz * (wz * 0.72 + 0.8) + nz * (0.6 + rzad * 0.9) + S._rnd(-0.08, 0.08);
        S.osoba(i++, x, z, d.rot + Math.PI * (S._srnd() < 0.5 ? 1 : 0) + S._rnd(-0.4, 0.4), S.losowaOsoba());
      }
    }
    // emeryci na ławce
    for (let k = 0; k < 3; k++) S.osoba(i++, -31.8 + k * 0.8, 17.5, Math.PI, S.losowaOsoba({ skala: 0.8, y: 0.15, plaszcz: pick(['#5b4636', '#57534e', '#6a5d7a']), czapka: pick(['#7b2d4a', '#4a3a2a', '#5d3a6e']) }));
    // cinkciarz
    S.osoba(i++, 96, -10.5, -0.8, { plaszcz: '#2a2420', czapka: null, nogi: '#3a4a6a', skora: '#d9ad88', skala: 1.02 });
    // sprzedawcy na bazarze
    for (let k = 0; k < 7; k++) S.osoba(i++, 20 + k * 6.6, -49.6 + 0.2, 0, S.losowaOsoba());
    for (let k = 0; k < 6; k++) S.osoba(i++, 24 + k * 7, -37.8, Math.PI, S.losowaOsoba());
    // milicjanci przed komendą
    S.osoba(i++, 114, 12.6, 0.3, { plaszcz: '#4a5a6a', czapka: '#2e3c4c', nogi: '#3a4858' });
    if (st.stan_wojenny) {
      for (const [x, z] of [[11.5, -14.5], [13, -15.3], [14.4, -14.2], [-11.5, 13.5]]) S.osoba(i++, x, z, Math.PI * 0.8, { plaszcz: '#4b5a37', czapka: '#3d4a2c', nogi: '#3d4a2c' });
      for (const [x, z] of [[-14, 14], [-15.2, 13.4]]) S.osoba(i++, x, z, -2.2, { plaszcz: '#3a4656', czapka: '#2a2e36', nogi: '#2a2e36' });
    }
    lud_stat = i;
    init_przechodniow(Math.round(8 + 28 * L * (st.stan_wojenny ? 0.5 : 1)));
  }
  // dekoracje zależne od epoki i kalendarza
  const swietoFlag = (m === 5 && st.dzien_m <= 3) || (m === 7 && st.dzien_m === 22) || (m === 11 && st.dzien_m === 7);
  const swieta = (m === 12 && st.dzien_m >= 8) || (m === 1 && st.dzien_m <= 6);
  const sierpien80 = st.rok === 1980 && m === 8 && st.dzien_m >= 14;
  const wybory = st.rok === 1989 && (m === 5 || (m === 6 && st.dzien_m <= 18));
  const kd = [st.haslo, st.stan_wojenny, st.solidarnosc_legalna, swietoFlag, swieta, sierpien80, wybory, st.samochod, st.miasto, st.w_podrozy, st.epoka_k, Math.floor(st.rok)].join('|');
  if (kd !== kluczDyn) { kluczDyn = kd; dekoracje(st, { swietoFlag, swieta, sierpien80, wybory }); }
  if (S.stanWnetrz) S.stanWnetrz(st);
};

function dekoracje(st, f) {
  const D = S.dyn;
  while (D.children.length) D.remove(D.children[0]);
  S.ogien = null; S.dym = [];
  // transparent na zakładzie
  const tz = S.transparentZaklad;
  let txt = st.haslo, tlo = '#a31f1f', kol = '#fff';
  if (f.sierpien80) { txt = 'STRAJK!  21 × TAK'; tlo = '#ffffff'; kol = '#c8102e'; }
  else if (st.solidarnosc_legalna) { txt = 'NSZZ «SOLIDARNOŚĆ» – KOMISJA ZAKŁADOWA'; tlo = '#ffffff'; kol = '#c8102e'; }
  else if (st.stan_wojenny) { txt = 'ZAKŁAD ZMILITARYZOWANY'; tlo = '#4b5a37'; kol = '#fff'; }
  const tr = szyld(txt, 1.0, { tlo, kolor: kol, szer: Math.min(28, txt.length * 0.55 + 2), fs: 70 });
  tr.position.set(tz.x, tz.y, tz.z + 0.05); D.add(tr);
  // transparent na urzędzie
  const tu = szyld(st.stan_wojenny ? 'OJCZYZNA W POTRZEBIE' : st.haslo, 0.7, { tlo: '#a31f1f', kolor: '#fff', szer: 17, fs: 64 });
  tu.position.set(75, 9.5, 13.9); tu.rotation.y = Math.PI; D.add(tu);
  // dym z komina
  const dymMat = new T.MeshLambertMaterial({ color: (st.w_podrozy || st.miasto) === 'Katowice' ? '#4a4844' : '#8a8780', transparent: true, opacity: 0.4, depthWrite: false });
  for (let k = 0; k < 14; k++) { const d = new T.Mesh(new T.IcosahedronGeometry(rnd(1.3, 2.4), 1), dymMat); d.position.set(S.komin.x + k * 1.2 + rnd(-1, 1), S.komin.y + k * 1.8 + rnd(-0.8, 0.8), S.komin.z + rnd(-1.2, 1.2)); d.scale.setScalar(1 + k * 0.08); D.add(d); S.dym.push(d); }
  // słup ogłoszeniowy – afisz
  const afisz = f.wybory ? '4 CZERWCA – WYBORY' : st.stan_wojenny ? 'OBWIESZCZENIE RADY PAŃSTWA' : 'KINO «WISŁA» – DZIŚ 18.00';
  for (let k = 0; k < 4; k++) { const a = szyld(afisz, 0.5, { tlo: f.wybory ? '#ffffff' : (st.stan_wojenny ? '#f0ece0' : '#e8c040'), kolor: f.wybory ? '#c8102e' : '#1a1a1a', szer: 1.0, fs: 50, ramka: false });
    const kat = k * Math.PI / 2; a.position.set(9.6 + Math.sin(kat) * 0.67, 2.0, -9.6 + Math.cos(kat) * 0.67); a.rotation.y = kat; D.add(a); }
  // plakaty kinowe
  for (const p of S.plakatyKino) p.material.color.set(pick(['#d8b060', '#c86040', '#6080a8', '#a8c070', '#d0a0b0']));
  // podróż: powitanie na dworcu
  if (st.w_podrozy) {
    const MIEJSC = { Radom: 'RADOMIU', Warszawa: 'WARSZAWIE', 'Gdańsk': 'GDAŃSKU', Katowice: 'KATOWICACH' };
    const w = szyld('WITAMY W ' + (MIEJSC[st.w_podrozy] || st.w_podrozy.toUpperCase()), 1.1, { tlo: '#1d3f7a', kolor: '#fff', szer: 13 });
    w.position.set(55, 8.4, -71.9); D.add(w);
    for (const x of [49, 61]) D.add(box(0.15, 3.2, 0.15, M.metal, x, 7.2, -71.95));
  }
  // auto gracza
  if (st.samochod && !st.w_podrozy) {
    const typ = /126/.test(st.samochod) ? 'maluch' : /Polonez/.test(st.samochod) ? 'polonez' : /125/.test(st.samochod) ? 'fiat125' : /Syrena/.test(st.samochod) ? 'syrena' : /Trabant/.test(st.samochod) ? 'trabant' : 'maluch';
    const a = S.auto(typ, typ === 'maluch' ? '#b02a20' : null); a.position.set(-36, 0, 5.8); a.rotation.y = Math.PI / 2; D.add(a);
    const s = szyld('Twój ' + st.samochod, 0.3, { tlo: '#f0e8d0', kolor: '#222', szer: 2.4 }); s.position.set(-36, 2.2, 5.8); D.add(s);
  }
  // stan wojenny: koksownik, Star WP, Nysa
  if (st.stan_wojenny) {
    const k = cyl(0.35, 0.3, 0.8, M.metal, 13, 0.4, -14.6); D.add(k);
    S.ogien = new T.Mesh(new T.SphereGeometry(0.35, 6, 5), M.ogien); S.ogien.position.set(13, 0.95, -14.6); D.add(S.ogien);
    const s = S.auto('star_wp'); s.position.set(17.5, 0, -5.2); s.rotation.y = -Math.PI / 2; D.add(s);
    const n = S.auto('nysa_mo'); n.position.set(-17, 0, 5.2); n.rotation.y = Math.PI / 2; D.add(n);
    const g = szyld('ZIMA WASZA – WIOSNA NASZA', 0.6, { tlo: '#bfb8a8', kolor: '#2a2a2a', ramka: false, szer: 8, fs: 64 });
    g.position.set(-70.2, 1.8, 26); g.rotation.y = -Math.PI / 2; D.add(g);
  }
  if (st.solidarnosc_legalna || f.sierpien80) {
    for (const x of [-38, -22]) { const m = cyl(0.05, 0.05, 4, M.bialy, x, 2, -71); D.add(m); const fl = new T.Group(); box(1.4, 0.45, 0.03, M.bialy, 0.7, 0.22, 0, fl); box(1.4, 0.45, 0.03, lam('#c8202a'), 0.7, -0.22, 0, fl); fl.position.set(x, 3.6, -71); D.add(fl); }
  }
  if (f.swietoFlag) {
    for (let x = -60; x <= 60; x += 20) { const fl = new T.Group(); box(1.0, 0.6, 0.03, M.czerwony, 0.5, 0, 0, fl); fl.position.set(x, 5.4, -7.4); D.add(fl);
      const fl2 = new T.Group(); box(1.0, 0.3, 0.03, M.bialy, 0.5, 0.15, 0, fl2); box(1.0, 0.3, 0.03, lam('#c8202a'), 0.5, -0.15, 0, fl2); fl2.position.set(x + 11, 5.4, 7.4); D.add(fl2); }
  }
  if (f.swieta) {
    const ch = new T.Mesh(new T.ConeGeometry(2.6, 8, 8), lam('#2d5a32')); ch.position.set(-80, 4.3, -9.6 + 0); D.add(ch);
    for (let k = 0; k < 18; k++) { const b = new T.Mesh(new T.SphereGeometry(0.16, 6, 5), new T.MeshBasicMaterial({ color: pick(['#ff4040', '#ffd040', '#40a0ff', '#ffffff']) })); const a = k * 2.4, y = 1.5 + (k % 6) * 1.0, r = 2.4 * (1 - (y - 0.3) / 8); b.position.set(-80 + Math.sin(a) * r, y, -9.6 + Math.cos(a) * r); D.add(b); }
    if (st.mies === 12 && st.dzien_m <= 24) { // karpie z beczki
      const s = szyld('KARP ŻYWY', 0.45, { tlo: '#1f5a7a', kolor: '#fff', szer: 2.4 }); s.position.set(-34, 2.0, -9.2); D.add(s);
      const w = cyl(0.8, 0.8, 0.9, lam('#3a5a7a'), -34, 0.45, -10.6); D.add(w);
    }
  }
  if (f.wybory) {
    for (const [x, z, r] of [[-70.2, 30, -Math.PI / 2], [66, -13.95, 0], [12.05, 30, Math.PI / 2]]) {
      const p = szyld('4 VI – GŁOSUJ!', 0.9, { tlo: '#ffffff', kolor: '#c8102e', szer: 4.2 }); p.position.set(x, 2.2, z); p.rotation.y = r; D.add(p);
    }
  }
}

/* -------------------------------------------------------------- mapa (dla 2D) */
S.mapa = function () {
  let g = { x: G.x, z: G.z, yaw: G.yaw };
  if (S.wnetrze) { const p = PUNKTY.find(q => q.id === S.wnetrze.wejscie); if (p) g = { x: p.x, z: p.z, yaw: G.yaw }; }
  return { el: MAPA, punkty: PUNKTY.filter(p => !p.obszar && !p.ukryty && !p.ruchomy), gracz: g };
};
})();
