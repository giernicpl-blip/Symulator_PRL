/* Bijatyka z MO – minigra 2D na canvasie, w stylu klasycznych bijatyk.
   Walka.start(opcje) → Promise<wynik>: 0 – przegrana, 1..100 – wygrana (ile procent życia zostało graczowi).
   opcje (z silnika): { tekst, gracz: { imie, plec, zycie, pijany }, wrog: { imie, typ: 'mo'|'zomo', sila }, godzina, mies } */
(function () {
'use strict';
const W = 960, H = 540, ZIEMIA = 468, LEWA = 60, PRAWA = 900;
const GRAW = 2100, SKOK = 780, CZAS_RUNDY = 45, WYGRANE_DO = 2;
const L = (a, b, t) => a + (b - a) * t;
const kl = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const wybierz = (t) => t[Math.floor(Math.random() * t.length)];

/* ruchy: start – do pierwszej klatki trafienia, akt – jak długo trafia, koniec – cały ruch;
   wys: g – górny (unik kucnięciem), d – środkowy, n – niski (blok tylko w kucki), p – z góry (blok tylko na stojąco), r – rzut (bez bloku) */
const RUCHY = {
  cios:      { start: .07, akt: .08, koniec: .27, zas: 74, dmg: 6, wys: 'g', odrzut: 170, osz: .3, slowa: ['PAC!', 'ŁUP!', 'BUCH!'] },
  ciosNisko: { start: .06, akt: .07, koniec: .25, zas: 70, dmg: 4, wys: 'n', odrzut: 120, osz: .25, slowa: ['PAC!', 'TUK!'] },
  kop:       { start: .13, akt: .1, koniec: .45, zas: 100, dmg: 10, wys: 'd', odrzut: 270, osz: .36, slowa: ['BACH!', 'ŁUBU-DU!', 'BĘC!'] },
  podciecie: { start: .12, akt: .1, koniec: .5, zas: 104, dmg: 7, wys: 'n', odrzut: 140, osz: .3, przewrot: true, slowa: ['CHLAST!', 'ŁUP!'] },
  kopSkok:   { start: .06, akt: .3, koniec: .55, zas: 96, dmg: 9, wys: 'p', odrzut: 250, osz: .34, slowa: ['TRACH!', 'BUM!'] },
  rzut:      { start: .06, akt: .06, koniec: .7, zas: 66, dmg: 12, wys: 'r', odrzut: 430, osz: .7, przewrot: true, slowa: ['ŁUBUDU!', 'GRZMOT!'] },
  palka:     { start: .15, akt: .1, koniec: .46, zas: 108, dmg: 8, wys: 'g', odrzut: 200, osz: .33, slowa: ['ŁUP!', 'TRZASK!', 'BACH!'] },
  siatka:    { start: .26, akt: 0, koniec: .55, dmg: 12, wys: 'd', odrzut: 260, osz: .4, slowa: ['CHLUP!', 'PLASK!'], pocisk: true },
  szarza:    { start: .12, akt: .36, koniec: .7, zas: 80, dmg: 13, wys: 'd', odrzut: 360, osz: .5, przewrot: true, slowa: ['ŁUBUDU!', 'TRACH!'] },
};
const NAZWY_SPEC = { gracz: 'SIATKA Z KARTOFLAMI', mo: 'SZARŻA Z PAŁĄ', zomo: 'SZARŻA Z TARCZĄ' };

let el = null, cv, cx, tlo = null, S = null, audio = null, rozdz = 1, rysujAkt = false;
const klaw = {}, nowe = {}, dotyk = {};

/* ------------------------------------------------------------------ dźwięki (WebAudio, bez plików) */
function au() {
  if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audio = null; } }
  if (audio && audio.state === 'suspended') audio.resume().catch(() => {});
  return audio && audio.state === 'running' ? audio : null;
}
let szumBuf = null;
function szum(a) {
  if (szumBuf) return szumBuf;
  szumBuf = a.createBuffer(1, a.sampleRate * 0.6, a.sampleRate);
  const d = szumBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return szumBuf;
}
function dzwiek(typ, sila) {
  const a = au(); if (!a) return;
  const t = a.currentTime, g = a.createGain(); g.connect(a.destination);
  if (typ === 'cios' || typ === 'blok' || typ === 'ko') {
    const s = a.createBufferSource(); s.buffer = szum(a);
    const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = typ === 'blok' ? 2400 : 700 + 500 * (sila || 1);
    s.connect(f); f.connect(g);
    const glos = typ === 'ko' ? 0.5 : typ === 'blok' ? 0.12 : 0.28 * (sila || 1);
    g.gain.setValueAtTime(glos, t); g.gain.exponentialRampToValueAtTime(0.001, t + (typ === 'ko' ? 0.6 : 0.16));
    s.start(t); s.stop(t + 0.7);
    if (typ !== 'blok') {
      const o = a.createOscillator(), g2 = a.createGain(); o.frequency.setValueAtTime(typ === 'ko' ? 120 : 150, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
      g2.gain.setValueAtTime(typ === 'ko' ? 0.6 : 0.35, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.connect(g2); g2.connect(a.destination); o.start(t); o.stop(t + 0.32);
    }
  } else if (typ === 'swist') {
    const s = a.createBufferSource(); s.buffer = szum(a);
    const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.14);
    s.connect(f); f.connect(g); g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    s.start(t); s.stop(t + 0.2);
  } else if (typ === 'gwizdek') {
    for (const [od, dl] of [[0, 0.22], [0.3, 0.55]]) {
      const o = a.createOscillator(), lfo = a.createOscillator(), lg = a.createGain(), gg = a.createGain();
      o.type = 'triangle'; o.frequency.value = 2900; lfo.frequency.value = 28; lg.gain.value = 140;
      lfo.connect(lg); lg.connect(o.frequency); o.connect(gg); gg.connect(a.destination);
      gg.gain.setValueAtTime(0, t + od); gg.gain.linearRampToValueAtTime(0.09, t + od + 0.02); gg.gain.setValueAtTime(0.09, t + od + dl); gg.gain.linearRampToValueAtTime(0, t + od + dl + 0.03);
      o.start(t + od); lfo.start(t + od); o.stop(t + od + dl + 0.05); lfo.stop(t + od + dl + 0.05);
    }
  } else if (typ === 'tlum') {
    const s = a.createBufferSource(); s.buffer = szum(a); s.loop = true;
    const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.6;
    s.connect(f); f.connect(g); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.4); g.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
    s.start(t); s.stop(t + 2.3);
  }
}
function wibracja(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* trudno */ } }

