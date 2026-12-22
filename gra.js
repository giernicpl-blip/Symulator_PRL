/* Symulator PRL 3D – interfejs i most do silnika (Pyodide). */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"'`]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c]));
const liczba = v => { v = +v; return Number.isFinite(v) ? v : 0; };     // liczby z silnika wstawiane do HTML
const MAX_ZAPIS = 2000000;
const F = {};
let ST = null, zajety = false, DZ = [], nieprzeczytane = 0, czulosc = 0.0045;
let ark = null;            // {typ, tytul, pod, render}
let wynikiOstatnie = [];
const ZAKLADKI_BAZA = ['Zakupy', 'Urzędy', 'Praca', 'Dom', 'Miasto', 'Lewe interesy', 'Wyjazdy', 'Zadania'];
/* zakładki „Układy” (droga do MO) i „Służba MO” pojawiają się tylko, gdy silnik ma w nich jakieś sprawy */
const ZAKLADKI_SLUZBA = ['Poligon', 'Ćwiczenia ZOMO', 'Orzysz', 'Areszt', 'Gotowość'];   /* poligon, areszt, jednostka karna: gdy gracz jest zamknięty, zostają tylko te zakładki */
const zamkniety = () => !!(ST && ST.akcje && ZAKLADKI_SLUZBA.some(z => ST.akcje.some(a => a.zak === z)));
const zakladki = () => { if (zamkniety()) return ZAKLADKI_SLUZBA.filter(z => ST.akcje.some(a => a.zak === z)); const l = ZAKLADKI_BAZA.slice(), ma = (z) => !!(ST && ST.akcje && ST.akcje.some(a => a.zak === z)); if (ma('Służba MO')) l.splice(3, 0, 'Służba MO'); if (ma('Układy')) l.splice(l.includes('Służba MO') ? 4 : 3, 0, 'Układy'); return l; };
const KLUCZ = 'prl3d_zapis';
const NAZWY = {};
// skąd biblioteki: w Claude z CDN, na GitHub Pages z własnego folderu (konfig.js)
const CFG = Object.assign({ peerjs: 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js' }, window.PRL_CFG || {});

/* ------------------------------------------------------------------ silnik gry (Rust -> WebAssembly) */
let WASM = null;
const ENC = new TextEncoder(), DEC = new TextDecoder();
async function zaladujSilnik() {
  const b64 = window.SILNIK_WASM;
  if (!b64) throw new Error('Brak pliku silnika gry (silnik_wasm.js).');
  const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const { instance } = await WebAssembly.instantiate(bin, {});
  WASM = instance.exports;
}
function wywolaj(f, a) {
  const b = ENC.encode(JSON.stringify({ f, a }));
  let kod;
  try {
    const p = WASM.prl_alokuj(b.length);
    new Uint8Array(WASM.memory.buffer, p, b.length).set(b);
    kod = WASM.prl_wywolaj(p, b.length);
    WASM.prl_zwolnij(p, b.length);
  } catch (e) {
    // błąd wewnątrz silnika (np. „unreachable”) – moduł trzeba uruchomić od nowa i wczytać ostatni zapis
    console.error(e);
    silnikPadl();
    throw new Error('Błąd silnika gry – wczytuję ostatni zapis.');
  }
  const w = DEC.decode(new Uint8Array(WASM.memory.buffer, WASM.prl_wynik_ptr(), WASM.prl_wynik_dl()));
  if (kod !== 0) throw new Error(w);
  return w;
}
let restart = false;
async function silnikPadl() {
  if (restart) return; restart = true;
  try {
    await zaladujSilnik();
    const z = ls(true);
    if (z) { wywolaj('wczytaj', [z]); if (ST) odswiez(); }
    toast('Silnik gry uruchomiony ponownie – wczytano ostatni zapis.', 'zly');
  } catch (e) { console.error(e); }
  restart = false;
}
const losowe = (n) => { const a = crypto.getRandomValues(new Uint8Array(n)); let s = ''; for (const x of a) s += String.fromCharCode(x); return btoa(s); };
const ziarno = () => { const a = crypto.getRandomValues(new Uint32Array(2)); return (a[0] & 0x1fffff) * 4294967296 + a[1]; };
F.nowa_gra = (imie, plec, miasto, palacz, wojsko, garnizon) => wywolaj('nowa_gra', [imie, plec, miasto, !!palacz, ziarno(), !!wojsko, garnizon | 0]);
for (const n of ['wczytaj', 'zapisz', 'start', 'odpowiedz', 'stan', 'sklep_kup', 'sklep_spod_lady', 'sklep_lista', 'sklep_wyjdz',
  'podsumowanie', 'pomoc', 'miasta', 'majatek', 'konto_utworz', 'konto_zaloguj', 'konto_wyloguj', 'konto_zmien_haslo', 'szyfruj',
  'odszyfruj', 'podpisz', 'kod', 'zadanie_porzuc']) F[n] = (...a) => wywolaj(n, a);
F.sprawdz = (pub, tekst, sig) => { try { return wywolaj('sprawdz', [String(pub), String(tekst), String(sig)]) === 'true'; } catch (e) { return false; } };

/* ------------------------------------------------------------------ konta i zapisy */
let KONTO = null;                 // zalogowany: {login, imie, pub, kod}
const KLUCZ_KONTA = 'prl_konta';
function konta() { try { const k = JSON.parse(localStorage.getItem(KLUCZ_KONTA) || '{}'); return (k && typeof k === 'object' && !Array.isArray(k)) ? k : {}; } catch (e) { return {}; } }
function zapiszKonta(k) { try { localStorage.setItem(KLUCZ_KONTA, JSON.stringify(k)); return true; } catch (e) { toast('Brak miejsca w pamięci przeglądarki.', 'zly'); return false; } }
const kluczZapisu = () => KONTO ? 'prl_z_' + KONTO.login : KLUCZ;
function ls(get, val) {
  try {
    if (get) {
      const c = localStorage.getItem(kluczZapisu());
      if (!c) return null;
      return KONTO ? F.odszyfruj('zapis', c) : c;
    }
    if (val === null) { localStorage.removeItem(kluczZapisu()); return null; }
    localStorage.setItem(kluczZapisu(), KONTO ? F.szyfruj('zapis', val, losowe(12)) : val);
    if (KONTO) aktualizujStaty();
  } catch (e) { console.error(e); return null; }
}
function aktualizujStaty() {
  try {
    const k = konta(), m = JSON.parse(F.majatek());
    if (!k[KONTO.login] || !m) return;
    k[KONTO.login].staty = Object.assign(m, { t: Date.now() });
    zapiszKonta(k);
  } catch (e) { /* trudno */ }
}

/* ------------------------------------------------------------------ ładowanie */
function krok(t, p) { $('ld-krok').textContent = t; if (p != null) $('ld-pasek').style.width = p + '%'; }
async function uruchom() {
  try {
    if (!window.THREE) throw new Error('Nie udało się wczytać biblioteki 3D (three.js).');
    if (!window.WebAssembly) throw new Error('Ta przeglądarka nie obsługuje WebAssembly.');
    krok('Budowa osiedla z wielkiej płyty…', 12);
    await Swiat.init($('scena'));
    Swiat.demo = true;
    for (const p of Swiat.PUNKTY) NAZWY[p.id] = p.nazwa;
    krok('Uruchamianie silnika gry (Rust/WebAssembly) – kartki, kolejki, historia…', 70);
    await zaladujSilnik();
    krok('Gotowe!', 100);
    setTimeout(() => { $('ladowanie').style.display = 'none'; pokazKonto(); }, 150);
  } catch (e) {
    console.error(e);
    $('ld-krok').innerHTML = `<div class="blad">Nie udało się uruchomić gry: ${esc(e.message || e)}<br><br>Sprawdź połączenie z internetem i odśwież stronę. Gra potrzebuje przeglądarki z WebGL i WebAssembly.</div>`;
  }
}

/* ------------------------------------------------------------------ nowa gra */
function pokazNowa() {
  renderujMiasta();
  const zapis = ls(true), uszk = !zapis && (() => { try { return !!localStorage.getItem(kluczZapisu()); } catch (e) { return false; } })();
  $('kontynuuj').style.display = zapis ? 'block' : 'none';
  if (KONTO && $('n-imie').value === 'Jan Kowalski') $('n-imie').value = KONTO.imie;
  $('n-konto').textContent = KONTO ? `Konto: ${KONTO.imie} (${KONTO.login}) • kod znajomego: ${KONTO.kod}` : 'Grasz jako gość – zapis tylko w tej przeglądarce.';
  if (uszk) $('n-konto').textContent += ' • Zapis gry jest uszkodzony i nie da się go odczytać.';
  pokazSciezke();
  $('nowa').style.display = 'flex';
}
const WSTEP_CYWIL = 'Styczeń 1976. Masz 24 lata, jesteś po wojsku i zaczynasz pracę. Mieszkasz z rodzicami.',
  WSTEP_WOJSKO = 'Styczeń 1976. Masz 24 lata, kończysz zasadniczą służbę i podpisujesz kontrakt: zostajesz w wojsku jako kapral zawodowy. Lepsze uposażenie, awanse i kwatera – ale rozkaz to rozkaz, a o związkach zawodowych zapomnij. Mieszkasz z rodzicami.';
/* Cywil: miasto + zakład pracy. Wojsko: miasto + jeden z 3 garnizonów (opis jednostki, uposażenie), bez fabryk i cywilnych płac. */
function renderujMiasta() {
  const M = JSON.parse(F.miasta());
  const wj = document.querySelector('input[name=sciezka]:checked').value === 'wojsko';
  if (!wj) {
    $('n-miasta').innerHTML = Object.entries(M).map(([m, d], i) =>
      `<label class="miasto"><input type="radio" name="miasto" value="${esc(m)}" ${i === 0 ? 'checked' : ''}> <b>${esc(m)}</b> – ${esc(d.zaklad)}<small>${esc(d.stanowisko)}, ${esc(d.pensja)} • ${esc(d.opis)}</small></label>`).join('');
    return;
  }
  $('n-miasta').innerHTML = Object.entries(M).map(([m, d], i) =>
    `<div class="miasto-gar"><b>${esc(m)}</b><small>${esc(d.opis_wojsko || d.opis)}</small>` +
    (d.garnizony || []).map((g, j) => `<label class="miasto"><input type="radio" name="garnizon" value="${esc(m)}|${j}" ${i === 0 && j === 0 ? 'checked' : ''}> <b>${esc(g.rodzaj)}</b><small>${esc(g.opis)} • uposażenie ×${Number(g.uposazenie).toFixed(2)}</small></label>`).join('') + '</div>').join('');
}
function pokazSciezke() {
  const wj = document.querySelector('input[name=sciezka]:checked').value === 'wojsko';
  renderujMiasta();
  $('n-miasto-l').textContent = wj ? 'Garnizon (miasto i jednostka)' : 'Miasto i zakład pracy';
  const w = $('n-wstep'); w.firstChild.textContent = wj ? WSTEP_WOJSKO : WSTEP_CYWIL;
}
document.querySelectorAll('input[name=sciezka]').forEach(r => r.addEventListener('change', pokazSciezke));
$('nowa-f').addEventListener('submit', async (e) => {
  e.preventDefault();
  const imie = $('n-imie').value.trim() || 'Jan Kowalski';
  const plec = document.querySelector('input[name=plec]:checked').value;
  const wojsko = document.querySelector('input[name=sciezka]:checked').value === 'wojsko';
  const [miasto, garnizon] = wojsko ? document.querySelector('input[name=garnizon]:checked').value.split('|') : [document.querySelector('input[name=miasto]:checked').value, 0];
  const opis = F.nowa_gra(imie, plec, miasto, $('n-palacz').checked, wojsko, +garnizon);
  DZ = []; nieprzeczytane = 0;
  $('nowa').style.display = 'none';
  nowaWojsko = wojsko;
  wejdzDoGry();
  await okno('Witaj w PRL!', `${opis}\n\nNajważniejsze: ${wojsko ? 'jednostka karmi Cię w stołówce (zakupy w kolejkach zostają dla rodziny, gdy ją założysz – wtedy dostajesz też deputat), awansuj raportami, zadbaj o układy i legitymację PZPR' : 'pilnuj zapasów jedzenia (stań w kolejce!)'}, czytaj w gazecie plotki, „co rzucili”, oszczędzaj na mieszkanie i samochód. Urzędy działają do 15:00 – weź wtedy dzień urlopu (brama ${wojsko ? 'jednostki' : 'zakładu'}).\n\nChodzisz lewą stroną ekranu (albo W A S D), rozglądasz się, przeciągając po prawej stronie. Podejdź do drzwi i naciśnij „WEJDŹ” (lub E). ${wojsko ? 'Zaczynasz dzień w jednostce, w wartowni przy wyjściu z hali. Spać idziesz w swoim bloku – klatka B (jesteś jeszcze u rodziców).' : 'Spać idziesz w swoim bloku – klatka B.'} Wszystkie sprawy masz też pod przyciskiem „Sprawy”, a „Mapa” przewiezie Cię autobusem MZK.`, ['Do roboty!']);
});
$('kontynuuj').addEventListener('click', () => {
  const z = ls(true); if (!z) return;
  try { if (z.length > MAX_ZAPIS) throw new Error('zapis za duży'); F.wczytaj(z); } catch (e) { okno('Błąd', 'Nie udało się wczytać zapisu: ' + String(e.message || e).split('\n').filter(Boolean).pop().slice(0, 160), ['OK']); return; }
  DZ = []; nieprzeczytane = 0;
  $('nowa').style.display = 'none';
  wejdzDoGry();
});
let MIASTA_INFO = null, miastoWidok = null, widokWojsko = false;
function ustawWidokMiasta() {
  if (!MIASTA_INFO) MIASTA_INFO = JSON.parse(F.miasta());
  const m = ST.w_podrozy || ST.miasto;
  miastoWidok = m;
  Swiat.ustawMiasto(m, m === ST.miasto ? ST.zaklad : (MIASTA_INFO[m] ? MIASTA_INFO[m].zaklad : ST.zaklad), m === ST.miasto && !!ST.wojsko);
  widokWojsko = !!ST.wojsko;
  Swiat.stan(ST);
  for (const p of Swiat.PUNKTY) NAZWY[p.id] = p.nazwa;
}
let nowaWojsko = false;
function wejdzDoGry() {
  miastoWidok = null;
  odswiez();
  ustawWidokMiasta();
  Swiat.demo = false;
  if (ST.w_podrozy) Swiat.teleport('pks', true); else if (nowaWojsko && Swiat.miejsceStartu && Swiat.miejsceStartu(ST)) Swiat.teleport(Swiat.miejsceStartu(ST), true); else Swiat.teleport('m_wersalka');
  nowaWojsko = false;
  Swiat.stan(ST);
  $('hud').style.display = 'block';
  hudZadania();
  $('sterowanie').style.display = 'block';
  $('celownik').style.display = 'block';
  koniecPokazany = false;
}

/* ------------------------------------------------------------------ silnik */
async function wykonaj(typ, idx = -1, nazwa = '') {
  if (zajety || !ST) return [];
  zajety = true;
  const przed = DZ.length;
  try {
    let r = JSON.parse(F.start(typ, idx, nazwa));
    while (r.pyt) {
      const v = await pytanie(r.pyt);
      r = JSON.parse(F.odpowiedz(v));
    }
  } catch (e) {
    console.error(e);
    toast('(Błąd programu: ' + (e.message || e) + ')', 'zly');
  }
  odswiez();
  if (typ === 'akcja' && /^Flaszka z kolegami/.test(nazwa) && DZ.slice(przed).some(w => /chlup w ten/.test(w[1]) || /izbie wytrzeźwień/.test(w[1]))) efektPijany();
  zajety = false;
  sprawdzKoniec();
  return DZ.slice(przed);
}

let pijanyMoc = 0, pijanyTimer = 0;
// Po wypitej flaszce ekran się rozmazuje i chwieje; kolejne flaszki z rzędu wzmacniają efekt.
function efektPijany() {
  const el = $('pijany');
  pijanyMoc = Math.min(1, pijanyMoc + 0.35);
  el.style.setProperty('--rozm', (3 + 7 * pijanyMoc).toFixed(1) + 'px');
  el.classList.add('on');
  clearTimeout(pijanyTimer);
  pijanyTimer = setTimeout(() => { el.classList.remove('on'); pijanyMoc = 0; }, 15000 + 30000 * pijanyMoc);
}
function odswiez() {
  ST = JSON.parse(F.stan());
  const nowe = ST.dziennik || [];
  for (const w of nowe) DZ.push(w);
  if (DZ.length > 600) DZ = DZ.slice(-500);
  const doToast = nowe.filter(w => w[2] !== 'data').slice(-4);
  if (!ark) for (const w of doToast) toast(w[1], w[2]);
  if (!(ark && ark.typ === 'dziennik')) nieprzeczytane += nowe.filter(w => w[2] !== 'data').length;
  const b = $('bad-dz'); b.textContent = nieprzeczytane > 99 ? '99+' : nieprzeczytane; b.style.display = nieprzeczytane ? 'block' : 'none';
  hud();
  if (miastoWidok && !Swiat.demo && !ST.w_podrozy && !!ST.wojsko !== widokWojsko) ustawWidokMiasta();   // wstąpienie do wojska / rezerwa / wydalenie – zmienia wygląd zakładu
  Swiat.stan(ST);
  for (const p of Swiat.PUNKTY) NAZWY[p.id] = p.nazwa;
  if (miastoWidok && (ST.w_podrozy || ST.miasto) !== miastoWidok && !Swiat.demo) przyjazd();
  if (ark && ark.render) rysujArkusz(true);
}
const MIEJSC = { Radom: 'Radomiu', Warszawa: 'Warszawie', 'Gdańsk': 'Gdańsku', Katowice: 'Katowicach' };
function przyjazd() {
  const dom = !ST.w_podrozy;
  ustawWidokMiasta();
  if (ark) { ark = null; $('zaslona').style.display = 'none'; $('arkusz').style.display = 'none'; Swiat.aktywny = true; }
  Swiat.teleport('pks', true);
  const kd = $('dzien-karta');
  $('dk-data').textContent = dom ? `Z powrotem w ${MIEJSC[ST.miasto] || ST.miasto}` : `Witamy w ${MIEJSC[ST.w_podrozy] || ST.w_podrozy}!`;
  $('dk-gazeta').textContent = dom ? 'Dworzec PKP. Do domu już tylko kawałek pieszo.' : 'Dworzec PKP. Na przystanku MZK – tramwaj do centrum. Nocleg: hotel robotniczy albo kuzyn.';
  kd.style.display = 'flex';
  setTimeout(() => { kd.style.display = 'none'; }, 2300);
}

let tickerTxt = '';
function hud() {
  $('h-data').textContent = ST.data;
  $('h-godz').textContent = ST.godz;
  $('h-praca').textContent = ST.praca;
  $('h-epoka').textContent = ST.epoka + ' • ' + (ST.w_podrozy ? ST.w_podrozy + ' (w podróży)' : ST.miasto);
  $('m-zdr').style.width = Math.max(0, Math.min(100, ST.paski.zdrowie)) + '%';
  $('m-zdr').style.background = ST.paski.zdrowie < 30 ? 'var(--czer)' : 'var(--ziel)';
  $('m-nas').style.width = Math.max(0, Math.min(100, ST.paski.nastroj)) + '%';
  $('m-nas').style.background = ST.paski.nastroj < 30 ? 'var(--czer)' : 'var(--nieb)';
  const j = Math.max(0, Math.min(1, ST.jedzenie_dni / 7));
  $('m-jedz').style.width = (ST.wikt ? 100 : j * 100) + '%'; $('m-jedz').style.background = !ST.wikt && ST.jedzenie_dni < 2 ? 'var(--czer)' : 'var(--zolty)';
  $('h-kasa').innerHTML = `<b>${esc(ST.gotowka)}</b><br>${esc(ST.dolary)} • PKO ${esc(ST.pko)}` +
    (ST.lokacja_opis ? `<br><span style="color:var(--zolty)">⛺ ${esc(ST.lokacja_opis)}${ST.przepustka ? ' (przepustka do wieczora)' : ''}</span>` : '') +
    (ST.wikt ? '<br><span style="color:var(--szary)">wikt jednostki</span>' : ST.jedzenie_dni < 2 ? '<br><span class="zle">⚠ pusta spiżarnia!</span>' : `<br><span style="color:var(--szary)">jedzenie ~${Math.round(liczba(ST.jedzenie_dni))} dni</span>`);
  const t = `<b>TRYBUNA LUDU</b>„${esc(ST.gazeta)}”  •  ${esc(ST.haslo)}  •  dolar u cinkciarza: ${esc(ST.kurs)}  •  kurs NBP: ${esc(ST.kurs_nbp)}`;
  if (t !== tickerTxt) { tickerTxt = t; const s = $('ticker-t'); s.innerHTML = t; s.style.animation = 'none'; void s.offsetWidth; s.style.animation = ''; }
  hudZadania();
}

function toast(txt, tag) {
  const box = $('toasty');
  const d = document.createElement('div');
  d.className = 'toast ' + (tag || '');
  d.textContent = txt;
  box.appendChild(d);
  while (box.children.length > 4) box.removeChild(box.firstChild);
  setTimeout(() => d.remove(), 7000);
}

/* ------------------------------------------------------------------ dialogi */
let dialogResolve = null;
function pokazDialog(tytul, tekst, buduj) {
  return new Promise(res => {
    dialogResolve = res;
    $('dl-tytul').textContent = tytul;
    $('dl-tekst').textContent = tekst;
    const op = $('dl-opcje'); op.innerHTML = '';
    buduj(op, (v) => { $('dialog').style.display = 'none'; dialogResolve = null; Swiat.aktywny = !ark; res(v); });
    $('dialog').style.display = 'flex';
    Swiat.aktywny = false;
    $('dl-tekst').scrollTop = 0;
  });
}
function okno(tytul, tekst, opcje) {
  return pokazDialog(tytul, tekst, (op, koniec) => {
    opcje.forEach((o, i) => { const b = document.createElement('button'); b.textContent = o; b.onclick = () => koniec(i); op.appendChild(b); });
  });
}
function pytanie(p) {
  if (p.typ === 'walka' && window.Walka) return Walka.start(Object.assign({ mies: ST ? ST.mies : 6 }, p));
  if (p.typ === 'liczba') {
    return pokazDialog(p.tytul, p.tekst + `\n\n(od ${p.min} do ${p.max})`, (op, koniec) => {
      const inp = document.createElement('input'); inp.type = 'number'; inp.min = p.min; inp.max = p.max; inp.value = p.min; inp.inputMode = 'numeric';
      const rg = document.createElement('input'); rg.type = 'range'; rg.min = p.min; rg.max = p.max; rg.value = p.min;
      rg.oninput = () => { inp.value = rg.value; }; inp.oninput = () => { rg.value = inp.value; };
      const ok = document.createElement('button'); ok.textContent = 'OK';
      ok.onclick = () => { let v = parseInt(inp.value, 10); if (isNaN(v)) v = p.min; v = Math.max(p.min, Math.min(p.max, v)); koniec(v); };
      const an = document.createElement('button'); an.textContent = 'Anuluj'; an.onclick = () => koniec(null);
      op.append(inp, rg, ok, an);
    });
  }
  return okno(p.tytul, p.tekst, p.opcje);
}

/* ------------------------------------------------------------------ arkusz (panel) */
function otworzArkusz(a) {
  ark = a;
  $('zaslona').style.display = 'block';
  $('arkusz').style.display = 'flex';
  Swiat.aktywny = false;
  rysujArkusz(false);
}
function rysujArkusz(zachowajScroll) {
  if (!ark) return;
  const t = $('ark-tresc'), sc = t.scrollTop;
  $('ark-tytul').innerHTML = esc(typeof ark.tytul === 'function' ? ark.tytul() : ark.tytul) + (ark.pod ? `<small>${esc(typeof ark.pod === 'function' ? ark.pod() : ark.pod)}</small>` : '');
  t.innerHTML = ark.render();
  if (ark.po) ark.po(t);
  t.scrollTop = zachowajScroll ? sc : (ark.naDol ? t.scrollHeight : 0);
}
function zamknijArkusz() {
  if (ark && ark.typ === 'sklep') { F.sklep_wyjdz(); const p = ark.budynek; ark = null; odswiez(); if (p) { otworzBudynek(p); return; } }
  ark = null;
  $('zaslona').style.display = 'none';
  $('arkusz').style.display = 'none';
  Swiat.aktywny = !$('dialog').style.display || $('dialog').style.display === 'none';
}
$('ark-zamknij').onclick = zamknijArkusz;
$('zaslona').onclick = zamknijArkusz;

/* ------------------------------------------------------------------ budynki i akcje */
function budynekAkcji(a) {
  if (a.gdzie) return a.gdzie;
  const id = budynekAkcji0(a);
  return Swiat.miejsceRoli ? Swiat.miejsceRoli(id, ST) : id;      // te same sprawy w garnizonie / komendzie, gdy gracz jest w służbie
}
function budynekAkcji0(a) {
  const n = a.nazwa, z = a.zak;
  const R = (re, id) => re.test(n) ? id : null;
  if (z === 'Zakupy') return R(/spożywczy/, 'spozywczy') || R(/mięsny/, 'miesny') || R(/rybny/, 'rybny') || R(/monopolowy/, 'monopolowy') ||
    R(/Kiosk/, 'kiosk') || R(/^Apteka/, 'apteka') || R(/^Bazar/, 'bazar') || R(/^Pewex/, 'pewex') || R(/Dom Towarowy|Apel listy/, 'dt') ||
    R(/barze mlecznym/, 'bar') || R(/Restauracja/, 'restauracja') || R(/emeryta/, 'lawka') || R(/wieś/, 'pks') || 'blok';
  if (z === 'Urzędy') return R(/Paszport/, 'mo') || R(/pośrednictwa/, 'urzad') || R(/Giełda/, 'gielda') || R(/Lotk|Totalizator/, 'kiosk') ||
    R(/^PKO/, 'pko') || R(/Pewex/, 'pewex') || R(/Polmozbyt/, 'polmozbyt') || R(/Przychodnia|lekarz/, 'przychodnia') ||
    R(/Spółdzielnia|Wkład dewizowy|mieszkani/, 'spoldzielnia') || R(/Telekomunikacji|telefon/, 'poczta') || 'urzad';
  if (z === 'Układy') return 'mo';
  if (z === 'Praca') return R(/urlop|Nie idź|bez pracy/, 'z_kadry') || R(/Nadgodziny|Fucha|kolegą|kolegę|Dodatkowa służba/, 'z_stanowisko') || R(/Wynieś/, 'z_magazyn') ||
    R(/kierownikiem|dowódcy/, 'z_kierownik') || R(/Rada Zakładowa|Kwatermistrz/, 'z_rada') || R(/PZPR/, 'z_pop') || R(/Solidarn/, 'z_swietlica') || 'z_kadry';
  if (z === 'Dom') return R(/działce/, 'dzialki') || R(/Flaszka z kolegami/, 'garaze') || R(/tysiąca/, 'lawka') || R(/wersalce/, 'm_wersalka') ||
    R(/telewizj/, 'm_tv') || R(/Radi|prasę|bibułę/, 'm_meblosc') || R(/rodziną/, 'm_kuchnia') || R(/bimber/, 'm_drzwi') ||
    R(/Rzuć|Zapal|Polopiryn/, 'm_lazienka') || 'm_wersalka';
  if (/Pałac|Zamek|Stare Miasto|Długi Targ|Pomnik Poległych|Spodek|Żeromskiego|marynarza|górniczy|Radoskór/.test(n)) return 'atrakcja';
  if (/kuzyna/.test(n)) return 'blok';
  if (z === 'Miasto') return R(/Kino/, 'kino') || R(/Msza|parafi/, 'kosciol') || R(/Dancing|Wesele|Dom Kultury/, 'domkultury') || R(/znajomych/, 'blok2') || 'park';
  if (z === 'Lewe interesy') return R(/Cinkciarz/, 'pewex') || R(/bazar/i, 'bazar') || R(/bibuł/, 'kosciol') || 'garaze';
  if (z === 'Wyjazdy') return R(/pielgrzymka/, 'kosciol') || 'pks';
  return 'blok';
}
function akcjaHTML(a, o = {}) {
  const kl = ['akcja', a.ok ? '' : 'off', o.glowna ? 'glowna' : '', o.wazna ? 'wazna' : ''].join(' ');
  const naz = o.etykieta || a.nazwa;
  return `<button class="${kl}" data-akcja="${liczba(a.i)}" data-nazwa="${esc(a.nazwa)}" ${a.ok ? '' : 'aria-disabled="true"'}>
    <span class="n">${esc(naz)}${a.ok ? '' : `<span class="p">✖ ${esc(a.powod)}</span>`}${o.dopisek ? `<span class="p" style="color:var(--nieb)">${esc(o.dopisek)}</span>` : ''}</span>
    ${a.czas ? `<span class="c">${esc(a.czas)}</span>` : ''}</button>`;
}
const SKLEPY_ID = ['spozywczy', 'miesny', 'rybny', 'monopolowy', 'kiosk', 'apteka', 'bazar', 'pewex', 'dt'];

function otworzBudynek(p, wyrozniona) {
  otworzArkusz({
    typ: 'budynek', budynek: p, tytul: p.nazwa, pod: () => `${p.opis ? p.opis + ' • ' : ''}${ST.godz}, ${ST.data}`,
    render: () => {
      const akcje = ST.akcje.filter(a => budynekAkcji(a) === p.id);
      let h = '';
      if (wynikiOstatnie.length) h += `<div class="wynik">${wynikiOstatnie.map(w => `<p class="wpis ${esc(w[2])}">${esc(w[1])}</p>`).join('')}</div>`;
      if (OPISY[p.id]) h += `<p class="klimat"><i>${esc(OPISY[p.id]())}</i></p>`;
      else if (Swiat.opisMiejsca && Swiat.opisMiejsca(p.id, ST)) h += `<p class="klimat"><i>${esc(Swiat.opisMiejsca(p.id, ST))}</i></p>`;
      if (p.id === 'm_wersalka' || (p.id === 'blok' && ST.w_podrozy)) {
        h += `<button class="akcja glowna" data-cmd="spij"><span class="n">Idź spać – następny dzień</span><span class="c">${esc(ST.w_podrozy ? 'hotel / kuzyn' : ST.mieszkanie === 'wlasne' ? 'własne M-3' : 'wersalka u rodziców')}</span></button>`;
        h += `<button class="akcja" data-cmd="spij7"><span class="n">Przewiń 7 dni</span><span class="c">tydzień z życia</span></button>`;
      }
      const zad = akcje.filter(a => a.zak === 'Zadania');
      if (zad.length) h += '<div class="sekcja">Zadania</div>' + zad.map(a => akcjaHTML(a, { wazna: wyrozniona && a.nazwa === wyrozniona }).replace('class="akcja ', 'class="akcja zadanie ')).join('');
      const sklep = akcje.filter(a => a.zak === 'Zakupy' && SKLEPY_ID.includes(p.id) && !/Apel|emeryta|wieś|barze|Restauracja/.test(a.nazwa));
      for (const a of sklep) h += akcjaHTML(a, { glowna: true, etykieta: p.id === 'bazar' || p.id === 'pewex' ? 'Wejdź i kupuj' : 'Stań w kolejce i kupuj', dopisek: kolejkaOpis(p.id) });
      const reszta = akcje.filter(a => !sklep.includes(a) && a.zak !== 'Zadania');
      if (reszta.length) h += `<div class="sekcja">${sklep.length || p.id === 'blok' ? 'Inne sprawy' : 'Do załatwienia'}</div>`;
      for (const a of reszta) h += akcjaHTML(a, { wazna: wyrozniona && a.nazwa === wyrozniona });
      if (p.id === 'm_kuchnia') h += `<button class="akcja" data-cmd="lodowka"><span class="n">Zajrzyj do lodówki i spiżarni</span><span class="c">zapasy</span></button>`;
      if (p.id === 'm_drzwi') h += `<button class="akcja glowna" data-cmd="wyjdz_dom"><span class="n">Wyjdź na klatkę i na osiedle</span><span class="c">klucze, siatka, kartki</span></button>`;
      if (/^(?:[zgkpo]|zc)_brama$/.test(p.id)) h += `<button class="akcja glowna" data-cmd="wyjdz_zaklad"><span class="n">${/^(p|zc|o)_brama$/.test(p.id) ? 'Podejdź do szlabanu i poproś o wyjście' : p.id === 'g_brama' ? 'Pokaż przepustkę i wyjdź z jednostki' : p.id === 'k_brama' ? 'Wyjdź z komendy na miasto' : 'Odbij kartę i wyjdź z zakładu'}</span><span class="c">${/^(p|zc|o)_brama$/.test(p.id) ? 'wartownik' : p.id === 'g_brama' ? 'wartownia' : p.id === 'k_brama' ? 'dyżurka przy wejściu' : 'brama'}</span></button>`;
      if (!akcje.length && !/^(blok|m_|(?:[zgkpo]|zc)_|[zgk]_stanowisko|g_plac|g_koszary|k_izba)/.test(p.id)) h += '<p><i>Zamknięte na cztery spusty. „Nieczynne z przyczyn technicznych”.</i></p>';
      if (!akcje.length && p.id === 'z_stanowisko') h += '<p><i>Po szychcie nic tu po Tobie – chyba że nadgodziny albo fucha (gdy pracujesz).</i></p>';
      return h;
    },
  });
}
function kolejkaOpis(id) {
  const q = ST.kolejki[id];
  if (!q) return '';
  const n = Math.round(q * 22);
  return n > 3 ? `przed drzwiami stoi ok. ${n} osób` : 'kolejki prawie nie ma';
}

$('ark-tresc').addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b || zajety) return;
  if (b.dataset.akcja != null) {
    if (b.getAttribute('aria-disabled')) { toast(b.querySelector('.p')?.textContent || 'Teraz się nie da.', 'zly'); return; }
    const nowe = await wykonaj('akcja', +b.dataset.akcja, b.dataset.nazwa);
    wynikiOstatnie = nowe.filter(w => w[2] !== 'data').slice(-6);
    if (ST.sklep) { otworzSklep(ark && ark.budynek); return; }
    if (ark) rysujArkusz(true);
    return;
  }
  const c = b.dataset.cmd;
  if (c === 'spij') { zamknijArkusz(); nastepny(1); }
  else if (c === 'spij7') { zamknijArkusz(); nastepny(7); }
  else if (c === 'lodowka') { zamknijArkusz(); rzeczy('Spiżarnia'); }
  else if (c === 'wyjdz_dom') { zamknijArkusz(); Swiat.teleport('blok', true); toast('Schodzisz po schodach – winda znowu nieczynna.', 'info'); }
  else if (c === 'wyjdz_zaklad') {
    const skad = ark && ark.budynek ? ark.budynek.id : 'z_brama';
    const blok = Swiat.wyjscieMozliwe ? Swiat.wyjscieMozliwe(skad, ST) : null;
    if (blok) { zamknijArkusz(); okno('Wartownik', blok.tekst, ['OK']); return; }
    zamknijArkusz(); Swiat.teleport((Swiat.wyjscieZ && Swiat.wyjscieZ(skad)) || 'zaklad', true);
    toast(skad === 'g_brama' ? 'Wartownik sprawdza przepustkę i salutuje niedbale.' : skad === 'k_brama' ? 'Dyżurny kiwa głową zza szyby: „Do jutra”.' : 'Portier zagląda do torby: „Nic nie wynosimy?”.', 'info');
  }
  else if (ark && ark.cmd) ark.cmd(c, b);
});

