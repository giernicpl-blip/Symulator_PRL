/* =====================================================================
   swiat_garnizon.js – garnizon obok fabryki (żołnierz zawodowy):
   • zewnętrzny kompleks na działce na wschód od zakładu (ogrodzenie, brama, wartownia, sztab,
     koszary, plac apelowy) i „zestaw” zależny od rodzaju jednostki (9 rodzajów – po 3 na miasto),
   • wnętrze „garnizon” z pokojami g_* (kancelaria, dowódca, kwatermistrz, POP, świetlica, hala
     stanowiska zależna od rodzaju jednostki, koszary, stołówka, plac apelowy, wartownia),
   • zasady wejścia (S.wejscieHook): żołnierz – do garnizonu, do zakładu tylko z rozkazu;
     milicjant – do komendy MO (swiat_komenda.js); cywil – do zakładu.
   Stan z silnika: st.sluzba ("cywil"|"wojsko"|"mo"), st.garnizon (rodzaj), st.garnizon_id, st.zadania[].gdzie.
   ===================================================================== */
(function () {
'use strict';
const T = THREE, S = window.Swiat, M = S.M;
const { box, cyl, szyld, lam, plaszczyzna } = S;
const rnd = S._rnd, pick = S._pick;

/* ================================================================ rodzaje jednostek */
const STYL = {
  'jednostka lotnicza': 'lotnicza', 'jednostka ogólnowojskowa': 'ogolna', 'szkoła podoficerska': 'szkola',
  'jednostka łączności': 'laczn', 'jednostka sztabowa': 'sztab', 'jednostka Marynarki Wojennej': 'mw',
  'jednostka obrony wybrzeża': 'ow', 'jednostka inżynieryjna': 'inz', 'jednostka chemiczna': 'chem',
};
const DOMYSLNE = { Radom: 'jednostka ogólnowojskowa', Warszawa: 'jednostka ogólnowojskowa', 'Gdańsk': 'jednostka Marynarki Wojennej', Katowice: 'jednostka ogólnowojskowa' };
const MUND = {      // mundury: ubranie, spodnie, czapka
  lotnicza: ['#5a7088', '#4a5c70', '#3e5068'], mw: ['#1f2f4a', '#1a2438', '#e8e8e0'], sztab: ['#4b5a37', '#3d4a2c', '#2e3820'],
  ogolna: ['#4b5a37', '#3d4a2c', '#3d4a2c'], szkola: ['#4b5a37', '#3d4a2c', '#3d4a2c'], laczn: ['#4b5a37', '#3d4a2c', '#2a6a8a'],
  ow: ['#4b5a37', '#3d4a2c', '#2a4a7a'], inz: ['#4b5a37', '#3d4a2c', '#8a2a2a'], chem: ['#4b5a37', '#3d4a2c', '#2a2a2a'],
};
const NAZWA_STYLU = {
  lotnicza: 'JEDNOSTKA LOTNICZA', ogolna: 'JEDNOSTKA OGÓLNOWOJSKOWA', szkola: 'SZKOŁA PODOFICERSKA', laczn: 'JEDNOSTKA ŁĄCZNOŚCI', sztab: 'JEDNOSTKA SZTABOWA',
  mw: 'JEDNOSTKA MARYNARKI WOJENNEJ', ow: 'JEDNOSTKA OBRONY WYBRZEŻA', inz: 'JEDNOSTKA INŻYNIERYJNA', chem: 'JEDNOSTKA CHEMICZNA',
};
function nrJW(miasto, stl) { let h = 0; for (const c of miasto + stl) h = (h * 31 + c.charCodeAt(0)) % 8000; return 1000 + h; }
/* rodzaj jednostki, którą pokazujemy: wybrana przez żołnierza, a dla reszty – domyślna w mieście */
function rodzajZeStanu(st, miasto) {
  const sl = S.rola ? S.rola(st) : 'cywil';
  if (sl === 'wojsko' && st.garnizon && STYL[st.garnizon]) return st.garnizon;
  return DOMYSLNE[miasto] || 'jednostka ogólnowojskowa';
}

/* ================================================================ rola gracza i zasady wejścia */
S.rola = function (st) {
  if (!st) return 'cywil';
  if (st.sluzba === 'wojsko' || st.sluzba === 'mo' || st.sluzba === 'cywil') return st.sluzba;
  if (st.milicja && st.zatrudniony !== false) return 'mo';
  if (st.wojsko && st.zatrudniony !== false) return 'wojsko';
  return 'cywil';
};
/* rozkaz wejścia do zakładu: aktywne lub oferowane zadanie z miejscem z_* (silnik pokazuje je służbie tylko z `rozkaz_zaklad`) */
S.rozkazDoZakladu = function (st) {
  if (!st) return false;
  if (typeof st.wejscie_zaklad === 'boolean') return st.wejscie_zaklad;   // silnik: rozkaz_zaklad_aktywny() – jedno źródło prawdy
  return (Array.isArray(st.zadania) ? st.zadania : []).some(z => z && (z.stan === 'aktywne' || z.stan === 'dostepne') && typeof z.gdzie === 'string' && z.gdzie.startsWith('z_'));
};
/* Reguła wejścia przez bramę (wywołuje ją gra.js w wejdz()).
   Zwraca null (zachowanie domyślne) albo { teleport, toast } / { okno: [tytuł, tekst] }. */
S.wejscieHook = function (p, st) {
  if (!p || !st) return null;
  const rola = S.rola(st), podroz = !!st.w_podrozy;
  if (p.wejscie === 'garnizon') {
    if (podroz) return { okno: ['Wartownia', 'Wartownik: „Teren wojskowy, wstęp wzbroniony. Pan(i) tu nie z tej jednostki”.'] };
    if (rola !== 'wojsko') return { okno: ['Wartownia', st.stan_wojenny ? 'Wartownik z bronią w pogotowiu: „Stój! Teren zamknięty, stan wojenny. Proszę się oddalić!”.' : 'Wartownik zagradza drogę: „Stój! Teren wojskowy. Wstęp tylko dla żołnierzy tej jednostki. Przepustka?”.'] };
    return { teleport: 'g_brama', toast: st.stan_wojenny ? 'Alarm w jednostce! Wartownik salutuje i otwiera szlaban.' : 'Wartownik salutuje i otwiera szlaban. Wchodzisz na teren jednostki.' };
  }
  if (p.wejscie === 'zaklad' && rola !== 'cywil') {
    if (podroz) return null;
    if (S.rozkazDoZakladu(st)) return { teleport: 'z_brama', toast: 'Portier sprawdza delegację: „Z rozkazu? Proszę, wchodzić”. Wchodzisz na teren zakładu.' };
    return { okno: ['Portiernia', rola === 'wojsko' ? 'Portier mierzy Cię wzrokiem: „Wojsko? Na teren zakładu wstęp tylko z rozkazem albo delegacją. Bez tego – nie ma mowy”.' : 'Portier: „Milicja? A nakaz? Bez delegacji albo wezwania nie wpuszczę, proszę do komendy”.'] };
  }
  if (p.wejscie === 'komenda') {
    if (podroz) return null;
    if (rola !== 'mo') return null;
    return { teleport: 'k_brama', toast: 'Dyżurny salutuje zza szyby. Wchodzisz do komendy MO.' };
  }
  return null;
};
/* punkt na zewnątrz, z którego wychodzi się z danego wnętrza */
S.wyjscieZ = function (id) {
  return ({ g_brama: 'garnizon', k_brama: 'mo', z_brama: 'zaklad' })[id] || null;
};
/* te same sprawy w innym miejscu, zależnie od roli (np. „urlop” = kadry w zakładzie, kancelaria w garnizonie, kancelaria w komendzie) */
S.miejsceRoli = function (id, st) {
  const rola = S.rola(st);
  if (rola === 'cywil' || !/^z_/.test(id)) return id;
  const G = { z_kadry: 'g_kancelaria', z_kierownik: 'g_dowodca', z_rada: 'g_kwatermistrz', z_pop: 'g_pop', z_swietlica: 'g_swietlica', z_magazyn: 'g_kwatermistrz', z_stanowisko: 'g_stanowisko', z_brama: 'g_brama' };
  const K = { z_kadry: 'k_kancelaria', z_kierownik: 'k_naczelnik', z_rada: 'k_kancelaria', z_pop: 'k_pop', z_swietlica: 'k_stolowka', z_magazyn: 'k_bron', z_stanowisko: 'k_dyzurka', z_brama: 'k_brama' };
  return (rola === 'wojsko' ? G : K)[id] || id;
};
/* miejsce startu w świecie (po rozpoczęciu gry / wstąpieniu do służby) */
S.miejsceStartu = function (st) {
  const r = S.rola(st);
  return r === 'wojsko' ? 'g_brama' : r === 'mo' ? 'k_brama' : null;
};

/* ================================================================ pomocnicze bryły */
function plan(pts, h, mat) {              // wielokąt w rzucie z góry (x,z) wyciągnięty do góry
  const sh = new T.Shape(); pts.forEach(([x, z], i) => (i ? sh.lineTo(x, -z) : sh.moveTo(x, -z)));
  const geo = new T.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false }); geo.rotateX(-Math.PI / 2);
  return new T.Mesh(geo, mat);
}
function kolo(r, szer, x, y, z, rodzic) { const k = cyl(r, r, szer, M.opona, x, y, z, rodzic, 10); k.rotation.z = Math.PI / 2; return k; }
function skot(kolor) {                    // transporter opancerzony SKOT
  const g = new T.Group(), o = lam(kolor);
  const kad = plan([[-3.4, -1.4], [2.4, -1.4], [3.6, -0.9], [3.6, 0.9], [2.4, 1.4], [-3.4, 1.4]], 1.5, o); kad.position.y = 0.55; g.add(kad);
  box(2.6, 0.5, 2.2, o, -0.6, 2.3, 0, g); box(0.7, 0.35, 1.0, M.ciemny, 2.4, 1.6, 0, g);
  const dz = cyl(0.07, 0.07, 2.4, M.ciemny, 0.4, 2.7, 0, g); dz.rotation.z = Math.PI / 2;
  for (const x of [-2.4, -0.8, 0.8, 2.4]) for (const s of [-1, 1]) { const k = cyl(0.5, 0.5, 0.4, M.opona, x, 0.5, s * 1.45, g, 10); k.rotation.x = Math.PI / 2; }
  return g;
}
function mig(kolor) {                     // samolot myśliwski (bryła uproszczona)
  const g = new T.Group(), sk = lam(kolor || '#9aa1a8');
  const k = cyl(0.62, 0.38, 9.5, sk, 0, 1.9, 0, g, 12); k.rotation.z = Math.PI / 2;
  const nos = new T.Mesh(new T.ConeGeometry(0.62, 2.8, 12), sk); nos.rotation.z = -Math.PI / 2; nos.position.set(6.1, 1.9, 0); g.add(nos);
  const wing = plan([[2.2, 0.5], [-1.6, 4.1], [-2.6, 4.1], [-2.6, 0.5]], 0.12, sk); wing.position.y = 1.8; g.add(wing);
  const wing2 = plan([[2.2, -0.5], [-1.6, -4.1], [-2.6, -4.1], [-2.6, -0.5]], 0.12, sk); wing2.position.y = 1.8; g.add(wing2);
  box(2.3, 2.2, 0.12, sk, -4.2, 3.0, 0, g).rotation.z = 0.0;
  const kab = new T.Mesh(new T.SphereGeometry(0.5, 10, 8), lam('#1f2a33')); kab.scale.set(1.9, 0.7, 0.8); kab.position.set(1.6, 2.5, 0); g.add(kab);
  box(1.2, 0.1, 3.0, sk, -4.6, 2.0, 0, g);
  for (const [x, z] of [[2.6, 0], [-1.2, 0.9], [-1.2, -0.9]]) box(0.14, 1.2, 0.14, M.metal, x, 0.7, z, g);
  for (const [x, z] of [[2.6, 0], [-1.2, 0.9], [-1.2, -0.9]]) kolo(0.28, 0.18, x, 0.28, z, g);
  const gw = new T.Mesh(new T.CircleGeometry(0.4, 12), lam('#c8202a')); gw.position.set(-4.2, 3.2, 0.07); g.add(gw);
  return g;
}
function maszt(h, kolor, rodzic, x, z) {
  const g = new T.Group();
  cyl(0.09, 0.14, h, M.metal, 0, h / 2, 0, g);
  for (let y = 4; y < h - 1; y += 4.5) { box(1.6, 0.08, 0.08, M.metal, 0, y, 0, g); box(0.08, 0.08, 1.6, M.metal, 0, y + 0.5, 0, g); }
  for (let y = h * 0.55; y < h; y += h * 0.15) cyl(0.16, 0.18, h * 0.07, lam(kolor || '#c8202a'), 0, y, 0, g);
  g.position.set(x, 0, z); rodzic.add(g); return g;
}
function antena(rodzic, x, z, rot) {      // czasza anteny
  const g = new T.Group();
  cyl(0.12, 0.16, 2.6, M.metal, 0, 1.3, 0, g);
  const cz = new T.Mesh(new T.SphereGeometry(1.5, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2.4), lam('#d8d8d0', { side: T.DoubleSide })); cz.rotation.x = -1.0; cz.position.y = 3.1; g.add(cz);
  g.position.set(x, 0, z); g.rotation.y = rot || 0; rodzic.add(g);
}
function dzialo(rodzic, x, z, rot, dl) {  // działo w betonowej osłonie
  const g = new T.Group();
  box(4.6, 1.3, 4.6, M.beton, 0, 0.65, 0, g);
  box(2.6, 1.0, 2.6, lam('#4b5a37'), 0, 1.8, 0, g);
  const l = cyl(0.14, 0.18, dl || 5.5, M.ciemny, 0, 2.0, -(dl || 5.5) / 2 - 0.8, g, 10); l.rotation.x = Math.PI / 2 - 0.15;
  g.position.set(x, 0, z); g.rotation.y = rot || 0; rodzic.add(g);
}
function cysterna(rodzic, x, z, rot) {
  const g = new T.Group();
  box(2.3, 0.4, 7.5, lam('#3a3a32'), 0, 0.75, 0, g);
  const c = cyl(1.0, 1.0, 6.2, lam('#6a7a58'), 0, 1.95, 0, g, 14); c.rotation.x = Math.PI / 2;
  for (const dz of [-1.6, 0, 1.6]) { const p = cyl(1.03, 1.03, 0.35, lam('#d9c020'), 0, 1.95, dz, g, 14); p.rotation.x = Math.PI / 2; }
  box(2.3, 1.8, 1.8, lam('#4b5a37'), 0, 1.65, 4.2, g);
  for (const dz of [-2.8, -1.6, 2.6, 3.8]) for (const s of [-1, 1]) { const k = cyl(0.5, 0.5, 0.4, M.opona, s * 1.05, 0.5, dz, g, 10); k.rotation.z = Math.PI / 2; }
  g.position.set(x, 0, z); g.rotation.y = rot || 0; rodzic.add(g);
}
function pontony(rodzic, x, z, rot) {
  const g = new T.Group();
  box(2.4, 0.4, 8.5, lam('#3a3a32'), 0, 0.75, 0, g);
  const p = plan([[-1.0, -4.2], [1.0, -4.2], [1.1, 3.4], [0, 4.4], [-1.1, 3.4]], 0.9, lam('#5a6a40')); p.position.y = 0.95; g.add(p);
  for (const dz of [-3, -1, 1, 3]) for (const s of [-1, 1]) { const k = cyl(0.5, 0.5, 0.4, M.opona, s * 1.1, 0.5, dz, g, 10); k.rotation.z = Math.PI / 2; }
  g.position.set(x, 0, z); g.rotation.y = rot || 0; rodzic.add(g);
}
function wiata(rodzic, x, z, w, d) {
  box(w, 0.3, d, lam('#5a5e52'), x, 4.3, z, rodzic);
  for (const sx of [-w / 2 + 0.2, 0, w / 2 - 0.2]) for (const sz of [-d / 2 + 0.2, d / 2 - 0.2]) box(0.25, 4.2, 0.25, M.metal, x + sx, 2.1, z + sz, rodzic);
}
function flaga(rodzic, x, y, z) {         // flaga państwowa na maszcie (płaszczyzny w obie strony)
  for (const [kol, dy] of [[M.bialy, 0.4], [M.czerwony, 0]]) box(2.2, 0.4, 0.03, kol, x + 1.2, y + dy, z, rodzic);
}