/* ------------------------------------------------------------------ interfejs (HTML + CSS) */
const CSS = `
#walka{position:fixed;inset:0;z-index:80;background:#120f0d;display:none;touch-action:none;user-select:none;-webkit-user-select:none;font-family:var(--sans,Arial)}
#walka canvas{position:absolute;left:0;top:0;image-rendering:auto}
#w-poddaj{position:absolute;right:8px;top:8px;z-index:3;background:rgba(246,239,220,.85);border:2px solid #3b2f2a;color:#3b2f2a;font:600 12px var(--sans,Arial);padding:5px 9px}
#w-ster{position:absolute;left:0;right:0;bottom:0;z-index:2;display:none;pointer-events:none}
#w-ster .w-pad,#w-ster .w-akc{position:absolute;bottom:calc(14px + env(safe-area-inset-bottom,0px));pointer-events:auto;display:grid;gap:8px}
#w-ster .w-pad{left:12px;grid-template-columns:repeat(3,58px);grid-template-rows:repeat(2,58px)}
#w-ster .w-akc{right:12px;grid-template-columns:repeat(2,74px);grid-template-rows:repeat(2,58px)}
#w-ster button{border:3px solid #3b2f2a;background:rgba(246,239,220,.82);color:#3b2f2a;font:700 15px var(--sans,Arial);border-radius:12px;touch-action:none;box-shadow:2px 2px 0 rgba(0,0,0,.4);padding:0}
#w-ster button.on{background:#a31f1f;color:#fff}
#w-ster button[data-k=spec]{background:rgba(233,196,106,.9)}
#w-ster button[data-k=spec].pusty{opacity:.45}
#w-info{position:absolute;left:0;right:0;bottom:6px;text-align:center;color:rgba(255,255,255,.75);font:13px var(--sans,Arial);z-index:2;pointer-events:none}
#w-panel{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:4;width:min(92vw,560px);max-height:90vh;overflow:auto;background:#f6efdc;border:4px solid #3b2f2a;box-shadow:6px 6px 0 rgba(0,0,0,.5);padding:16px 18px;color:#3b2f2a;font-family:var(--serif,Georgia)}
#w-panel h2{margin:0 0 8px;font:700 26px var(--sans,Arial);color:#a31f1f;letter-spacing:1px;text-transform:uppercase}
#w-panel p{margin:6px 0;font-size:16px;line-height:1.4}
#w-panel ul{margin:6px 0 10px 18px;padding:0;font-size:14px;line-height:1.45}
#w-panel .w-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
#w-panel button{flex:1 1 40%;font:700 17px var(--sans,Arial);padding:10px;border:3px solid #3b2f2a;background:#a31f1f;color:#fff;box-shadow:3px 3px 0 rgba(0,0,0,.35)}
#w-panel button.drugi{background:#f6efdc;color:#3b2f2a}
`;
function zbuduj() {
  if (el) return;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  el = document.createElement('div'); el.id = 'walka';
  el.innerHTML = `<canvas id="w-cv"></canvas><button id="w-poddaj">Poddaję się</button>
<div id="w-ster"><div class="w-pad"><span></span><button data-k="gora" aria-label="Skok">▲</button><span></span><button data-k="lewo" aria-label="W lewo">◀</button><button data-k="dol" aria-label="Kucnij">▼</button><button data-k="prawo" aria-label="W prawo">▶</button></div>
<div class="w-akc"><button data-k="cios">Cios</button><button data-k="kop">Kop</button><button data-k="blok">Blok</button><button data-k="spec">Specjał</button></div></div>
<div id="w-info"></div><div id="w-panel"></div>`;
  document.body.appendChild(el);
  cv = el.querySelector('canvas'); cx = cv.getContext('2d'); btnSpec = el.querySelector('#w-ster button[data-k=spec]');
  for (const b of el.querySelectorAll('#w-ster button')) {
    const k = b.dataset.k;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch (x) { /* nic */ } dotyk[k] = true; nowe[k] = true; b.classList.add('on'); au(); });
    const pusc = (e) => { e.stopPropagation(); dotyk[k] = false; b.classList.remove('on'); };
    b.addEventListener('pointerup', pusc); b.addEventListener('pointercancel', pusc); b.addEventListener('lostpointercapture', pusc);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  el.querySelector('#w-poddaj').onclick = () => { if (S && S.faza !== 'koniec') koniec(false, true); };
  addEventListener('keydown', (e) => {
    if (!S) return;
    e.stopImmediatePropagation();
    if (/^(Space|Arrow|Key[WASDJKLUZXCIEV]|Shift)/.test(e.code)) e.preventDefault();
    if (!e.repeat) { const k = MAPA[e.code]; if (k) nowe[k] = true; }
    klaw[e.code] = true;
    if (S.faza === 'panel' && (e.code === 'Enter' || e.code === 'Space')) { const b = el.querySelector('#w-panel button'); if (b) b.click(); }
  }, { capture: true });
  addEventListener('keyup', (e) => { klaw[e.code] = false; });
  addEventListener('blur', () => { for (const k in klaw) klaw[k] = false; });
  addEventListener('resize', () => { if (S) uklad(); });
}
const MAPA = { KeyA: 'lewo', ArrowLeft: 'lewo', KeyD: 'prawo', ArrowRight: 'prawo', KeyW: 'gora', ArrowUp: 'gora', Space: 'gora', KeyS: 'dol', ArrowDown: 'dol',
  KeyJ: 'cios', KeyZ: 'cios', KeyK: 'kop', KeyX: 'kop', KeyL: 'blok', KeyC: 'blok', ShiftLeft: 'blok', ShiftRight: 'blok', KeyU: 'spec', KeyI: 'spec', KeyV: 'spec' };
const wcisniety = (k) => { if (dotyk[k]) return true; for (const c in MAPA) if (MAPA[c] === k && klaw[c]) return true; return false; };
const dotykowy = () => matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;

let cw = W, ch = H, sk = 1, pion = false, btnSpec = null;
function uklad() {
  const sw = innerWidth, sh = innerHeight, mob = dotykowy();
  el.querySelector('#w-ster').style.display = mob ? 'block' : 'none';
  el.querySelector('#w-info').style.display = mob ? 'none' : 'block';
  el.querySelector('#w-info').textContent = 'A/D – ruch • W/spacja – skok • S – kucnij • J – cios • K – kopniak • L lub Shift – blok • U – specjał (gdy pasek pełny) • do przodu + J z bliska – rzut';
  pion = sh > sw * 1.1;
  let ox, oy;
  if (pion) {                                   // telefon w pionie: arena u góry (kamera śledzi walczących), przyciski pod spodem
    cw = sw; ch = Math.max(240, Math.min(sh - (mob ? 190 : 40), sw * 1.35));
    ox = 0; oy = Math.max(0, (sh - (mob ? 190 : 40) - ch) / 2);
  } else {
    sk = Math.min(sw / W, (sh - (mob ? 0 : 24)) / H);
    cw = W * sk; ch = H * sk; ox = (sw - cw) / 2; oy = Math.max(0, (sh - (mob ? 0 : 24) - ch) / 2);
  }
  rozdz = Math.min(2, window.devicePixelRatio || 1);
  cv.style.left = ox + 'px'; cv.style.top = oy + 'px'; cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
  cv.width = Math.round(cw * rozdz); cv.height = Math.round(ch * rozdz);
}