/* ------------------------------------------------------------------ sklep */
const ilosci = {};
function otworzSklep(budynek) {
  let komunikat = '', ok = true;
  otworzArkusz({
    typ: 'sklep', budynek, tytul: () => ST.sklep ? ST.sklep.nazwa : 'Sklep',
    pod: () => `Gotówka: ${ST.gotowka} • ${ST.dolary}` + (ST.sklep && ST.sklep.kartki ? ` • kartki: ${ST.sklep.kartki}` : ''),
    render: () => {
      const s = ST.sklep; if (!s) return '<p>Sklep zamknięty.</p>';
      let h = '';
      if (wynikiOstatnie.length) h += `<div class="wynik">${wynikiOstatnie.map(w => `<p class="wpis ${esc(w[2])}">${esc(w[1])}</p>`).join('')}</div>`;
      h += `<div class="komunikat ${ok ? 'ok' : 'nie'}">${esc(komunikat)}</div>`;
      if (!s.towary.length) h += '<p><i>Na półkach tylko ocet, musztarda i herbata „Ulung”. Ekspedientka: „Nie ma!”.</i></p>';
      for (const t of s.towary) {
        const il = Math.min(ilosci[t.tid] || 1, Math.max(1, t.lim));
        h += `<div class="towar"><div class="n">${esc(t.n)}${t.kartki ? '<span class="kart">KARTKI</span>' : ''}<small>${esc(t.j)} • ${t.lim ? 'limit ' + liczba(t.lim) : 'wyprzedane'}</small></div>
          <span class="cena">${esc(t.cena)}</span>
          ${t.lim > 0 ? `<span class="ilosc"><button data-cmd="minus" data-t="${esc(t.tid)}">−</button><b>${liczba(il)}</b><button data-cmd="plus" data-t="${esc(t.tid)}" data-max="${liczba(t.lim)}">+</button></span><button class="kup" data-cmd="kup" data-t="${esc(t.tid)}">Kup</button>` : ''}</div>`;
      }
      if (s.lista.length) {
        h += '<div class="sekcja">Nie ma w sprzedaży – zapisz się na listę społeczną</div>';
        for (const t of s.lista) h += `<div class="towar"><div class="n">${esc(t.n)}</div><span class="cena">${esc(t.cena)}</span><button class="btn" data-cmd="lista" data-t="${esc(t.tid)}" ${t.na ? 'disabled' : ''}>${t.na ? 'jesteś na liście' : 'Zapisz się'}</button></div>`;
      }
      h += '<div class="rzad-btn">';
      if (s.panstw) h += `<button class="btn" data-cmd="spod">Załatw spod lady (znajomości + „flaszka”)</button>`;
      h += `<button class="btn czer" data-cmd="wyjdz">Wyjdź ze sklepu</button></div>`;
      return h;
    },
    cmd: (c, b) => {
      const tid = b.dataset.t;
      if (c === 'plus') { ilosci[tid] = Math.min(+b.dataset.max, (ilosci[tid] || 1) + 1); rysujArkusz(true); }
      else if (c === 'minus') { ilosci[tid] = Math.max(1, (ilosci[tid] || 1) - 1); rysujArkusz(true); }
      else if (c === 'kup' || c === 'spod' || c === 'lista') {
        const t = ST.sklep && ST.sklep.towary.find(x => x.tid === tid);
        const r = JSON.parse(c === 'kup' ? F.sklep_kup(tid, Math.min(ilosci[tid] || 1, t ? t.lim : 1)) : c === 'spod' ? F.sklep_spod_lady() : F.sklep_lista(tid));
        komunikat = r.msg; ok = r.ok; ilosci[tid] = 1; wynikiOstatnie = [];
        odswiez();
      } else if (c === 'wyjdz') zamknijArkusz();
    },
  });
}

