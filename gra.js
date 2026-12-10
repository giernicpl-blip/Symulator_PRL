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
const ZAKLADKI = ['Zakupy', 'Urzędy', 'Praca', 'Dom', 'Miasto', 'Lewe interesy', 'Wyjazdy'];
const KLUCZ = 'prl3d_zapis';
const NAZWY = {};
// skąd biblioteki: w Claude z CDN, na GitHub Pages z własnego folderu (konfig.js)
const CFG = Object.assign({ pyodide: 'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/', peerjs: 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js' }, window.PRL_CFG || {});

function ls(get, val) { try { if (get) return localStorage.getItem(KLUCZ); if (val === null) localStorage.removeItem(KLUCZ); else localStorage.setItem(KLUCZ, val); } catch (e) { return null; } }

/* ------------------------------------------------------------------ ładowanie */
function krok(t, p) { $('ld-krok').textContent = t; if (p != null) $('ld-pasek').style.width = p + '%'; }
async function uruchom() {
  try {
    if (!window.THREE) throw new Error('Nie udało się wczytać biblioteki 3D (three.js).');
    if (!window.loadPyodide) throw new Error('Nie udało się wczytać interpretera Pythona (Pyodide).');
    krok('Budowa osiedla z wielkiej płyty…', 12);
    await Swiat.init($('scena'));
    Swiat.demo = true;
    for (const p of Swiat.PUNKTY) NAZWY[p.id] = p.nazwa;
    krok('Przydział interpretera Pythona (ok. 8 MB – za pierwszym razem chwilę to trwa)…', 25);
    const py = await loadPyodide({ indexURL: CFG.pyodide });
    krok('Wczytywanie silnika gry – kartki, kolejki, historia…', 78);
    const src = window.SILNIK_PY;
    if (!src) throw new Error('Brak pliku silnika gry (silnik_py.js).');
    py.runPython(src);
    for (const n of ['nowa_gra', 'wczytaj', 'zapisz', 'start', 'odpowiedz', 'stan', 'sklep_kup', 'sklep_spod_lady',
      'sklep_lista', 'sklep_wyjdz', 'podsumowanie', 'pomoc', 'miasta']) F[n] = py.globals.get(n);
    krok('Gotowe!', 100);
    setTimeout(() => { $('ladowanie').style.display = 'none'; pokazNowa(); }, 250);
  } catch (e) {
    console.error(e);
    $('ld-krok').innerHTML = `<div class="blad">Nie udało się uruchomić gry: ${esc(e.message || e)}<br><br>Sprawdź połączenie z internetem i odśwież stronę. Gra potrzebuje przeglądarki z WebGL i WebAssembly.</div>`;
  }
}

/* ------------------------------------------------------------------ nowa gra */
function pokazNowa() {
  const M = JSON.parse(F.miasta());
  $('n-miasta').innerHTML = Object.entries(M).map(([m, d], i) =>
    `<label class="miasto"><input type="radio" name="miasto" value="${esc(m)}" ${i === 0 ? 'checked' : ''}> <b>${esc(m)}</b> – ${esc(d.zaklad)}<small>${esc(d.stanowisko)}, ${esc(d.pensja)} • ${esc(d.opis)}</small></label>`).join('');
  $('kontynuuj').style.display = ls(true) ? 'block' : 'none';
  $('nowa').style.display = 'flex';
}
$('nowa-f').addEventListener('submit', async (e) => {
  e.preventDefault();
  const imie = $('n-imie').value.trim() || 'Jan Kowalski';
  const plec = document.querySelector('input[name=plec]:checked').value;
  const miasto = document.querySelector('input[name=miasto]:checked').value;
  const opis = F.nowa_gra(imie, plec, miasto, $('n-palacz').checked);
  DZ = []; nieprzeczytane = 0;
  $('nowa').style.display = 'none';
  wejdzDoGry();
  await okno('Witaj w PRL!', `${opis}\n\nNajważniejsze: pilnuj zapasów jedzenia (stań w kolejce!), czytaj w gazecie plotki, „co rzucili”, oszczędzaj na mieszkanie i samochód. Urzędy działają do 15:00 – weź wtedy dzień urlopu (brama zakładu).\n\nChodzisz lewą stroną ekranu (albo W A S D), rozglądasz się, przeciągając po prawej stronie. Podejdź do drzwi i naciśnij „WEJDŹ” (lub E). Spać idziesz w swoim bloku – klatka B. Wszystkie sprawy masz też pod przyciskiem „Sprawy”, a „Mapa” przewiezie Cię autobusem MZK.`, ['Do roboty!']);
});
$('kontynuuj').addEventListener('click', () => {
  const z = ls(true); if (!z) return;
  try { if (z.length > MAX_ZAPIS) throw new Error('zapis za duży'); F.wczytaj(z); } catch (e) { okno('Błąd', 'Nie udało się wczytać zapisu: ' + String(e.message || e).split('\n').filter(Boolean).pop().slice(0, 160), ['OK']); return; }
  DZ = []; nieprzeczytane = 0;
  $('nowa').style.display = 'none';
  wejdzDoGry();
});
let MIASTA_INFO = null, miastoWidok = null;
function ustawWidokMiasta() {
  if (!MIASTA_INFO) MIASTA_INFO = JSON.parse(F.miasta());
  const m = ST.w_podrozy || ST.miasto;
  miastoWidok = m;
  Swiat.ustawMiasto(m, m === ST.miasto ? ST.zaklad : (MIASTA_INFO[m] ? MIASTA_INFO[m].zaklad : ST.zaklad));
  Swiat.stan(ST);
  for (const p of Swiat.PUNKTY) NAZWY[p.id] = p.nazwa;
}
function wejdzDoGry() {
  miastoWidok = null;
  odswiez();
  ustawWidokMiasta();
  Swiat.demo = false;
  if (ST.w_podrozy) Swiat.teleport('pks', true); else Swiat.teleport('m_wersalka');
  Swiat.stan(ST);
  $('hud').style.display = 'block';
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
  zajety = false;
  sprawdzKoniec();
  return DZ.slice(przed);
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
  $('m-jedz').style.width = (j * 100) + '%'; $('m-jedz').style.background = ST.jedzenie_dni < 2 ? 'var(--czer)' : 'var(--zolty)';
  $('h-kasa').innerHTML = `<b>${esc(ST.gotowka)}</b><br>${esc(ST.dolary)} • PKO ${esc(ST.pko)}` +
    (ST.jedzenie_dni < 2 ? '<br><span class="zle">⚠ pusta spiżarnia!</span>' : `<br><span style="color:var(--szary)">jedzenie ~${Math.round(liczba(ST.jedzenie_dni))} dni</span>`);
  const t = `<b>TRYBUNA LUDU</b>„${esc(ST.gazeta)}”  •  ${esc(ST.haslo)}  •  dolar u cinkciarza: ${esc(ST.kurs)}  •  kurs NBP: ${esc(ST.kurs_nbp)}`;
  if (t !== tickerTxt) { tickerTxt = t; const s = $('ticker-t'); s.innerHTML = t; s.style.animation = 'none'; void s.offsetWidth; s.style.animation = ''; }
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
  const n = a.nazwa, z = a.zak;
  const R = (re, id) => re.test(n) ? id : null;
  if (z === 'Zakupy') return R(/spożywczy/, 'spozywczy') || R(/mięsny/, 'miesny') || R(/rybny/, 'rybny') || R(/monopolowy/, 'monopolowy') ||
    R(/Kiosk/, 'kiosk') || R(/^Apteka/, 'apteka') || R(/^Bazar/, 'bazar') || R(/^Pewex/, 'pewex') || R(/Dom Towarowy|Apel listy/, 'dt') ||
    R(/barze mlecznym/, 'bar') || R(/Restauracja/, 'restauracja') || R(/emeryta/, 'lawka') || R(/wieś/, 'pks') || 'blok';
  if (z === 'Urzędy') return R(/Paszport/, 'mo') || R(/pośrednictwa/, 'urzad') || R(/Giełda/, 'gielda') || R(/Lotk|Totalizator/, 'kiosk') ||
    R(/^PKO/, 'pko') || R(/Pewex/, 'pewex') || R(/Polmozbyt/, 'polmozbyt') || R(/Przychodnia|lekarz/, 'przychodnia') ||
    R(/Spółdzielnia|Wkład dewizowy|mieszkani/, 'spoldzielnia') || R(/Telekomunikacji|telefon/, 'poczta') || 'urzad';
  if (z === 'Praca') return R(/urlop|Nie idź|bez pracy/, 'z_kadry') || R(/Nadgodziny|Fucha/, 'z_stanowisko') || R(/Wynieś/, 'z_magazyn') ||
    R(/kierownikiem/, 'z_kierownik') || R(/Rada Zakładowa/, 'z_rada') || R(/PZPR/, 'z_pop') || R(/Solidarn/, 'z_swietlica') || 'z_kadry';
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
      if (p.id === 'm_wersalka' || (p.id === 'blok' && ST.w_podrozy)) {
        h += `<button class="akcja glowna" data-cmd="spij"><span class="n">Idź spać – następny dzień</span><span class="c">${esc(ST.w_podrozy ? 'hotel / kuzyn' : ST.mieszkanie === 'wlasne' ? 'własne M-3' : 'wersalka u rodziców')}</span></button>`;
        h += `<button class="akcja" data-cmd="spij7"><span class="n">Przewiń 7 dni</span><span class="c">tydzień z życia</span></button>`;
      }
      const sklep = akcje.filter(a => a.zak === 'Zakupy' && SKLEPY_ID.includes(p.id) && !/Apel|emeryta|wieś|barze|Restauracja/.test(a.nazwa));
      for (const a of sklep) h += akcjaHTML(a, { glowna: true, etykieta: p.id === 'bazar' || p.id === 'pewex' ? 'Wejdź i kupuj' : 'Stań w kolejce i kupuj', dopisek: kolejkaOpis(p.id) });
      const reszta = akcje.filter(a => !sklep.includes(a));
      if (reszta.length) h += `<div class="sekcja">${sklep.length || p.id === 'blok' ? 'Inne sprawy' : 'Do załatwienia'}</div>`;
      for (const a of reszta) h += akcjaHTML(a, { wazna: wyrozniona && a.nazwa === wyrozniona });
      if (p.id === 'm_kuchnia') h += `<button class="akcja" data-cmd="lodowka"><span class="n">Zajrzyj do lodówki i spiżarni</span><span class="c">zapasy</span></button>`;
      if (p.id === 'm_drzwi') h += `<button class="akcja glowna" data-cmd="wyjdz_dom"><span class="n">Wyjdź na klatkę i na osiedle</span><span class="c">klucze, siatka, kartki</span></button>`;
      if (p.id === 'z_brama') h += `<button class="akcja glowna" data-cmd="wyjdz_zaklad"><span class="n">Odbij kartę i wyjdź z zakładu</span><span class="c">brama</span></button>`;
      if (!akcje.length && !/^(blok|m_|z_brama|z_stanowisko)/.test(p.id)) h += '<p><i>Zamknięte na cztery spusty. „Nieczynne z przyczyn technicznych”.</i></p>';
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
  else if (c === 'wyjdz_zaklad') { zamknijArkusz(); Swiat.teleport('zaklad', true); toast('Portier zagląda do torby: „Nic nie wynosimy?”.', 'info'); }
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
  $('hud').style.display = 'none'; $('sterowanie').style.display = 'none'; $('celownik').style.display = 'none'; $('wejdz').style.display = 'none';
  Swiat.demo = true;
  pokazNowa();
}

/* ------------------------------------------------------------------ panele HUD */
function sprawy() {
  let zak = 'Zakupy';
  otworzArkusz({
    typ: 'sprawy', tytul: 'Sprawy do załatwienia', pod: () => `${ST.godz} • dotknij sprawy, a pojedziesz na miejsce`,
    render: () => {
      let h = `<div class="rzad-btn" style="margin:0 0 10px"><button class="btn czer" data-cmd="spij">Następny dzień</button><button class="btn" data-cmd="spij7">Przewiń 7 dni</button></div>`;
      h += '<div class="zakl">' + ZAKLADKI.map(z => `<button data-cmd="zak" data-z="${esc(z)}" class="${z === zak ? 'on' : ''}">${esc(z)}</button>`).join('') + '</div>';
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
        h += pasek('Zdrowie', P.zdrowie) + pasek('Nastrój', P.nastroj) + pasek('Opinia w zakładzie', P.reputacja) + pasek('Znajomości („układy”)', P.znajomosci) + pasek('Zaangażowanie w opozycję', P.opozycja, true) + pasek('Zainteresowanie SB', P.sb, true);
        h += `<table class="tab"><tr><td>Zapasy jedzenia</td><td>~${Math.round(liczba(ST.jedzenie_dni))} dni${ST.jedzenie_dni < 2 ? ' ⚠' : ''}</td></tr><tr><td>Urlop</td><td>${esc(ST.urlop)} dni</td></tr>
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
      <div class="sekcja">Multiplayer</div><div class="rzad-btn"><button class="btn czer" data-cmd="mp">Gra z kolegami – hostuj / dołącz${MP.tryb ? ' (pokój ' + esc(MP.kod) + ')' : ''}</button></div>
      <div class="sekcja">Wklej zapis (tekst)</div><textarea class="zapis" id="t-zapis" placeholder="wklej tu skopiowany zapis…"></textarea>
      <div class="rzad-btn"><button class="btn" data-cmd="wklej">Wczytaj z tekstu</button></div>
      <div class="sekcja">Czułość rozglądania</div><input type="range" id="r-czul" min="15" max="120" value="${Math.round(czulosc * 10000)}" style="width:100%">
      <div class="sekcja">Jak grać</div><pre class="maj">${esc(F.pomoc())}

STEROWANIE 3D
• Telefon: przeciągnij palcem po lewej części ekranu, żeby chodzić (do końca – biegniesz); po prawej – żeby się rozglądać.
• Komputer: W A S D lub strzałki, Shift – bieg, przeciąganie myszą – rozglądanie, E – wejdź, M – mapa, Esc – zamknij.
• Podejdź do drzwi i naciśnij „WEJDŹ”. Śpisz w swoim bloku (klatka B).
• Kolejki przed sklepami są prawdziwe – im dłuższa, tym dłużej postoisz.

MILICJA
• Patrol MO (dwóch milicjantów) chodzi po głównych ulicach, Nysa MO jeździ po mieście. Kto ma przy sobie bibułę, bimber, dolary albo towar „na handel”, kto jest po flaszce albo łazi w godzinie milicyjnej (13.12.1981 – 30.04.1982, 22:00–6:00), ten ryzykuje legitymowanie i rewizję.
• Do patrolu można też podejść i zagadać (WEJDŹ: Patrol MO).

MULTIPLAYER
• Menu → „Gra z kolegami”: załóż pokój i podaj kolegom 5-znakowy kod. Widzicie się w tym samym mieście, czat pojawia się w dymkach nad głową, można pożyczać sobie pieniądze.

Tekstury fotograficzne: ambientCG.com (licencja CC0).</pre>`,
    po: (t) => { t.querySelector('#r-czul').oninput = (e) => { czulosc = e.target.value / 10000; }; },
    cmd: async (c) => {
      if (c === 'mp') { zamknijArkusz(); multiplayer(); return; }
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
$('b-dziennik').onclick = () => { if (!zajety) dziennik(); };
$('b-mapa').onclick = () => { if (!zajety) mapa(); };
$('b-menu').onclick = () => { if (!zajety) menu(); };

/* ------------------------------------------------------------------ multiplayer: „Gra z kolegami” */
// Dwa sposoby łączenia: (1) w Claude – wspólny pokój artefaktu (room); (2) poza Claude, np. na GitHub Pages –
// WebRTC przez PeerJS (gospodarz jest węzłem, reszta łączy się do niego). Każdy gracz publikuje swój stan,
// a czat i pożyczki są numerowanymi polami tego stanu – nic nie wymaga własnego serwera.
const MP = { tryb: null, kod: '', host: false, mojeId: '', gracze: new Map(), znane: new Map(), czat: [], n: 0, dajN: 0,
  msg: null, daj: null, room: null, pokoj: null, peer: null, conns: new Map(), hostConn: null, timer: null, kolejka: [],
  imie: '', kolor: ['#7a3b2e', '#35546e', '#4f6b3a', '#6b4f7a', '#8a6a2a', '#2f6b66'][Math.floor(Math.random() * 6)], stanowisko: '' };
let roomApi;            // undefined – jeszcze nie wiadomo, null – brak
(async () => { try { roomApi = (window.claude && claude.use) ? await claude.use('room') : null; } catch (e) { roomApi = null; } })();
const KOD_ZN = 'ABCDEFGHJKLMNPRSTUWXYZ23456789';
const nowyKod = () => Array.from({ length: 5 }, () => KOD_ZN[Math.floor(Math.random() * KOD_ZN.length)]).join('');
const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, '').slice(0, n);
const num = (v, lo, hi) => { v = +v; return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : 0; };

function mpMojStan() {
  const g = Swiat.gracz;
  return { v: 1, imie: MP.imie || (ST && ST.imie) || 'Gracz', plec: ST ? ST.plec : 'M', kolor: MP.kolor,
    miasto: ST ? (ST.w_podrozy || ST.miasto) : '', data: ST ? ST.data : '',
    x: Math.round(g.x * 100) / 100, z: Math.round(g.z * 100) / 100, yaw: Math.round(Swiat.mpYaw() * 100) / 100,
    msg: MP.msg, daj: MP.daj };
}
function mpCzysc(s) {
  if (!s || typeof s !== 'object') return null;
  const o = { imie: str(s.imie, 24) || 'Gracz', plec: s.plec === 'K' ? 'K' : 'M', kolor: /^#[0-9a-f]{6}$/i.test(s.kolor || '') ? s.kolor : '#6a4a3a',
    miasto: str(s.miasto, 30), data: str(s.data, 40), x: num(s.x, -400, 400), z: num(s.z, -400, 400), yaw: num(s.yaw, -50, 50), msg: null, daj: null };
  if (s.msg && typeof s.msg === 'object') o.msg = { n: num(s.msg.n, 0, 1e9), t: str(s.msg.t, 140), c: num(s.msg.c, 0, 1e15) };
  if (s.daj && typeof s.daj === 'object') o.daj = { n: num(s.daj.n, 0, 1e9), do: str(s.daj.do, 80), kw: num(s.daj.kw, 0, 50000), c: num(s.daj.c, 0, 1e15) };
  return o;
}
const MAX_GRACZY = 15;            // poza Tobą
function mpPrzetworz(id, s) {
  if (typeof id !== 'string' || !id || id.length > 80 || id === MP.mojeId) return;
  s = mpCzysc(s); if (!s) return;
  const pierwszy = !MP.gracze.has(id);
  if (pierwszy && MP.gracze.size >= MAX_GRACZY) return;
  MP.gracze.set(id, s);
  let zn = MP.znane.get(id);
  if (!zn) MP.znane.set(id, zn = { msg: -1, daj: -1, tMsg: 0, tDaj: 0 });
  const teraz = performance.now();
  const mojeMiasto = ST ? (ST.w_podrozy || ST.miasto) : '';
  if (s.miasto === mojeMiasto || Swiat.INNI.has(id)) Swiat.mpGracz(id, Object.assign({}, s, { widoczny: s.miasto === mojeMiasto }));
  if (pierwszy) { toast(`${s.imie} dołącza do gry (${s.miasto || '?'}).`, 'info'); mpOdswiezArk(); }
  const swieze = (c) => !pierwszy || Math.abs(Date.now() - c) < 60000;
  if (s.msg && s.msg.n !== zn.msg) {
    zn.msg = s.msg.n;
    if (s.msg.t && swieze(s.msg.c) && teraz - zn.tMsg > 800) {      // najwyżej ~1 wiadomość na sekundę od gracza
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
    if (s.daj.do === MP.mojeId && s.daj.kw > 0 && swieze(s.daj.c) && teraz - zn.tDaj > 10000 && MP.kolejka.length < 3) {
      zn.tDaj = teraz;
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
  MP.tryb = null; MP.kod = ''; MP.host = false; MP.gracze.clear(); MP.znane.clear(); MP.msg = null; MP.daj = null; MP.kolejka.length = 0;
  Swiat.mpWyczysc();
  $('b-czat').style.display = 'none';
  if (!cicho) toast('Wychodzisz z pokoju.', 'info');
  mpOdswiezArk(true);
}
function mpPisz(t) {
  t = str(t, 140).trim(); if (!t || !MP.tryb) return;
  MP.msg = { n: ++MP.n, t, c: Date.now() };
  MP.czat.push([MP.imie || ST.imie, t, true]); if (MP.czat.length > 60) MP.czat.shift();
  mpOdswiezArk();
}
async function mpPozycz(id, kw) {
  const g = MP.gracze.get(id); if (!g || !MP.tryb) return;
  kw = Math.round(num(kw, 0, 50000) * 100) / 100;
  if (!(kw > 0)) { toast('Podaj kwotę.', 'zly'); return; }
  if (kw > (ST.gotowka_n || 0)) { toast('Nie masz tyle w portfelu.', 'zly'); return; }
  const przed = ST.gotowka_n;
  await wykonaj('mp_daj', -1, `${kw}|${g.imie}`);
  if (ST.gotowka_n < przed) MP.daj = { n: ++MP.dajN, do: id, kw, c: Date.now() };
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
  let h = `<div class="mp-g"><b>${esc(MP.imie || (ST && ST.imie))}</b> (Ty) <small>${esc(m)} • ${esc(ST ? ST.data : '')}</small></div>`;
  for (const [id, g] of MP.gracze) {
    h += `<div class="mp-g"><b>${esc(g.imie)}</b> <small>${esc(g.miasto)} • ${esc(g.data)}${g.miasto === m ? ' • w Twoim mieście' : ''}</small>
      <button class="btn" data-cmd="daj" data-id="${esc(id)}">Pożycz pieniądze</button></div>`;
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
        <div class="sekcja">Twoje imię w grze</div><input class="mp-in" id="mp-imie" maxlength="24" value="${esc(MP.imie)}">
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
    },
  });
}
$('b-czat').onclick = () => { if (!zajety) multiplayer(); };
addEventListener('pagehide', () => { if (MP.peer) try { MP.peer.destroy(); } catch (e) { /* nic */ } });

/* ------------------------------------------------------------------ wejście do budynku */
let blisko = null;
function wejdz() {
  if (!blisko || zajety || ark || $('dialog').style.display === 'flex') return;
  wynikiOstatnie = [];
  const p = blisko;
  if (p.id === 'patrol') { milicja('rozmowa'); return; }
  if (p.wejscie === 'mieszkanie' && !ST.w_podrozy) {
    Swiat.teleport('m_drzwi', true);
    toast(ST.mieszkanie === 'wlasne' ? 'Przekręcasz klucz w drzwiach własnego M-3.' : 'Wchodzisz do mieszkania rodziców. Z kuchni pachnie kapustą.', 'info');
    return;
  }
  if (p.wejscie === 'zaklad') {
    if (ST.w_podrozy) { okno('Portiernia', `Portier: „A pan(i) do kogo? Obcym wstęp wzbroniony – to zakład ${MIASTA_INFO && MIASTA_INFO[ST.w_podrozy] ? MIASTA_INFO[ST.w_podrozy].zaklad : ''}”.`, ['OK']); return; }
    if (!ST.zatrudniony) { okno('Portiernia', 'Portier zagradza drogę: „Pan(i) już tu nie pracuje. Przepustki nie ma – proszę do biura pośrednictwa pracy”.', ['OK']); return; }
    Swiat.teleport('z_brama', true);
    toast(ST.stan_wojenny ? 'Żołnierz przy bramie sprawdza przepustkę. Wchodzisz na halę.' : 'Odbijasz kartę zegarową i wchodzisz na halę. Huk maszyn.', 'info');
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
  z_kadry: () => 'Kadrowa poprawia okulary: „Urlop? Wniosek na piśmie, w trzech egzemplarzach”.',
  z_kierownik: () => 'Kierownik pali „Carmeny” nad stertą papierów. Na ścianie proporczyk „Przodujący Wydział”.',
  z_rada: () => 'Rada Zakładowa rozdziela wczasy FWP, talony i zapomogi. Na stole zielone sukno.',
  z_pop: () => ST.partia ? 'Sekretarz POP: „Towarzyszu, składki za ten miesiąc!”.' : 'Czerwone sukno, flaga i stos „Trybuny Ludu”. Sekretarz POP patrzy na Ciebie badawczo.',
  z_swietlica: () => ST.solidarnosc_legalna ? 'W świetlicy siedziba Komisji Zakładowej „Solidarności”. Na tablicy 21 postulatów.' : ST.stan_wojenny ? 'Na tablicy obwieszczenie komisarza wojskowego. Ludzie rozmawiają szeptem.' : 'Herbata z termosu, szachy, na tablicy ogłoszenia o czynie społecznym.',
  z_magazyn: () => 'Magazynier przez okienko: „Czego?”. Na regałach śruby, pilniki, farba – wszystko „na stanie”.',
  z_brama: () => 'Portiernia, zegar i karty zegarowe. Portier przegląda torby wychodzących.',
  z_stanowisko: () => ST.gornik ? 'Szola zjeżdża na dół. Lampa na kasku, „Szczęść Boże” i do przodka.' : 'Twoje stanowisko pracy. Norma wisi na tablicy, majster patrzy na zegarek.',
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
window.PRL = { milicja, multiplayer, MP, mpPrzetworz, mpUsunGracza, odswiez, wykonaj, nastepny, ST: () => ST, budynekAkcji, otworzBudynek, sprawy, rzeczy, dziennik, mapa, menu, zamknijArkusz, F };

uruchom();
})();