/* ------------------------------------------------------------------ tło: podwórko z wielkiej płyty */
function rysujTlo(o) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const godz = o.godzina == null ? 15 : o.godzina, noc = godz >= 20 || godz < 6, wieczor = !noc && (godz >= 17.5 || godz < 7.5);
  const zima = o.mies === 12 || o.mies <= 2;
  let gr = g.createLinearGradient(0, 0, 0, ZIEMIA);
  if (noc) { gr.addColorStop(0, '#0b1230'); gr.addColorStop(1, '#2c3150'); }
  else if (wieczor) { gr.addColorStop(0, '#2d3f6c'); gr.addColorStop(0.7, '#c9825a'); gr.addColorStop(1, '#e7a96f'); }
  else if (zima) { gr.addColorStop(0, '#9fb0c0'); gr.addColorStop(1, '#dfe4e8'); }
  else { gr.addColorStop(0, '#7fb2e0'); gr.addColorStop(1, '#e4eef4'); }
  g.fillStyle = gr; g.fillRect(0, 0, W, ZIEMIA);
  if (noc) { g.fillStyle = '#fff'; for (let i = 0; i < 70; i++) { g.globalAlpha = rnd(0.3, 0.9); g.fillRect(rnd(0, W), rnd(0, 200), 1.6, 1.6); } g.globalAlpha = 1; g.fillStyle = '#f2ecd0'; g.beginPath(); g.arc(840, 70, 22, 0, 7); g.fill(); }
  else if (!zima) { g.fillStyle = 'rgba(255,255,255,.85)'; for (const [x, y, s] of [[160, 70, 1], [600, 50, 1.3], [820, 110, .8]]) { for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(x + k * 26 * s, y + (k % 2) * -8, 30 * s, 16 * s, 0, 0, 7); g.fill(); } } }
  // dalszy blok
  g.fillStyle = noc ? '#3a3d4a' : '#b9b6ad'; g.fillRect(560, 120, 420, ZIEMIA - 120);
  okna(g, 560, 120, 420, ZIEMIA - 160, 9, 8, noc, 0.75);
  // główny blok z wielkiej płyty
  const bx = 20, by = 40, bw = 600, bh = ZIEMIA - 60;
  g.fillStyle = noc ? '#4b4c55' : '#cdc8bc'; g.fillRect(bx, by, bw, bh);
  g.strokeStyle = noc ? 'rgba(0,0,0,.35)' : 'rgba(80,70,60,.35)'; g.lineWidth = 2;
  for (let x = bx; x <= bx + bw; x += 60) { g.beginPath(); g.moveTo(x, by); g.lineTo(x, by + bh); g.stroke(); }
  for (let y = by; y <= by + bh; y += 48) { g.beginPath(); g.moveTo(bx, y); g.lineTo(bx + bw, y); g.stroke(); }
  okna(g, bx, by, bw, bh - 60, 10, 8, noc, 1);
  // klatka schodowa z daszkiem
  g.fillStyle = noc ? '#2a2a30' : '#5b5048'; g.fillRect(300, ZIEMIA - 92, 70, 92);
  g.fillStyle = noc ? '#e8c46a' : '#7a6a5a'; g.fillRect(308, ZIEMIA - 84, 54, 30);
  g.fillStyle = '#6f6a62'; g.fillRect(286, ZIEMIA - 100, 98, 10);
  g.fillStyle = '#fff'; g.font = 'bold 13px Arial'; g.textAlign = 'center'; g.fillText('KLATKA B', 335, ZIEMIA - 104);
  // sąsiadka w oknie
  g.fillStyle = noc ? '#e8c46a' : '#8fa6b8'; g.fillRect(452, 88 + 48 * 3, 36, 30);
  g.fillStyle = '#d9ad88'; g.beginPath(); g.arc(470, 88 + 48 * 3 + 16, 8, 0, 7); g.fill();
  g.fillStyle = '#7b2d4a'; g.beginPath(); g.arc(470, 88 + 48 * 3 + 12, 9, Math.PI, 0); g.fill();
  g.fillStyle = '#c95b5b'; g.fillRect(450, 88 + 48 * 3 + 26, 40, 6);
  // trzepak
  g.strokeStyle = noc ? '#5b6270' : '#3f5c46'; g.lineWidth = 6; g.lineCap = 'round';
  g.beginPath(); g.moveTo(120, ZIEMIA); g.lineTo(120, ZIEMIA - 120); g.moveTo(250, ZIEMIA); g.lineTo(250, ZIEMIA - 120); g.moveTo(112, ZIEMIA - 120); g.lineTo(258, ZIEMIA - 120); g.stroke();
  g.lineWidth = 4; g.beginPath(); g.moveTo(120, ZIEMIA - 70); g.lineTo(250, ZIEMIA - 70); g.stroke();
  g.fillStyle = '#8c2f2f'; g.fillRect(140, ZIEMIA - 118, 86, 44);
  g.strokeStyle = '#d9b26a'; g.lineWidth = 2; for (let k = 0; k < 4; k++) g.strokeRect(146 + k * 2, ZIEMIA - 112 + k * 2, 74 - k * 4, 32 - k * 4);
  // latarnia
  g.strokeStyle = '#3c3c42'; g.lineWidth = 7; g.beginPath(); g.moveTo(660, ZIEMIA); g.lineTo(660, ZIEMIA - 250); g.lineTo(690, ZIEMIA - 262); g.stroke();
  g.fillStyle = noc ? '#fff0c4' : '#9a9682'; g.beginPath(); g.ellipse(698, ZIEMIA - 258, 16, 7, 0, 0, 7); g.fill();
  if (noc || wieczor) { const r = g.createRadialGradient(698, ZIEMIA - 250, 4, 698, ZIEMIA - 150, 210); r.addColorStop(0, 'rgba(255,220,150,.35)'); r.addColorStop(1, 'rgba(255,220,150,0)'); g.fillStyle = r; g.fillRect(480, ZIEMIA - 270, 440, 300); }
  // Nysa MO
  nysa(g, 720, ZIEMIA - 6);
  // chodnik z płyt i krawężnik
  g.fillStyle = zima ? '#e6e9ee' : (noc ? '#55545a' : '#a8a49b'); g.fillRect(0, ZIEMIA - 8, W, H - ZIEMIA + 8);
  g.strokeStyle = zima ? 'rgba(120,130,140,.35)' : 'rgba(40,36,32,.35)'; g.lineWidth = 2;
  for (let y = ZIEMIA + 6; y < H; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  for (let x = -40; x < W + 40; x += 64) { g.beginPath(); g.moveTo(x, ZIEMIA - 8); g.lineTo(x + (x - W / 2) * 0.25, H); g.stroke(); }
  g.fillStyle = 'rgba(70,80,100,.4)'; g.beginPath(); g.ellipse(560, ZIEMIA + 38, 70, 12, 0, 0, 7); g.fill();   // kałuża
  if (zima) { g.fillStyle = '#f4f6f8'; g.fillRect(bx, by - 6, bw, 8); g.fillRect(112, ZIEMIA - 124, 146, 5); }
  return { c, noc, zima, niebo: noc ? '#0b1230' : wieczor ? '#2d3f6c' : zima ? '#9fb0c0' : '#7fb2e0' };
}
function okna(g, x0, y0, w, h, kol, rz, noc, sk) {
  const dx = w / kol, dy = h / rz;
  for (let i = 0; i < kol; i++) for (let j = 0; j < rz; j++) {
    const x = x0 + i * dx + dx * 0.22, y = y0 + j * dy + dy * 0.25, ww = dx * 0.56, hh = dy * 0.5;
    const swieci = noc && Math.random() < 0.45;
    g.fillStyle = swieci ? (Math.random() < 0.3 ? '#9fb6e8' : '#f0c870') : (noc ? '#1d2230' : '#6f8796');
    g.fillRect(x, y, ww, hh);
    if (!noc && sk > 0.9) { g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x + 2, y + 2, ww * 0.3, hh - 4); }
    if (sk > 0.9 && Math.random() < 0.12) { g.fillStyle = '#4a7a3a'; g.fillRect(x - 2, y + hh, ww + 4, 5); }
  }
}
function nysa(g, x, y) {
  g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x + 90, y + 4, 105, 9, 0, 0, 7); g.fill();
  g.fillStyle = '#2d5aa0'; g.beginPath(); g.moveTo(x, y - 22); g.lineTo(x, y - 92); g.quadraticCurveTo(x + 4, y - 104, x + 30, y - 106); g.lineTo(x + 170, y - 106); g.quadraticCurveTo(x + 186, y - 104, x + 188, y - 88); g.lineTo(x + 190, y - 22); g.closePath(); g.fill();
  g.fillStyle = '#f2f2ee'; g.fillRect(x, y - 62, 190, 20);
  g.fillStyle = '#2d5aa0'; g.font = 'bold 15px Arial'; g.textAlign = 'center'; g.fillText('MILICJA', x + 110, y - 47);
  g.fillStyle = '#9fc2d8'; g.fillRect(x + 8, y - 98, 34, 30); g.fillRect(x + 50, y - 98, 52, 30); g.fillRect(x + 110, y - 98, 52, 30);
  g.fillStyle = '#1f2230'; for (const kx of [x + 38, x + 152]) { g.beginPath(); g.arc(kx, y - 14, 17, 0, 7); g.fill(); g.fillStyle = '#9a9a9a'; g.beginPath(); g.arc(kx, y - 14, 7, 0, 7); g.fill(); g.fillStyle = '#1f2230'; }
  g.fillStyle = '#e8e2c0'; g.fillRect(x - 3, y - 36, 8, 10);
}

/* ------------------------------------------------------------------ zawodnicy */
function zawodnik(o) {
  return Object.assign({ x: 300, y: 0, vx: 0, vy: 0, dir: 1, zycie: 100, max: 100, duch: 100, stan: 'stoi', t: 0, ruch: null, rt: 0, trafil: false,
    energia: 0, kuca: false, blok: false, osz: 0, lezy: 0, wygrane: 0, krok: 0, pocisk: false, ai: { t: 0.6, blok: 0, plan: null, cel: 0 } }, o);
}
function nowaRunda() {
  const g = S.g, w = S.w;
  Object.assign(g, { x: 290, y: 0, vx: 0, vy: 0, dir: 1, zycie: S.zycieGracza, duch: S.zycieGracza, stan: 'stoi', ruch: null, osz: 0, lezy: 0, kuca: false, blok: false, t: 0 });
  Object.assign(w, { x: 670, y: 0, vx: 0, vy: 0, dir: -1, zycie: 100, duch: 100, stan: 'stoi', ruch: null, osz: 0, lezy: 0, kuca: false, blok: false, t: 0 });
  w.ai = { t: 0.8, blok: 0, plan: null, cel: 0 };
  S.pociski = []; S.slowa = []; S.pyl = [];
  S.czas = CZAS_RUNDY; S.faza = 'intro'; S.ft = 0; S.remis = false;
  S.napis = S.runda === 3 ? 'RUNDA DECYDUJĄCA' : 'RUNDA ' + S.runda;
  dzwiek('gwizdek');
}
function zacznijRuch(z, nazwa) {
  if (S) { const st = S.stat || (S.stat = {}); const k = (z.typ === 'gracz' ? 'g_' : 'w_') + nazwa; st[k] = (st[k] || 0) + 1; }
  z.ruch = nazwa; z.rt = 0; z.trafil = false; z.pocisk = false; z.stan = nazwa;
  if (nazwa === 'szarza') { z.energia -= 50; z.vx = 0; }
  if (nazwa === 'siatka') z.energia -= 50;
  if (nazwa !== 'rzut') dzwiek('swist');
}
function wPowietrzu(z) { return z.y > 0 || z.vy > 0; }