/* ------------------------------------------------------------------ następny dzień */
async function nastepny(ile) {
  if (zajety || !ST || ST.koniec) return;
  if (ark) zamknijArkusz();
  for (let k = 0; k < ile; k++) {
    await wykonaj('dzien');
    if (ST.koniec) break;
  }
  wynikiOstatnie = [];
  ls(false, F.zapisz());
  if (ST.w_podrozy) Swiat.teleport('blok', true); else Swiat.teleport('m_wersalka');
  const kd = $('dzien-karta');
  $('dk-data').textContent = ST.data;
  $('dk-gazeta').textContent = `„${ST.gazeta}” – Trybuna Ludu`;
  kd.style.display = 'flex';
  setTimeout(() => { kd.style.display = 'none'; }, 1700);
}

/* ------------------------------------------------------------------ wypadek na jezdni */
let audio = null;
function dzwiek() { if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audio = null; } } if (audio && audio.state === 'suspended') audio.resume().catch(() => {}); }
addEventListener('pointerdown', dzwiek, { capture: true }); addEventListener('keydown', dzwiek, { capture: true });
Swiat.onAutoGrafika = (n) => toast(`Telefon nie nadążał – grafika przełączona na: ${n} (Menu → Grafika).`, 'info');
Swiat.klakson = (typ) => {
  if (!audio || audio.state !== 'running') return;
  const t0 = audio.currentTime, gruby = typ === 'ikarus' || typ === 'star';
  for (const [f, od] of [[gruby ? 196 : 392, 0], [gruby ? 233 : 466, 0]]) {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = 'square'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t0 + od); g.gain.linearRampToValueAtTime(0.07, t0 + od + 0.02);
    g.gain.setValueAtTime(0.07, t0 + 0.45); g.gain.linearRampToValueAtTime(0, t0 + 0.5);
    o.connect(g); g.connect(audio.destination); o.start(t0); o.stop(t0 + 0.55);
  }
};
Swiat.onPotracenie = async (typ) => {
  if (zajety || !ST || ST.koniec || ark || $('dialog').style.display === 'flex') return;
  const bl = $('dzien-karta');
  bl.style.background = 'rgba(160,20,20,.75)'; $('dk-data').textContent = 'BUM!'; $('dk-gazeta').textContent = '';
  bl.style.display = 'flex'; Swiat.gracz.pitch = 0.9;
  try { if (navigator.vibrate) navigator.vibrate([200, 80, 300]); } catch (e) { /* trudno */ }
  await new Promise(r => setTimeout(r, 700));
  bl.style.display = 'none'; bl.style.background = '';
  await wykonaj('potracenie', -1, typ);
  if (ST.koniec) return;
  ls(false, F.zapisz());
  Swiat.teleport('blok', true);
  $('dk-data').textContent = ST.data; $('dk-gazeta').textContent = 'Wracasz ze szpitala o kulach. Mama mówi: „Patrz na boki, dziecko”.';
  bl.style.display = 'flex'; setTimeout(() => { bl.style.display = 'none'; }, 2200);
};

/* ------------------------------------------------------------------ milicja */
async function milicja(typ) {
  if (zajety || !ST || ST.koniec || ark || $('dialog').style.display === 'flex') return;
  Swiat.patrolStop(12);
  try { if (navigator.vibrate) navigator.vibrate([80, 60, 80]); } catch (e) { /* trudno */ }
  const dataPrzed = ST.data, notatkiPrzed = DZ.length;
  await wykonaj('milicja', -1, typ);
  if (!ST || ST.koniec) return;
  ls(false, F.zapisz());
  const nowe = DZ.slice(notatkiPrzed).map(w => w[1]).join(' ');
  if (ST.data !== dataPrzed) {
    // dołek / areszt – wychodzisz z komendy MO
    Swiat.teleport(Swiat.PUNKTY.find(p => p.id === 'mo') ? 'mo' : 'blok', true);
    const bl = $('dzien-karta');
    $('dk-data').textContent = ST.data; $('dk-gazeta').textContent = 'Wypuszczają Cię z komendy. Dyżurny oddaje sznurówki i pasek: „Do widzenia, obywatelu. Albo lepiej – żegnam”.';
    bl.style.display = 'flex'; setTimeout(() => { bl.style.display = 'none'; }, 2600);
  } else if (/izby wytrzeźwień/.test(nowe)) {
    Swiat.teleport('blok', true);
    toast('Rano wypuszczają Cię z izby wytrzeźwień. Głowa pęka.', 'zly');
  }
}
Swiat.onMilicja = (typ) => { milicja(typ); };

/* ------------------------------------------------------------------ koniec gry */
let koniecPokazany = false;
async function sprawdzKoniec() {
  if (!ST || !ST.koniec || koniecPokazany) return;
  koniecPokazany = true;
  if (ark) zamknijArkusz();
  const [tyt, txt] = JSON.parse(F.podsumowanie());
  ls(false, null);
  const i = await okno(tyt, txt, ['Nowa gra', 'Zostań i pospaceruj po osiedlu']);
  if (i === 0) nowaGra();
}
function nowaGra() {
  if (ark) zamknijArkusz();
  znKlucz = ''; if (Swiat.znaczniki) Swiat.znaczniki([]);
  $('h-zad').classList.remove('on');
  $('hud').style.display = 'none'; $('sterowanie').style.display = 'none'; $('celownik').style.display = 'none'; $('wejdz').style.display = 'none';
  Swiat.demo = true;
  pokazNowa();
}

/* ------------------------------------------------------------------ panele HUD */
function sprawy() {
  let zak = zamkniety() ? zakladki()[0] : 'Zakupy';
  otworzArkusz({
    typ: 'sprawy', tytul: 'Sprawy do załatwienia', pod: () => `${ST.godz} • dotknij sprawy, a pojedziesz na miejsce`,
    render: () => {
      if (!zakladki().includes(zak)) zak = zakladki()[0];
      let h = `<div class="rzad-btn" style="margin:0 0 10px"><button class="btn czer" data-cmd="spij">Następny dzień</button><button class="btn" data-cmd="spij7">Przewiń 7 dni</button></div>`;
      h += '<div class="zakl">' + zakladki().map(z => `<button data-cmd="zak" data-z="${esc(z)}" class="${z === zak ? 'on' : ''}">${esc(z)}</button>`).join('') + '</div>';
      for (const a of ST.akcje.filter(a => a.zak === zak)) {
        const bid = budynekAkcji(a);
        h += akcjaHTML(Object.assign({}, a), { dopisek: '📍 ' + (NAZWY[bid] || bid) }).replace('data-akcja=', `data-idz="${esc(bid)}" data-x=`);
      }
      return h;
    },
    cmd: (c, b) => { if (c === 'zak') { zak = b.dataset.z; rysujArkusz(false); } },
  });
}
$('ark-tresc').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-idz]'); if (!b) return;
  const bid = b.dataset.idz, naz = b.dataset.nazwa;
  zamknijArkusz();
  Swiat.teleport(bid);
  const p = Swiat.PUNKTY.find(q => q.id === bid);
  wynikiOstatnie = [];
  if (p) otworzBudynek(p, naz);
});

/* ------------------------------------------------------------------ zadania: misje i zlecenia */
let sledzone = (() => { try { return localStorage.getItem('prl_sledz') || ''; } catch (e) { return ''; } })();
const zadAktywne = () => (ST && Array.isArray(ST.zadania) ? ST.zadania : []).filter(z => z.stan === 'aktywne');
function zadSledzone() {
  const a = zadAktywne();
  return a.find(z => z.id === sledzone) || a.find(z => z.gotowe) || a.find(z => z.glowna) || a[0] || null;
}
const lp = (x) => Number(liczba(x)).toLocaleString('pl-PL', { maximumFractionDigits: 1 });
// punkt na zewnątrz, w którym jest dane pomieszczenie (kuchnia -> blok, pokój kierownika -> zakład)
function zewnatrz(id) {
  const p = Swiat.PUNKTY.find(q => q.id === id); if (!p) return null;
  if (!p.obszar) return p;
  const W = Swiat.WNETRZA && Swiat.WNETRZA[p.obszar];
  return W ? Swiat.PUNKTY.find(q => q.id === W.wejscie) || null : null;
}
let znKlucz = '';
function hudZadania() {
  const Z = Array.isArray(ST.zadania) ? ST.zadania : [];
  const z = zadSledzone(), el = $('h-zad');
  const n = Z.filter(q => q.stan === 'dostepne').length + zadAktywne().filter(q => q.gotowe).length;
  const b = $('bad-zad'); b.textContent = n > 99 ? '99+' : n; b.style.display = n ? 'block' : 'none';
  if (z && !Swiat.demo) {
    el.innerHTML = `<span class="zn-${z.glowna ? 'm' : 'p'}">${z.glowna ? '★' : '?'}</span><b>${esc(z.tytul)}</b>${z.postep ? `<span class="pz">${esc(lp(z.postep[0]))}/${esc(lp(z.postep[1]))}</span>` : ''}${z.gotowe ? ' <i>✔ do załatwienia</i>' : ''} – ${esc(z.cel)}`;
    el.classList.add('on');
  } else el.classList.remove('on');
  // znaczniki w świecie 3D (w podróży – nie, to inne miasto)
  const lista = [];
  if (!ST.w_podrozy && !Swiat.demo) for (const q of Z) {
    if (!q.gdzie) continue;
    if (q.stan === 'dostepne') lista.push({ id: q.gdzie, typ: 'zlecenie' });
    else if (q.stan === 'aktywne') lista.push({ id: q.gdzie, typ: q.glowna ? 'misja' : 'cel' });
  }
  const k = JSON.stringify(lista);
  if (k !== znKlucz && Swiat.znaczniki) { znKlucz = k; Swiat.znaczniki(lista); }
  // dymki pod HUD-em (HUD urósł o pasek zadania)
  const h = $('hud').getBoundingClientRect().bottom;
  if (h > 0) $('toasty').style.top = Math.round(h + 6) + 'px';
}
function idzDoZadania(gdzie, akcja) {
  if (ST.w_podrozy) { toast('Jesteś w innym mieście – najpierw wróć do domu.', 'zly'); return; }
  const p = Swiat.PUNKTY.find(q => q.id === gdzie); if (!p) return;
  zamknijArkusz();
  Swiat.teleport(gdzie);
  wynikiOstatnie = [];
  otworzBudynek(p, akcja || undefined);
}
function kartaZadania(z) {
  const kl = z.stan === 'dostepne' ? 'dost' : z.glowna ? 'misja' : 'pob';
  let h = `<div class="zad ${kl}${z.stan === 'aktywne' && zadSledzone() && zadSledzone().id === z.id ? ' sledz' : ''}">`;
  h += `<div class="zad-t"><span class="zn-${z.stan === 'dostepne' ? 'z' : z.glowna ? 'm' : 'p'}">${z.stan === 'dostepne' ? '!' : z.glowna ? '★' : '?'}</span><b>${esc(z.tytul)}</b>
    <small>${esc(z.kto)}${z.glowna ? ' • misja' : ''}</small></div>`;
  if (z.stan === 'dostepne') {
    h += `<p class="zad-w">${esc(z.wstep)}</p><p class="zad-n">Nagroda: ${esc(z.nagroda)}</p>`;
    if (z.gdzie) h += `<div class="rzad-btn"><button class="btn czer" data-cmd="zad_idz" data-g="${esc(z.gdzie)}">Idź: ${esc(z.gdzie_n || NAZWY[z.gdzie] || z.gdzie)}</button></div>`;
  } else if (z.stan === 'aktywne') {
    h += '<ul class="etapy">' + z.etapy.map((e, i) => `<li class="${e.ok ? 'ok' : i === z.etap ? 'teraz' : 'dalej'}">${e.ok ? '✔' : i === z.etap ? '➜' : '·'} ${esc(e.cel)}</li>`).join('') + '</ul>';
    if (z.postep) { const pr = z.postep[1] > 0 ? Math.max(0, Math.min(100, liczba(z.postep[0]) / liczba(z.postep[1]) * 100)) : 0;
      h += `<div class="zad-pasek"><i style="width:${pr.toFixed(1)}%"></i></div><p class="zad-n" style="margin-top:0">${lp(z.postep[0])} / ${lp(z.postep[1])}</p>`; }
    if (z.gotowe) h += `<p class="zad-ok">✔ Możesz to załatwić: ${esc(z.akcja)} (${esc(z.gdzie_n)})</p>`;
    else if (z.akcja && z.powod) h += `<p class="zad-p">✖ ${esc(z.powod)}</p>`;
    if (z.termin) h += `<p class="zad-tm">Termin: ${esc(z.termin)}${z.dni >= 0 ? ` – ${z.dni === 0 ? 'ostatni dzień!' : z.dni === 1 ? 'został 1 dzień' : `zostało ${liczba(z.dni)} dni`}` : ''}</p>`;
    h += `<p class="zad-n">Nagroda: ${esc(z.nagroda)}</p><div class="rzad-btn">`;
    if (z.gdzie) h += `<button class="btn czer" data-cmd="zad_idz" data-g="${esc(z.gdzie)}" data-a="${esc(z.akcja ? `„${z.tytul}”: ${z.akcja}` : '')}">Idź: ${esc(z.gdzie_n || NAZWY[z.gdzie] || z.gdzie)}</button>`;
    h += `<button class="btn" data-cmd="zad_sledz" data-id="${esc(z.id)}">Śledź na pasku</button>`;
    if (!z.glowna) h += `<button class="btn" data-cmd="zad_porzuc" data-id="${esc(z.id)}">Porzuć</button>`;
    h += '</div>';
  } else {
    const st = z.stan === 'nieudane' ? '✖ nie udało się' : z.stan === 'porzucone' ? 'porzucone' : z.stan === 'dostepne' ? 'znów do wzięcia' : '✔ wykonane';
    h += `<p class="zad-n">${st}${z.razy > 0 ? ` • wykonane ${liczba(z.razy)} ${z.razy === 1 ? 'raz' : 'razy'}` : ''}</p>`;
    if (Array.isArray(z.wybor)) h += `<p class="zad-${z.wybor[1] === 'dobro' ? 'ok' : 'p'}">${z.wybor[1] === 'dobro' ? '☼ dobra strona' : '☾ zła strona'}: „${esc(z.wybor[0])}”</p>`;
  }
  return h + '</div>';
}
function zadania(start) {
  let zak = start || (zadAktywne().length ? 'Aktywne' : 'Do wzięcia');
  otworzArkusz({
    typ: 'zadania', tytul: 'Zadania', pod: () => `misje fabularne i sprawy dla rodziny, sąsiadów i kolegów • ${ST.data}${Array.isArray(ST.sumienie) && (ST.sumienie[0] || ST.sumienie[1]) ? ` • sumienie: ${liczba(ST.sumienie[0])} dobrych, ${liczba(ST.sumienie[1])} złych wyborów` : ''}`,
    render: () => {
      const Z = Array.isArray(ST.zadania) ? ST.zadania : [];
      const G = {
        'Aktywne': Z.filter(z => z.stan === 'aktywne').sort((a, b) => (b.gotowe - a.gotowe) || (b.glowna - a.glowna)),
        'Do wzięcia': Z.filter(z => z.stan === 'dostepne'),
        'Historia': Z.filter(z => z.razy > 0 || z.stan === 'nieudane' || z.stan === 'porzucone'),
      };
      let h = '<div class="zakl">' + Object.keys(G).map(k => `<button data-cmd="zak" data-z="${esc(k)}" class="${k === zak ? 'on' : ''}">${esc(k)} (${G[k].length})</button>`).join('') + '</div>';
      const L = G[zak] || [];
      if (!L.length) h += `<p class="maj">${zak === 'Aktywne' ? 'Nie masz teraz żadnych zadań. Zajrzyj do zakładki „Do wzięcia” – sąsiedzi, rodzina i koledzy zawsze czegoś potrzebują.'
        : zak === 'Do wzięcia' ? 'Nikt teraz niczego od Ciebie nie chce. Nowe zlecenia pojawiają się z czasem – żółty wykrzyknik nad drzwiami pokaże, gdzie.' : 'Jeszcze nic nie załatwiłeś.'}</p>`;
      for (const z of L) h += kartaZadania(z);
      if (zak !== 'Historia') h += '<p class="maj" style="opacity:.75">Znaczniki w świecie: <span class="zn-m">★</span>cel misji • <span class="zn-p">?</span>cel zadania • <span class="zn-z">!</span>ktoś ma do Ciebie sprawę.</p>';
      return h;
    },
    cmd: async (c, b) => {
      if (c === 'zak') { zak = b.dataset.z; rysujArkusz(false); }
      else if (c === 'zad_idz') idzDoZadania(b.dataset.g, b.dataset.a);
      else if (c === 'zad_sledz') { sledzone = b.dataset.id; try { localStorage.setItem('prl_sledz', sledzone); } catch (e) { /* nic */ } hudZadania(); rysujArkusz(true); toast('Zadanie widać teraz na pasku pod gazetą.', 'info'); }
      else if (c === 'zad_porzuc') {
        const z = (ST.zadania || []).find(q => q.id === b.dataset.id); if (!z) return;
        if ((await okno('Porzucić zadanie?', `„${z.tytul}” – ${z.kto} nie będzie zachwycon${/^(Pani|Mama|Babcia|Ciotka|Ciocia|Siostra)/.test(z.kto) ? 'a' : 'y'}. Zlecenie może wrócić za dwa tygodnie.`, ['Porzucam', 'Jednak nie'])) !== 0) return;
        F.zadanie_porzuc(z.id); odswiez(); ls(false, F.zapisz());
      }
    },
  });
}