/* ================================================================ zewnętrzny kompleks */
const X0 = 16, X1 = 86, Z0 = -126, Z1 = -94;      // działka garnizonu – na wschód od zakładu
let grGarn = null, kluczGarn = '';
function okna(w, h, kolor, d) {
  const f = S.fasada(w, h, { kolor, fh: 3.3, ws: 3.2, ww: 1.8, wh: 1.5, parter: 1, swiatla: 0.4 });
  const mat = new T.MeshLambertMaterial({ map: f.map, emissive: new T.Color('#ffd890'), emissiveMap: f.emi, emissiveIntensity: 0 }); S.OKNA_MAT.push(mat);
  return mat;
}
function gmach(g, x, z, w, d, h, kolor) {
  const mat = okna(w, h, kolor, d);
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), [M.beton, M.beton, M.dach, M.beton, mat, mat]); m.position.set(x, h / 2, z); g.add(m);
  box(w + 0.4, 0.4, d + 0.4, M.beton, x, h + 0.1, z, g);
  return m;
}
function zbudujZewn(miasto, rodzaj) {
  const stl = STYL[rodzaj] || 'ogolna', mu = MUND[stl];
  const g = new T.Group();
  const zol = (x, z, rot, o) => S.postac(g, Object.assign({ x, z, rot, ubranie: mu[0], spodnie: mu[1], czapka: mu[2] }, o || {}));
  // podłoże: beton i plac apelowy z oznaczeniami
  const bet = plaszczyzna(X1 - X0, Z1 - Z0, lam('#7a7c72')); bet.rotation.x = -Math.PI / 2; bet.position.set((X0 + X1) / 2, 0.03, (Z0 + Z1) / 2); g.add(bet);
  const plac = plaszczyzna(30, 14, lam('#979a90')); plac.rotation.x = -Math.PI / 2; plac.position.set(35, 0.04, -105); g.add(plac);
  for (const [w, d, x, z] of [[30, 0.12, 35, -112], [30, 0.12, 35, -98], [0.12, 14, 20, -105], [0.12, 14, 50, -105]]) { const l = plaszczyzna(w, d, M.linia); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.05, z); g.add(l); }
  // ogrodzenie z drutem kolczastym
  const slup = (x, z) => box(0.12, 2.6, 0.12, M.metal, x, 1.3, z, g);
  for (let x = X0; x <= X1; x += 3) { slup(x, Z0); if (x < 22 || x > 34) slup(x, Z1); }
  for (let z = Z0; z <= Z1; z += 3) { slup(X0, z); slup(X1, z); }
  for (const y of [2.0, 2.4]) {
    box(X1 - X0, 0.03, 0.03, M.metal, (X0 + X1) / 2, y, Z0, g);
    box(22 - X0, 0.03, 0.03, M.metal, (X0 + 22) / 2, y, Z1, g); box(X1 - 34, 0.03, 0.03, M.metal, (34 + X1) / 2, y, Z1, g);
    box(0.03, 0.03, Z1 - Z0, M.metal, X0, y, (Z0 + Z1) / 2, g); box(0.03, 0.03, Z1 - Z0, M.metal, X1, y, (Z0 + Z1) / 2, g);
  }
  // brama: słupy, napis, skrzydła otwarte do środka, szlaban, wartownia
  for (const x of [22, 34]) box(0.7, 3.6, 0.7, M.beton, x, 1.8, Z1, g);
  box(12.7, 0.5, 0.7, M.beton, 28, 3.7, Z1, g);
  for (const sx of [-1, 1]) { const s = new T.Mesh(new T.CircleGeometry(0.55, 20), lam('#c8202a')); s.position.set(28 + sx * 5.2, 3.7, Z1 + 0.37); g.add(s); }
  const nr = nrJW(miasto, stl);
  const nap = szyld(`JEDNOSTKA WOJSKOWA nr ${nr}`, 0.65, { tlo: '#3d4a2c', kolor: '#ffffff', szer: 8, fs: 60 }); nap.position.set(28, 3.7, Z1 + 0.38); g.add(nap);
  for (const [sx, sgn] of [[22.5, 1], [33.5, -1]]) { const sk = plaszczyzna(5.2, 2.4, lam('#3d5a2c', { side: T.DoubleSide })); sk.rotation.y = Math.PI / 2; sk.position.set(sx, 1.4, Z1 - 2.6); g.add(sk); void sgn; }
  const szl = box(9.5, 0.14, 0.14, M.bialy, 28.3, 1.05, Z1 - 1.8, g); void szl;
  for (let k = 0; k < 6; k++) box(0.8, 0.15, 0.15, M.czerwony, 24.4 + k * 1.6, 1.05, Z1 - 1.8, g);
  box(0.4, 1.2, 0.4, lam('#4a4a4a'), 33.4, 0.6, Z1 - 1.8, g);
  box(2.6, 2.7, 2.4, lam('#7a8060'), 38, 1.35, Z1 - 2.6, g); box(2.2, 0.8, 0.05, M.szyba, 38, 1.8, Z1 - 1.37, g); box(2.9, 0.15, 2.7, lam('#4b5a37'), 38, 2.77, Z1 - 2.6, g);
  zol(31.5, Z1 - 1.0, 0, { rece: true });
  // flaga na maszcie przy placu
  cyl(0.1, 0.14, 12, M.metal, 41, 6, -99, g); flaga(g, 41, 11.2, -99);
  // sztab (budynek dowództwa) i koszary
  gmach(g, 34, -118.5, 28, 10, 9, '#a9a98a');
  const dr = plaszczyzna(2.6, 2.7, lam('#3d5a2c')); dr.position.set(34, 1.35, -113.45); g.add(dr);
  box(5, 0.6, 3, M.beton, 34, 0.3, -112.6, g);
  const sz = szyld(`${NAZWA_STYLU[stl]} nr ${nr}`, 0.7, { tlo: '#e8e0c8', kolor: '#2d3a1d', szer: Math.min(22, NAZWA_STYLU[stl].length * 0.62 + 6), fs: 56 }); sz.position.set(34, 6.8, -113.43); g.add(sz);
  for (const x of [60, 77]) gmach(g, x, -118.5, x === 60 ? 16 : 14, 10, 9, '#b4ae90');
  const h = szyld('LUDOWE WOJSKO POLSKIE – NA STRAŻY POKOJU', 0.7, { tlo: '#a31f1f', kolor: '#fff', szer: 13, fs: 52 }); h.position.set(60.5, 7.5, -113.43); g.add(h);
  // zestaw charakterystyczny dla rodzaju jednostki (na wschód od placu, z widokiem od ulicy)
  const z = new T.Group(); z.position.set(69, 0, -103); g.add(z);
  ZESTAWY[stl](z, zol);
  // żołnierze na placu
  for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) zol(26 + c * 1.1, -104 + r * 1.3, Math.PI);
  zol(29, -108.5, 0, { rece: true });
  return g;
}
const ZESTAWY = {
  ogolna(z, zol) {
    for (const x of [-16, 3]) wiata(z, x + 7, 0, 15, 7);
    for (const [i, x] of [-14, -9, -4].entries()) { const t = S.auto('star_wp'); t.position.set(x, 0, 0); t.rotation.y = Math.PI / 2; z.add(t); void i; }
    for (const x of [5, 10, 15]) { const t = skot('#4b5a37'); t.position.set(x, 0, 0); z.add(t); t.scale.setScalar(0.85); }
    zol(66, -102, 0, { kask: '#3d4a2c', rece: true });
  },
  lotnicza(z, zol) {
    const p = plaszczyzna(34, 11, lam('#8a8c86')); p.rotation.x = -Math.PI / 2; p.position.set(0, 0.05, 0); z.add(p);
    for (let x = -15; x <= 15; x += 3) { const l = plaszczyzna(1.6, 0.25, M.bialy); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.06, 3.8); z.add(l); }
    for (const [x, zz, r] of [[-9, -1.2, 0.0], [-2, 1.2, 0.0]]) { const m = mig(); m.position.set(x, 0, zz); m.rotation.y = r; z.add(m); }
    box(9, 4.2, 6.5, lam('#8a8f88'), 12, 2.1, -1.5, z); box(9.4, 0.5, 6.9, lam('#5a5e52'), 12, 4.4, -1.5, z);   // hangar
    box(7, 3.4, 0.08, lam('#3d4a2c'), 12, 1.7, 1.78, z);
    box(2.6, 7, 2.6, M.beton, 15.2, 3.5, 4.2, z); box(3.4, 1.2, 3.4, lam('#2c3a46'), 15.2, 7.6, 4.2, z); box(3.8, 0.2, 3.8, M.beton, 15.2, 8.3, 4.2, z);   // wieża kontroli
    cyl(0.04, 0.04, 4.5, M.metal, -16, 2.2, 4, z); const wo = new T.Mesh(new T.ConeGeometry(0.4, 1.8, 8), lam('#e86a1a')); wo.rotation.z = Math.PI / 2; wo.position.set(-15.2, 4.4, 4); z.add(wo);
    zol(66, -100, 0, { rece: true });
  },
  szkola(z, zol) {
    box(30, 0.04, 0.5, lam('#4a4a40'), 0, 0.05, -3.4, z);                                   // rów
    for (const x of [-12, -4, 6]) { box(0.3, 2.6, 0.3, M.drewno, x, 1.3, 0, z); box(0.3, 2.6, 0.3, M.drewno, x + 2.8, 1.3, 0, z); box(3.1, 0.2, 0.3, M.drewno, x + 1.4, 2.3 - (x === 6 ? 0.5 : 0), 0, z); }
    box(5, 2.2, 0.35, lam('#7a5a3a'), -8, 1.1, 3.5, z);                                    // ścianka
    for (let k = 0; k < 4; k++) box(5, 0.06, 0.37, lam('#5a3e24'), -8, 0.5 + k * 0.55, 3.5, z);
    box(0.2, 1.6, 0.2, M.drewno, 2, 0.8, 3.5, z); box(4.5, 0.2, 0.2, M.drewno, 4.2, 1.5, 3.5, z); box(0.2, 1.6, 0.2, M.drewno, 6.4, 0.8, 3.5, z);   // belka
    for (let k = 0; k < 6; k++) { box(0.9, 1.1, 0.06, lam('#e8e0c0'), 8 + k * 1.5, 0.9, -5.3, z); box(0.5, 0.5, 0.07, lam('#a31f1f'), 8 + k * 1.5, 1.0, -5.3, z); }  // tarcze
    box(34, 0.5, 0.5, lam('#6a5a3a'), 0, 0.25, -5.9, z);                                   // wał strzelnicy
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) zol(60 + c * 1.1, -100 + r * 1.2, 0, { rece: false });
  },
  laczn(z, zol) {
    maszt(24, '#c8202a', z, -14, -2); maszt(18, '#c8202a', z, -6, 2); maszt(14, '#c8202a', z, 6, -3);
    antena(z, 12, 3, 0.6); antena(z, 16, -2, -0.5);
    box(5, 2.6, 2.4, lam('#5a6a40'), -1, 1.3, 4.2, z); box(5.2, 0.15, 2.6, lam('#3d4a2c'), -1, 2.7, 4.2, z);
    const t = S.auto('star_wp'); t.position.set(6, 0, 4); t.rotation.y = Math.PI / 2; z.add(t); box(2.3, 2.4, 3.6, lam('#4a5a37'), 3.2, 2.3, 4, z);
    zol(66, -101, 0, { rece: true });
  },
  sztab(z, zol) {
    for (let k = 0; k < 3; k++) { const a = S.auto(k === 1 ? 'fiat125' : 'polonez', '#1a1a1c'); a.position.set(-12 + k * 4.4, 0, 3.5); a.rotation.y = Math.PI / 2; z.add(a); }
    for (const x of [-4, 0, 4]) { cyl(0.08, 0.12, 8, M.metal, x + 6, 4, -3.6, z); flaga(z, x + 6, 7.4, -3.6); }
    box(3.4, 2.6, 3.4, M.beton, 13, 1.3, 1, z); box(2.6, 4.8, 2.6, lam('#a8a496'), 13, 5, 1, z);      // pomnik
    const gw = new T.Mesh(new T.CircleGeometry(0.7, 5), lam('#c8202a')); gw.position.set(13, 5.6, 2.33); z.add(gw);
    zol(67, -100.5, Math.PI, { rece: true }); zol(69.2, -100.5, Math.PI, { rece: true });
    for (const dx of [-1, 1]) zol(72.5 + dx * 1.4, -99, 0, { rece: true, czapka: '#2e3820' });
  },
  mw(z, zol) {
    const w = plaszczyzna(34, 6.5, lam('#2f5870')); w.rotation.x = -Math.PI / 2; w.position.set(0, 0.07, -2.8); z.add(w);
    box(34, 0.5, 0.5, M.beton, 0, 0.25, 0.7, z);                                           // nabrzeże
    for (let x = -15; x <= 15; x += 5) box(0.3, 0.7, 0.3, M.metal, x, 0.4, 0.95, z);
    const kad = plan([[-12, -2.5], [8, -2.5], [12.5, 0], [8, 2.5], [-12, 2.5]], 2.4, lam('#6a7480')); kad.position.set(-3, 0.1, -3.4); z.add(kad);
    const pas = plan([[-12, -2.5], [8, -2.5], [12.5, 0], [8, 2.5], [-12, 2.5]], 0.15, lam('#a31f1f')); pas.position.set(-3, 0.1, -3.4); pas.scale.set(1.0, 1, 1); z.add(pas);
    box(7, 2.2, 3.2, lam('#7e8894'), -5, 3.7, -3.4, z); box(3.4, 1.7, 2.6, lam('#7e8894'), -4.6, 5.6, -3.4, z); box(3.0, 0.5, 2.7, M.ciemny, -4.6, 5.9, -3.4, z);
    cyl(0.1, 0.14, 7, M.metal, -3, 9.2, -3.4, z); box(2.2, 0.1, 0.1, M.metal, -3, 8.4, -3.4, z);
    cyl(0.06, 0.1, 1.6, M.metal, -4.6, 7.3, -3.4, z);
    const dz = cyl(0.12, 0.16, 4, M.ciemny, 6.2, 3.2, -3.4, z); dz.rotation.z = Math.PI / 2 - 0.12; box(1.6, 0.8, 1.6, lam('#6a7480'), 4.6, 2.9, -3.4, z);
    box(1.8, 0.3, 4.6, lam('#d9a520'), 12.5, 1.6, 0.0, z);
    for (let k = 0; k < 2; k++) zol(66 + k * 1.2, -99.5, Math.PI, { rece: true });
  },
  ow(z, zol) {
    dzialo(z, -12, -1.5, 0.1, 6); dzialo(z, -3, 1.5, -0.1, 6);
    box(4.6, 2.2, 3.4, M.beton, 5, 1.1, 3.2, z); box(3.2, 0.5, 0.06, M.ciemny, 5, 1.6, 4.92, z);
    cyl(0.14, 0.2, 9, M.metal, 12, 4.5, -2, z); box(5.2, 2.8, 0.25, lam('#cfd2c8'), 12, 8.8, -2, z).rotation.y = 0.5; box(1.2, 1, 1.2, M.metal, 12, 9.5, -2.4, z);
    box(3.4, 2.6, 2.4, lam('#5a6a40'), 14, 1.3, 3.8, z);
    for (let k = 0; k < 5; k++) box(0.9, 0.6, 0.6, lam('#6a6a40'), -8 + k * 1.1, 0.3, 4.4, z);
    zol(66, -100, 0, { rece: true });
  },
  inz(z, zol) {
    for (let k = 0; k < 3; k++) pontony(z, -14 + k * 3.4, -1, Math.PI / 2 - 0.0);
    box(4, 1.4, 2.4, lam('#d9a520'), 1, 1.2, 3.4, z); box(2.2, 1.4, 2.0, lam('#d9a520'), 0.4, 2.6, 3.4, z); box(0.4, 1.5, 3.4, M.metal, 3.5, 1.1, 3.4, z);
    for (const s of [-1, 1]) box(4.2, 0.7, 0.8, M.ciemny, 1, 0.4, 3.4 + s * 1.3, z);
    const dz = box(0.4, 7, 0.4, lam('#d9a520'), 11, 3.5, -3, z); dz.rotation.z = -0.35; box(5, 0.4, 0.4, lam('#d9a520'), 8.7, 6.6, -3, z);
    box(2.6, 1.6, 2.6, lam('#d9a520'), 12.4, 0.9, -3, z);
    for (let k = 0; k < 6; k++) box(5, 0.4, 0.4, M.drewno, 5, 0.25 + (k % 3) * 0.4, 4 + Math.floor(k / 3) * 0.5, z);
    zol(66, -100, 0, { rece: true });
  },
  chem(z, zol) {
    for (let k = 0; k < 3; k++) cysterna(z, -14 + k * 3.8, -1.5, Math.PI / 2);
    box(6.5, 2.6, 5.2, lam('#4b5a37'), 6, 1.3, -2.4, z);
    const dach = new T.Mesh(new T.ConeGeometry(4.9, 1.6, 4), lam('#3d4a2c')); dach.rotation.y = Math.PI / 4; dach.position.set(6, 3.4, -2.4); z.add(dach);
    const od = szyld('ODKAŻALNIA', 0.5, { tlo: '#d9c020', kolor: '#111', szer: 3.6 }); od.position.set(6, 2.0, 0.22); z.add(od);
    for (const x of [-14, -2, 10]) { const pl = new T.Mesh(new T.ConeGeometry(0.5, 0.9, 3), lam('#d9c020')); pl.position.set(x, 1.3, 3.8); z.add(pl); cyl(0.04, 0.04, 1.4, M.metal, x, 0.7, 3.8, z); }
    for (let k = 0; k < 4; k++) cyl(0.35, 0.35, 0.9, lam('#7a7a52'), 0 + k * 0.9, 0.45, 4.3, z);
    zol(66, -100, 0, { rece: true, kask: '#3d4a2c' });
  },
};