function sterujZawodnikiem(z, we, wr, dt) {
  const naZiemi = !wPowietrzu(z);
  if (z.lezy > 0) {
    z.lezy -= dt; z.stan = 'lezy'; z.blok = false; z.kuca = false;
    if (z.lezy <= 0 && z.zycie > 0) { z.stan = 'stoi'; z.lezy = 0; }
    return;
  }
  if (z.osz > 0) { z.osz -= dt; z.stan = 'trafiony'; z.blok = false; if (z.osz <= 0) z.stan = 'stoi'; return; }
  if (z.ruch) {
    const r = RUCHY[z.ruch]; z.rt += dt;
    if (z.ruch === 'szarza') { if (z.rt > r.start && z.rt < r.start + r.akt) z.vx = 640 * z.dir; else z.vx *= 0.85; }
    if (r.pocisk && !z.pocisk && z.rt >= r.start) {
      z.pocisk = true;
      S.pociski.push({ x: z.x + z.dir * 40, y: 110, vx: 540 * z.dir, wl: z, r: 0 });
    }
    if (!r.pocisk && !z.trafil && z.rt >= r.start && z.rt <= r.start + r.akt) trafienie(z, wr, r);
    if (z.ruch === 'kopSkok' && naZiemi && z.rt > 0.1) z.rt = Math.max(z.rt, r.koniec - 0.12);   // lądowanie kończy kopniak
    if (z.rt >= r.koniec) { z.ruch = null; z.stan = naZiemi ? 'stoi' : 'skok'; }
    if (naZiemi && z.ruch !== 'szarza') z.vx *= Math.pow(0.0005, dt);
    return;
  }
  if (naZiemi) z.dir = wr.x > z.x ? 1 : -1;
  z.blok = !!we.blok && naZiemi;
  z.kuca = !!we.dol && naZiemi;
  const doPrzodu = (we.prawo && z.dir > 0) || (we.lewo && z.dir < 0);
  const dx = Math.abs(wr.x - z.x);
  if (we.cios) {
    if (!naZiemi) zacznijRuch(z, 'kopSkok');
    else if (doPrzodu && dx < 80 && !wPowietrzu(wr) && wr.lezy <= 0) zacznijRuch(z, 'rzut');
    else zacznijRuch(z, z.kuca ? 'ciosNisko' : (z.typ === 'gracz' ? 'cios' : 'palka'));
    z.blok = false; return;
  }
  if (we.kop) { zacznijRuch(z, !naZiemi ? 'kopSkok' : (z.kuca ? 'podciecie' : 'kop')); z.blok = false; return; }
  if (we.spec && naZiemi && z.energia >= 50) { zacznijRuch(z, z.typ === 'gracz' ? 'siatka' : 'szarza'); z.blok = false; z.kuca = false; return; }
  if (naZiemi) {
    if (we.gora && !z.blok) { z.vy = SKOK; z.stan = 'skok'; z.kuca = false; z.vx = ((we.prawo ? 1 : 0) - (we.lewo ? 1 : 0)) * 250; return; }
    const kier = (we.prawo ? 1 : 0) - (we.lewo ? 1 : 0);
    const v = (kier === z.dir ? 240 : 190) * (z.pijany ? 0.85 : 1) * (z.typ !== 'gracz' ? (0.9 + (z.sila - 1) * 0.3) : 1);
    z.vx = z.blok || z.kuca ? 0 : kier * v;
    if (z.pijany) z.vx += Math.sin(S.t * 1.7) * 55;
    z.stan = z.blok ? 'blok' : z.kuca ? 'kuca' : kier ? 'idzie' : 'stoi';
    if (kier) z.krok += dt * 11;
  }
}
function fizyka(z, dt) {
  if (wPowietrzu(z)) { z.vy -= GRAW * dt; z.y += z.vy * dt; if (z.y <= 0) { z.y = 0; z.vy = 0; if (!z.ruch && z.lezy <= 0 && z.osz <= 0) z.stan = 'stoi'; pyl(z.x, 6); } }
  z.x += z.vx * dt;
  if (!wPowietrzu(z) && !z.ruch && z.osz <= 0 && z.lezy <= 0 && z.stan !== 'idzie') z.vx *= Math.pow(0.002, dt);
  if (z.osz > 0 || z.lezy > 0) z.vx *= Math.pow(0.04, dt);
  z.x = kl(z.x, LEWA, PRAWA);
}
function rozepchnij(a, b) {
  const d = b.x - a.x, min = 54;
  if (Math.abs(d) < min && Math.abs(a.y - b.y) < 90 && a.lezy <= 0 && b.lezy <= 0) {
    const p = (min - Math.abs(d)) / 2 * (d >= 0 ? 1 : -1);
    a.x = kl(a.x - p, LEWA, PRAWA); b.x = kl(b.x + p, LEWA, PRAWA);
  }
}
function trafienie(a, b, r) {
  const dx = (b.x - a.x) * a.dir;
  if (dx < -10 || dx > r.zas + 26) return;
  if (b.lezy > 0) return;
  const bWys = b.y;
  if (r.wys === 'g' && b.kuca) return;                     // cios górą – unik kucnięciem
  if ((r.wys === 'n' || r.wys === 'r') && bWys > 30) return; // niskie i rzuty nie łapią w powietrzu
  if ((r.wys === 'g' || r.wys === 'd') && bWys > 120) return;
  if (r.wys === 'p' && Math.abs(a.y - b.y) > 150) return;
  a.trafil = true;
  const st = S.stat || (S.stat = {}); st[(a.typ === 'gracz' ? 'g' : 'w') + '_proba'] = (st[(a.typ === 'gracz' ? 'g' : 'w') + '_proba'] || 0) + 1;
  const zablok = b.blok && b.osz <= 0 && r.wys !== 'r' && !(r.wys === 'n' && !b.kuca) && !(r.wys === 'p' && b.kuca);
  zadaj(a, b, r, zablok, b.x - a.dir * 30, ZIEMIA - Math.max(b.y + (b.kuca ? 60 : 110), 50));
}
function zadaj(a, b, r, zablok, hx, hy) {
  const mnoznik = a.typ === 'gracz' ? (a.pijany ? 1.4 : 1.25) : a.sila * 0.9;
  const kier = b.x >= a.x ? 1 : -1;
  const st = S.stat || (S.stat = {}); const kto = a.typ === 'gracz' ? 'g' : 'w';
  st[kto + (zablok ? '_blok' : '_traf')] = (st[kto + (zablok ? '_blok' : '_traf')] || 0) + 1;
  if (zablok) {
    const dmg = Math.max(1, Math.round(r.dmg * 0.15 * mnoznik));
    b.zycie = Math.max(0, b.zycie - dmg); b.vx = kier * r.odrzut * 0.6; b.energia = Math.min(100, b.energia + 4);
    S.slowa.push({ txt: 'BLOK', x: hx, y: hy, t: 0, kol: '#d8e4f0', mal: true });
    dzwiek('blok'); S.stop = 0.03;
    if (b.zycie <= 0) nokaut(b, a);
    return;
  }
  const dmg = Math.round(r.dmg * mnoznik * (b.osz > 0 ? 0.8 : 1));       // kombinacja – kolejne ciosy trochę słabsze
  b.zycie = Math.max(0, b.zycie - dmg);
  b.ruch = null; b.blok = false; b.kuca = false;
  b.vx = kier * r.odrzut; b.dir = -kier;
  if (r.przewrot || b.zycie <= 0) { b.lezy = 0.9; b.osz = 0; b.vy = r.wys === 'r' ? 520 : 260; b.y = Math.max(b.y, 1); b.stan = 'lezy'; }
  else { b.osz = r.osz; b.stan = 'trafiony'; if (wPowietrzu(b)) b.vy = 200; }
  a.energia = Math.min(100, a.energia + 12); b.energia = Math.min(100, b.energia + 8);
  S.slowa.push({ txt: wybierz(r.slowa), x: hx, y: hy, t: 0, kol: '#f5d83a', obr: rnd(-0.3, 0.3) });
  S.wstrzas = Math.min(14, 4 + dmg * 0.7); S.stop = 0.07;
  dzwiek('cios', dmg / 9);
  if (b.typ === 'gracz') wibracja(40 + dmg * 6);
  if (b.zycie <= 0) nokaut(b, a);
}
function nokaut(b, a) {
  if (S.faza !== 'walka') return;
  b.lezy = 99; b.stan = 'lezy'; b.vy = Math.max(b.vy, 300); b.y = Math.max(1, b.y);
  S.faza = 'ko'; S.ft = 0; S.napis = 'NOKAUT!'; S.skala = 0.3; S.zwyciezca = a;
  dzwiek('ko'); wibracja([90, 50, 160]);
}
function krokPociskow(dt) {
  for (const p of S.pociski) {
    p.x += p.vx * dt; p.r += dt * 14;
    const b = p.wl === S.g ? S.w : S.g;
    if (!p.koniec && Math.abs(p.x - b.x) < 34 && b.y < 70 && b.lezy <= 0 && S.faza === 'walka') {
      p.koniec = true; const a = p.wl;
      zadaj(a, b, RUCHY.siatka, b.blok && b.osz <= 0, p.x, ZIEMIA - 110);
    }
    if (p.x < 0 || p.x > W) p.koniec = true;
  }
  S.pociski = S.pociski.filter(p => !p.koniec);
}
function pyl(x, n) { for (let i = 0; i < n; i++) S.pyl.push({ x: x + rnd(-20, 20), y: ZIEMIA - rnd(0, 6), vx: rnd(-60, 60), vy: rnd(20, 80), t: 0, r: rnd(4, 9) }); }