function rzeczy(start) {
  let zak = start || 'Ja';
  const pasek = (naz, v, odwr) => { const c = odwr ? (v > 60 ? 'var(--czer)' : v > 30 ? 'var(--zolty)' : 'var(--ziel)') : (v < 30 ? 'var(--czer)' : v < 60 ? 'var(--zolty)' : 'var(--ziel)');
    return `<div class="pasek-st"><div><span>${esc(naz)}</span><b>${Math.round(liczba(v))}</b></div><span><i style="width:${Math.max(0, Math.min(100, liczba(v)))}%;background:${c}"></i></span></div>`; };
  otworzArkusz({
    typ: 'rzeczy', tytul: () => ST.imie, pod: () => ST.opis,
    render: () => {
      let h = '<div class="zakl">' + ['Ja', 'Spiżarnia', 'Kartki', 'Majątek', 'Ceny'].map(z => `<button data-cmd="zak" data-z="${z}" class="${z === zak ? 'on' : ''}">${z}</button>`).join('') + '</div>';
      if (zak === 'Ja') {
        h += `<table class="tab"><tr><td>Gotówka</td><td>${esc(ST.gotowka)}</td></tr><tr><td>Dolary</td><td>${esc(ST.dolary)}</td></tr><tr><td>Książeczka PKO</td><td>${esc(ST.pko)}</td></tr></table>`;
        const P = ST.paski;
        h += pasek('Zdrowie', P.zdrowie) + pasek('Nastrój', P.nastroj) + pasek(ST.wojsko ? 'Opinia u dowódców' : 'Opinia w zakładzie', P.reputacja) + pasek('Znajomości („układy”)', P.znajomosci) + pasek('Zaangażowanie w opozycję', P.opozycja, true) + pasek('Zainteresowanie SB', P.sb, true);
        h += `<table class="tab"><tr><td>Zapasy jedzenia</td><td>${ST.wikt ? 'wikt jednostki (stołówka)' : `~${Math.round(liczba(ST.jedzenie_dni))} dni${ST.jedzenie_dni < 2 ? ' ⚠' : ''}`}</td></tr><tr><td>Urlop</td><td>${esc(ST.urlop)} dni</td></tr>
          <tr><td>Dolar u cinkciarza</td><td>${esc(ST.kurs)}</td></tr><tr><td>Kurs NBP</td><td>${esc(ST.kurs_nbp)}</td></tr><tr><td>Średnia pensja w kraju</td><td>~${esc(ST.srednia)}</td></tr>
          <tr><td>Palisz</td><td>${ST.palacz ? 'tak' : 'nie'}</td></tr>${ST.partner ? `<tr><td>Partner(ka)</td><td>${esc(ST.partner)}</td></tr>` : ''}</table>`;
      } else if (zak === 'Spiżarnia') {
        h += ST.ekw.length ? '<table class="tab">' + ST.ekw.map(([n, v]) => `<tr><td>${esc(n)}</td><td>${esc(v)}</td></tr>`).join('') + '</table>' : '<p><i>Pusto. Tylko słoik ogórków od mamy.</i></p>';
      } else if (zak === 'Kartki') {
        h += ST.kartki.length ? '<table class="tab">' + ST.kartki.map(([n, v]) => `<tr><td>${esc(n)}</td><td>${esc(v)}</td></tr>`).join('') + '</table>' : '<p><i>Brak reglamentacji (poza cukrem, jak przyjdzie czas).</i></p>';
        h += '<p style="font-size:13px;color:var(--szary)">Przydział odnawia się co miesiąc. Kartki wykorzystujesz w sklepach państwowych – na bazarze i w Peweksie nie są potrzebne.</p>';
      } else if (zak === 'Majątek') {
        h += `<pre class="maj">${esc(ST.majatek)}</pre>`;
      } else {
        h += '<table class="tab">' + ST.cennik.map(([n, v]) => `<tr><td>${esc(n)}</td><td>${esc(v)}</td></tr>`).join('') + '</table>';
      }
      return h;
    },
    cmd: (c, b) => { if (c === 'zak') { zak = b.dataset.z; rysujArkusz(false); } },
  });
}

function dziennik() {
  nieprzeczytane = 0; $('bad-dz').style.display = 'none';
  otworzArkusz({
    typ: 'dziennik', tytul: 'Trybuna Ludu i dziennik', pod: () => ST.data, naDol: true,
    render: () => `<div class="wynik" style="font-family:var(--sans);font-size:15px">„${esc(ST.gazeta)}”</div>` +
      (DZ.length ? DZ.slice(-350).map(w => w[2] === 'data' ? `<div class="wpis data">${esc(w[1])}</div>` : `<div class="wpis ${esc(w[2])}"><span class="t">${esc(w[0])}</span>${esc(w[1])}</div>`).join('') : '<p><i>Na razie cisza.</i></p>'),
  });
}

function mapa() {
  otworzArkusz({
    typ: 'mapa', tytul: 'Plan osiedla', pod: 'Dotknij miejsca – podjedziesz tam autobusem MZK',
    render: () => '<canvas id="mapa-c" width="640" height="640"></canvas>',
    po: (t) => {
      const c = t.querySelector('#mapa-c'), g = c.getContext('2d');
      const m = Swiat.mapa(), S = 640 / 262, X = x => (x + 131) * S, Z = z => (z + 131) * S;
      g.fillStyle = '#8a9a68'; g.fillRect(0, 0, 640, 640);
      g.fillStyle = '#55555a';
      for (const [a, b, cc, d] of [[-130, -7, 130, 7], [-7, -130, 7, 130], [-130, -62, 130, -52], [-130, 52, 130, 62]]) g.fillRect(X(a), Z(b), (cc - a) * S, (d - b) * S);
      g.font = '600 11px Oswald, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const e of m.el) { g.fillStyle = e.kolor; g.fillRect(X(e.x), Z(e.z), e.w * S, e.d * S); g.strokeStyle = '#3b2f2a'; g.lineWidth = 1; g.strokeRect(X(e.x), Z(e.z), e.w * S, e.d * S); }
      for (const p of m.punkty) { g.fillStyle = '#a31f1f'; g.beginPath(); g.arc(X(p.x), Z(p.z), 4.5, 0, 7); g.fill(); }
      // zadania: gwiazdka (misja), znak zapytania (zadanie), wykrzyknik (zlecenie do wzięcia)
      const zm = new Map(), WAGA = { misja: 3, cel: 2, zlecenie: 1 };
      if (!ST.w_podrozy) for (const q of ST.zadania || []) {
        if (!q.gdzie || !(q.stan === 'dostepne' || q.stan === 'aktywne')) continue;
        const p = zewnatrz(q.gdzie); if (!p) continue;
        const typ = q.stan === 'dostepne' ? 'zlecenie' : q.glowna ? 'misja' : 'cel';
        if (!zm.has(p.id) || WAGA[typ] > WAGA[zm.get(p.id)[1]]) zm.set(p.id, [p, typ]);
      }
      for (const [p, typ] of zm.values()) {
        const x = X(p.x), y = Z(p.z) - 14;
        g.fillStyle = typ === 'misja' ? '#c8102e' : typ === 'cel' ? '#2e7d32' : '#e0a800';
        g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
        g.fillStyle = typ === 'zlecenie' ? '#1e1a17' : '#fff'; g.font = '700 13px Oswald, sans-serif';
        g.fillText(typ === 'misja' ? '★' : typ === 'cel' ? '?' : '!', x, y + 1);
      }
      g.font = '600 11px Oswald, sans-serif';
      g.fillStyle = '#1e1a17';
      for (const e of m.el) if (e.nazwa) { const tx = X(e.x + e.w / 2), tz = Z(e.z + e.d / 2); g.strokeStyle = 'rgba(246,239,220,.9)'; g.lineWidth = 3; g.strokeText(e.nazwa, tx, tz); g.fillText(e.nazwa, tx, tz); }
      g.save(); g.translate(X(m.gracz.x), Z(m.gracz.z)); g.rotate(-m.gracz.yaw);
      g.fillStyle = '#ffd000'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -11); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fill(); g.stroke(); g.restore();
      c.addEventListener('click', (ev) => {
        const r = c.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * 640, y = (ev.clientY - r.top) / r.height * 640;
        let best = null, bd = 40;
        for (const p of m.punkty) { const d = Math.hypot(X(p.x) - x, Z(p.z) - y); if (d < bd) { bd = d; best = p; } }
        if (best) { zamknijArkusz(); Swiat.teleport(best.id); toast('Jedziesz MZK… Wysiadasz: ' + best.nazwa + '.', 'info'); }
      });
    },
  });
}

function menu() {
  otworzArkusz({
    typ: 'menu', tytul: 'Menu', pod: 'zapis gry, pomoc, ustawienia',
    render: () => `<div class="rzad-btn" style="margin-top:0">
        <button class="btn" data-cmd="zapisz">Zapisz grę</button><button class="btn" data-cmd="wczytaj">Wczytaj ostatni zapis</button>
        <button class="btn" data-cmd="kopiuj">Kopiuj zapis jako tekst</button><button class="btn czer" data-cmd="nowa">Nowa gra</button></div>
      <div class="sekcja">Grafika</div><div class="rzad-btn">${['wysoka', 'srednia', 'niska'].map(q => `<button class="btn${Swiat.jakoscG === q ? ' czer' : ''}" data-cmd="grafika" data-q="${q}">${{ wysoka: 'Wysoka', srednia: 'Średnia', niska: 'Niska' }[q]}</button>`).join('')}</div>
      <p class="maj" style="opacity:.75">Wysoka: cienie, gęsta trawa, pełne lasy. Niska: dla słabszych telefonów. Gra sama obniży jakość, gdy telefon nie nadąża.</p>
      <div class="sekcja">Konto</div>${KONTO ? `<p class="maj">${esc(KONTO.imie)} (${esc(KONTO.login)}) • kod znajomego: <b>${esc(KONTO.kod)}</b></p>
        <div class="rzad-btn"><button class="btn" data-cmd="znajomi">Znajomi</button><button class="btn" data-cmd="ranking">Ranking</button>
        <button class="btn" data-cmd="przenies">Przenieś na inne urządzenie</button><button class="btn" data-cmd="kopia">Pobierz kopię konta</button>
        <button class="btn" data-cmd="haslo">Zmień hasło</button><button class="btn czer" data-cmd="wyloguj">Wyloguj</button></div>`
        : `<p class="maj">Grasz jako gość – zapis tylko w tej przeglądarce.</p><div class="rzad-btn"><button class="btn czer" data-cmd="zaloz">Załóż konto (gra przejdzie na nie)</button><button class="btn" data-cmd="zaloguj">Zaloguj się</button><button class="btn" data-cmd="ranking">Ranking</button></div>`}
      <div class="sekcja">Multiplayer</div><div class="rzad-btn"><button class="btn czer" data-cmd="mp">Gra z kolegami – hostuj / dołącz${MP.tryb ? ' (pokój ' + esc(MP.kod) + ')' : ''}</button></div>
      <div class="sekcja">Wklej zapis (tekst)</div><textarea class="zapis" id="t-zapis" placeholder="wklej tu skopiowany zapis…"></textarea>
      <div class="rzad-btn"><button class="btn" data-cmd="wklej">Wczytaj z tekstu</button></div>
      <div class="sekcja">Czułość rozglądania</div><input type="range" id="r-czul" min="15" max="120" value="${Math.round(czulosc * 10000)}" style="width:100%">
      <div class="sekcja">Jak grać</div><pre class="maj">${esc(F.pomoc())}

STEROWANIE 3D
• Telefon: przeciągnij palcem po lewej części ekranu, żeby chodzić (do końca – biegniesz); po prawej – żeby się rozglądać. Przyciski „Skok” i „Sprint” są nad prawym kciukiem.
• Komputer: W A S D lub strzałki, Spacja – skok, Shift – sprint (męczy – patrz pasek kondycji), przeciąganie myszą – rozglądanie, E – wejdź, M – mapa, Esc – zamknij.
• Podejdź do drzwi i naciśnij „WEJDŹ”. Śpisz w swoim bloku (klatka B).
• Kolejki przed sklepami są prawdziwe – im dłuższa, tym dłużej postoisz.

MILICJA
• Patrol MO (dwóch milicjantów) chodzi po głównych ulicach, Nysa MO jeździ po mieście. Kto ma przy sobie bibułę, bimber, dolary albo towar „na handel”, kto jest po flaszce albo łazi w godzinie milicyjnej (13.12.1981 – 30.04.1982, 22:00–6:00), ten ryzykuje legitymowanie i rewizję. Przy legitymowaniu możesz „stawić opór”, a jak Cię złapią po ucieczce – wyrwać się i stanąć do bijatyki (dwie wygrane rundy). Wygrana = ucieczka, ale milicja szuka Cię przez 3 tygodnie; przegrana = dołek, grzywna i „ścieżka zdrowia”.
• Do patrolu można też podejść i zagadać (WEJDŹ: Patrol MO).

MULTIPLAYER
• Menu → „Gra z kolegami”: załóż pokój i podaj kolegom 5-znakowy kod. Widzicie się w tym samym mieście, czat pojawia się w dymkach nad głową, można pożyczać sobie pieniądze.

ZADANIA
• Przycisk „Zadania” (gwiazdka): misje fabularne – od pierwszej dniówki, przez książeczkę mieszkaniową i własne M, po Sierpień ’80, stan wojenny i 1989 – oraz zlecenia rodziny, sąsiadów i kolegów.
• Kronika 1976–1989: sto misji, z których każda kończy się wyborem – dobra albo zła strona. Zła zwykle się opłaca, dobra kosztuje, ale „sumienie” liczy wszystko, a na koniec gry czeka bilans.
• Ponad trzysta drobnych zleceń pojawia się z czasem – po kilka naraz, pasujących do roku i pory roku.
• Nad drzwiami i w pomieszczeniach wiszą znaczniki: czerwona gwiazdka – cel misji, zielony „?” – cel zadania, żółty „!” – ktoś ma do Ciebie sprawę. Te same znaki są na mapie.
• Pasek pod gazetą pokazuje śledzone zadanie i postęp. „Idź” w panelu zadań zawiezie Cię na miejsce.
• Zlecenia mają terminy i nagrody (pieniądze, przetwory, znajomości, reputacja, a nawet podwyżka). Niektóre wracają co jakiś czas – pomarańcze na Wigilię co roku.

KONTA I ZNAJOMI
• Konto (login + hasło) trzyma zapis gry zaszyfrowany Twoim hasłem w tej przeglądarce. Hasła nie da się odzyskać.
• W multiplayerze imię z konta ma znaczek ✓ – jest podpisane kluczem konta, więc nikt się pod Ciebie nie podszyje.
• Menu → Konto → Znajomi: podaj kolegom swój kod znajomego, dodajcie się nawzajem i zapraszajcie do gry jednym kliknięciem.
• Ranking porównuje majątek graczy z tego urządzenia, znajomych i ludzi z pokoju.
• Na inny telefon/komputer: Menu → Konto → „Przenieś na inne urządzenie” albo „Pobierz kopię konta”.

GRAFIKA
• Menu → Grafika: wysoka (cienie, gęsta trawa), średnia albo niska (słabsze telefony). Gra sama obniża jakość, gdy urządzenie nie nadąża.

Silnik gry: Rust (WebAssembly). Tekstury fotograficzne: ambientCG.com (licencja CC0).</pre>`,
    po: (t) => { t.querySelector('#r-czul').oninput = (e) => { czulosc = e.target.value / 10000; }; },
    cmd: async (c) => {
      if (c === 'mp') { zamknijArkusz(); multiplayer(); return; }
      if (c === 'grafika') { Swiat.ustawGrafike(b.dataset.q); rysujArkusz(true); toast('Jakość grafiki: ' + b.textContent.toLowerCase() + '.', 'info'); return; }
      if (c === 'znajomi') { zamknijArkusz(); znajomi(); return; }
      if (c === 'ranking') { zamknijArkusz(); ranking(); return; }
      if (c === 'przenies') { wyslijKonto(); return; }
      if (c === 'kopia') { pobierzKopie(); return; }
      if (c === 'haslo') { zmienHaslo(); return; }
      if (c === 'wyloguj') { if (ST && !Swiat.demo) ls(false, F.zapisz()); zamknijArkusz(); if (MP.tryb) await mpWyjdz(true); wyloguj(); nowaGra(); $('nowa').style.display = 'none'; pokazKonto('log'); return; }
      if (c === 'zaloz') { zamknijArkusz(); pokazKonto('nowe'); return; }
      if (c === 'zaloguj') { zamknijArkusz(); if (ST && !Swiat.demo) ls(false, F.zapisz()); nowaGra(); $('nowa').style.display = 'none'; pokazKonto('log'); return; }
      if (c === 'zapisz') { ls(false, F.zapisz()); toast('Zapisano grę w tej przeglądarce.', 'dobry'); }
      else if (c === 'wczytaj') { const z = ls(true); if (!z) { toast('Brak zapisu w tej przeglądarce.', 'zly'); return; } try { F.wczytaj(z); } catch (e) { toast('Zapis w przeglądarce jest uszkodzony.', 'zly'); return; } zamknijArkusz(); wejdzDoGry(); }
      else if (c === 'kopiuj') { const z = F.zapisz(); try { await navigator.clipboard.writeText(z); toast('Zapis skopiowany do schowka.', 'dobry'); } catch (e) { $('t-zapis').value = z; $('t-zapis').select(); toast('Skopiuj tekst z pola poniżej.', 'info'); } }
      else if (c === 'wklej') { const z = $('t-zapis').value.trim(); if (!z) return; if (z.length > MAX_ZAPIS) { toast('Ten zapis jest za duży.', 'zly'); return; } try { F.wczytaj(z); zamknijArkusz(); wejdzDoGry(); } catch (e) { toast('Nie wczytano: ' + String((e && e.message) || e).split('\n').filter(Boolean).pop().replace(/^\w*Error: /, '').slice(0, 120), 'zly'); } }
      else if (c === 'nowa') { const i = await okno('Nowa gra', 'Zacząć od nowa? Obecna gra przepadnie, jeśli jej nie zapiszesz.', ['Tak, nowa gra', 'Nie']); if (i === 0) nowaGra(); }
    },
  });
}
$('b-sprawy').onclick = () => { if (!zajety) sprawy(); };
$('b-rzeczy').onclick = () => { if (!zajety) rzeczy(); };
$('b-zadania').onclick = () => { if (!zajety) zadania(); };
$('h-zad').onclick = () => { if (!zajety) zadania(); };
$('b-dziennik').onclick = () => { if (!zajety) dziennik(); };
$('b-mapa').onclick = () => { if (!zajety) mapa(); };
$('b-menu').onclick = () => { if (!zajety) menu(); };

