/* =====================================================================
   swiat_e.js – patrol MO chodzący po mieście, Nysa zatrzymująca
   przechodniów i postacie innych graczy (multiplayer).
   ===================================================================== */
(function () {
'use strict';
const S = window.Swiat, T = THREE, G = S.gracz;

/* ------------------------------------------------------------ patrol MO */
const TRASA = [[-92, 11.2], [104, 11.2], [104, -11.2], [-92, -11.2]];
const DL = (() => { let d = 0; for (let k = 0; k < TRASA.length; k++) { const a = TRASA[k], b = TRASA[(k + 1) % TRASA.length]; d += Math.hypot(b[0] - a[0], b[1] - a[1]); } return d; })();
const PATROL = { s: 30, v: 1.25, stoi: 0, x: 0, z: 0, rot: 0 };
const MUNDUR = { plaszcz: '#4a5a6a', czapka: '#2e3c4c', nogi: '#3a4858', skora: '#d9ad88' };
const M1 = Object.assign({ y: 0 }, MUNDUR), M2 = Object.assign({ y: 0, skala: 1.04 }, MUNDUR);
const ZOL = { plaszcz: '#4b5a37', czapka: '#3d4a2c', nogi: '#3d4a2c', y: 0 };
const PUNKT = { id: 'patrol', nazwa: 'Patrol MO – zagadaj', x: 0, z: 0, rot: 0, d: 2, r: 3.6, opis: 'dwóch milicjantów', ruchomy: true };
S.PUNKTY.push(PUNKT);
S.PATROL = PATROL;

function naTrasie(s) {
  s = ((s % DL) + DL) % DL;
  for (let k = 0; k < TRASA.length; k++) {
    const a = TRASA[k], b = TRASA[(k + 1) % TRASA.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s <= l) { const t = s / l; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[0] - a[0], b[1] - a[1])]; }
    s -= l;
  }
  return [TRASA[0][0], TRASA[0][1], 0];
}

let poMO = 0, poNysie = 0, poGodzMil = 0;
function mozna() {
  return !S.demo && S.aktywny && !S.wnetrze && S.onMilicja && S.ST && !S.ST.koniec && performance.now() > poMO;
}
function zatrzymaj(skad) {
  poMO = performance.now() + 30000;
  S.onMilicja(skad);
}

S.dodatkoweOsoby = function (i, dt) {
  const st = S.ST;
  // ruch patrolu – stoi, gdy rozmawia z graczem albo przy nim
  const dg = Math.hypot(PATROL.x - G.x, PATROL.z - G.z);
  if (PATROL.stoi > 0) PATROL.stoi -= dt;
  else if (!(dg < 2.6 && !S.wnetrze)) PATROL.s += PATROL.v * dt;
  const [x, z, rot] = naTrasie(PATROL.s);
  PATROL.x = x; PATROL.z = z; PATROL.rot = dg < 6 && !S.wnetrze ? Math.atan2(G.x - x, G.z - z) : rot;
  const bx = Math.cos(rot) * 0.42, bz = -Math.sin(rot) * 0.42;
  const k = PATROL.stoi > 0 || dg < 2.6 ? 0 : Math.abs(Math.sin(performance.now() / 170)) * 0.03;
  {
    M1.y = k; M2.y = k * 0.8; ZOL.y = k;
    S.osoba(i++, x + bx, z + bz, PATROL.rot, M1);
    S.osoba(i++, x - bx, z - bz, PATROL.rot + 0.15, M2);
    // w stanie wojennym patrol jest wspólny: milicjant + żołnierz
    if (st && st.stan_wojenny) S.osoba(i++, x - bx * 2.2, z - bz * 2.2 - 0.4, PATROL.rot, ZOL);
  }
  PUNKT.x = x; PUNKT.z = z; PUNKT.rot = Math.atan2(G.x - x, G.z - z);
  PUNKT.nazwa = st && st.godz_milicyjna ? 'Patrol MO – godzina milicyjna!' : 'Patrol MO – zagadaj';

  if (st && mozna()) {
    const ryz = st.ryzyko_mo || 10;
    // 1) mijasz patrol
    if (dg < 4.2) {
      const p = st.godz_milicyjna ? 1 : Math.min(0.92, 0.12 + ryz / 100 * 0.75);
      if (Math.random() < p) zatrzymaj('patrol');
      else poMO = performance.now() + 20000;           // tym razem tylko obejrzeli Cię od stóp do głów
    }
    // 2) Nysa MO przejeżdża obok
    else if (performance.now() > poNysie && S.POJAZDY) {
      for (const a of S.POJAZDY) {
        if (a.t !== 'nysa' || !a.g.visible) continue;
        if (Math.hypot(a.g.position.x - G.x, a.g.position.z - G.z) < 7) {
          poNysie = performance.now() + 45000;
          if (st.godz_milicyjna || Math.random() < Math.max(0, ryz - 25) / 100) zatrzymaj('nysa');
          break;
        }
      }
    }
    // 3) godzina milicyjna – patrole są wszędzie
    if (st.godz_milicyjna && performance.now() > poGodzMil) {
      if (poGodzMil && mozna() && Math.random() < 0.6) zatrzymaj('patrol');
      poGodzMil = performance.now() + 25000;
    }
  }
  return i;
};
S.patrolStop = function (s) { PATROL.stoi = s || 8; };