/* ------------------------------------------------------------------ przeciwnik (sztuczna inteligencja) */
function sztucznaInteligencja(z, gr, dt) {
  const we = {}, ai = z.ai, s = z.sila;
  const dx = gr.x - z.x, d = Math.abs(dx), kier = dx > 0 ? 1 : -1;
  ai.t -= dt; ai.blok -= dt;
  if (ai.blok > 0) { we.blok = true; we.dol = ai.dol; return we; }
  if (gr.lezy > 0 || z.lezy > 0 || z.osz > 0) { if (d < 110) we[kier > 0 ? 'lewo' : 'prawo'] = true; return we; }
  // reakcja na atak gracza: blok (czasem w kucki na niskie)
  if (gr.ruch && gr.rt < RUCHY[gr.ruch].start + 0.02 && d < 150 && !ai.reag) {
    ai.reag = true;
    const r = RUCHY[gr.ruch];
    if (Math.random() < 0.22 + 0.3 * (s - 1) + (r.wys === 'r' ? -0.3 : 0)) { ai.blok = rnd(0.25, 0.45); ai.dol = r.wys === 'n'; we.blok = true; we.dol = ai.dol; return we; }
    if (r.wys === 'g' && Math.random() < 0.15 * s) { we.dol = true; ai.blok = 0; return we; }
  }
  if (!gr.ruch) ai.reag = false;
  // pocisk leci – skok albo blok
  const p = S.pociski.find(q => q.wl === gr && Math.abs(q.x - z.x) < 230 && Math.sign(z.x - q.x) === Math.sign(q.vx));
  if (p && !ai.pocisk) { ai.pocisk = true; if (Math.random() < 0.45) we.gora = true; else if (Math.random() < 0.6 * s) { ai.blok = 0.45; we.blok = true; } return we; }
  if (!p) ai.pocisk = false;
  if (z.ruch === null && wPowietrzu(z) && d < 120 && z.vy < 200) { we.kop = true; return we; }
  if (ai.t > 0) {                               // między decyzjami: trzyma dystans albo podchodzi
    if (ai.plan === 'podejdz' && d > 85) we[kier > 0 ? 'prawo' : 'lewo'] = true;
    if (ai.plan === 'cofnij' && d < 220) we[kier > 0 ? 'lewo' : 'prawo'] = true;
    return we;
  }
  ai.t = rnd(0.3, 0.75) / s;
  const r = Math.random();
  if (d > 300 && z.energia >= 50 && r < 0.35) { we.spec = true; ai.t += 0.5; return we; }
  if (d > 140) {
    if (r < 0.08 * s) { we.gora = true; we[kier > 0 ? 'prawo' : 'lewo'] = true; ai.plan = null; return we; }
    ai.plan = 'podejdz'; return we;
  }
  if (d < 72) {
    if (gr.blok && r < 0.5) { we.cios = true; we[kier > 0 ? 'prawo' : 'lewo'] = true; return we; }    // rzut na blokującego
    if (r < 0.3) { we.cios = true; we[kier > 0 ? 'prawo' : 'lewo'] = true; return we; }
    if (r < 0.55) { we.kop = true; return we; }
    ai.plan = 'cofnij'; return we;
  }
  if (r < 0.42) { we.cios = true; ai.t += 0.15; return we; }               // pała
  if (r < 0.66) { we.kop = true; ai.t += 0.2; return we; }
  if (r < 0.78) { we.dol = true; we.kop = true; ai.t += 0.25; return we; }  // podcięcie
  if (r < 0.85 && z.energia >= 50) { we.spec = true; return we; }
  ai.plan = Math.random() < 0.6 ? 'podejdz' : 'cofnij'; return we;
}

/* ------------------------------------------------------------------ pętla */
let ost = 0;
function petla(t) {
  if (!S) { rysujAkt = false; return; }
  requestAnimationFrame(petla);
  let dt = Math.min(0.05, (t - ost) / 1000 || 0.016); ost = t;
  if (window.PRL_WALKA_DT) dt = window.PRL_WALKA_DT;                 // testy: stały krok czasu
  S.zjadl = false;
  krok(dt);
  if (!S) return;
  rysuj();
  if (S.zjadl || S.faza !== 'walka') for (const k in nowe) nowe[k] = false;
}
function krok(dt) {
  S.t += dt; S.ft += dt;
  for (const s of S.slowa) s.t += dt; S.slowa = S.slowa.filter(s => s.t < 0.7);
  for (const p of S.pyl) { p.t += dt; p.x += p.vx * dt; p.y -= p.vy * dt; p.vy -= 120 * dt; } S.pyl = S.pyl.filter(p => p.t < 0.6);
  S.wstrzas *= Math.pow(0.002, dt);
  for (const z of [S.g, S.w]) z.duch += (z.zycie - z.duch) * Math.min(1, dt * (z.duch > z.zycie + 0.5 ? 2.5 : 20));
  if (S.faza === 'panel' || S.faza === 'koniec') return;
  if (S.stop > 0) { S.stop -= dt; return; }
  const sdt = dt * S.skala;
  const g = S.g, w = S.w;
  if (S.faza === 'intro') {
    if (S.ft > 1.1 && S.napis !== 'WALCZ!') { S.napis = 'WALCZ!'; }
    if (S.ft > 1.8) { S.faza = 'walka'; S.napis = ''; }
  } else if (S.faza === 'walka') {
    S.czas -= dt;
    const weG = { lewo: wcisniety('lewo'), prawo: wcisniety('prawo'), gora: wcisniety('gora'), dol: wcisniety('dol'), blok: wcisniety('blok'), cios: nowe.cios, kop: nowe.kop, spec: nowe.spec };
    S.zjadl = true;
    if (S.sterujGraczem) Object.assign(weG, S.sterujGraczem(g, w, dt));     // testy
    sterujZawodnikiem(g, weG, w, sdt);
    sterujZawodnikiem(w, sztucznaInteligencja(w, g, sdt), g, sdt);
    if (S.czas <= 0) {
      S.czas = 0; S.faza = 'ko'; S.ft = 0; S.skala = 1;
      const pg = g.zycie / S.zycieGracza, pw = w.zycie / 100;
      S.zwyciezca = pg > pw ? g : w;
      S.napis = 'KONIEC CZASU';
      if (pg === pw) S.remis = true;
    }
  } else if (S.faza === 'ko') {
    S.skala = Math.min(1, S.skala + dt * 0.5);
    if (S.ft > 1.6 && S.zwyciezca.stan !== 'wygrana') { S.zwyciezca.stan = 'wygrana'; S.zwyciezca.ruch = null; S.zwyciezca.t = 0; S.zwyciezca.vx = 0; if (S.zwyciezca === g) dzwiek('tlum'); }
    if (S.ft > 3.2) {
      S.zwyciezca.wygrane++;
      if (S.zwyciezca.wygrane >= WYGRANE_DO) { koniec(S.zwyciezca === g); return; }
      S.runda++; S.skala = 1; nowaRunda(); return;
    }
  }
  for (const z of [g, w]) { z.t += sdt; z.lezyT = z.stan === 'lezy' ? (z.lezyT || 0) + sdt : 0; if (z.stan !== 'wygrana' || wPowietrzu(z)) fizyka(z, sdt); }
  rozepchnij(g, w);
  krokPociskow(sdt);
}