/* ------------------------------------------------------------------ multiplayer: „Gra z kolegami” */
// Dwa sposoby łączenia: (1) w Claude – wspólny pokój artefaktu (room); (2) poza Claude, np. na GitHub Pages –
// WebRTC przez PeerJS (gospodarz jest węzłem, reszta łączy się do niego). Każdy gracz publikuje swój stan,
// a czat i pożyczki są numerowanymi polami tego stanu – nic nie wymaga własnego serwera.
const MP = { pozyczki: { uzyte: new Set(), suma: new Map() }, tryb: null, kod: '', host: false, mojeId: '', gracze: new Map(), znane: new Map(), wer: new Map(), czat: [], n: 0, dajN: 0,
  msg: null, daj: null, room: null, pokoj: null, peer: null, conns: new Map(), hostConn: null, timer: null, kolejka: [],
  imie: '', kolor: ['#7a3b2e', '#35546e', '#4f6b3a', '#6b4f7a', '#8a6a2a', '#2f6b66'][Math.floor(Math.random() * 6)], stanowisko: '' };
let roomApi;            // undefined – jeszcze nie wiadomo, null – brak
(async () => { try { roomApi = (window.claude && claude.use) ? await claude.use('room') : null; } catch (e) { roomApi = null; } })();
const KOD_ZN = 'ABCDEFGHJKLMNPRSTUWXYZ23456789';
const nowyKod = () => { const b = new Uint32Array(5); crypto.getRandomValues(b); return Array.from(b, x => KOD_ZN[x % KOD_ZN.length]).join(''); };
const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, '').slice(0, n);
const num = (v, lo, hi) => { v = +v; return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : 0; };

// tożsamość z konta: podpis Ed25519 wiąże imię i klucz z tym pokojem i tym połączeniem (peer) – nie da się jej przenieść ani podrobić
let idPodp = { klucz: '', v: null }, statyMp = { t: 0, v: null };
function mojaTozsamosc() {
  if (!KONTO || !MP.kod || !MP.mojeId) return null;
  const klucz = MP.kod + '|' + MP.mojeId + '|' + KONTO.pub;
  if (idPodp.klucz !== klucz) {
    const t = Date.now();
    idPodp = { klucz, v: { imie: KONTO.imie, pub: KONTO.pub, kod: KONTO.kod, t, sig: F.podpisz(`prl-id|${MP.kod}|${MP.mojeId}|${KONTO.imie}|${t}`) } };
  }
  return idPodp.v;
}
function mpMojStan() {
  const g = Swiat.gracz;
  if (performance.now() - statyMp.t > 10000) { statyMp.t = performance.now(); try { const m = JSON.parse(F.majatek()); statyMp.v = m ? { usd: m.usd, data: m.data, miasto: m.miasto, misje: m.misje || 0 } : null; } catch (e) { statyMp.v = null; } }
  return { v: 1, imie: KONTO ? KONTO.imie : (MP.imie || (ST && ST.imie) || 'Gracz'), plec: ST ? ST.plec : 'M', kolor: MP.kolor,
    miasto: ST ? (ST.w_podrozy || ST.miasto) : '', data: ST ? ST.data : '',
    x: Math.round(g.x * 100) / 100, z: Math.round(g.z * 100) / 100, yaw: Math.round(Swiat.mpYaw() * 100) / 100, y: Math.round((g.y || 0) * 100) / 100,
    msg: MP.msg, daj: MP.daj, konto: mojaTozsamosc(), staty: statyMp.v };
}
function mpCzysc(s) {
  if (!s || typeof s !== 'object') return null;
  const o = { imie: str(s.imie, 24) || 'Gracz', plec: s.plec === 'K' ? 'K' : 'M', kolor: /^#[0-9a-f]{6}$/i.test(s.kolor || '') ? s.kolor : '#6a4a3a',
    miasto: str(s.miasto, 30), data: str(s.data, 40), x: num(s.x, -400, 400), z: num(s.z, -400, 400), yaw: num(s.yaw, -50, 50), y: num(s.y, 0, 2), msg: null, daj: null };
  if (s.msg && typeof s.msg === 'object') o.msg = { n: num(s.msg.n, 0, 1e9), t: str(s.msg.t, 140), c: num(s.msg.c, 0, 1e15), sig: str(s.msg.sig, 120) };
  if (s.daj && typeof s.daj === 'object') o.daj = { n: num(s.daj.n, 0, 1e9), do: str(s.daj.do, 80), kw: num(s.daj.kw, 0, 50000), c: num(s.daj.c, 0, 1e15), sig: str(s.daj.sig, 120) };
  if (s.konto && typeof s.konto === 'object') o.konto = { imie: str(s.konto.imie, 24), pub: str(s.konto.pub, 60), kod: str(s.konto.kod, 19), t: num(s.konto.t, 0, 1e15), sig: str(s.konto.sig, 120) };
  if (s.staty && typeof s.staty === 'object') o.staty = { usd: num(s.staty.usd, -1e9, 1e12), data: str(s.staty.data, 12), miasto: str(s.staty.miasto, 20), misje: num(s.staty.misje, 0, 999) };
  return o;
}
const MAX_GRACZY = 15;            // poza Tobą
function mpPrzetworz(id, s) {
  if (typeof id !== 'string' || !id || id.length > 80 || id === MP.mojeId) return;
  s = mpCzysc(s); if (!s) return;
  const pierwszy = !MP.gracze.has(id);
  if (pierwszy && MP.gracze.size >= MAX_GRACZY) return;
  // tożsamość z konta – sprawdzamy podpis raz na połączenie (wynik w pamięci podręcznej)
  s.zweryf = false;
  if (s.konto && s.konto.sig) {
    const kl = id + '|' + s.konto.sig;
    let w = MP.wer.get(kl);
    if (w === undefined) {
      let kod = '';
      try { kod = F.kod(s.konto.pub); } catch (e) { /* zły klucz */ }
      w = !!kod && F.sprawdz(s.konto.pub, `prl-id|${MP.kod}|${id}|${s.konto.imie}|${s.konto.t}`, s.konto.sig) ? kod : false;
      if (MP.wer.size > 200) MP.wer.clear();
      MP.wer.set(kl, w);
    }
    if (w) { s.zweryf = true; s.imie = '✓ ' + s.konto.imie; s.konto.kod = w; }
  }
  if (!s.zweryf) { s.konto = null; s.imie = s.imie + ' (gość)'; }
  MP.gracze.set(id, s);
  let zn = MP.znane.get(id);
  if (!zn) MP.znane.set(id, zn = { msg: -1, daj: -1, tMsg: 0, tDaj: 0 });
  const teraz = performance.now();
  const mojeMiasto = ST ? (ST.w_podrozy || ST.miasto) : '';
  if (s.miasto === mojeMiasto || Swiat.INNI.has(id)) Swiat.mpGracz(id, Object.assign({}, s, { widoczny: s.miasto === mojeMiasto }));
  if (pierwszy) { toast(`${s.imie} dołącza do gry (${s.miasto || '?'}).`, 'info'); mpOdswiezArk(); }
  const swieze = (c) => Math.abs(Date.now() - c) < 60000;       // świeżość zawsze, nie tylko przy pierwszym widzeniu (odtwarzanie starych pakietów)
  if (s.msg && s.msg.n !== zn.msg) {
    zn.msg = s.msg.n;
    const podpisOk = !s.zweryf || F.sprawdz(s.konto.pub, `prl-msg|${MP.kod}|${id}|${s.msg.n}|${s.msg.t}|${s.msg.c}`, s.msg.sig);
    if (s.msg.t && podpisOk && swieze(s.msg.c) && teraz - zn.tMsg > 800) {      // najwyżej ~1 wiadomość na sekundę od gracza
      zn.tMsg = teraz;
      MP.czat.push([s.imie, s.msg.t, false]); if (MP.czat.length > 60) MP.czat.shift();
      Swiat.mpDymek(id, s.msg.t);
      if (!(ark && ark.typ === 'mp')) toast(`💬 ${s.imie}: ${s.msg.t}`, 'info');
      mpOdswiezArk();
    }
  }
  if (s.daj && s.daj.n !== zn.daj) {
    zn.daj = s.daj.n;
    // pożyczka do mnie: najwyżej jedna na 10 s od jednego gracza i nie więcej niż 3 czekające
    // pożyczki tylko od graczy z kontem i z ważnym podpisem (gospodarz pokoju nie podrobi przelewu)
    const podpisOk = s.zweryf && F.sprawdz(s.konto.pub, `prl-daj|${MP.kod}|${id}|${s.daj.n}|${s.daj.do}|${s.daj.kw}|${s.daj.c}`, s.daj.sig);
    // każda podpisana pożyczka działa tylko raz (też po ponownym dołączeniu nadawcy), a od jednego konta przyjmujemy łącznie najwyżej 10 000 na pokój –
    // kwota pochodzi od nadawcy i nie da się jej potwierdzić bez serwera, więc ograniczamy szkodę
    const kluczDaj = podpisOk ? s.konto.pub + '|' + s.daj.n + '|' + s.daj.c : '';
    const sumaOd = podpisOk ? (MP.pozyczki.suma.get(s.konto.pub) || 0) : 0;
    if (s.daj.do === MP.mojeId && s.daj.kw > 0 && podpisOk && swieze(s.daj.c) && !MP.pozyczki.uzyte.has(kluczDaj) && sumaOd + s.daj.kw <= 10000 && teraz - zn.tDaj > 10000 && MP.kolejka.length < 3) {
      zn.tDaj = teraz;
      MP.pozyczki.uzyte.add(kluczDaj); MP.pozyczki.suma.set(s.konto.pub, sumaOd + s.daj.kw);
      MP.kolejka.push(['mp_dostan', `${s.daj.kw}|${s.imie}`]);
    }
  }
}
function mpUsunGracza(id) {
  const s = MP.gracze.get(id); if (!s) return;
  MP.gracze.delete(id); MP.znane.delete(id);
  Swiat.mpUsun(id);
  toast(`${s.imie} wychodzi z gry.`, 'info');
  mpOdswiezArk();
}
// pożyczki odebrane – wykonywane w silniku, gdy gracz akurat nic nie robi
setInterval(async () => {
  if (!MP.kolejka.length || zajety || !ST) return;
  const [typ, arg] = MP.kolejka.shift();
  await wykonaj(typ, -1, arg);
  mpOdswiezArk();
}, 400);

function mpZacznijNadawanie(wyslij) {
  clearInterval(MP.timer);
  let ostatni = '', tOst = 0;
  MP.timer = setInterval(() => {
    if (!ST) return;
    const s = JSON.stringify(mpMojStan()), t = performance.now();
    const zmiana = s !== ostatni, podtrzymaj = t - tOst >= 1000;       // bez zmian – co najwyżej raz na sekundę
    ostatni = s; if (zmiana || podtrzymaj) tOst = t;
    try { wyslij(JSON.parse(s), zmiana, podtrzymaj); } catch (e) { /* zgubiony pakiet – trudno */ }
    // widoczność innych po zmianie miasta
    const m = ST.w_podrozy || ST.miasto;
    for (const [id, g] of MP.gracze) if (Swiat.INNI.has(id) || g.miasto === m) Swiat.mpGracz(id, Object.assign({}, g, { widoczny: g.miasto === m }));
  }, 125);
}

/* ---- (1) pokój Claude */
async function mpRoom(kod) {
  const p = await roomApi.join('prl-' + kod.toLowerCase());
  MP.pokoj = p; MP.tryb = 'room'; MP.kod = kod;
  const ustawMnie = () => { const ja = p.peers().find(q => q.sameTab); if (ja) MP.mojeId = ja.peer; };
  p.onPeers((ch) => {
    ustawMnie();
    for (const q of ch.left) mpUsunGracza(q.peer);
    for (const q of [...ch.joined, ...ch.updated]) if (!q.sameTab && q.kind === 'viewer' && q.presence && q.presence.v === 1) mpPrzetworz(q.peer, q.presence);
  }, (e) => { toast('Połączenie z pokojem przerwane (' + e.code + ').', 'zly'); mpWyjdz(true); });
  ustawMnie();
  mpZacznijNadawanie((s, zmiana) => { if (zmiana) p.presence(s).catch(() => {}); });
}