/* ================================================================ wnętrze: garnizon (pokoje g_*) */
function budujGarnizonWnetrze() {
  const P = S.WN_POM, { wnetrze, sciana, podloga, sufit, mebel, punktW, MAT, DR, TK } = P;
  const W = wnetrze('garnizon', 1200, 0, [0, 0, 48, 42], 8, 'garnizon'); W.hala = true;
  const kh = lam('#86946a'), wb = lam('#e6e0c8');
  const R = {
    biuro: { dol: kh, gora: wb, lam: 1.5 }, pop: { dol: MAT.lamperiaCzerw, gora: MAT.farbaBiala, lam: 1.5 },
    hala: { dol: lam('#8a9868'), gora: MAT.halaSciana, lam: 1.8 }, kosz: { dol: kh, gora: MAT.farbaZolta, lam: 1.5 },
    stol: { dol: lam('#8fa08a'), gora: MAT.farbaBiala, lam: 1.6 }, plac: { dol: lam('#8a8a80'), gora: lam('#b8b4a4'), lam: 1.2 },
  };
  const hB = 3.0, H = W.H;
  // pasek biur
  for (const [x0, x1, r] of [[0, 6, R.biuro], [6, 12, R.biuro], [12, 18, R.biuro], [18, 24, R.pop], [24, 30, R.biuro]]) {
    sciana(W, x0, 0, x1, 0, r, null, [{ c: (x0 + x1) / 2, w: 1.6, y0: 1.0, y1: 2.2 }], hB);
    sufit(W.g, x0, 0, x1, 5, hB, MAT.sufit);
    podloga(W.g, x0, 0, x1, 5, x0 === 6 ? MAT.parkiet : MAT.lastryko, 1.0, 0.002);
  }
  for (const x of [6, 12, 18, 24]) sciana(W, x, 0, x, 5, x === 18 ? R.pop : R.biuro, x === 24 ? R.pop : R.biuro, null, hB);
  sciana(W, 0, 0, 0, 5, R.biuro, null, null, hB);
  sciana(W, 30, 0, 30, 5, null, R.biuro, null, hB);
  sciana(W, 0, 5, 30, 5, R.hala, R.biuro, [3, 9, 15, 21, 27].map(c => ({ c, w: 1.0 })), hB);
  box(30, H - hB, 0.3, MAT.halaSciana, 15, hB + (H - hB) / 2, 5, W.g);
  // hala stanowiska
  sciana(W, 0, 5, 0, 20, R.hala, null);
  sciana(W, 30, 5, 30, 20, null, R.hala, [{ c: 8.5, w: 1.4 }, { c: 16.5, w: 1.4 }]);
  sciana(W, 0, 20, 30, 20, R.plac, R.hala, [{ c: 24, w: 2.4 }]);
  podloga(W.g, 0, 5, 30, 20, MAT.posadzka, 4.0);
  sufit(W.g, 0, 5, 30, 20, H, MAT.halaSciana);
  for (let z = 7; z < 20; z += 3.2) { W.g.add(box(29.6, 0.06, 1.0, MAT.swietlik, 15, H - 0.04, z)); W.g.add(box(29.6, 0.35, 0.18, MAT.stal, 15, H - 0.4, z + 1.6)); }
  // wartownia przy wyjściu
  box(2.2, 2.4, 2.0, lam('#8a9068'), 12.4, 1.2, 18.8, W.g); box(1.6, 0.8, 0.05, MAT.szyba, 12.4, 1.6, 17.78, W.g); P.kolizja(W, 11.3, 17.8, 13.5, 20);
  box(1.6, 2.1, 0.08, lam('#3d5a2c'), 15, 1.05, 19.92, W.g);
  const wy = szyld('WARTOWNIA – WYJŚCIE', 0.25, { tlo: '#2a7a3a', kolor: '#fff', szer: 2.2 }); wy.position.set(15, 2.4, 19.85); wy.rotation.y = Math.PI; W.g.add(wy);
  const wp = szyld('NA PLAC APELOWY ▶', 0.25, { tlo: '#3d4a2c', kolor: '#fff', szer: 2.4 }); wp.position.set(24, 2.45, 19.85); wp.rotation.y = Math.PI; W.g.add(wp);
  // biura – meble stałe
  const biurko = (cx, z, mat) => { mebel(W, 1.5, 0.76, 0.8, mat || DR('#6a4a2e'), cx, 0.38, z, true); };
  biurko(3, 1.4); biurko(9, 1.4, DR('#4a2e1a')); mebel(W, 3.6, 0.76, 1.1, TK('#4a5a3a'), 15, 0.38, 1.6, true); mebel(W, 3.0, 0.76, 1.0, lam('#8a1a1a'), 21, 0.38, 1.5, true);
  mebel(W, 1.0, 0.76, 1.0, DR('#6a4a2e'), 26, 0.38, 3.0, true);
  mebel(W, 0.6, 0.45, 0.35, lam('#3a3a3a'), 29.5, 2.2, 1.0); mebel(W, 0.6, 0.76, 0.6, DR('#6a4a2e'), 29.5, 0.38, 4.5, true);
  // skrzydło wschodnie: koszary (północ) i stołówka (południe)
  const hS = hB;
  sufit(W.g, 30, 5, 48, 20, hS, MAT.sufit);
  podloga(W.g, 30, 5, 48, 12.5, MAT.linoleum, 1.0, 0.002); podloga(W.g, 30, 12.5, 48, 20, MAT.lastryko, 1.0, 0.002);
  sciana(W, 30, 5, 48, 5, R.kosz, null, [{ c: 39, w: 1.6, y0: 1.0, y1: 2.2 }], hS);
  sciana(W, 48, 5, 48, 12.5, null, R.kosz, [{ c: 8.5, w: 1.4, y0: 1.0, y1: 2.2 }], hS);
  sciana(W, 48, 12.5, 48, 20, null, R.stol, [{ c: 18.5, w: 1.4, y0: 1.0, y1: 2.2 }], hS);
  sciana(W, 30, 12.5, 48, 12.5, R.stol, R.kosz, null, hS);
  sciana(W, 30, 20, 48, 20, R.plac, R.stol, null, hS);
  // plac apelowy – bez sufitu
  podloga(W.g, 0, 20, 48, 42, lam('#8a8c82'), 3, 0.001);
  sciana(W, 0, 20, 0, 42, R.plac, null, null, 3.4);
  sciana(W, 48, 20, 48, 42, null, R.plac, null, 3.4);
  sciana(W, 0, 42, 48, 42, null, R.plac, null, 3.4);
  for (const [w, d, x, z] of [[40, 0.12, 24, 24], [40, 0.12, 24, 40], [0.12, 16, 4, 32], [0.12, 16, 44, 32]]) { const l = S.plaszczyzna(w, d, M.linia); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.01, z); W.g.add(l); }
  cyl(0.1, 0.14, 11, M.metal, 24, 5.5, 22.2, W.g); flaga(W.g, 24, 10.2, 22.2);
  mebel(W, 6, 0.8, 2.4, lam('#7a7a70'), 24, 0.4, 22.5, true);
  box(6.2, 0.1, 2.6, lam('#a31f1f'), 24, 0.85, 22.5, W.g);
  // koszary: piętrowe łóżka, szafki
  for (let k = 0; k < 4; k++) {
    const x = 32.5 + k * 3.8;
    mebel(W, 0.9, 0.08, 2.0, M.metal, x, 0.5, 5.9, true); mebel(W, 0.9, 0.08, 2.0, M.metal, x, 1.4, 5.9, false);
    W.g.add(box(0.85, 0.12, 1.9, lam('#4a5a37'), x, 0.58, 5.9)); W.g.add(box(0.85, 0.12, 1.9, lam('#4a5a37'), x, 1.48, 5.9));
    for (const sx of [-0.42, 0.42]) for (const sz of [-0.95, 0.95]) W.g.add(box(0.05, 1.6, 0.05, M.metal, x + sx, 0.8, 5.9 + sz));
    W.g.add(box(0.85, 0.12, 0.5, M.bialy, x, 0.68, 5.1));
  }
  for (let k = 0; k < 3; k++) {
    const z = 7.6 + k * 1.6;
    for (const y of [0.5, 1.4]) { W.g.add(box(2.0, 0.08, 0.9, M.metal, 46.9, y, z)); W.g.add(box(1.95, 0.12, 0.85, lam('#4a5a37'), 46.9, y + 0.08, z)); W.g.add(box(0.5, 0.1, 0.5, M.bialy, 47.6, y + 0.18, z)); }
    for (const sx of [-0.95, 0.95]) for (const sz of [-0.42, 0.42]) W.g.add(box(0.05, 1.6, 0.05, M.metal, 46.9 + sx, 0.8, z + sz));
    P.kolizja(W, 45.8, z - 0.5, 47.9, z + 0.5);
  }
  for (let k = 0; k < 5; k++) mebel(W, 0.5, 1.8, 0.5, MAT.stal, 31.4, 0.9, 6.4 + k * 1.1, k < 5);
  mebel(W, 1.6, 0.76, 0.8, DR('#6a4a2e'), 39, 0.38, 10.4, true);
  W.g.add(box(0.5, 0.3, 0.4, lam('#c8b890'), 38.7, 0.9, 10.4));
  const tbl = szyld('PORZĄDEK W SZAFCE – WIZYTACJA CODZIENNIE', 0.3, { tlo: '#e8e0c8', kolor: '#2a3a1a', szer: 3.4 }); tbl.position.set(39, 2.2, 5.1); W.g.add(tbl);
  // stołówka: długie stoły z ławami, okienko wydawcze
  for (let k = 0; k < 2; k++) {
    const z = 14.2 + k * 2.6;
    mebel(W, 7.0, 0.05, 0.8, DR('#7a5a3a'), 38, 0.78, z, false);
    for (const x of [35, 41]) W.g.add(box(0.08, 0.76, 0.7, M.drewno, x, 0.38, z));
    for (const sz of [-0.62, 0.62]) { mebel(W, 7.0, 0.05, 0.28, DR('#7a5a3a'), 38, 0.46, z + sz, false); }
    kolizja_stolu(W, 34.4, z - 0.4, 41.6, z + 0.4);
  }
  mebel(W, 0.9, 1.0, 5.0, MAT.stal, 47.4, 0.5, 16.3, true);
  W.g.add(box(0.5, 0.5, 0.5, M.alu, 47.4, 1.25, 15.2)); W.g.add(cyl(0.3, 0.3, 0.5, M.alu, 47.4, 1.25, 17.0));
  const st = szyld('WYDAWANIE POSIŁKÓW: 7:00 • 13:00 • 18:00', 0.3, { tlo: '#e8e0c8', kolor: '#2a4a2a', szer: 3.8 }); st.position.set(47.9, 2.5, 16.3); st.rotation.y = -Math.PI / 2; W.g.add(st);
  W.swiatla.push([8, 5.5, 12], [22, 5.5, 12], [9, 2.6, 2.5], [21, 2.6, 2.5]);
  W.kolStat = W.kol.length;
  punktW(W, 'g_kancelaria', 'Kancelaria jednostki', 3, 1.4, 0, 'urlop, przepustka, wnioski, rozkazy dzienne', { d: 1.6 });
  punktW(W, 'g_dowodca', 'Gabinet dowódcy jednostki', 9, 1.4, 0, 'raport o awans, rozmowa z dowódcą', { d: 1.6 });
  punktW(W, 'g_kwatermistrz', 'Kwatermistrz', 15, 1.6, 0, 'kwatera, mundur, talony, domy wypoczynkowe', { d: 1.6 });
  punktW(W, 'g_pop', 'Zastępca dowódcy ds. politycznych (POP PZPR)', 21, 1.5, 0, 'organizacja partyjna w jednostce', { d: 1.6 });
  punktW(W, 'g_swietlica', 'Świetlica żołnierska', 27, 1.4, 0, 'gazety, szachy, telewizor, herbata', { d: 1.6, r: 2.0 });
  punktW(W, 'g_stanowisko', 'Twoje stanowisko służbowe', 8.5, 12.65, 0, 'dodatkowa służba, fucha w warsztacie', { d: 1.6 });
  punktW(W, 'g_brama', 'Wartownia – wyjście', 15, 19.6, Math.PI, 'przepustka i wyjście z jednostki', { d: 1.8 });
  punktW(W, 'g_koszary', 'Izba żołnierska w koszarach', 45.6, 9, -Math.PI / 2, 'łóżko, szafka, apel wieczorny', { d: 1.5 });
  punktW(W, 'g_stolowka', 'Stołówka jednostki', 46.2, 16.3, -Math.PI / 2, 'wyżywienie żołnierskie – karmi jednostka', { d: 1.5 });
  punktW(W, 'g_plac', 'Plac apelowy', 24, 38.5, 0, 'apel, musztra, defilada, dodatkowa służba', { d: 1.5, r: 3.6 });
  return W;
}
function kolizja_stolu(W, x0, z0, x1, z1) { S.WN_POM.kolizja(W, x0, z0, x1, z1); }