const _stan = S.stan;
S.stan = function (st) { S.ST = st; return _stan(st); };

/* ------------------------------------------------------------ inni gracze */
const INNI = new Map();           // id -> {g, imie, sprite, dymek, tx, tz, tyaw, kolor}
S.INNI = INNI;
function napisTex(txt, tlo, kol, szer) {
  const c = document.createElement('canvas'); c.width = szer || 256; c.height = 64;
  const x = c.getContext('2d');
  x.font = '600 30px Oswald, Arial Narrow, Arial, sans-serif';
  const w = Math.min(c.width - 8, x.measureText(txt).width + 24);
  x.fillStyle = tlo; x.beginPath();
  const x0 = (c.width - w) / 2;
  if (x.roundRect) x.roundRect(x0, 6, w, 52, 12); else x.rect(x0, 6, w, 52);
  x.fill();
  x.fillStyle = kol; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(txt, c.width / 2, 33, c.width - 20);
  const t = new T.CanvasTexture(c); t.anisotropy = 4;
  return t;
}
function sprite(txt, tlo, kol, szer, skala) {
  const m = new T.SpriteMaterial({ map: napisTex(txt, tlo, kol, szer), depthTest: false, transparent: true });
  const s = new T.Sprite(m); s.scale.set(skala * (szer || 256) / 64, skala, 1); s.renderOrder = 10;
  return s;
}
function zawin(t, n) {
  const sl = t.split(/\s+/), L = []; let r = '';
  for (const w of sl) { if ((r + ' ' + w).trim().length > n) { if (r) L.push(r); r = w; } else r = (r + ' ' + w).trim(); }
  if (r) L.push(r);
  return L.slice(0, 3);
}
function dymekTex(txt) {
  const L = zawin(txt, 20), c = document.createElement('canvas'); c.width = 512; c.height = 64 + 44 * L.length;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(246,239,220,.95)'; x.strokeStyle = '#3b2f2a'; x.lineWidth = 4;
  x.beginPath(); if (x.roundRect) x.roundRect(4, 4, 504, c.height - 28, 16); else x.rect(4, 4, 504, c.height - 28);
  x.fill(); x.stroke();
  x.beginPath(); x.moveTo(236, c.height - 26); x.lineTo(256, c.height - 4); x.lineTo(276, c.height - 26); x.fill();
  x.fillStyle = '#3b2f2a'; x.font = 'bold 36px "PT Serif", Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  L.forEach((l, k) => x.fillText(l, 256, 32 + k * 44));
  return [new T.CanvasTexture(c), c.height / 512];
}

S.mpGracz = function (id, d) {
  let o = INNI.get(id);
  if (!o) {
    const g = new T.Group();
    S.postac(g, { x: 0, z: 0, ubranie: d.kolor || '#6a4a3a', czapka: d.plec === 'K' ? null : '#3a3a3a', chustka: d.plec === 'K' ? '#a33a3a' : null, spodnie: '#2b2a2a', skala: 1.05 });
    const nap = sprite(d.imie || 'Gracz', 'rgba(163,31,31,.9)', '#fff', 256, 0.32);
    nap.position.set(0, 2.25, 0); g.add(nap);
    g.position.set(d.x, 0, d.z);
    S.scena.add(g);
    o = { g, nap, imie: d.imie, dymek: null, dymekDo: 0, tx: d.x, tz: d.z, tyaw: d.yaw || 0 };
    INNI.set(id, o);
  }
  if (d.imie !== o.imie) { o.imie = d.imie; o.nap.material.map.dispose(); o.nap.material.map = napisTex(d.imie || 'Gracz', 'rgba(163,31,31,.9)', '#fff', 256); }
  o.tx = d.x; o.tz = d.z; o.ty = d.y || 0; o.tyaw = d.yaw || 0; o.widoczny = d.widoczny !== false;
  return o;
};
S.mpDymek = function (id, txt) {
  const o = INNI.get(id); if (!o) return;
  if (o.dymek) { o.g.remove(o.dymek); o.dymek.material.map.dispose(); o.dymek.material.dispose(); }
  const [t, prop] = dymekTex(txt);
  const s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(1.8, 1.8 * prop, 1); s.position.set(0, 2.5 + 0.9 * prop, 0); s.renderOrder = 11;
  o.g.add(s); o.dymek = s; o.dymekDo = performance.now() + 7000;
};
S.mpUsun = function (id) {
  const o = INNI.get(id); if (!o) return;
  S.scena.remove(o.g);
  o.g.traverse(m => {
    if (m.isSprite) { m.material.map.dispose(); m.material.dispose(); }
    else if (m.isMesh && m.geometry) m.geometry.dispose();       // geometrie postaci są tworzone dla każdego gracza osobno
  });
  INNI.delete(id);
};
S.mpWyczysc = function () { for (const id of [...INNI.keys()]) S.mpUsun(id); };
function ruchInnych(dt) {
  const t = performance.now();
  for (const o of INNI.values()) {
    o.g.visible = !!o.widoczny;
    const dx = o.tx - o.g.position.x, dz = o.tz - o.g.position.z, d = Math.hypot(dx, dz);
    if (d > 25) o.g.position.set(o.tx, 0, o.tz);
    else { const a = Math.min(1, dt * 8); o.g.position.x += dx * a; o.g.position.z += dz * a; }
    o.g.position.y = (o.ty || 0) + (d > 0.05 && !o.ty ? Math.abs(Math.sin(t / 150)) * 0.04 : 0);
    let dy = o.tyaw - o.g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    o.g.rotation.y += dy * Math.min(1, dt * 8);
    if (o.dymek && t > o.dymekDo) { o.g.remove(o.dymek); o.dymek.material.map.dispose(); o.dymek.material.dispose(); o.dymek = null; }
  }
}
// gracze patrzą w kierunku ruchu kamery: yaw kamery 0 = patrzy na -z, a postać rot 0 = przodem do +z
S.mpYaw = () => G.yaw + Math.PI;
const _dod = S.dodatkoweOsoby;
let tPop = performance.now();
S.dodatkoweOsoby = function (i, dt) { const t = performance.now(); ruchInnych(Math.min(0.1, (t - tPop) / 1000)); tPop = t; return _dod(i, dt); };