/* ---- (2) PeerJS / WebRTC */
function ladujPeerJS() {
  if (window.Peer) return Promise.resolve();
  return new Promise((ok, zle) => {
    const sc = document.createElement('script');
    sc.src = CFG.peerjs;
    sc.onload = () => window.Peer ? ok() : zle(new Error('brak PeerJS'));
    sc.onerror = () => zle(new Error('Nie udało się wczytać biblioteki PeerJS (sieć zablokowana?)'));
    document.head.appendChild(sc);
  });
}
const PID = (kod) => 'symulator-prl-' + kod.toLowerCase();
function mpP2PHost(kod) {
  return new Promise((ok, zle) => {
    const peer = new Peer(PID(kod), Object.assign({ debug: 0 }, window.PRL_PEER || {}));
    MP.peer = peer;
    let gotowe = false;
    setTimeout(() => { if (!gotowe) { try { peer.destroy(); } catch (x) { /* nic */ } zle(new Error('Brak połączenia z serwerem PeerJS (sprawdź internet).')); } }, 15000);
    peer.on('open', (id) => {
      gotowe = true; MP.tryb = 'p2p'; MP.host = true; MP.kod = kod; MP.mojeId = id;
      let ostLista = '';
      mpZacznijNadawanie((s, zmiana, podtrzymaj) => {
        const lista = Object.create(null);
        lista[MP.mojeId] = s;
        for (const [cid, c] of MP.conns) if (c.stan) lista[cid] = c.stan;
        const lj = JSON.stringify(lista);
        if (lj !== ostLista || podtrzymaj) { ostLista = lj; for (const c of MP.conns.values()) if (c.conn.open) c.conn.send({ t: 'lista', d: lista }); }
        for (const [cid, c] of MP.conns) if (c.stan) mpPrzetworz(cid, c.stan);
      });
      ok();
    });
    peer.on('connection', (conn) => {
      if (MP.conns.size >= 12) { conn.on('open', () => { conn.send({ t: 'pelny' }); setTimeout(() => conn.close(), 500); }); return; }
      MP.conns.set(conn.peer, { conn, stan: null });
      conn.on('data', (d) => { if (d && typeof d === 'object' && d.t === 'stan') { const c = MP.conns.get(conn.peer); if (c) c.stan = mpCzysc(d.d); } });
      const zamknij = () => { MP.conns.delete(conn.peer); mpUsunGracza(conn.peer); };
      conn.on('close', zamknij); conn.on('error', zamknij);
    });
    peer.on('error', (e) => {
      if (!gotowe) { try { peer.destroy(); } catch (x) { /* nic */ } zle(e); }
      else if (e.type === 'network' || e.type === 'server-error') toast('Sieć: ' + (e.message || e.type), 'zly');
    });
    peer.on('disconnected', () => { if (MP.peer === peer && !peer.destroyed) peer.reconnect(); });
  });
}
function mpP2PGosc(kod) {
  return new Promise((ok, zle) => {
    const peer = new Peer(Object.assign({ debug: 0 }, window.PRL_PEER || {}));
    MP.peer = peer;
    let gotowe = false;
    const t = setTimeout(() => { if (!gotowe) { try { peer.destroy(); } catch (x) { /* nic */ } zle(new Error('Gospodarz nie odpowiada. Sprawdź kod pokoju.')); } }, 20000);
    peer.on('open', (id) => {
      MP.mojeId = id;
      const conn = peer.connect(PID(kod), { reliable: true, serialization: 'json' });
      MP.hostConn = conn;
      conn.on('open', () => {
        gotowe = true; clearTimeout(t);
        MP.tryb = 'p2p'; MP.host = false; MP.kod = kod;
        mpZacznijNadawanie((s, zmiana, podtrzymaj) => { if (conn.open && (zmiana || podtrzymaj)) conn.send({ t: 'stan', d: s }); });
        ok();
      });
      conn.on('data', (d) => {
        if (!d || typeof d !== 'object') return;
        if (d.t === 'pelny') { toast('Pokój jest pełny (12 graczy).', 'zly'); mpWyjdz(true); return; }
        if (d.t !== 'lista' || !d.d || typeof d.d !== 'object') return;
        const ids = Object.keys(d.d).filter(k => typeof k === 'string' && k.length <= 80).slice(0, MAX_GRACZY + 1);
        for (const gid of ids) mpPrzetworz(str(gid, 80), d.d[gid]);
        for (const gid of [...MP.gracze.keys()]) if (!ids.includes(gid)) mpUsunGracza(gid);
      });
      conn.on('close', () => { if (MP.tryb) { toast('Gospodarz zamknął pokój.', 'zly'); mpWyjdz(true); } });
    });
    peer.on('error', (e) => {
      if (!gotowe) { clearTimeout(t); try { peer.destroy(); } catch (x) { /* nic */ } zle(e.type === 'peer-unavailable' ? new Error('Nie ma pokoju o kodzie ' + kod + '.') : e); }
    });
  });
}

async function mpZalozLubDolacz(kod, host) {
  if (MP.tryb) await mpWyjdz(true);
  toast(host ? 'Zakładam pokój…' : 'Łączę z pokojem ' + kod + '…', 'info');
  try {
    if (roomApi === undefined) await new Promise(r => setTimeout(r, 1500));
    if (roomApi) await mpRoom(kod);
    else {
      await ladujPeerJS();
      if (host) {
        let blad;
        for (let k = 0; k < 3; k++) {
          try { await mpP2PHost(kod); blad = null; break; } catch (e) { blad = e; if (e.type !== 'unavailable-id') break; kod = nowyKod(); }
        }
        if (blad) throw blad;
      } else await mpP2PGosc(kod);
    }
    toast(host ? `Pokój ${MP.kod} założony. Podaj kod kolegom!` : `Jesteś w pokoju ${MP.kod}.`, 'dobry');
    $('b-czat').style.display = 'flex';
  } catch (e) {
    console.error(e);
    MP.tryb = null;
    toast('Multiplayer: ' + (e.message || e.type || e), 'zly');
  }
  mpOdswiezArk(true);
}
async function mpWyjdz(cicho) {
  clearInterval(MP.timer); MP.timer = null;
  const p = MP.pokoj; MP.pokoj = null;
  if (p) { try { await p.leave(); } catch (e) { /* nic */ } }
  if (MP.peer) { try { MP.peer.destroy(); } catch (e) { /* nic */ } MP.peer = null; }
  MP.conns.clear(); MP.hostConn = null;
  MP.tryb = null; MP.kod = ''; MP.host = false; MP.gracze.clear(); MP.znane.clear(); MP.wer.clear(); MP.msg = null; MP.daj = null; MP.kolejka.length = 0; MP.pozyczki.uzyte.clear(); MP.pozyczki.suma.clear();
  Swiat.mpWyczysc();
  $('b-czat').style.display = 'none';
  if (!cicho) toast('Wychodzisz z pokoju.', 'info');
  mpOdswiezArk(true);
}
function mpPisz(t) {
  t = str(t, 140).trim(); if (!t || !MP.tryb) return;
  MP.msg = { n: ++MP.n, t, c: Date.now() };
  if (KONTO && MP.mojeId) MP.msg.sig = F.podpisz(`prl-msg|${MP.kod}|${MP.mojeId}|${MP.msg.n}|${t}|${MP.msg.c}`);
  MP.czat.push([KONTO ? '✓ ' + KONTO.imie : (MP.imie || ST.imie), t, true]); if (MP.czat.length > 60) MP.czat.shift();
  mpOdswiezArk();
}
async function mpPozycz(id, kw) {
  const g = MP.gracze.get(id); if (!g || !MP.tryb) return;
  if (!KONTO) { toast('Pożyczać można tylko z kontem gracza (Menu → Konto).', 'zly'); return; }
  if (!g.zweryf) { toast('Ten gracz nie ma konta – nie przyjmie pożyczki.', 'zly'); return; }
  kw = Math.round(num(kw, 0, 50000) * 100) / 100;
  if (!(kw > 0)) { toast('Podaj kwotę.', 'zly'); return; }
  if (kw > (ST.gotowka_n || 0)) { toast('Nie masz tyle w portfelu.', 'zly'); return; }
  const przed = ST.gotowka_n;
  await wykonaj('mp_daj', -1, `${kw}|${g.imie}`);
  if (ST.gotowka_n < przed) {
    MP.daj = { n: ++MP.dajN, do: id, kw, c: Date.now() };
    if (KONTO && MP.mojeId) MP.daj.sig = F.podpisz(`prl-daj|${MP.kod}|${MP.mojeId}|${MP.daj.n}|${id}|${kw}|${MP.daj.c}`);
  }
  mpOdswiezArk();
}