/* ---- hale stanowiska zależne od rodzaju jednostki: zwracają [x, z, rot, d, nazwa, opis] */
const HALE = {
  ogolna(W, g, zol, P) {
    const { mebel, MAT } = P;
    for (const [x, z, rot] of [[6, 10, 0], [12.5, 10, 0], [19, 10, 0], [6, 16, Math.PI], [12.5, 16, Math.PI]]) {
      const t = S.auto('star_wp'); t.position.set(x, 0, z); t.rotation.y = rot + Math.PI / 2; g.add(t);
    }
    const sk = skot('#4b5a37'); sk.position.set(23, 0, 16); sk.rotation.y = Math.PI / 2; g.add(sk);
    zol(9.4, 13, 1, { rece: true }); zol(16, 13, 4, { rece: true }); zol(22, 13.5, 2, { kask: '#3d4a2c' }); zol(8.5, 12.65, 0, { czapka: null, kask: '#3d4a2c', rece: true });
    void mebel; void MAT;
    return [8.5, 12.65, 0, 1.6, 'Twoje stanowisko – park maszyn', 'konserwacja pojazdów, dodatkowa służba, fucha'];
  },
  lotnicza(W, g, zol, P) {
    const { mebel } = P;
    for (const [x, z, r] of [[10, 12, 0.3], [21, 15, -0.3]]) { const m = mig(); m.position.set(x, 0, z); m.rotation.y = r; m.scale.setScalar(1.25); g.add(m); }
    for (const x of [5, 15]) mebel(W, 1.4, 1.0, 0.8, lam('#d9a520'), x, 0.5, 18, false);
    for (let k = 0; k < 4; k++) { const b = cyl(0.3, 0.3, 1.0, lam('#6a7a58'), 3 + k * 0.7, 0.5, 7, g, 10); void b; }
    zol(8, 14.4, 0, { kask: '#3e5068', rece: true }); zol(18.5, 17.2, 2, { kask: '#3e5068' }); zol(5.6, 11.4, 0.5, { kask: '#3e5068', rece: true });
    const s = szyld('HANGAR ESKADRY – NIE PALIĆ!', 0.5, { tlo: '#c8202a', kolor: '#fff', szer: 5.5 }); s.position.set(15, 5.2, 19.85); s.rotation.y = Math.PI; g.add(s);
    return [5.6, 12.6, 0, 1.6, 'Twoje stanowisko – hangar eskadry', 'obsługa naziemna samolotów, dodatkowa służba'];
  },
  szkola(W, g, zol, P) {
    const { mebel, DR } = P;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { mebel(W, 1.3, 0.76, 0.6, DR('#6a4a2e'), 5 + c * 2.4, 0.38, 8.2 + r * 1.9, true); zol(5 + c * 2.4, 8.9 + r * 1.9, Math.PI, { siedzi: true }); }
    mebel(W, 12, 1.8, 0.1, lam('#2a3a2a'), 10, 1.8, 6.1, false);
    mebel(W, 1.6, 0.9, 0.7, DR('#4a2e1a'), 17, 0.45, 7, true); zol(17, 6.1, 0, { czapka: '#2e3820' });
    for (let k = 0; k < 4; k++) { mebel(W, 1.3, 0.12, 2.4, lam('#4a3a24'), 24.5, 0.9 + k * 0.01, 9 + k * 2.6, false); }
    const s = szyld('SZKOŁA PODOFICERSKA – SALA SZKOLENIOWA', 0.5, { tlo: '#3d4a2c', kolor: '#fff', szer: 6.5 }); s.position.set(15, 5.2, 19.85); s.rotation.y = Math.PI; g.add(s);
    return [7, 7.2, 0, 1.6, 'Twoje stanowisko – sala szkolna', 'szkolenie, zajęcia z regulaminów, dodatkowa służba'];
  },
  laczn(W, g, zol, P) {
    const { mebel, MAT } = P;
    for (let k = 0; k < 6; k++) { mebel(W, 0.9, 2.0, 0.7, lam('#4a5058'), 4 + k * 1.1, 1.0, 6.2, true); for (let j = 0; j < 4; j++) { const p = cyl(0.04, 0.04, 0.04, new T.MeshBasicMaterial({ color: pick(['#d83030', '#30c040', '#e8c030']) }), 4 + k * 1.1 - 0.25 + j * 0.16, 1.5, 5.82, g); p.rotation.x = Math.PI / 2; }}
    mebel(W, 6, 0.76, 1.1, lam('#4a5058'), 12, 0.38, 10.6, true);
    for (let k = 0; k < 4; k++) { const t = box(0.5, 0.18, 0.4, M.ciemny, 9.6 + k * 1.6, 0.9, 10.4, g); void t; zol(9.6 + k * 1.6, 11.3, Math.PI, { siedzi: true, czapka: null }); }
    mebel(W, 1.0, 1.2, 2.4, lam('#3a4048'), 25, 0.6, 14, true); box(0.2, 5, 0.2, M.metal, 25, 3, 14, g);
    const s = szyld('WĘZEŁ ŁĄCZNOŚCI – WSTĘP WZBRONIONY', 0.5, { tlo: '#a31f1f', kolor: '#fff', szer: 6.2 }); s.position.set(15, 5.2, 19.85); s.rotation.y = Math.PI; g.add(s);
    void MAT;
    return [13, 9.2, 0, 1.6, 'Twoje stanowisko – węzeł łączności', 'dyżur przy radiostacji, centralka, dodatkowa służba'];
  },
  sztab(W, g, zol, P) {
    const { mebel, DR } = P;
    mebel(W, 9, 0.76, 2.6, DR('#4a2e1a'), 15, 0.38, 12.5, true); const mp = S.plaszczyzna(8.6, 2.2, lam('#cdd3a8')); mp.rotation.x = -Math.PI / 2; mp.position.set(15, 0.79, 12.5); g.add(mp);
    for (const x of [11, 13, 15, 17, 19]) for (const sz of [-1, 1]) { mebel(W, 0.5, 0.45, 0.5, lam('#3a3a3a'), x, 0.23, 12.5 + sz * 2.1, false); }
    for (const [x, rot] of [[11, 0], [15, Math.PI], [19, 0]]) zol(x, 12.5 + (rot ? 2.2 : -2.2), rot, { czapka: '#2e3820', wlosy: '#6a6a6a' });
    const mapa = S.plaszczyzna(8, 3.6, lam('#cdd3a8')); mapa.position.set(15, 3.6, 5.2); g.add(mapa);
    for (let k = 0; k < 6; k++) box(0.5, 0.5, 0.05, lam(k % 2 ? '#c8202a' : '#2a4a8a'), 11.5 + k * 1.3, 3.4 + (k % 3) * 0.5, 5.18, g);
    const s = szyld('SZTAB – SALA ODPRAW', 0.5, { tlo: '#3d4a2c', kolor: '#fff', szer: 4.2 }); s.position.set(15, 5.2, 19.85); s.rotation.y = Math.PI; g.add(s);
    return [15, 15.4, Math.PI, 1.6, 'Twoje stanowisko – sala odpraw sztabu', 'kancelaria sztabu, kurier, dodatkowa służba'];
  },
  mw(W, g, zol, P) {
    const { mebel } = P;
    const kad = plan([[-4, -1.4], [3, -1.4], [5.4, 0], [3, 1.4], [-4, 1.4]], 1.2, lam('#6a7480')); kad.position.set(17, 0.55, 13); g.add(kad);
    for (const dz of [-1.0, 1.0]) for (const dx of [-2, 2]) box(0.3, 0.55, 0.3, M.drewno, 17 + dx, 0.28, 13 + dz, g);
    mebel(W, 1.4, 0.9, 0.8, lam('#3a4a5a'), 5, 0.45, 8, true); box(0.15, 1.2, 0.15, M.metal, 8, 0.6, 8, g);
    for (let k = 0; k < 6; k++) box(0.5, 0.4, 0.35, lam(pick(['#7a3a2a', '#3a4a6a', '#6a5a3a'])), 4 + k * 0.7, 1.15, 7.2, g);
    zol(9, 14, 1, { rece: true, spodnie: '#1a2438' }); zol(21, 14.5, 3, {}); zol(8.5, 12.65, 0, { rece: true });
    const kot = cyl(0.5, 0.5, 1.4, lam('#3a3a3a'), 25, 0.7, 10, g, 12); void kot;
    const s = szyld('WARSZTAT OKRĘTOWY – MARYNARKA WOJENNA', 0.5, { tlo: '#1d3f7a', kolor: '#fff', szer: 7 }); s.position.set(15, 5.2, 19.85); s.rotation.y = Math.PI; g.add(s);
    return [8.5, 12.65, 0, 1.6, 'Twoje stanowisko – warsztat okrętowy', 'remont szalup, wachta portowa, dodatkowa służba'];
  },
  ow(W, g, zol, P) {
    const { mebel } = P;
    for (let k = 0; k < 3; k++) mebel(W, 2.2, 0.9, 1.0, lam('#3a4048'), 6 + k * 3, 0.45, 8, true);
    for (let k = 0; k < 3; k++) { const e = box(1.2, 0.8, 0.12, M.ciemny, 6 + k * 3, 1.5, 7.3, g); e.rotation.x = -0.3; const z = box(0.9, 0.6, 0.02, new T.MeshBasicMaterial({ color: '#2fc870' }), 6 + k * 3, 1.5, 7.37, g); z.rotation.x = -0.3; }
    const r = plaszczyzna(5, 3, lam('#cdd3a8')); r.position.set(25, 2.4, 5.2); g.add(r);
    const radar = cyl(2.2, 2.2, 0.2, lam('#1a3a2a'), 22, 1.3, 14, g, 20); const ant = box(0.2, 1.6, 0.2, M.metal, 22, 2.2, 14, g); void radar; void ant;
    for (let k = 0; k < 3; k++) { const l = cyl(0.2, 0.25, 3.0, M.ciemny, 8 + k * 1.1, 0.4, 16, g, 10); l.rotation.z = Math.PI / 2; }
    zol(7.5, 9.1, Math.PI, { siedzi: true }); zol(10.5, 9.1, Math.PI, { siedzi: true, czapka: '#2a4a7a' }); zol(8.5, 12.65, 0, { rece: true });
    const s = szyld('STANOWISKO DOWODZENIA BATERII – OBRONA WYBRZEŻA', 0.5, { tlo: '#2a4a7a', kolor: '#fff', szer: 8 }); s.position.set(15, 5.2, 19.85); s.rotation.y = Math.PI; g.add(s);
    return [8.5, 12.4, 0, 1.6, 'Twoje stanowisko – dowodzenie baterii', 'obserwacja, łączność z baterią, dodatkowa służba'];
  },
  inz(W, g, zol, P) {
    const { mebel } = P;
    for (let k = 0; k < 3; k++) { const p = new T.Group(); pontony(p, 0, 0, Math.PI / 2); p.position.set(10 + k * 3.4, 0, 16); p.scale.setScalar(0.8); g.add(p); }
    for (let k = 0; k < 8; k++) { const m = cyl(0.3, 0.3, 0.12, lam('#6a6a40'), 4 + (k % 4) * 0.8, 0.08, 7 + Math.floor(k / 4) * 0.8, g, 12); void m; }
    mebel(W, 3, 0.9, 0.8, MAT_STAL(P), 22, 0.45, 7, true); box(0.5, 0.15, 0.4, M.ciemny, 21, 0.98, 7, g);
    for (let k = 0; k < 3; k++) box(0.6, 0.4, 0.6, lam('#5a4a2a'), 25 + k * 0.7, 0.2, 14, g);
    zol(8.5, 12.65, 0, { kask: '#8a2a2a', rece: true }); zol(14, 13, 2, { kask: '#8a2a2a' }); zol(23, 8.4, 0, { kask: '#8a2a2a', rece: true });
    const s = szyld('PARK SAPERSKI – UWAGA, MINY ĆWICZEBNE', 0.5, { tlo: '#d9a520', kolor: '#222', szer: 7 }); s.position.set(15, 5.2, 19.85); s.rotation.y = Math.PI; g.add(s);
    return [8.5, 12.65, 0, 1.6, 'Twoje stanowisko – park saperski', 'przegląd sprzętu, ćwiczenia z minami, dodatkowa służba'];
  },
  chem(W, g, zol, P) {
    const { mebel, DR } = P;
    for (let k = 0; k < 3; k++) { mebel(W, 2.4, 0.9, 0.9, lam('#d8dcd8'), 6 + k * 3.4, 0.45, 8.2, true);
      for (let j = 0; j < 3; j++) { const f = cyl(0.12, 0.2, 0.4, new T.MeshLambertMaterial({ color: pick(['#d9c020', '#4a9a5a', '#c8502a']), transparent: true, opacity: 0.8 }), 5.4 + k * 3.4 + j * 0.6, 1.1, 8.2, g, 8); void f; } }
    mebel(W, 1.0, 2.2, 3.0, lam('#cfd4d0'), 26, 1.1, 8, true);
    for (let k = 0; k < 5; k++) { const m = new T.Mesh(new T.SphereGeometry(0.2, 8, 6), lam('#2a2a2a')); m.scale.set(1, 1.1, 0.9); m.position.set(12 + k * 0.6, 1.1, 14.8); g.add(m); }
    mebel(W, 3.4, 0.76, 0.9, DR('#6a4a2e'), 14.4, 0.38, 14.8, true);
    zol(8.5, 12.65, 0, { fartuch: '#e8e8e0', rece: true }); zol(14.4, 16.0, Math.PI, { fartuch: '#e8e8e0' }); zol(21, 11, 3, { fartuch: '#e8e8e0' });
    const s = szyld('LABORATORIUM CHEMICZNE – OBRONA PRZED SKAŻENIAMI', 0.5, { tlo: '#d9c020', kolor: '#111', szer: 8 }); s.position.set(15, 5.2, 19.85); s.rotation.y = Math.PI; g.add(s);
    return [8.5, 12.65, 0, 1.6, 'Twoje stanowisko – laboratorium', 'próbki, odkażanie, dodatkowa służba'];
  },
};
function MAT_STAL(P) { return P.MAT.stal; }