/* ------------------------------------------------------------ znaczniki zadań: nad drzwiami i w pomieszczeniach */
const ZNACZ = new Map();             // id punktu -> { s: sprite, typ, y }
const MAT_ZN = {};
const KOL_ZN = { misja: '#c8102e', cel: '#2e7d32', zlecenie: '#e0a800' };
const WAGA_ZN = { misja: 3, cel: 2, zlecenie: 1 };
function matZnacznika(typ) {
  if (MAT_ZN[typ]) return MAT_ZN[typ];
  const c = document.createElement('canvas'); c.width = 128; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = KOL_ZN[typ];
  g.beginPath(); g.moveTo(44, 112); g.lineTo(84, 112); g.lineTo(64, 154); g.closePath(); g.fill();
  g.beginPath(); g.arc(64, 64, 54, 0, 7); g.fill();
  g.lineWidth = 9; g.strokeStyle = '#fff8e0'; g.stroke();
  g.fillStyle = typ === 'zlecenie' ? '#1e1a17' : '#fff';
  g.font = `700 ${typ === 'misja' ? 66 : 80}px ${S.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(typ === 'misja' ? '★' : typ === 'cel' ? '?' : '!', 64, 70);
  const t = new T.CanvasTexture(c);
  MAT_ZN[typ] = new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false });
  return MAT_ZN[typ];
}
// lista: [{id, typ: 'misja'|'cel'|'zlecenie'}]; pomieszczenia dostają też znacznik nad wejściem do budynku
S.znaczniki = function (lista) {
  const chce = new Map();
  const dodaj = (p, typ, wew) => {
    const o = chce.get(p.id);
    if (!o || WAGA_ZN[typ] > WAGA_ZN[o.typ]) chce.set(p.id, { p, typ, wew });
  };
  for (const z of lista || []) {
    const p = S.PUNKTY.find(q => q.id === z.id); if (!p || !KOL_ZN[z.typ]) continue;
    dodaj(p, z.typ, !!p.obszar);
    if (p.obszar && S.WNETRZA && S.WNETRZA[p.obszar]) {
      const w = S.PUNKTY.find(q => q.id === S.WNETRZA[p.obszar].wejscie);
      if (w) dodaj(w, z.typ, false);
    }
  }
  for (const [id, o] of ZNACZ) {
    const c = chce.get(id);
    if (!c || c.typ !== o.typ) { S.scena.remove(o.s); ZNACZ.delete(id); }
  }
  for (const [id, c] of chce) {
    let o = ZNACZ.get(id);
    if (!o) {
      const sp = new T.Sprite(matZnacznika(c.typ));
      const k = c.wew ? 0.42 : 1.15;
      sp.scale.set(k, k * 1.25, 1);
      sp.renderOrder = 5;
      o = { s: sp, typ: c.typ, y: c.wew ? 2.05 : 3.6, faza: Math.random() * 6 };
      ZNACZ.set(id, o); S.scena.add(sp);
    }
    // przed drzwiami, trochę w stronę ulicy (punkty bywają przesuwane przy zmianie miasta)
    const d = c.wew ? 0 : 0.6;
    o.s.position.set(c.p.x + Math.sin(c.p.rot || 0) * d, o.y, c.p.z + Math.cos(c.p.rot || 0) * d);
  }
};
function ruchZnacznikow() {
  if (!ZNACZ.size) return;
  const t = performance.now() / 1000;
  for (const o of ZNACZ.values()) o.s.position.y = o.y + Math.sin(t * 2.2 + o.faza) * 0.09;
}
const _dod2 = S.dodatkoweOsoby;
S.dodatkoweOsoby = function (i, dt) { ruchZnacznikow(); return _dod2(i, dt); };
})();