function mpOdswiezArk(calosc) {
  if (!(ark && ark.typ === 'mp')) return;
  if (calosc) { rysujArkusz(true); return; }
  const l = $('mp-lista'), c = $('mp-czat');
  if (l) l.innerHTML = mpListaHTML();
  if (c) { c.innerHTML = mpCzatHTML(); c.scrollTop = c.scrollHeight; }
}
function mpListaHTML() {
  const m = ST ? (ST.w_podrozy || ST.miasto) : '';
  let h = `<div class="mp-g"><b>${esc(KONTO ? '✓ ' + KONTO.imie : (MP.imie || (ST && ST.imie)))}</b> (Ty) <small>${esc(m)} • ${esc(ST ? ST.data : '')}</small></div>`;
  for (const [id, g] of MP.gracze) {
    const zn = g.zweryf && KONTO && !ZNAJOMI.some(z => z.kod === g.konto.kod) && g.konto.kod !== KONTO.kod;
    h += `<div class="mp-g"><b>${esc(g.imie)}</b> <small>${esc(g.miasto)} • ${esc(g.data)}${g.miasto === m ? ' • w Twoim mieście' : ''}</small>
      ${g.zweryf && KONTO ? `<button class="btn" data-cmd="daj" data-id="${esc(id)}">Pożycz pieniądze</button>` : ''}${zn ? `<button class="btn" data-cmd="znaj" data-id="${esc(id)}">Dodaj do znajomych</button>` : ''}</div>`;
  }
  if (!MP.gracze.size) h += '<p class="maj">Na razie nikogo. Podaj kolegom kod pokoju.</p>';
  return h;
}
function mpCzatHTML() {
  return MP.czat.map(([k, t, ja]) => `<div class="mp-m${ja ? ' ja' : ''}"><b>${esc(k)}:</b> ${esc(t)}</div>`).join('') || '<p class="maj">Cisza w eterze…</p>';
}
function multiplayer() {
  if (!MP.imie && ST) MP.imie = ST.imie;
  otworzArkusz({
    typ: 'mp', tytul: 'Gra z kolegami', pod: () => MP.tryb ? `pokój ${MP.kod} • graczy: ${MP.gracze.size + 1}` : 'multiplayer – załóż pokój albo dołącz kodem',
    naDol: false,
    render: () => {
      if (!MP.tryb) return `
        ${KONTO ? `<p class="maj">Grasz jako <b>✓ ${esc(KONTO.imie)}</b> – inni widzą, że to naprawdę Ty (podpis konta).</p>` : `<div class="sekcja">Twoje imię w grze (gość)</div><input class="mp-in" id="mp-imie" maxlength="24" value="${esc(MP.imie)}"><p class="maj" style="opacity:.75">Bez konta inni zobaczą dopisek „(gość)”, a pożyczki są wyłączone.</p>`}
        <div class="sekcja">Hostuj</div>
        <p class="maj">Zakładasz pokój i dostajesz kod (np. K7M2P). Koledzy wpisują go u siebie i pojawiają się w Twoim mieście: widzicie się na ulicach, piszecie na czacie, pożyczacie sobie pieniądze. Każdy gra swoim życiem i swoim kalendarzem.</p>
        <div class="rzad-btn"><button class="btn czer" data-cmd="host">Załóż pokój (hostuj)</button></div>
        <div class="sekcja">Dołącz do kolegi</div>
        <input class="mp-in" id="mp-kod" maxlength="5" placeholder="kod pokoju, np. K7M2P" style="text-transform:uppercase">
        <div class="rzad-btn"><button class="btn" data-cmd="dolacz">Dołącz</button></div>
        <p class="maj" style="opacity:.75">${roomApi ? 'Gracie przez wspólny pokój tej strony w Claude: kolega musi mieć tę grę otwartą (udostępnioną mu przez „Udostępnij”).' : 'Połączenie bezpośrednie przez WebRTC (PeerJS) – działa z GitHub Pages i dowolnego hostingu. Gospodarz musi mieć grę otwartą, póki inni grają.'}</p>`;
      return `
        <div class="mp-kod">KOD POKOJU: <b>${esc(MP.kod)}</b>${MP.host ? ' <small>(hostujesz)</small>' : ''}</div>
        <div class="sekcja">Czat</div><div id="mp-czat" class="mp-czat">${mpCzatHTML()}</div>
        <div class="rzad-btn" style="flex-wrap:nowrap"><input class="mp-in" id="mp-txt" maxlength="140" placeholder="napisz coś…" style="flex:1;margin:0"><button class="btn" data-cmd="pisz">Wyślij</button></div>
        <div class="sekcja">Gracze</div><div id="mp-lista">${mpListaHTML()}</div>
        <div class="sekcja">Kwota pożyczki (zł)</div><input class="mp-in" id="mp-kw" type="number" min="1" step="10" value="500">
        <div class="rzad-btn"><button class="btn czer" data-cmd="wyjdz">Wyjdź z pokoju</button></div>`;
    },
    po: (t) => {
      const im = t.querySelector('#mp-imie'); if (im) im.oninput = () => { MP.imie = str(im.value, 24); };
      const tx = t.querySelector('#mp-txt');
      if (tx) tx.onkeydown = (e) => { if (e.key === 'Enter') { mpPisz(tx.value); tx.value = ''; } };
      const c = t.querySelector('#mp-czat'); if (c) c.scrollTop = c.scrollHeight;
    },
    cmd: async (c, b) => {
      if (c === 'host') mpZalozLubDolacz(nowyKod(), true);
      else if (c === 'dolacz') {
        const k = ($('mp-kod').value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (k.length !== 5) { toast('Kod pokoju ma 5 znaków.', 'zly'); return; }
        mpZalozLubDolacz(k, false);
      } else if (c === 'pisz') { const tx = $('mp-txt'); mpPisz(tx.value); tx.value = ''; tx.focus(); }
      else if (c === 'wyjdz') mpWyjdz(false);
      else if (c === 'daj') mpPozycz(b.dataset.id, $('mp-kw').value);
      else if (c === 'znaj') { const g = MP.gracze.get(b.dataset.id); if (g && g.zweryf && dodajZnajomego(g.konto.kod, g.konto.imie, g.konto.pub)) mpOdswiezArk(true); }
    },
  });
}
$('b-czat').onclick = () => { if (!zajety) multiplayer(); };
addEventListener('pagehide', () => { if (MP.peer) try { MP.peer.destroy(); } catch (e) { /* nic */ } });

/* ------------------------------------------------------------------ ekran konta */
function pokazKonto(tryb) {
  const k = konta(), loginy = Object.keys(k).filter(l => /^[a-z0-9._-]{3,24}$/.test(l));
  const lista = $('k-lista'); lista.innerHTML = '';
  for (const l of loginy.slice(0, 12)) {
    const b = document.createElement('button'); b.type = 'button';
    b.textContent = (k[l].imie ? k[l].imie + ' · ' : '') + l;
    b.onclick = () => { $('k-login').value = l; $('k-haslo').focus(); };
    lista.appendChild(b);
  }
  kontoZakl(tryb || (loginy.length ? 'log' : 'nowe'));
  if (!tryb) kontoInfo('');
  if (loginy.length === 1) $('k-login').value = loginy[0];
  $('konto').style.display = 'flex';
}
// komunikat na ekranie konta (dymki „toast” są pod nim schowane)
function kontoInfo(t) { const k = $('k-komunikat'); k.textContent = t; k.style.display = t ? 'block' : 'none'; }
function kontoZakl(z) {
  for (const b of document.querySelectorAll('.k-zakl button')) b.classList.toggle('on', b.dataset.k === z);
  $('k-log').style.display = z === 'log' ? 'block' : 'none';
  $('k-nowe').style.display = z === 'nowe' ? 'block' : 'none';
  $('k-inne').style.display = z === 'inne' ? 'block' : 'none';
}
for (const b of document.querySelectorAll('.k-zakl button')) b.onclick = () => kontoZakl(b.dataset.k);
async function zalogowano(info, migruj) {
  KONTO = info;
  $('konto').style.display = 'none';
  if (migruj) { ls(false, migruj); }
  skrzynkaStart();
  if (ST && !ST.koniec && !Swiat.demo) { toast(`Gra zapisana na koncie ${KONTO.login}. Twój kod znajomego: ${KONTO.kod}`, 'dobry'); return; }   // „załóż konto” z menu w trakcie gry
  pokazNowa();
}
let zajetyKonto = false;
async function zKomunikatem(fn) {
  if (zajetyKonto) return; zajetyKonto = true;
  const sp = document.querySelectorAll('#konto .start'); for (const b of sp) { b.disabled = true; b.dataset.t = b.textContent; b.textContent = 'Chwileczkę…'; }
  await new Promise(r => setTimeout(r, 30));
  try { await fn(); } catch (e) { const t = String(e.message || e); okno('Konto', t.charAt(0).toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? '' : '.'), ['OK']); }
  for (const b of sp) { b.disabled = false; b.textContent = b.dataset.t; }
  zajetyKonto = false;
}
$('k-log').addEventListener('submit', (e) => {
  e.preventDefault();
  zKomunikatem(async () => {
    const login = $('k-login').value.trim().toLowerCase(), haslo = $('k-haslo').value;
    const k = konta()[login];
    if (!k) throw new Error('Nie ma takiego konta w tej przeglądarce. Załóż konto albo przenieś je z innego urządzenia.');
    const info = JSON.parse(F.konto_zaloguj(JSON.stringify(k), haslo));
    $('k-haslo').value = '';
    zalogowano(info);
  });
});
$('k-nowe').addEventListener('submit', (e) => {
  e.preventDefault();
  zKomunikatem(async () => {
    const login = $('kn-login').value.trim().toLowerCase(), imie = $('kn-imie').value.trim(), h1 = $('kn-haslo').value, h2 = $('kn-haslo2').value;
    if (h1 !== h2) throw new Error('Hasła się różnią.');
    const k = konta();
    if (k[login]) throw new Error('Takie konto już jest w tej przeglądarce.');
    const rek = JSON.parse(F.konto_utworz(login, h1, imie, losowe(92)));
    k[rek.login] = rek;
    if (!zapiszKonta(k)) return;
    const info = JSON.parse(F.konto_zaloguj(JSON.stringify(rek), h1));
    $('kn-haslo').value = ''; $('kn-haslo2').value = '';
    // gra rozpoczęta jako gość przechodzi na nowe konto
    const gosc = ST && !Swiat.demo && !ST.koniec ? F.zapisz() : null;
    zalogowano(info, gosc);
  });
});
$('k-gosc').onclick = () => { KONTO = null; $('konto').style.display = 'none'; pokazNowa(); };
$('n-zmien').onclick = () => { wyloguj(true); $('nowa').style.display = 'none'; pokazKonto(); };
function wyloguj(cicho) {
  try { F.konto_wyloguj(); } catch (e) { /* nic */ }
  skrzynkaStop();
  KONTO = null; ZNAJOMI = [];
  if (!cicho) toast('Wylogowano.', 'info');
}
function poprawnaKopia(o) {
  return o && typeof o === 'object' && o.typ === 'prl-konto' && o.konto && typeof o.konto === 'object' &&
    /^[a-z0-9._-]{3,24}$/.test(o.konto.login || '') && typeof o.konto.pub === 'string' && o.konto.pub.length < 100 &&
    (o.zapis == null || (typeof o.zapis === 'string' && o.zapis.length < 3000000)) && (o.znajomi == null || (typeof o.znajomi === 'string' && o.znajomi.length < 300000));
}
async function przyjmijKopie(o) {
  if (!poprawnaKopia(o)) throw new Error('To nie jest kopia konta Symulatora PRL.');
  const k = konta(), l = o.konto.login;
  if (k[l] && k[l].pub !== o.konto.pub) {
    const i = await okno('Konto już istnieje', `W tej przeglądarce jest już inne konto „${l}”. Zastąpić je przenoszonym?`, ['Zastąp', 'Anuluj']);
    if (i !== 0) return;
  }
  const rek = {}; for (const f of ['v', 'login', 'imie', 'sol', 'm', 't', 'weryf', 'klucz', 'pub', 'sek', 'kod', 'staty']) if (f in o.konto) rek[f] = o.konto[f];
  rek.imie = String(rek.imie || '').slice(0, 24); rek.kod = String(rek.kod || '').slice(0, 19);
  k[l] = rek;
  if (!zapiszKonta(k)) return;
  try {
    if (o.zapis) localStorage.setItem('prl_z_' + l, o.zapis);
    if (o.znajomi) localStorage.setItem('prl_zn_' + l, o.znajomi);
  } catch (e) { toast('Brak miejsca na zapis gry.', 'zly'); }
  pokazKonto('log');
  $('k-login').value = l;
  kontoInfo(`Konto „${l}” jest już w tej przeglądarce. Zaloguj się swoim hasłem.`);
  $('k-haslo').focus();
}
function kopiaKonta() {
  const k = konta()[KONTO.login];
  return { typ: 'prl-konto', v: 1, konto: k, zapis: localStorage.getItem('prl_z_' + KONTO.login), znajomi: localStorage.getItem('prl_zn_' + KONTO.login) };
}
$('k-plik').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  if (f.size > 4000000) { okno('Konto', 'Plik jest za duży.', ['OK']); return; }
  try { await przyjmijKopie(JSON.parse(await f.text())); } catch (x) { okno('Konto', String(x.message || x), ['OK']); }
};
// przeniesienie przez PeerJS: urządzenie A wystawia kopię pod jednorazowym kodem, B ją odbiera
const KOD_PRZ = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
$('k-odbierz').onclick = async () => {
  const kod = $('k-kod').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (kod.length !== 8) { okno('Konto', 'Kod ma 8 znaków (np. K7M2-PX4Q).', ['OK']); return; }
  kontoInfo('Łączę z drugim urządzeniem…');
  try {
    await ladujPeerJS();
    const dane = await new Promise((ok, zle) => {
      const peer = new Peer(Object.assign({ debug: 0 }, window.PRL_PEER || {}));
      const t = setTimeout(() => { peer.destroy(); zle(new Error('Drugie urządzenie nie odpowiada. Sprawdź kod.')); }, 20000);
      peer.on('open', () => {
        const c = peer.connect('symulator-prl-t-' + kod.toLowerCase(), { reliable: true, serialization: 'json' });
        c.on('data', (d) => { clearTimeout(t); setTimeout(() => peer.destroy(), 500); ok(d); });
        c.on('error', (e) => { clearTimeout(t); peer.destroy(); zle(e); });
      });
      peer.on('error', (e) => { clearTimeout(t); peer.destroy(); zle(e.type === 'peer-unavailable' ? new Error('Nie ma takiego kodu (wygasł?).') : e); });
    });
    await przyjmijKopie(dane);
  } catch (e) { kontoInfo(''); okno('Konto', String(e.message || e), ['OK']); }
};
async function wyslijKonto() {
  if (!KONTO) return;
  let kod = ''; for (const x of crypto.getRandomValues(new Uint8Array(8))) kod += KOD_PRZ[x % 32];
  try { await ladujPeerJS(); } catch (e) { okno('Konto', String(e.message || e), ['OK']); return; }
  const peer = new Peer('symulator-prl-t-' + kod.toLowerCase(), Object.assign({ debug: 0 }, window.PRL_PEER || {}));
  let wyslano = false;
  const koniec = setTimeout(() => { try { peer.destroy(); } catch (e) { /* nic */ } if (!wyslano) toast('Kod przeniesienia wygasł.', 'info'); }, 180000);
  peer.on('connection', (c) => {
    if (wyslano) { c.close(); return; }
    c.on('open', () => { wyslano = true; c.send(kopiaKonta()); toast('Konto wysłane na drugie urządzenie.', 'dobry'); setTimeout(() => { clearTimeout(koniec); peer.destroy(); }, 2000); });
  });
  peer.on('error', (e) => { if (!wyslano) toast('Przeniesienie: ' + (e.message || e.type), 'zly'); });
  await okno('Przenieś konto', `Na drugim urządzeniu otwórz grę → „Przenieś konto” i wpisz kod:\n\n${kod.slice(0, 4)}-${kod.slice(4)}\n\nKod działa 3 minuty i tylko raz. Przesyłane dane są zaszyfrowane – na drugim urządzeniu zalogujesz się tym samym hasłem. Nie zamykaj gry, dopóki nie zobaczysz potwierdzenia.`, ['OK']);
}
function pobierzKopie() {
  const b = new Blob([JSON.stringify(kopiaKonta())], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `prl-konto-${KONTO.login}.json`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast('Kopia konta zapisana w pobranych plikach. Jest zaszyfrowana Twoim hasłem.', 'dobry');
}
async function zmienHaslo() {
  const p = await formularz('Zmiana hasła', [['stare', 'Obecne hasło', 'password'], ['nowe', 'Nowe hasło (min. 8 znaków)', 'password'], ['nowe2', 'Powtórz nowe hasło', 'password']]);
  if (!p) return;
  if (p.nowe !== p.nowe2) { okno('Konto', 'Nowe hasła się różnią.', ['OK']); return; }
  try {
    const k = konta();
    const nowy = JSON.parse(F.konto_zmien_haslo(JSON.stringify(k[KONTO.login]), p.stare, p.nowe, losowe(28)));
    nowy.staty = k[KONTO.login].staty;
    k[KONTO.login] = nowy; zapiszKonta(k);
    toast('Hasło zmienione.', 'dobry');
  } catch (e) { okno('Konto', String(e.message || e), ['OK']); }
}
function formularz(tytul, pola) {
  return pokazDialog(tytul, '', (op, koniec) => {
    const w = {};
    for (const [n, et, typ] of pola) {
      const l = document.createElement('label'); l.textContent = et; l.style.cssText = 'display:block;width:100%;font-family:var(--sans);margin-top:6px';
      const i = document.createElement('input'); i.type = typ || 'text'; i.maxLength = 200; i.style.cssText = 'width:100%;font-size:16px;padding:6px';
      w[n] = i; op.append(l, i);
    }
    const ok = document.createElement('button'); ok.textContent = 'OK';
    ok.onclick = () => { const r = {}; for (const n in w) r[n] = w[n].value; koniec(r); };
    const an = document.createElement('button'); an.textContent = 'Anuluj'; an.onclick = () => koniec(null);
    op.append(ok, an);
  });
}

/* ------------------------------------------------------------------ znajomi, zaproszenia (skrzynka PeerJS) i ranking */
let ZNAJOMI = [];                 // [{imie, kod, pub, staty, online, t}]
const SKRZ = { peer: null, timer: null };
const idSkrzynki = (kod) => 'symulator-prl-u-' + String(kod).toLowerCase().replace(/[^a-z0-9]/g, '');
function wczytajZnajomych() {
  ZNAJOMI = [];
  try {
    const c = localStorage.getItem('prl_zn_' + KONTO.login);
    const l = c ? JSON.parse(F.odszyfruj('znajomi', c)) : [];
    if (Array.isArray(l)) ZNAJOMI = l.slice(0, 100).filter(z => z && typeof z.kod === 'string').map(z => ({ imie: str(z.imie, 24) || '?', kod: str(z.kod, 19), pub: z.pub ? str(z.pub, 60) : '', staty: z.staty || null, online: false }));
  } catch (e) { console.error(e); }
}
function zapiszZnajomych() {
  if (!KONTO) return;
  const l = ZNAJOMI.map(z => ({ imie: z.imie, kod: z.kod, pub: z.pub, staty: z.staty }));
  try { localStorage.setItem('prl_zn_' + KONTO.login, F.szyfruj('znajomi', JSON.stringify(l), losowe(12))); } catch (e) { toast('Nie udało się zapisać listy znajomych.', 'zly'); }
}
const kodOk = (k) => /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(k);
function mojeStaty() { try { return ST && !Swiat.demo ? JSON.parse(F.majatek()) : (konta()[KONTO.login] || {}).staty || null; } catch (e) { return null; } }
function hej() {
  const ts = Date.now(), staty = mojeStaty();
  const s = staty ? { usd: num(staty.usd, -1e9, 1e12), data: str(staty.data, 12), miasto: str(staty.miasto, 20), misje: num(staty.misje, 0, 999) } : null;
  return { t: 'hej', pub: KONTO.pub, imie: KONTO.imie, kod: KONTO.kod, ts, staty: s, sig: F.podpisz(`prl-hej|${KONTO.kod}|${ts}|${JSON.stringify(s)}`) };
}
// czy wiadomość „hej” jest prawdziwa: podpis, kod zgodny z kluczem, świeżość
function sprawdzHej(d) {
  if (!d || d.t !== 'hej' || typeof d.pub !== 'string' || typeof d.kod !== 'string' || typeof d.sig !== 'string') return null;
  if (Math.abs(Date.now() - num(d.ts, 0, 1e15)) > 10 * 60000) return null;
  const s = d.staty && typeof d.staty === 'object' ? { usd: num(d.staty.usd, -1e9, 1e12), data: str(d.staty.data, 12), miasto: str(d.staty.miasto, 20), misje: num(d.staty.misje, 0, 999) } : null;
  if (!F.sprawdz(d.pub, `prl-hej|${d.kod}|${d.ts}|${JSON.stringify(s)}`, d.sig)) return null;
  let kod; try { kod = F.kod(d.pub); } catch (e) { return null; }
  if (kod !== d.kod) return null;
  return { pub: d.pub, kod, imie: str(d.imie, 24) || '?', staty: s };
}
function znajomyZ(h) {
  const z = ZNAJOMI.find(x => x.kod === h.kod);
  if (!z) return null;
  if (z.pub && z.pub !== h.pub) return null;          // ktoś inny podszywa się pod kod
  if (!z.pub) { z.pub = h.pub; }
  z.imie = h.imie; z.staty = h.staty; z.online = true; z.t = Date.now();
  zapiszZnajomych();
  return z;
}
async function skrzynkaStart() {
  if (!KONTO) return;
  wczytajZnajomych();
  try { await ladujPeerJS(); } catch (e) { return; }
  if (!KONTO || SKRZ.peer) return;
  const peer = new Peer(idSkrzynki(KONTO.kod), Object.assign({ debug: 0 }, window.PRL_PEER || {}));
  SKRZ.peer = peer;
  peer.on('connection', (c) => {
    let kto = null;
    const t = setTimeout(() => c.close(), 15000);
    c.on('data', (d) => {
      if (!d || typeof d !== 'object') return;
      if (d.t === 'hej' && !kto) {
        const h = sprawdzHej(d);
        kto = h && znajomyZ(h);
        if (!kto) { c.close(); return; }              // odpowiadamy tylko znajomym
        c.send(hej()); odswiezPanelZn();
      } else if (d.t === 'zapro' && kto) {
        const kod = str(d.pokoj, 5).toUpperCase().replace(/[^A-Z0-9]/g, ''), ts = num(d.ts, 0, 1e15);
        if (kod.length !== 5 || Math.abs(Date.now() - ts) > 120000 || !F.sprawdz(kto.pub, `prl-zapro|${kod}|${KONTO.kod}|${ts}`, str(d.sig, 120))) return;
        clearTimeout(t); c.close();
        zaproszenieOd(kto, kod);
      }
    });
    c.on('close', () => clearTimeout(t));
  });
  peer.on('error', (e) => { if (e.type === 'unavailable-id') toast('Twoje konto jest już otwarte w innej karcie – znajomi zobaczą tamtą.', 'info'); });
  peer.on('disconnected', () => setTimeout(() => { if (SKRZ.peer === peer && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 30000));
  clearInterval(SKRZ.timer);
  SKRZ.timer = setInterval(() => sprawdzZnajomych(), 90000);
  setTimeout(() => sprawdzZnajomych(), 3000);
}
function skrzynkaStop() { clearInterval(SKRZ.timer); if (SKRZ.peer) { try { SKRZ.peer.destroy(); } catch (e) { /* nic */ } } SKRZ.peer = null; }
const zaproszeniaOd = new Map();
async function zaproszenieOd(z, kod) {
  const t = zaproszeniaOd.get(z.kod) || 0;
  if (Date.now() - t < 30000) return;                  // bez zalewu zaproszeniami
  zaproszeniaOd.set(z.kod, Date.now());
  if (MP.tryb && MP.kod === kod) return;
  if (zajety || $('dialog').style.display === 'flex') { toast(`${z.imie} zaprasza Cię do pokoju ${kod} (Menu → Gra z kolegami).`, 'info'); return; }
  const i = await okno('Zaproszenie do gry', `${z.imie} (znajomy) zaprasza Cię do wspólnej gry w pokoju ${kod}.`, ['Dołączam', 'Nie teraz']);
  if (i === 0) { if (ark) zamknijArkusz(); mpZalozLubDolacz(kod, false); }
}
// łączy się ze skrzynką znajomego, wymienia „hej” i (opcjonalnie) wysyła zaproszenie
function polacz(z, wiadomosc) {
  return new Promise((ok) => {
    if (!SKRZ.peer || SKRZ.peer.destroyed || !SKRZ.peer.open) { ok(false); return; }
    let koniec = false;
    const c = SKRZ.peer.connect(idSkrzynki(z.kod), { reliable: true, serialization: 'json' });
    const t = setTimeout(() => { if (!koniec) { koniec = true; z.online = false; try { c.close(); } catch (e) { /* nic */ } ok(false); } }, 9000);
    c.on('open', () => c.send(hej()));
    c.on('data', (d) => {
      if (koniec) return;
      const h = sprawdzHej(d);
      if (!h || h.kod !== z.kod || !znajomyZ(h)) return;
      if (wiadomosc) c.send(wiadomosc());
      koniec = true; clearTimeout(t);
      setTimeout(() => { try { c.close(); } catch (e) { /* nic */ } }, 800);
      ok(true);
    });
    c.on('error', () => { if (!koniec) { koniec = true; clearTimeout(t); z.online = false; ok(false); } });
  });
}
async function sprawdzZnajomych() {
  if (!KONTO || !ZNAJOMI.length) return;
  for (const z of ZNAJOMI.slice(0, 30)) await polacz(z);
  odswiezPanelZn();
}
async function zapros(z) {
  if (!MP.tryb) { await mpZalozLubDolacz(nowyKod(), true); if (!MP.tryb) return; }
  const kod = MP.kod;
  const ok = await polacz(z, () => { const ts = Date.now(); return { t: 'zapro', pokoj: kod, ts, sig: F.podpisz(`prl-zapro|${kod}|${z.kod}|${ts}`) }; });
  toast(ok ? `Zaproszenie do pokoju ${kod} wysłane: ${z.imie}.` : `${z.imie} nie ma teraz otwartej gry.`, ok ? 'dobry' : 'zly');
}
function dodajZnajomego(kod, imie, pub) {
  kod = String(kod).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{4})(?=.)/g, '$1-');
  if (!kodOk(kod)) { toast('Kod znajomego ma postać XXXX-XXXX-XXXX-XXXX.', 'zly'); return false; }
  if (kod === KONTO.kod) { toast('To Twój własny kod.', 'zly'); return false; }
  if (ZNAJOMI.some(z => z.kod === kod)) { toast('Już jest na liście znajomych.', 'info'); return false; }
  if (ZNAJOMI.length >= 100) { toast('Lista znajomych jest pełna.', 'zly'); return false; }
  ZNAJOMI.push({ imie: str(imie, 24) || 'Znajomy', kod, pub: pub || '', staty: null, online: false });
  zapiszZnajomych();
  toast('Dodano do znajomych. Poproś o dodanie Ciebie (Twój kod: ' + KONTO.kod + ').', 'dobry');
  return true;
}
function odswiezPanelZn() { if (ark && (ark.typ === 'znajomi' || ark.typ === 'ranking')) rysujArkusz(true); }
function znajomi() {
  if (!KONTO) { okno('Znajomi', 'Znajomi i zaproszenia działają na koncie gracza. Załóż konto (Menu → Konto) – obecna gra przejdzie na nie.', ['OK']); return; }
  otworzArkusz({
    typ: 'znajomi', tytul: 'Znajomi', pod: 'zielona kropka – ma teraz otwartą grę',
    render: () => `<div class="sekcja">Twój kod znajomego</div><div class="moj-kod">${esc(KONTO.kod)}</div>
      <div class="rzad-btn"><button class="btn" data-cmd="kopiuj">Kopiuj kod</button><button class="btn" data-cmd="sprawdz">Sprawdź, kto gra</button></div>
      <div class="sekcja">Lista</div>` + (ZNAJOMI.length ? ZNAJOMI.map((z, i) => `<div class="zn"><span class="kropka${z.online ? ' on' : ''}"></span><b>${esc(z.imie)}</b>
        <small>${esc(z.kod)}${z.pub ? '' : ' • czeka na pierwsze połączenie'}${z.staty ? ' • ' + esc(z.staty.data) + ', ' + esc(z.staty.miasto) : ''}</small>
        <button class="btn" data-cmd="zapros" data-i="${i}">Zaproś do gry</button><button class="btn" data-cmd="usun" data-i="${i}">Usuń</button></div>`).join('')
        : '<p class="maj">Nikogo jeszcze nie masz. Dodaj kolegę jego kodem albo z listy graczy w pokoju („Gra z kolegami”). Obie strony muszą się dodać nawzajem.</p>') +
      `<div class="sekcja">Dodaj znajomego</div><input class="mp-in" id="zn-kod" maxlength="19" placeholder="XXXX-XXXX-XXXX-XXXX" style="text-transform:uppercase">
       <input class="mp-in" id="zn-imie" maxlength="24" placeholder="jak go nazwać (np. Heniek)">
       <div class="rzad-btn"><button class="btn czer" data-cmd="dodaj">Dodaj</button></div>`,
    cmd: async (c, b) => {
      if (c === 'kopiuj') { try { await navigator.clipboard.writeText(KONTO.kod); toast('Kod skopiowany.', 'dobry'); } catch (e) { toast(KONTO.kod, 'info'); } }
      else if (c === 'sprawdz') { toast('Sprawdzam…', 'info'); await sprawdzZnajomych(); }
      else if (c === 'dodaj') { if (dodajZnajomego($('zn-kod').value, $('zn-imie').value)) { rysujArkusz(true); sprawdzZnajomych(); } }
      else if (c === 'usun') { const z = ZNAJOMI[+b.dataset.i]; if (z && (await okno('Znajomi', `Usunąć ${z.imie} ze znajomych?`, ['Usuń', 'Anuluj'])) === 0) { ZNAJOMI.splice(+b.dataset.i, 1); zapiszZnajomych(); rysujArkusz(true); } }
      else if (c === 'zapros') { const z = ZNAJOMI[+b.dataset.i]; if (z) zapros(z); }
    },
  });
}
function ranking() {
  const wiersze = [], byly = new Set();
  const dodaj = (imie, st, skad, klucz) => {
    if (!st || byly.has(klucz)) return; byly.add(klucz);
    wiersze.push({ imie: str(imie, 24), usd: num(st.usd, -1e9, 1e12), data: str(st.data, 12), miasto: str(st.miasto, 20), misje: num(st.misje, 0, 999), skad });
  };
  const k = konta();
  if (KONTO) { const m = mojeStaty(); dodaj(KONTO.imie + ' (Ty)', m, 'Ty', KONTO.pub); }
  for (const [l, r] of Object.entries(k)) if (r && r.staty) dodaj(r.imie || l, r.staty, 'to urządzenie', r.pub || l);
  for (const z of ZNAJOMI) dodaj(z.imie, z.staty, 'znajomy', z.pub || z.kod);
  for (const [id, g] of MP.gracze) if (g.staty) dodaj(g.imie, g.staty, 'w pokoju', g.konto ? g.konto.pub : id);
  wiersze.sort((a, b) => b.usd - a.usd);
  otworzArkusz({
    typ: 'ranking', tytul: 'Ranking', pod: 'majątek wg kursu czarnorynkowego',
    render: () => (wiersze.length ? `<table class="ranking"><tr><th>#</th><th>Gracz</th><th>Majątek</th><th>Zadania</th><th>W grze</th><th>Skąd</th></tr>` +
      wiersze.map((w, i) => `<tr><td>${i + 1}</td><td><b>${esc(w.imie)}</b><br><small>${esc(w.miasto)}</small></td><td>$ ${esc(Math.round(w.usd).toLocaleString('pl-PL'))}</td><td>★ ${esc(w.misje)}</td><td>${esc(w.data)}</td><td>${esc(w.skad)}</td></tr>`).join('') + '</table>'
      : '<p class="maj">Brak wyników – zagraj trochę albo dodaj znajomych.</p>') +
      '<p class="maj" style="opacity:.75">Ranking nie ma serwera: wyniki zgłaszają sami gracze (podpisane kluczem konta, ale kto zna się na rzeczy, może je podrasować).</p>',
  });
}

/* ------------------------------------------------------------------ wejście do budynku */
let blisko = null;
function wejdz() {
  if (!blisko || zajety || ark || $('dialog').style.display === 'flex') return;
  wynikiOstatnie = [];
  const p = blisko;
  if (p.id === 'patrol') { milicja('rozmowa'); return; }
  const regula = Swiat.wejscieHook ? Swiat.wejscieHook(p, ST) : null;      // swiat_garnizon.js: garnizon, komenda MO, zakład tylko z rozkazu
  if (regula) {
    if (regula.okno) okno(regula.okno[0], regula.okno[1], ['OK']);
    else if (regula.teleport) { Swiat.teleport(regula.teleport, true); if (regula.toast) toast(regula.toast, 'info'); }
    return;
  }
  if (p.wejscie === 'mieszkanie' && !ST.w_podrozy) {
    Swiat.teleport('m_drzwi', true);
    toast(ST.mieszkanie === 'wlasne' ? 'Przekręcasz klucz w drzwiach własnego M-3.' : 'Wchodzisz do mieszkania rodziców. Z kuchni pachnie kapustą.', 'info');
    return;
  }
  if (p.wejscie === 'zaklad') {
    if (ST.w_podrozy) { okno('Portiernia', `Portier: „A pan(i) do kogo? Obcym wstęp wzbroniony – to zakład ${MIASTA_INFO && MIASTA_INFO[ST.w_podrozy] ? MIASTA_INFO[ST.w_podrozy].zaklad : ''}”.`, ['OK']); return; }
    if (!ST.zatrudniony && ST.wojsko) { okno('Wartownia', 'Wartownik zagradza drogę: „Stój! Kto idzie?”. Nie jesteś już żołnierzem tej jednostki.', ['OK']); return; }
    if (!ST.zatrudniony) { okno('Portiernia', 'Portier zagradza drogę: „Pan(i) już tu nie pracuje. Przepustki nie ma – proszę do biura pośrednictwa pracy”.', ['OK']); return; }
    Swiat.teleport('z_brama', true);
    toast(ST.wojsko ? (ST.stan_wojenny ? 'Alarm w jednostce! Wartownik salutuje i otwiera szlaban.' : 'Wartownik salutuje i otwiera szlaban. Wchodzisz na teren jednostki – park sprzętu, kancelaria, gabinet dowódcy.') : ST.stan_wojenny ? 'Żołnierz przy bramie sprawdza przepustkę. Wchodzisz na halę.' : 'Odbijasz kartę zegarową i wchodzisz na halę. Huk maszyn.', 'info');
    return;
  }
  otworzBudynek(p);
}
const OPISY = {
  m_wersalka: () => ST.mieszkanie === 'rodzice' ? 'Wersalka w dużym pokoju – za dnia kanapa, w nocy Twoje łóżko. Ojciec ogląda dziennik w fotelu.' : 'Wersalka we własnym M-3. Cisza, tylko za ścianą sąsiad wierci w sobotę.',
  m_tv: () => (ST.trwale || []).includes('tv_kol') ? 'Kolorowy „Rubin” – trzeba uważać, bo lubi się zapalić.' : (ST.trwale || []).includes('tv_cb') ? 'Czarno-biała Unitra. Antena na dachu, czasem trzeba walnąć w obudowę.' : 'Telewizora jeszcze nie ma – trzeba kupić w Domu Towarowym albo zapisać się na listę.',
  m_meblosc: () => (ST.trwale || []).includes('meblosc') ? 'Meblościanka na wysoki połysk. W barku kryształy, na półce radio i encyklopedia PWN.' : 'Stary regał po dziadkach. Radio, gazety i komplet Sienkiewicza.',
  m_kuchnia: () => ST.mieszkanie === 'rodzice' ? 'Mama stoi przy kuchence gazowej. Na stole cerata w kratkę i kompot w słoiku.' : 'Kuchnia z kuchenką gazową i ceratą na stole. Czajnik gwiżdże.',
  m_lazienka: () => (ST.karp ? 'W wannie pływa karp na Wigilię! ' : '') + 'Junkers nad wanną, apteczka nad umywalką.' + ((ST.trwale || []).includes('pralka') ? ' Obok „Frania”.' : ''),
  m_drzwi: () => 'Drzwi obite skajem z mosiężnymi ćwiekami. Na klatce pachnie kapustą, w piwnicy – zapasy i nie tylko.',
  z_kadry: () => ST.wojsko ? 'Pisarz kancelaryjny stempluje rozkazy dzienne: „Urlop? Raport przez dowódcę kompanii, w trzech egzemplarzach”.' : 'Kadrowa poprawia okulary: „Urlop? Wniosek na piśmie, w trzech egzemplarzach”.',
  z_kierownik: () => ST.wojsko ? `Dowódca jednostki za biurkiem pod portretem Generała. Na pagonach masz: ${ST.stopien}. „Co tam, ${ST.stopien}?”` : 'Kierownik pali „Carmeny” nad stertą papierów. Na ścianie proporczyk „Przodujący Wydział”.',
  z_rada: () => ST.wojsko ? 'Kwatermistrz trzyma segregator z przydziałami kwater, talonów i skierowań do domów wypoczynkowych.' : 'Rada Zakładowa rozdziela wczasy FWP, talony i zapomogi. Na stole zielone sukno.',
  z_pop: () => ST.wojsko ? (ST.partia ? 'Zastępca dowódcy ds. politycznych: „Towarzyszu, zebranie partyjne w czwartek po capstrzyku”.' : 'Zastępca dowódcy ds. politycznych: „Przemyślcie legitymację, towarzyszu. Bez niej awanse kończą się na sierżancie”.') : ST.partia ? 'Sekretarz POP: „Towarzyszu, składki za ten miesiąc!”.' : 'Czerwone sukno, flaga i stos „Trybuny Ludu”. Sekretarz POP patrzy na Ciebie badawczo.',
  z_swietlica: () => ST.wojsko ? 'Świetlica żołnierska: telewizor, szachy, „Żołnierz Wolności” i herbata w szklankach. Na ścianie portret Generała.' : ST.solidarnosc_legalna ? 'W świetlicy siedziba Komisji Zakładowej „Solidarności”. Na tablicy 21 postulatów.' : ST.stan_wojenny ? 'Na tablicy obwieszczenie komisarza wojskowego. Ludzie rozmawiają szeptem.' : 'Herbata z termosu, szachy, na tablicy ogłoszenia o czynie społecznym.',
  z_magazyn: () => ST.wojsko ? 'Magazynier mundurowo-żywnościowy przez okienko: „Kwit?”. Na regałach buty, konserwy, koce – wszystko „na ewidencji”.' : 'Magazynier przez okienko: „Czego?”. Na regałach śruby, pilniki, farba – wszystko „na stanie”.',
  z_brama: () => ST.wojsko ? 'Wartownia przy szlabanie. Dyżurny przegląda przepustki, na ścianie grafik wart.' : 'Portiernia, zegar i karty zegarowe. Portier przegląda torby wychodzących.',
  z_stanowisko: () => ST.wojsko ? 'Twoje stanowisko w parku sprzętu. Star 266 czeka na przegląd, a plutonowy patrzy na zegarek.' : ST.gornik ? 'Szola zjeżdża na dół. Lampa na kasku, „Szczęść Boże” i do przodka.' : 'Twoje stanowisko pracy. Norma wisi na tablicy, majster patrzy na zegarek.',
  atrakcja: () => 'Tramwaj do centrum. Bilet kasuje się w kasowniku – kanar nie śpi.',
};
$('wejdz').onclick = wejdz;
setInterval(() => {
  if (!ST || Swiat.demo) { $('wejdz').style.display = 'none'; return; }
  const p = (!ark && $('dialog').style.display !== 'flex') ? Swiat.najblizszy() : null;
  if (p !== blisko) {
    blisko = p;
    const w = $('wejdz');
    if (p) { w.innerHTML = `WEJDŹ: ${esc(p.nazwa)}<small>${esc(p.opis || '')}</small>`; w.style.display = 'block'; }
    else w.style.display = 'none';
  }
}, 150);

/* ------------------------------------------------------------------ sterowanie */
const joy = $('joy'), baza = $('joy-baza'), galka = $('joy-galka');
let joyId = null, jx = 0, jy = 0, lookId = null, lx = 0, ly = 0;
joy.addEventListener('pointerdown', (e) => {
  if (joyId !== null) return;
  joyId = e.pointerId; jx = e.clientX; jy = e.clientY;
  baza.style.left = jx + 'px'; baza.style.top = jy + 'px'; baza.style.display = 'block';
  galka.style.transform = 'translate(0,0)';
  joy.setPointerCapture(e.pointerId);
  $('joy-hint').style.display = 'none';
  e.stopPropagation();
});
joy.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyId) return;
  let dx = e.clientX - jx, dy = e.clientY - jy;
  const d = Math.hypot(dx, dy), R = 55;
  if (d > R) { dx *= R / d; dy *= R / d; }
  galka.style.transform = `translate(${dx}px,${dy}px)`;
  Swiat.wej.przod = -dy / R; Swiat.wej.bok = dx / R; Swiat.wej.bieg = d > R * 1.15;
});
const joyKoniec = (e) => { if (e.pointerId !== joyId) return; joyId = null; baza.style.display = 'none'; Swiat.wej.przod = 0; Swiat.wej.bok = 0; Swiat.wej.bieg = false; };
joy.addEventListener('pointerup', joyKoniec); joy.addEventListener('pointercancel', joyKoniec);
const ster = $('sterowanie');
const bSkok = $('b-skok'), bSprint = $('b-sprint'), kond = $('kond'), kondPasek = $('kond-i');
const przyc = (el, dol, gora) => {
  el.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (x) { /* brak */ } dol(); el.classList.add('wcisniety'); });
  const koniec = (e) => { e.stopPropagation(); if (gora) gora(); el.classList.remove('wcisniety'); };
  el.addEventListener('pointerup', koniec); el.addEventListener('pointercancel', koniec);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
};
przyc(bSkok, () => Swiat.skocz());
przyc(bSprint, () => { Swiat.wej.sprint = true; }, () => { Swiat.wej.sprint = false; });
setInterval(() => {                          // pasek kondycji widać tylko, gdy nie jest pełny
  const k = Swiat.kond == null ? 1 : Swiat.kond;
  const pelny = k > 0.995 && !Swiat.zadyszka;
  kond.style.opacity = pelny ? '0' : '1';
  if (!pelny) { kondPasek.style.width = Math.round(k * 100) + '%'; kond.classList.toggle('zadyszka', !!Swiat.zadyszka); }
}, 90);
ster.addEventListener('pointerdown', (e) => {
  if (e.target === joy || lookId !== null) return;
  lookId = e.pointerId; lx = e.clientX; ly = e.clientY;
  ster.setPointerCapture(e.pointerId);
});
ster.addEventListener('pointermove', (e) => {
  if (e.pointerId !== lookId || !Swiat.aktywny) return;
  Swiat.patrz((e.clientX - lx) * czulosc, (e.clientY - ly) * czulosc);
  lx = e.clientX; ly = e.clientY;
});
const lookKoniec = (e) => { if (e.pointerId === lookId) lookId = null; };
ster.addEventListener('pointerup', lookKoniec); ster.addEventListener('pointercancel', lookKoniec);
addEventListener('keydown', (e) => {
  if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.code === 'Escape') { if (ark) zamknijArkusz(); }
  else if ((e.code === 'KeyE' || e.code === 'Enter') && !ark) wejdz();
  else if (e.code === 'KeyM' && ST && !Swiat.demo && !zajety) { if (ark && ark.typ === 'mapa') zamknijArkusz(); else if (!ark) mapa(); }
});
document.addEventListener('contextmenu', e => e.preventDefault());

/* do testów */
window.PRL = { zadania, idzDoZadania, znajomi, ranking, dodajZnajomego, sprawdzZnajomych, zapros, wyslijKonto, pobierzKopie, ZNAJOMI: () => ZNAJOMI, konta, KONTO: () => KONTO, wywolaj, milicja, multiplayer, MP, mpPrzetworz, mpUsunGracza, odswiez, wykonaj, nastepny, ST: () => ST, budynekAkcji, otworzBudynek, sprawy, rzeczy, dziennik, mapa, menu, zamknijArkusz, F };

uruchom();
})();