/* dynamiczne wyposażenie wnętrza: hala (rodzaj jednostki), napisy, ludzie – zależne od stanu */
let kluczWn = '';
function wyposazGarnizon(st, miasto) {
  const P = S.WN_POM, W = P.WN.garnizon; if (!W) return;
  const stl = STYL[rodzajZeStanu(st, miasto)] || 'ogolna', mu = MUND[stl];
  P.czyscDyn(W);
  const g = W.dynGrupa;
  const zol = (x, z, rot, o) => P.postac(g, Object.assign({ x, z, rot, ubranie: mu[0], spodnie: mu[1], czapka: mu[2] }, o || {}));
  // napisy nad drzwiami biur
  for (const [c, t] of [[3, 'KANCELARIA JEDNOSTKI'], [9, 'DOWÓDCA JEDNOSTKI'], [15, 'KWATERMISTRZ'], [21, 'POP PZPR'], [27, 'ŚWIETLICA ŻOŁNIERSKA']]) {
    const s = szyld(t, 0.28, { tlo: '#3d4a2c', kolor: '#fff', szer: Math.min(3.6, t.length * 0.17 + 0.4) }); s.position.set(c, 2.45, 5.17); g.add(s);
  }
  // hala zależna od rodzaju jednostki
  const stan = HALE[stl](W, g, zol, P);
  const ps = S.PUNKTY.find(p => p.id === 'g_stanowisko');
  if (ps) { ps.x = W.ox + stan[0]; ps.z = W.oz + stan[1]; ps.rot = stan[2]; ps.d = stan[3]; ps.nazwa = stan[4]; ps.opis = stan[5]; }
  // hasło
  let txt = st.haslo, tlo = '#a31f1f';
  if (st.stan_wojenny) { txt = 'STAN WOJENNY – ALARM BOJOWY – ZAKAZ OPUSZCZANIA JEDNOSTKI'; tlo = '#4b5a37'; }
  else if (st.rok >= 1989) { txt = 'WOJSKO POLSKIE – WIERNE OJCZYŹNIE'; tlo = '#3d4a2c'; }
  else if (!/WOJ|ARMI|ŻOŁNIER|OBRON|POKOJ|PRZYJA/i.test(txt || '')) txt = 'ŻOŁNIERZU! STRAŻ POKOJU I SOCJALIZMU W TWOICH RĘKACH';
  const h = szyld(txt, 0.7, { tlo, kolor: '#fff', szer: Math.min(27, txt.length * 0.36 + 2), fs: 48 }); h.position.set(15, 4.2, 5.17); g.add(h);
  // ludzie w biurach
  P.postac(g, { x: 3, z: 0.6, rot: 0, siedzi: true, ubranie: mu[0], czapka: mu[2], okulary: true });
  P.postac(g, { x: 9, z: 0.6, rot: 0, siedzi: true, ubranie: mu[0], czapka: '#2e3820', wlosy: '#6a6a6a' });
  P.postac(g, { x: 15, z: 0.7, rot: 0, siedzi: true, ubranie: mu[0], czapka: mu[2] });
  P.postac(g, { x: 21, z: 0.6, rot: 0, siedzi: true, ubranie: '#3a3a42', wlosy: '#2a2a2a' });
  zol(12.4, 19.2, 0, { siedzi: true });
  zol(2.2, 6.4, Math.PI / 2, { rece: true }); zol(28.8, 6.4, -Math.PI / 2);
  const fl = new T.Group(); box(0.9, 0.3, 0.02, M.bialy, 0.45, 0.15, 0, fl); box(0.9, 0.3, 0.02, lam('#c8202a'), 0.45, -0.15, 0, fl); fl.position.set(18.3, 2.2, 0.3); g.add(fl);
  const pz = szyld('PZPR', 0.4, { tlo: '#a31f1f', kolor: '#fff', szer: 1.2 }); pz.position.set(21, 2.1, 0.08); g.add(pz);
  const pl = szyld('WARTA – GRAFIK DYŻURÓW', 0.3, { tlo: '#e8e0c8', kolor: '#1a1a1a', szer: 2.2 }); pl.position.set(25.1, 1.5, 0.09); g.add(pl);
  const rz = szyld('KWATERY • WCZASY • TALONY', 0.3, { tlo: '#e8e0c8', kolor: '#2a4a2a', szer: 3.0 }); rz.position.set(15, 2.2, 0.08); g.add(rz);
  // koszary i stołówka – ludzie
  zol(34.5, 8.2, 1, { czapka: null, siedzi: true }); zol(43, 10.8, 3, { czapka: null });
  zol(47.4, 16.3 - 1.0, -Math.PI / 2, { fartuch: '#e8e8e0', czapka: '#e8e8e0' });
  for (let k = 0; k < 4; k++) zol(35.5 + k * 1.8, 14.2, 0, { czapka: null, siedzi: true });
  for (let k = 0; k < 3; k++) zol(36.5 + k * 2, 16.8, Math.PI, { czapka: null, siedzi: true });
  // plac apelowy: pododdział w dwuszeregu i oficer na trybunie
  for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) zol(17.5 + c * 1.3, 29 + r * 1.4, Math.PI);
  zol(24, 22.4, 0, { czapka: '#2e3820', wlosy: '#6a6a6a', rece: false });
  zol(24, 26.5, 0, { rece: true });
  W.dyn = null;
}