/* ------------------------------------------------------------------ rysowanie */
const KOLORY = {
  gracz: { tors: '#7a4b2a', rekaw: '#6a3f22', spodnie: '#3b4f78', buty: '#2a2420', skora: '#e3b48f', wlosy: '#3a2a1a' },
  graczK: { tors: '#8a3a4a', rekaw: '#7a2e3c', spodnie: '#3b4f78', buty: '#2a2420', skora: '#e9bf9e', wlosy: '#6a3a1a' },
  mo: { tors: '#6b7d8f', rekaw: '#5d6f80', spodnie: '#4d5d6e', buty: '#151515', skora: '#d9a882', wlosy: '#2a2a2a', czapka: '#56687a', otok: '#1f2a38' },
  zomo: { tors: '#3a4656', rekaw: '#323d4c', spodnie: '#2c3644', buty: '#111', skora: '#d4a07c', wlosy: '#222', kask: '#e8ecef' },
};
const UDO = 44, GOLEN = 42, TORS = 58, RAMIE = 32, PRZEDR = 30, GLOWA = 15;
function poza(z) {
  const t = z.t, odd = Math.sin(t * 6) * 2;
  const P = { drop: 5 + odd, tors: 0.1, glowa: 0, rP: [0.7, 2.0], rT: [0.4, 2.1], nP: [0.3, 0.25], nT: [-0.3, 0.2], palka: z.typ !== 'gracz' ? 'pas' : null };
  const st = z.stan;
  if (st === 'idzie') {
    const f = z.krok; P.nP = [0.3 + 0.38 * Math.sin(f), 0.25 + 0.4 * Math.max(0, Math.sin(f + 1.6))]; P.nT = [-0.3 - 0.38 * Math.sin(f), 0.2 + 0.4 * Math.max(0, -Math.sin(f + 1.6))]; P.drop = 5 + Math.abs(Math.sin(f)) * 3;
  } else if (st === 'kuca') { Object.assign(P, { drop: 42, tors: 0.28, nP: [1.3, 2.2], nT: [0.6, 1.95] });
  } else if (st === 'skok') { Object.assign(P, { drop: 10, nP: [1.0, 1.7], nT: [0.45, 1.5], rP: [1.2, 1.6], rT: [0.9, 1.7] });
  } else if (st === 'blok') { Object.assign(P, z.kuca ? { drop: 42, tors: 0.25, nP: [1.3, 2.2], nT: [0.6, 1.95] } : {}); P.rP = [1.25, 2.35]; P.rT = [1.05, 2.45]; P.tors = (P.tors || 0) - 0.08; P.palka = null;
  } else if (st === 'trafiony') { Object.assign(P, { tors: -0.38, glowa: -0.35, rP: [0.25, 0.6], rT: [-0.25, 0.7], nP: [0.4, 0.4], nT: [-0.15, 0.1] });
  } else if (st === 'lezy') { Object.assign(P, { drop: 0, tors: 0, glowa: 0.1, rP: [2.6, 0.2], rT: [2.9, 0.3], nP: [0.15, 0.05], nT: [-0.1, 0.1] });
  } else if (st === 'wygrana') {
    if (z.typ === 'gracz') { P.rP = [3.0, 0.15]; P.rT = [0.3, 0.6]; P.drop = 4 + Math.abs(Math.sin(t * 5)) * 6; }
    else { P.rP = [2.2, 2.3]; P.rT = [0.6, 1.9]; P.palka = 'reka'; P.tors = -0.05; }
  }
  if (z.ruch) {
    const r = RUCHY[z.ruch], rt = z.rt, rec = Math.max(0.01, r.koniec - r.start - r.akt);
    const e = rt < r.start ? rt / r.start : rt < r.start + r.akt ? 1 : Math.max(0, 1 - (rt - r.start - r.akt) / rec);
    switch (z.ruch) {
      case 'cios': P.rP = [L(0.7, 1.5, e), L(2.0, 0.05, e)]; P.tors = L(0.1, 0.32, e); break;
      case 'ciosNisko': Object.assign(P, { drop: 42, tors: 0.3, nP: [1.3, 2.2], nT: [0.6, 1.95] }); P.rP = [L(0.9, 1.3, e), L(2.0, 0.05, e)]; break;
      case 'kop': P.nP = [L(0.3, 1.62, e), L(0.25, 0, e)]; P.tors = L(0.1, -0.32, e); P.rP = [L(0.7, 0.3, e), 1.6]; P.nT = [-0.25, 0.15]; break;
      case 'podciecie': Object.assign(P, { drop: 48, tors: 0.42, nT: [1.3, 2.45] }); P.nP = [L(1.2, 1.55, e), L(2.0, 0.05, e)]; P.rP = [0.9, 0.8]; break;
      case 'kopSkok': P.nP = [L(0.9, 1.2, e), L(1.4, 0.1, e)]; P.nT = [0.6, 1.6]; P.tors = -0.15; P.rP = [1.4, 1.2]; P.rT = [0.6, 1.8]; break;
      case 'rzut': P.rP = [L(0.7, 1.45, e), L(2.0, 0.3, e)]; P.rT = [L(0.4, 1.4, e), L(2.1, 0.4, e)]; P.tors = L(0.1, 0.38, e); break;
      case 'palka': {
        let a; if (rt < r.start) a = L(0.7, 2.95, rt / r.start); else if (rt < r.start + r.akt) a = L(2.95, 1.15, (rt - r.start) / r.akt); else a = L(1.15, 0.8, 1 - e);
        P.rP = [a, 0.3]; P.tors = rt < r.start ? -0.1 : 0.3; P.palka = 'reka'; break;
      }
      case 'siatka': {
        const a = rt < r.start ? L(0.7, 3.1, rt / r.start) : L(3.1, 1.2, Math.min(1, (rt - r.start) / 0.12));
        P.rP = [a, 0.2]; P.tors = rt < r.start ? -0.15 : 0.3; P.siatka = rt < r.start; break;
      }
      case 'szarza': { const f = z.t * 20; P.tors = 0.55; P.rP = [1.5, 0.1]; P.palka = 'reka'; P.nP = [0.6 + 0.6 * Math.sin(f), 0.6]; P.nT = [-0.2 - 0.6 * Math.sin(f), 0.8]; break; }
    }
  }
  return P;
}
const wek = (a, len) => [Math.sin(a) * len, Math.cos(a) * len];
function rysujZawodnika(c, z) {
  const K = z.typ === 'gracz' ? (z.plec === 'K' ? KOLORY.graczK : KOLORY.gracz) : KOLORY[z.typ];
  const P = poza(z), d = z.dir, gy = ZIEMIA - z.y;
  // cień
  c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(z.x, ZIEMIA + 2, 38 * (1 - Math.min(0.6, z.y / 300)), 7, 0, 0, 7); c.fill();
  c.save();
  c.translate(z.x, gy);
  if (z.stan === 'lezy') {                         // przewrócony: obrót wokół stóp, głową od przeciwnika
    const k = Math.min(1, (z.lezyT || 0) * 4);
    c.translate(0, -9 * k); c.rotate(d * -Math.PI / 2 * k);
  }
  c.scale(d, 1);
  const px = 0, py = -(UDO + GOLEN) + P.drop;
  const [tx, ty] = [Math.sin(P.tors) * TORS, -Math.cos(P.tors) * TORS];
  const sx = px + tx, sy = py + ty;
  const linia = (x1, y1, x2, y2, w, kol) => { c.strokeStyle = kol; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
  c.lineCap = 'round'; c.lineJoin = 'round';
  const noga = ([a, b], ciemn) => {
    const [kx, ky] = wek(a, UDO), [fx, fy] = wek(a - b, GOLEN);
    linia(px, py, px + kx, py + ky, 17, ciemn ? zaciemnij(K.spodnie) : K.spodnie);
    linia(px + kx, py + ky, px + kx + fx, py + ky + fy, 14, ciemn ? zaciemnij(K.spodnie) : K.spodnie);
    c.fillStyle = K.buty; c.beginPath(); c.ellipse(px + kx + fx + 6, py + ky + fy + 2, 12, 6, Math.min(0.6, Math.max(-0.6, (a - b) * 0.4)), 0, 7); c.fill();
  };
  const reka = ([a, b], ciemn, przod) => {
    const [ex, ey] = wek(a, RAMIE), [hx, hy] = wek(a + b, PRZEDR);
    const kol = ciemn ? zaciemnij(K.rekaw) : K.rekaw;
    linia(sx, sy + 6, sx + ex, sy + 6 + ey, 13, kol);
    linia(sx + ex, sy + 6 + ey, sx + ex + hx, sy + 6 + ey + hy, 11, kol);
    const rx = sx + ex + hx, ry = sy + 6 + ey + hy;
    if (przod && P.palka === 'reka') {
      const kat = a + b, [vx, vy] = wek(kat + 0.15, 64);
      linia(rx - vx * 0.12, ry - vy * 0.12, rx + vx, ry + vy, 7, '#121212');
    }
    if (przod && P.siatka) siatkaRys(c, rx, ry + 14, 0);
    c.fillStyle = K.skora; c.beginPath(); c.arc(rx, ry, 7, 0, 7); c.fill();
  };
  // tył: noga i ręka (z tarczą dla zomowca)
  noga(P.nT, true);
  reka(P.rT, true, false);
  if (z.typ === 'zomo') {
    const [ex, ey] = wek(P.rT[0], RAMIE), [hx, hy] = wek(P.rT[0] + P.rT[1], PRZEDR);
    c.fillStyle = 'rgba(190,215,235,.45)'; c.strokeStyle = 'rgba(40,50,60,.8)'; c.lineWidth = 2;
    c.save(); c.translate(sx + ex + hx * 0.6 + 6, sy + 6 + ey + hy * 0.6); c.fillRect(-8, -40, 16, 80); c.strokeRect(-8, -40, 16, 80); c.restore();
  }
  // tułów
  linia(px, py, sx, sy, 32, K.tors);
  if (z.typ !== 'gracz') {                          // pas i koalicyjka
    c.strokeStyle = '#3a2a1a'; c.lineWidth = 5; c.beginPath(); c.moveTo(px - 15, py - 4); c.lineTo(px + 15, py - 4); c.stroke();
    c.lineWidth = 3; c.beginPath(); c.moveTo(sx - 10, sy + 4); c.lineTo(px + 12, py - 6); c.stroke();
    if (P.palka === 'pas') linia(px - 12, py - 2, px - 20, py + 46, 6, '#121212');
  } else {
    c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 2; c.beginPath(); c.moveTo(px + Math.sin(P.tors) * 8 + 3, py - 6); c.lineTo(sx + 3, sy + 6); c.stroke();   // zamek kurtki
  }
  noga(P.nP, false);
  // głowa
  const ga = P.tors + P.glowa, hx = sx + Math.sin(ga) * (GLOWA + 6), hy = sy - Math.cos(ga) * (GLOWA + 6);
  if (z.typ === 'gracz' && z.plec === 'K') { c.fillStyle = K.wlosy; c.beginPath(); c.ellipse(hx - 6, hy + 8, 13, 22, 0.2, 0, 7); c.fill(); }
  c.fillStyle = K.skora; c.beginPath(); c.arc(hx, hy, GLOWA, 0, 7); c.fill();
  c.fillStyle = '#222'; c.beginPath(); c.arc(hx + 7, hy - 2, 1.8, 0, 7); c.fill();
  if (z.stan === 'trafiony' || z.stan === 'lezy') { c.strokeStyle = '#222'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(hx + 4, hy - 5); c.lineTo(hx + 10, hy + 1); c.moveTo(hx + 10, hy - 5); c.lineTo(hx + 4, hy + 1); c.stroke(); }
  if (z.typ === 'gracz') {
    c.fillStyle = K.wlosy; c.beginPath(); c.arc(hx - 1, hy - 3, GLOWA + 1, Math.PI * 0.95, Math.PI * 2.05); c.fill();
    if (z.plec !== 'K') { c.fillStyle = '#3a2a1a'; c.fillRect(hx + 3, hy + 6, 10, 2.5); }   // wąsy
  } else if (z.typ === 'mo') {
    c.save(); c.translate(hx, hy - 9); c.rotate(ga * 0.6);
    c.fillStyle = K.czapka; c.beginPath(); c.ellipse(1, -6, 19, 7, -0.08, 0, 7); c.fill();
    c.fillRect(-14, -6, 28, 8);
    c.fillStyle = K.otok; c.fillRect(-14, -1, 28, 5);
    c.fillStyle = '#d8b84a'; c.beginPath(); c.arc(9, -5, 3, 0, 7); c.fill();
    c.fillStyle = '#111'; c.beginPath(); c.ellipse(16, 4, 9, 2.5, 0.15, 0, 7); c.fill();
    c.restore();
    c.fillStyle = '#2a2a2a'; c.fillRect(hx + 3, hy + 6, 10, 2.5);
  } else {
    c.fillStyle = K.kask; c.beginPath(); c.arc(hx - 1, hy - 3, GLOWA + 3, Math.PI * 0.85, Math.PI * 2.1); c.fill();
    c.fillStyle = 'rgba(150,190,220,.55)'; c.fillRect(hx + 2, hy - 8, 15, 16);
  }
  reka(P.rP, false, true);
  c.restore();
  // gwiazdki nad głową po nokaucie
  if (z.stan === 'lezy' && z.zycie <= 0) {
    for (let k = 0; k < 3; k++) { const a = S.t * 4 + k * 2.1; c.fillStyle = '#f5d83a'; gwiazda(c, z.x - d * 70 + Math.cos(a) * 22, ZIEMIA - 28 + Math.sin(a) * 6, 5, 7, 3); }
  }
}
function zaciemnij(h) { const n = parseInt(h.slice(1), 16); const f = (v) => Math.round(v * 0.78); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
function gwiazda(c, x, y, ram, r1, r2) { c.beginPath(); for (let i = 0; i < ram * 2; i++) { const a = i * Math.PI / ram - Math.PI / 2, r = i % 2 ? r2 : r1; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); c.fill(); }
function siatkaRys(c, x, y, r) {
  c.save(); c.translate(x, y); c.rotate(r);
  c.fillStyle = '#8a6a3a'; for (const [a, b] of [[-5, 2], [5, 3], [0, -4], [-2, 7]]) { c.beginPath(); c.ellipse(a, b, 6, 5, a, 0, 7); c.fill(); }
  c.strokeStyle = '#d33'; c.lineWidth = 1.5; c.beginPath(); c.arc(0, 1, 13, 0, 7); c.stroke();
  for (let k = -2; k <= 2; k++) { c.beginPath(); c.moveTo(k * 5, -11); c.lineTo(k * 5, 13); c.stroke(); c.beginPath(); c.moveTo(-12, k * 5 + 1); c.lineTo(12, k * 5 + 1); c.stroke(); }
  c.beginPath(); c.moveTo(-6, -11); c.quadraticCurveTo(0, -24, 6, -11); c.stroke();
  c.restore();
}
function tekst(c, t, x, y, roz, kol, obr) {
  c.save(); c.translate(x, y); if (obr) c.rotate(obr);
  c.font = `900 ${roz}px "Oswald", "Arial Narrow", Impact, Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineJoin = 'round'; c.lineWidth = Math.max(4, roz / 7); c.strokeStyle = '#1a1210'; c.strokeText(t, 0, 0);
  c.fillStyle = kol; c.fillText(t, 0, 0); c.restore();
}
function pasek(c, x, y, w, h, z, odPrawej) {
  c.fillStyle = '#1a1210'; c.fillRect(x - 3, y - 3, w + 6, h + 6);
  c.fillStyle = '#5a1a1a'; c.fillRect(x, y, w, h);
  const fd = kl(z.duch / z.max, 0, 1), fz = kl(z.zycie / z.max, 0, 1);
  c.fillStyle = '#f2f0e0'; if (odPrawej) c.fillRect(x + w * (1 - fd), y, w * fd, h); else c.fillRect(x, y, w * fd, h);
  c.fillStyle = fz > 0.5 ? '#4caf50' : fz > 0.25 ? '#e9c46a' : '#d9412b';
  if (odPrawej) c.fillRect(x + w * (1 - fz), y, w * fz, h); else c.fillRect(x, y, w * fz, h);
  c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(x, y, w, h * 0.35);
}
function rysuj() {
  const c = cx; if (!S) return;
  const r = rozdz;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = tlo.niebo; c.fillRect(0, 0, cv.width, cv.height);
  // kamera: w poziomie cała arena, w pionie przybliżenie na walczących
  let s, x0 = 0, ty = 0;
  if (pion) {
    const odl = Math.abs(S.g.x - S.w.x), cel = kl(odl + 320, 560, W);
    S.vw += (cel - S.vw) * 0.08;
    s = cw / S.vw;
    const mid = (S.g.x + S.w.x) / 2;
    S.kx += (kl(mid - S.vw / 2, 0, W - S.vw) - S.kx) * 0.15; x0 = S.kx;
    ty = ch - H * s;
  } else s = cw / W;
  let wx = 0, wy = 0; if (S.wstrzas > 0.3) { wx = rnd(-S.wstrzas, S.wstrzas); wy = rnd(-S.wstrzas, S.wstrzas) * 0.6; }
  c.setTransform(s * r, 0, 0, s * r, (-x0 + wx) * s * r, (ty + wy * s) * r);
  if (S.g.pijany) { c.translate(W / 2, H / 2); c.rotate(Math.sin(S.t * 0.9) * 0.025); c.translate(-W / 2, -H / 2); }
  c.drawImage(tlo.c, 0, 0);
  const migaj = Math.floor(S.t * 6) % 2;          // kogut na Nysie
  c.fillStyle = migaj ? '#3a7bff' : '#183a80'; c.fillRect(820, ZIEMIA - 120, 18, 10);
  if (migaj && tlo.noc) { const g = c.createRadialGradient(829, ZIEMIA - 115, 2, 829, ZIEMIA - 115, 90); g.addColorStop(0, 'rgba(70,130,255,.5)'); g.addColorStop(1, 'rgba(70,130,255,0)'); c.fillStyle = g; c.fillRect(730, ZIEMIA - 210, 200, 190); }
  if (tlo.zima) { c.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 60; i++) { const x = (i * 97 + S.t * 30 * (1 + i % 3)) % W, y = (i * 53 + S.t * 60 * (1 + (i % 4) * 0.3)) % H; c.fillRect(x, y, 2.5, 2.5); } }
  for (const p of S.pyl) { c.fillStyle = `rgba(190,180,160,${0.5 * (1 - p.t / 0.6)})`; c.beginPath(); c.arc(p.x, p.y, p.r * (1 + p.t), 0, 7); c.fill(); }
  const kolej = S.w.ruch && !S.g.ruch ? [S.g, S.w] : [S.w, S.g];   // atakujący na wierzchu
  for (const z of kolej) rysujZawodnika(c, z);
  for (const p of S.pociski) siatkaRys(c, p.x, ZIEMIA - p.y, p.r);
  for (const sl of S.slowa) {
    const k = sl.t / 0.7, roz = sl.mal ? 22 : 44 * (k < 0.15 ? k / 0.15 : 1);
    c.globalAlpha = 1 - Math.max(0, k - 0.6) / 0.4;
    if (!sl.mal) { c.fillStyle = '#d9412b'; gwiazda(c, sl.x, sl.y - k * 20, 10, roz * 1.25, roz * 0.8); }
    tekst(c, sl.txt, sl.x, sl.y - k * 20, roz, sl.kol, sl.obr || 0);
    c.globalAlpha = 1;
  }
  // HUD – w skali ekranu, żeby na telefonie był czytelny
  const hs = Math.max(cw / W, Math.min(1, cw / 620)), HW = cw / hs, HH = ch / hs;
  c.setTransform(hs * r, 0, 0, hs * r, 0, 0);
  const bw = HW / 2 - 14 - 46;
  pasek(c, 14, 22, bw, 22, S.g, false); pasek(c, HW - 14 - bw, 22, bw, 22, S.w, true);
  c.font = '700 16px "Oswald", Arial, sans-serif'; c.textBaseline = 'top'; c.fillStyle = '#fff';
  c.shadowColor = 'rgba(0,0,0,.8)'; c.shadowBlur = 3;
  c.textAlign = 'left'; c.fillText(S.g.imie + (S.g.pijany ? ' (po flaszce)' : ''), 16, 50);
  c.textAlign = 'right'; c.fillText(S.w.imie, HW - 16, 50);
  c.shadowBlur = 0;
  for (let k = 0; k < WYGRANE_DO; k++) {
    c.fillStyle = k < S.g.wygrane ? '#f5d83a' : 'rgba(255,255,255,.3)'; gwiazda(c, 14 + bw - 8 - k * 20, 58, 5, 8, 3.5);
    c.fillStyle = k < S.w.wygrane ? '#f5d83a' : 'rgba(255,255,255,.3)'; gwiazda(c, HW - 14 - bw + 8 + k * 20, 58, 5, 8, 3.5);
  }
  c.fillStyle = '#1a1210'; c.fillRect(HW / 2 - 36, 10, 72, 46); c.fillStyle = '#f6efdc'; c.fillRect(HW / 2 - 32, 14, 64, 38);
  c.fillStyle = S.czas < 10 ? '#a31f1f' : '#3b2f2a'; c.font = '900 30px "Oswald", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(String(Math.ceil(S.czas)), HW / 2, 34);
  const ew = bw * 0.7;
  for (const [z, x, prawy] of [[S.g, 14, false], [S.w, HW - 14 - ew, true]]) {
    const w = ew * z.energia / 100, pelny = z.energia >= 50;
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(x, 74, ew, 9);
    c.fillStyle = pelny ? (Math.floor(S.t * 5) % 2 ? '#ffe17a' : '#e9a23a') : '#8a7a4a';
    if (prawy) c.fillRect(x + ew - w, 74, w, 9); else c.fillRect(x, 74, w, 9);
    c.fillStyle = 'rgba(255,255,255,.6)'; c.fillRect(x + ew / 2, 74, 1.5, 9);
    if (pelny) { c.font = '700 11px Arial'; c.textAlign = prawy ? 'right' : 'left'; c.textBaseline = 'top'; c.fillStyle = '#ffe17a'; c.fillText(NAZWY_SPEC[z.typ], prawy ? x + ew : x, 86); }
  }
  if (S.napis) {
    const k = Math.min(1, S.ft * 4), roz = Math.min(HW / (S.napis.length * 0.62), S.napis.length > 12 ? 58 : 84);
    tekst(c, S.napis, HW / 2, HH * 0.42, roz * (0.6 + 0.4 * k), S.napis === 'NOKAUT!' ? '#d9412b' : '#f5d83a');
  }
  if (btnSpec) btnSpec.classList.toggle('pusty', S.g.energia < 50);
}

/* ------------------------------------------------------------------ start i koniec */
function panel(tytul, html, przyciski) {
  const p = el.querySelector('#w-panel');
  p.innerHTML = `<h2>${tytul}</h2>${html}<div class="w-btns"></div>`;
  const b = p.querySelector('.w-btns');
  for (const [t, f, drugi] of przyciski) { const x = document.createElement('button'); x.textContent = t; if (drugi) x.className = 'drugi'; x.onclick = f; b.appendChild(x); }
  p.style.display = 'block';
}
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]);
let rozwiaz = null;
function koniec(wygrana, poddal) {
  if (!S || S.faza === 'koniec') return;
  S.faza = 'koniec';
  const proc = wygrana ? Math.max(1, Math.min(100, Math.round(S.g.zycie / S.zycieGracza * 100))) : 0;
  const tyt = poddal ? 'Poddajesz się' : wygrana ? 'Wygrywasz!' : 'Przegrywasz!';
  const txt = poddal ? 'Podnosisz ręce. „No i po co było to wszystko, obywatelu?” – sapie milicjant, zakładając kajdanki.'
    : wygrana ? (S.w.typ === 'zomo' ? 'Zomowiec leży pod trzepakiem, a gapie biją brawo. Nie czekaj, aż wstanie – w nogi!' : 'Sierżant siedzi na krawężniku i szuka czapki. Sąsiadki w oknach klaszczą. Teraz w nogi – zanim przyjedzie posiłek!')
      : (S.remis ? 'Remis? Milicja zawsze ma rację. ' : '') + 'Leżysz na chodniku, a nad Tobą stoi milicjant z pałką. Brzęk kajdanek…';
  panel(tyt, `<p>${esc(txt)}</p>`, [['Dalej', () => zamknij(proc)]]);
}
function zamknij(wynik) {
  el.querySelector('#w-panel').style.display = 'none';
  el.style.display = 'none';
  S = null;
  for (const k in dotyk) dotyk[k] = false;
  if (window.Swiat) { window.Swiat.wstrzymany = false; if (window.Swiat.wyczyscKlawisze) window.Swiat.wyczyscKlawisze(); }
  const r = rozwiaz; rozwiaz = null; if (r) r(wynik);
}
function start(o) {
  zbuduj();
  o = o || {};
  const gr = o.gracz || {}, wr = o.wrog || {};
  const typ = wr.typ === 'zomo' ? 'zomo' : 'mo';
  const zycieG = kl(Math.round(gr.zycie || 80), 20, 100);
  S = {
    t: 0, ft: 0, faza: 'panel', runda: 1, vw: W, kx: 0, czas: CZAS_RUNDY, skala: 1, stop: 0, wstrzas: 0, napis: '', pociski: [], slowa: [], pyl: [], zycieGracza: zycieG,
    g: zawodnik({ typ: 'gracz', imie: gr.imie || 'Ty', plec: gr.plec === 'K' ? 'K' : 'M', pijany: !!gr.pijany, max: zycieG, zycie: zycieG, duch: zycieG, x: 290 }),
    w: zawodnik({ typ, imie: wr.imie || (typ === 'zomo' ? 'Zomowiec' : 'Sierżant'), sila: kl(+wr.sila || 1, 0.8, 1.8), x: 670, dir: -1 }),
  };
  tlo = rysujTlo(o);
  el.style.display = 'block';
  uklad();
  if (window.Swiat) window.Swiat.wstrzymany = true;
  for (const k in klaw) klaw[k] = false;
  const mob = dotykowy();
  const ster = mob ? '<ul><li>◀ ▶ – ruch, ▲ – skok, ▼ – kucnięcie (unik przed pałą)</li><li><b>Cios</b>, <b>Kop</b> (w kucki: podcięcie), <b>Blok</b> – przytrzymaj</li><li><b>Specjał</b> – siatka z kartoflami, gdy żółty pasek dojdzie do połowy</li><li>Z bliska ▶ + Cios – rzut przez biodro (nie da się go zablokować)</li></ul>'
    : '<ul><li><b>A / D</b> – ruch, <b>W</b> lub spacja – skok, <b>S</b> – kucnięcie (unik przed pałą)</li><li><b>J</b> – cios, <b>K</b> – kopniak (w kucki: podcięcie), <b>L</b> lub Shift – blok</li><li><b>U</b> – specjał: siatka z kartoflami (gdy żółty pasek dojdzie do połowy)</li><li>Z bliska do przodu + <b>J</b> – rzut przez biodro (nie da się go zablokować)</li></ul>';
  panel(o.tytul || 'Bijatyka z MO', `<p>${esc(o.tekst || '')}</p><p><b>Walka do dwóch wygranych rund.</b> ${gr.pijany ? 'Po flaszce trochę Cię znosi, ale bijesz mocniej. ' : ''}${zycieG < 60 ? 'Zdrowie masz słabe – zaczynasz z mniejszym paskiem życia. ' : ''}</p>${ster}`,
    [['Do walki!', () => { el.querySelector('#w-panel').style.display = 'none'; au(); S.faza = 'intro'; nowaRunda(); }], ['Jednak się poddaję', () => { el.querySelector('#w-panel').style.display = 'none'; S.faza = 'walka'; koniec(false, true); }, true]]);
  if (!rysujAkt) { rysujAkt = true; ost = performance.now(); requestAnimationFrame(petla); }
  return new Promise((res) => { rozwiaz = res; });
}

window.Walka = {
  start,
  stan: () => S,
  aktywna: () => !!S,
  // testy: zakończ walkę od razu
  _zakoncz: (wygrana) => { if (S) { S.faza = 'walka'; koniec(!!wygrana); } },
  _dalej: () => { const b = el && el.querySelector('#w-panel button'); if (b) b.click(); },
};
})();