/* klimatyczne opisy pokoi g_* i k_* (okno budynku w gra.js) */
const OPISY = {
  g_kancelaria: () => 'Pisarz kancelaryjny stempluje rozkazy dzienne: „Urlop? Raport przez dowódcę kompanii, w trzech egzemplarzach”.',
  g_dowodca: (st) => `Dowódca jednostki za biurkiem pod portretem Generała. Na pagonach masz: ${st.stopien || 'szeregowy'}. „Co tam, żołnierzu?”`,
  g_kwatermistrz: () => 'Kwatermistrz trzyma segregator z przydziałami kwater, mundurów, talonów i skierowań do domów wypoczynkowych.',
  g_pop: (st) => st.partia ? 'Zastępca dowódcy ds. politycznych: „Towarzyszu, zebranie partyjne w czwartek po capstrzyku”.' : 'Zastępca dowódcy ds. politycznych: „Przemyślcie legitymację, towarzyszu. Bez niej awanse kończą się na sierżancie”.',
  g_swietlica: () => 'Świetlica żołnierska: telewizor, szachy, „Żołnierz Wolności” i herbata w szklankach. Na ścianie portret Generała.',
  g_stolowka: () => 'Stołówka jednostki. Kuchnia wydaje zupę, kaszę z gulaszem i herbatę – żołnierza karmi jednostka, nie sklep. Kucharz nalewa chochlą.',
  g_koszary: () => 'Izba żołnierska: piętrowe łóżka, szafki z ewidencją i wizytacja o poranku. Pod poduszką list z domu.',
  g_stanowisko: () => 'Twoje stanowisko służbowe. Plutonowy patrzy na zegarek, a sprzęt czeka na przegląd.',
  g_plac: () => 'Plac apelowy. Apel poranny, musztra i przegląd broni; na trybunie oficer, nad nim flaga na maszcie.',
  g_brama: () => 'Wartownia przy szlabanie. Dyżurny przegląda przepustki, na ścianie grafik wart.',
  k_dyzurka: () => 'Dyżurka za szybą: radiotelefon, książka zdarzeń i dyżurny z kubkiem herbaty. Telefony nie milkną.',
  k_naczelnik: (st) => `Komendant za biurkiem pod portretem Generała. Na pagonach masz: ${st.stopien_mo_txt || st.stopien || 'szeregowy MO'}. „Co tam, obywatelu funkcjonariuszu?”`,
  k_izba: () => 'Izba zatrzymań – „dołek”. Kraty, ława z desek i zapach tanich papierosów. Ktoś za kratą przygląda się Tobie spod oka.',
  k_bron: () => 'Zbrojownia: kratka, stojaki z karabinkami, pałki i hełmy. Zbrojmistrz każe się podpisać trzy razy.',
  k_kancelaria: () => 'Kancelaria komendy. Maszyny do pisania stukają, a na biurku piętrzą się protokoły i rozkazy.',
  k_pop: (st) => st.partia ? 'Sekretarz POP w komendzie: „Towarzyszu, składki i szkolenie polityczne w czwartek”.' : 'Sekretarz POP w komendzie: „Bezpartyjny w mundurze? Ciekawe… Awanse kończą się szybko, wiecie?”',
  k_stolowka: () => 'Stołówka komendy: kotlet mielony, ziemniaki i kompot. Przy stole plotki o rewizjach i o tym, kto komu co załatwił.',
  k_brama: () => 'Wyjście z komendy: kontrola przepustek i wzrok dyżurnego na każdego, kto wychodzi.',
};
S.opisMiejsca = function (id, st) { const f = OPISY[id]; return f ? f(st || {}) : ''; };

/* ================================================================ podpięcie do świata */
function przebuduj(miasto, rodzaj) {
  if (grGarn) { S.scena.remove(grGarn); grGarn = null; }
  grGarn = zbudujZewn(miasto, rodzaj);
  S.scena.add(grGarn);
  try { if (S.ustawCienie) S.ustawCienie(grGarn); } catch (e) { console.error(e); }
  try { if (S.ulepszMaterialy) S.ulepszMaterialy(grGarn); } catch (e) { console.error(e); }
  try { if (S.scal) S.scal(); } catch (e) { console.error('scalanie garnizonu', e); }
}
S.stanMundurowe = function (st) {
  if (!S.scena || !st) return;
  const miasto = st.w_podrozy || st.miasto || 'Radom';
  const rodzaj = (st.w_podrozy && st.w_podrozy !== st.miasto) ? (DOMYSLNE[miasto] || 'jednostka ogólnowojskowa') : rodzajZeStanu(st, miasto);
  const k = miasto + '|' + rodzaj;
  if (k !== kluczGarn) { kluczGarn = k; przebuduj(miasto, rodzaj); }
  const kw = [st.sluzba, st.garnizon, st.miasto, st.haslo, st.stan_wojenny, st.rok >= 1989].join('|');
  if (kw !== kluczWn) { kluczWn = kw; wyposazGarnizon(st, st.miasto || miasto); }
  if (S.stanKomendy) S.stanKomendy(st);
  // nazwy punktów na zewnątrz zależą od roli
  const rola = S.rola(st), pg = S.PUNKTY.find(p => p.id === 'garnizon');
  if (pg) { pg.nazwa = rola === 'wojsko' ? 'Brama jednostki wojskowej' : 'Jednostka wojskowa – teren zamknięty'; pg.opis = rola === 'wojsko' ? 'wartownia, dowódca, kwatermistrz, koszary, stołówka, plac apelowy' : 'wstęp tylko dla żołnierzy'; }
};
function punktyStale() {
  if (!S.PUNKTY.find(p => p.id === 'garnizon')) S.PUNKTY.push({ id: 'garnizon', nazwa: 'Jednostka wojskowa – teren zamknięty', x: 28, z: -91.6, rot: 0, d: 2.4, r: 5.5, wejscie: 'garnizon', opis: 'wstęp tylko dla żołnierzy' });
  const mi = S.MAPA.findIndex(m => m.id === 'garnizon'), me = { id: 'garnizon', x: X0, z: Z0, w: X1 - X0, d: Z1 - Z0, nazwa: 'Garnizon', kolor: '#6a7a50' };
  if (mi >= 0) S.MAPA[mi] = me; else S.MAPA.push(me);
  if (!S.KOLIZJE.some(k => k[0] === X0 - 0.3 && k[1] === Z0 - 1)) S.KOLIZJE.push([X0 - 0.3, Z0 - 1, X1 + 0.3, Z1 + 0.3]);
}
const _um = S.ustawMiasto;
S.ustawMiasto = function (m, z, w) {
  const r = _um(m, z, w);
  kluczGarn = '';                           // zmiana miasta (podróż) – garnizon zostanie zbudowany przy najbliższym stanie
  punktyStale();
  if (S.ST) { try { S.stanMundurowe(S.ST); } catch (e) { console.error(e); } }
  else { try { kluczGarn = m + '|' + (DOMYSLNE[m] || 'jednostka ogólnowojskowa'); przebuduj(m, DOMYSLNE[m] || 'jednostka ogólnowojskowa'); } catch (e) { console.error(e); } }
  return r;
};
const _iw = S.budujMundurowe;
S.budujMundurowe = function () {
  if (_iw) _iw();
  budujGarnizonWnetrze();
  if (S.budujKomende) S.budujKomende();
  punktyStale();
};
})();
