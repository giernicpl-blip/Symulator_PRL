/* =====================================================================
   swiat_g.js – oprawa graficzna „jak w słoneczny dzień na wsi”:
   niebo z chmurami, słońce wg pory dnia i roku, miękkie cienie, mgła,
   odbicia nieba w lakierze, tone mapping ACES, ustawienia jakości.
   (Roślinność i krajobraz: swiat_h.js, auta: swiat_i.js.)
   ===================================================================== */
(function () {
'use strict';
const S = window.Swiat, T = THREE, G = S.gracz;

/* ------------------------------------------------------------ jakość grafiki */
const JAKOSC = {
  wysoka:  { cien: 2048, trawa: 30000, las: 1.0, pr: 1.75, nazwa: 'wysoka' },
  srednia: { cien: 1024, trawa: 11000, las: 0.6, pr: 1.25, nazwa: 'średnia' },
  niska:   { cien: 0,    trawa: 0,     las: 0.3, pr: 1.0,  nazwa: 'niska' },
};
S.JAKOSC = JAKOSC;
function poczatkowa() {
  try { const z = localStorage.getItem('prl_grafika'); if (JAKOSC[z]) return z; } catch (e) { /* nic */ }
  const dotyk = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  const slaby = (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 4) <= 3;
  return dotyk ? (slaby ? 'niska' : 'srednia') : 'wysoka';
}
S.jakoscG = poczatkowa();
S.q = () => JAKOSC[S.jakoscG];

/* ------------------------------------------------------------ niebo i chmury (jeden shader) */
const NIEBO_V = `
varying vec3 vDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const NIEBO_F = `
uniform vec3 uZenit, uHoryzont, uDol, uSlonce, uSlonceKol, uChmJasna, uChmCien;
uniform float uCzas, uPokrycie, uNoc, uMgla, uMiekkosc;
varying vec3 vDir;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float szum(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5; mat2 r = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) { v += a * szum(p); p = r * p; a *= 0.5; }
  return v;
}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 kol = h > 0.0 ? mix(uHoryzont, uZenit, pow(clamp(h, 0.0, 1.0), 0.45)) : mix(uHoryzont, uDol, clamp(-h * 5.0, 0.0, 1.0));
  float cs = max(dot(d, uSlonce), 0.0);
  kol += uSlonceKol * (0.16 * pow(cs, 5.0) + 0.45 * pow(cs, 70.0));
  kol += uSlonceKol * smoothstep(0.99955, 0.99985, cs) * 8.0 * (1.0 - uNoc);
  if (uNoc > 0.02 && h > 0.0) {
    vec2 g = floor(d.xz / (h + 0.35) * 260.0);
    float s = step(0.9982, hash(g)) * (0.5 + 0.5 * hash(g + 7.1));
    kol += vec3(s * uNoc * 0.9);
  }
  if (h > 0.0 && uPokrycie > 0.01) {
    vec2 p = d.xz / (h + 0.07) * 0.5 + vec2(uCzas * 0.0035, uCzas * 0.0012);
    vec2 q = vec2(fbm(p * 0.7), fbm(p * 0.7 + vec2(5.2, 1.3)));
    float n = fbm(p * 1.1 + q * 0.7);
    float prog = 1.0 - uPokrycie;
    float gest = smoothstep(prog, prog + uMiekkosc, n);
    vec2 ks = normalize(uSlonce.xz + vec2(1e-4));
    float n2 = fbm((p + ks * 0.06) * 1.1 + q * 0.7);
    float cien = clamp((n2 - n) * 5.0 + 0.45, 0.0, 1.0);
    vec3 ck = mix(uChmJasna, uChmCien, cien);
    ck = mix(ck, uChmCien * 0.85, smoothstep(prog + 0.1, prog + 0.45, n) * 0.55);
    ck += uSlonceKol * pow(cs, 6.0) * 0.5 * (1.0 - gest);
    kol = mix(kol, ck, gest * smoothstep(0.0, 0.07, h));
  }
  kol = mix(kol, uHoryzont, uMgla * (1.0 - smoothstep(0.0, 0.22, abs(h))));
  gl_FragColor = vec4(kol, 1.0);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`;
let NIEBO = null;
function zrobNiebo() {
  const U = {
    uZenit: { value: new T.Color('#2f6db8') }, uHoryzont: { value: new T.Color('#c9dcec') }, uDol: { value: new T.Color('#8a9a86') },
    uSlonce: { value: new T.Vector3(0, 1, 0) }, uSlonceKol: { value: new T.Color('#fff1d6') },
    uChmJasna: { value: new T.Color('#ffffff') }, uChmCien: { value: new T.Color('#a7b3c2') },
    uCzas: { value: 0 }, uPokrycie: { value: 0.42 }, uNoc: { value: 0 }, uMgla: { value: 0.35 }, uMiekkosc: { value: 0.22 },
  };
  const mat = new T.ShaderMaterial({ uniforms: U, vertexShader: NIEBO_V, fragmentShader: NIEBO_F, side: T.BackSide, depthWrite: false, fog: false });
  NIEBO = new T.Mesh(new T.SphereGeometry(1200, 32, 16), mat);
  NIEBO.frustumCulled = false; NIEBO.renderOrder = -100; NIEBO.name = 'niebo';
  S.niebo = NIEBO;
  S.scena.add(NIEBO);
}

/* ------------------------------------------------------------ pora dnia, pogoda */
const SWIT = [7.7, 7.0, 6.0, 5.0, 4.3, 3.9, 4.2, 4.9, 5.7, 6.5, 6.6, 7.5];
const ZMIERZCH = [15.9, 16.8, 17.7, 18.7, 19.6, 20.2, 20.1, 19.3, 18.1, 17.0, 16.0, 15.5];
const POLUDNIE = [16, 24, 35, 46, 56, 61, 59, 51, 40, 28, 18, 14];       // wysokość słońca w południe (°), 52°N
const czas = { godz: 13, mies: 7 };
const pogoda = { pokrycie: 0.4, szary: 0, smog: 0, zima: false, snieg: false, klucz: '' };
const _uc = S.ustawCzas;
S.ustawCzas = function (godz, mies) { czas.godz = godz; czas.mies = mies; return _uc(godz, mies); };
function los(n) { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); }
function ustawPogode(st) {
  const k = st.rok * 400 + st.mies * 32 + st.dzien_m;
  if (pogoda.klucz === k + '|' + (st.w_podrozy || st.miasto)) return;
  pogoda.klucz = k + '|' + (st.w_podrozy || st.miasto);
  const m = st.mies, r = los(k), r2 = los(k * 1.7 + 3);
  const zima = m === 12 || m <= 2;
  pogoda.zima = zima;
  if (zima) pogoda.pokrycie = 0.55 + r * 0.42;
  else if (m >= 5 && m <= 8) pogoda.pokrycie = 0.16 + r * 0.42 + (r2 > 0.85 ? 0.3 : 0);
  else pogoda.pokrycie = 0.3 + r * 0.5;
  pogoda.szary = Math.max(0, (pogoda.pokrycie - 0.62) / 0.35);       // pochmurno = szarzej i bez ostrych cieni
  pogoda.smog = (st.w_podrozy || st.miasto) === 'Katowice' ? 1 : 0;
  const zimaStulecia = (st.rok === 1978 && m === 12) || (st.rok === 1979 && m <= 2);
  pogoda.snieg = (zima || zimaStulecia) && (zimaStulecia || st.dzien_m % 3 !== 0);
  if (pogoda.snieg) { pogoda.pokrycie = Math.max(pogoda.pokrycie, 0.9); pogoda.szary = 1; }
}
S.pogoda = pogoda;

// kierunek do słońca: wschód = +x, południe = +z
const kSlonce = new T.Vector3();
function slonce() {
  const m = czas.mies - 1, w = SWIT[m], z = ZMIERZCH[m];
  const f = (czas.godz - w) / (z - w);
  const el = Math.sin(Math.PI * Math.max(-0.08, Math.min(1.08, f))) * POLUDNIE[m] * Math.PI / 180;
  const az = Math.PI * (f - 0.5) * 1.15;
  kSlonce.set(-Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
  return { el, f };
}

/* ------------------------------------------------------------ kolory nieba w ciągu dnia */
const C = (h) => new T.Color(h);
const PAL = {
  dzien:   { zen: C('#2a66b4'), hor: C('#c7dbee'), dol: C('#7d8c78'), sl: C('#fff2d9'), chJ: C('#ffffff'), chC: C('#a2afbf'), mg: C('#c3d4e3') },
  pochm:   { zen: C('#7d8b9a'), hor: C('#bcc4cc'), dol: C('#7a8078'), sl: C('#e8e8e6'), chJ: C('#dfe3e8'), chC: C('#8d96a1'), mg: C('#b4bcc4') },
  zachod:  { zen: C('#3b5486'), hor: C('#f0a36a'), dol: C('#6a5a50'), sl: C('#ffb36b'), chJ: C('#ffcf9e'), chC: C('#8a6f7a'), mg: C('#d9a888') },
  noc:     { zen: C('#0c1736'), hor: C('#3a3f56'), dol: C('#1a1d26'), sl: C('#7d92c4'), chJ: C('#4a5470'), chC: C('#262c3e'), mg: C('#2a3450') },
  smog:    { zen: C('#8a8a7e'), hor: C('#b9b19a'), dol: C('#6e6a5c'), sl: C('#f0dcb0'), chJ: C('#d8d2c0'), chC: C('#8f897a'), mg: C('#aea68e') },
};
const CIEPLY = new T.Color('#fff4e4');
const KSIEZYC = new T.Color('#a8bce8'), NIEBO_NOC = new T.Color('#8496c4'), ZIEMIA_NOC = new T.Color('#34363e');
const KIER_KS = new T.Vector3(-0.35, 0.78, -0.5).normalize();
const tmp = {}; for (const k of Object.keys(PAL.dzien)) tmp[k] = new T.Color();
function mieszaj(wynik, a, b, t) { for (const k of Object.keys(wynik)) wynik[k].copy(a[k]).lerp(b[k], t); }
const P1 = {}, P2 = {}; for (const k of Object.keys(PAL.dzien)) { P1[k] = new T.Color(); P2[k] = new T.Color(); }

/* ------------------------------------------------------------ światło, cienie, mgła – co klatkę */
let czasChmur = 0, ostOdb = '';
const _sw = S.swiatloWnetrza;
S.swiatloWnetrza = function (L, niebo) {
  if (_sw) _sw(L, niebo);
  klatka(L);
};
function klatka(L) {
  if (!NIEBO) return;
  const R = S.renderer, sc = S.scena, sl = S.slonce, hemi = S.hemi;
  const { el } = slonce();
  const zm = S.akt.zmierzch;                       // 0..1 – zachód/świt
  const noc = 1 - L;
  // paleta: dzień -> pochmurno/smog -> zachód -> noc
  mieszaj(P1, PAL.dzien, pogoda.smog ? PAL.smog : PAL.pochm, pogoda.smog ? 0.75 : Math.min(1, pogoda.szary));
  mieszaj(P2, P1, PAL.zachod, Math.min(0.85, zm * (1 - pogoda.szary * 0.6)));
  mieszaj(tmp, P2, PAL.noc, Math.min(1, noc * 1.05));
  const U = NIEBO.material.uniforms;
  U.uZenit.value.copy(tmp.zen); U.uHoryzont.value.copy(tmp.mg); U.uDol.value.copy(tmp.dol);
  U.uSlonceKol.value.copy(tmp.sl).multiplyScalar(1 - pogoda.szary * 0.8);
  U.uChmJasna.value.copy(tmp.chJ); U.uChmCien.value.copy(tmp.chC);
  U.uSlonce.value.copy(kSlonce);
  czasChmur += 1 / 60;
  U.uCzas.value = czasChmur + czas.godz * 60;
  U.uPokrycie.value = pogoda.pokrycie; U.uMiekkosc.value = 0.18 + pogoda.szary * 0.25;
  U.uNoc.value = Math.max(0, noc - 0.25) / 0.75 * (1 - pogoda.pokrycie * 0.8);
  U.uMgla.value = 0.35 + pogoda.szary * 0.35 + pogoda.smog * 0.4;
  NIEBO.position.copy(S.kamera.position);
  NIEBO.visible = !S.wnetrze;
  // tło (gdy niebo niewidoczne, np. we wnętrzach) i mgła
  sc.background.copy(tmp.mg).convertLinearToSRGB();
  sc.fog.color.copy(tmp.mg);
  if (!S.wnetrze) {
    const daleko = pogoda.smog ? 300 : (950 - pogoda.szary * 420);
    sc.fog.near = pogoda.smog ? 20 : 60; sc.fog.far = daleko * (0.45 + 0.55 * L);
    // światła
    const nadHoryzontem = Math.max(0, Math.sin(el));
    const sila = Math.min(1, nadHoryzontem * 3.2) * (1 - pogoda.szary * 0.72);
    // noc: księżyc (chłodne światło z cieniami) i poświata nieba – ciemno, ale widać drogę
    const ksiezyc = noc * (1 - pogoda.szary * 0.55);
    const dzienne = 0.05 + 2.0 * sila * L, nocne = 0.55 * ksiezyc;
    const sloneczne = el > 0.02 && dzienne > nocne;
    sl.intensity = Math.max(dzienne, nocne);
    if (sloneczne) sl.color.copy(tmp.sl); else sl.color.copy(KSIEZYC);
    hemi.intensity = 0.1 + 0.72 * L + pogoda.szary * 0.3 * L + 0.52 * noc;
    hemi.color.copy(tmp.zen).lerp(tmp.mg, 0.8).lerp(CIEPLY, 0.45 * L).lerp(NIEBO_NOC, noc * 0.85);
    hemi.groundColor.set(pogoda.zima ? '#8e939a' : '#5e5a44');
    hemi.groundColor.multiplyScalar(0.45 + 0.55 * L).lerp(ZIEMIA_NOC, noc * 0.7);
    pozycjaCieni(sloneczne ? kSlonce : KIER_KS);
    R.toneMappingExposure = 1.0 + 0.18 * noc;
    if (S.nocneLampy) S.nocneLampy(noc);
  } else {
    // wnętrza: dawne natężenia (sprzed nowego oświetlenia) razy współczynnik
    hemi.intensity = Math.max(hemi.intensity * 1.9, 0.75); sl.intensity = Math.max(sl.intensity * 2.2, 0.35);
    if (S.nocneLampy) S.nocneLampy(0);
    hemi.color.set('#f2efe6'); hemi.groundColor.set('#6b6152'); sl.color.set('#fff1dc');
    R.toneMappingExposure = 1.05;
    pozycjaCieni(new T.Vector3(0.3, 0.9, 0.2).normalize());
  }
  // odbicia nieba w lakierze – co godzinę gry lub przy zmianie pogody
  const ko = Math.floor(czas.godz) + '|' + pogoda.klucz + '|' + (S.wnetrze ? 'w' : 'z');
  if (ko !== ostOdb) { ostOdb = ko; odbicia(); }
}
function pozycjaCieni(kier) {
  const sl = S.slonce, q = S.q();
  const zasieg = 60, texel = (zasieg * 2) / (q.cien || 1024);
  const cx = Math.round(G.x / texel) * texel, cz = Math.round(G.z / texel) * texel;
  sl.target.position.set(cx, 0, cz);
  sl.position.set(cx + kier.x * 160, kier.y * 160, cz + kier.z * 160);
  sl.target.updateMatrixWorld();
}

/* ------------------------------------------------------------ odbicia (PMREM z nieba) */
let pmrem = null, envRT = null, scenaNieba = null;
function odbicia() {
  if (!NIEBO || !S.renderer) return;
  try {
    if (!pmrem) { pmrem = new T.PMREMGenerator(S.renderer); scenaNieba = new T.Scene(); }
    const kopia = new T.Mesh(NIEBO.geometry, NIEBO.material);
    scenaNieba.add(kopia);
    const rt = pmrem.fromScene(scenaNieba, 0.02, 1, 2500);
    scenaNieba.remove(kopia);
    if (envRT) envRT.dispose();
    envRT = rt;
    S.scena.environment = rt.texture;
  } catch (e) { console.error('odbicia', e); }
}

/* ------------------------------------------------------------ cienie: kto rzuca, kto przyjmuje */
const WYLACZ = new Set(['niebo']);
function wnetrzeObiektu(o) {
  for (let p = o; p; p = p.parent) if (p.userData && p.userData.wnetrze) return true;
  return false;
}
S.ustawCienie = function (korzen) {
  const q = S.q();
  (korzen || S.scena).traverse(o => {
    if (!o.isMesh || WYLACZ.has(o.name)) return;
    if (o.userData.bezCienia) { o.castShadow = false; o.receiveShadow = !!o.userData.przyjmuje; return; }
    if (wnetrzeObiektu(o)) { o.castShadow = false; o.receiveShadow = false; return; }
    const m = [].concat(o.material)[0];
    if (m && (m.isMeshBasicMaterial || m.isShaderMaterial || m.isSpriteMaterial)) { o.castShadow = false; o.receiveShadow = false; return; }
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const b = o.geometry.boundingBox;
    const plaski = b && (b.max.y - b.min.y) < 0.08 && !o.isInstancedMesh;
    o.receiveShadow = true;
    o.castShadow = q.cien > 0 && !plaski;
  });
};

/* ------------------------------------------------------------ renderer i start */
function ustawRenderer() {
  const R = S.renderer, q = S.q();
  R.outputEncoding = T.sRGBEncoding;
  R.toneMapping = T.ACESFilmicToneMapping;
  R.toneMappingExposure = 1.0;
  R.shadowMap.enabled = q.cien > 0;
  R.shadowMap.type = T.PCFSoftShadowMap;
  const sl = S.slonce;
  sl.castShadow = q.cien > 0;
  sl.shadow.mapSize.set(q.cien || 512, q.cien || 512);
  const c = sl.shadow.camera;
  c.left = -60; c.right = 60; c.top = 60; c.bottom = -60; c.near = 5; c.far = 420;
  c.updateProjectionMatrix();
  sl.shadow.bias = -0.0006; sl.shadow.normalBias = 0.035;
  if (!sl.target.parent) S.scena.add(sl.target);
  S.kamera.far = 2600; S.kamera.updateProjectionMatrix();
  S.scena.fog.near = 45; S.scena.fog.far = 480;
}
// tekstury z płótna/zdjęć utworzone przed wczytaniem grafika.js (gdyby jakieś były) – na sRGB
function koloryTekstur(korzen) {
  (korzen || S.scena).traverse(o => {
    if (!o.material) return;
    for (const m of [].concat(o.material)) for (const k of ['map', 'emissiveMap']) {
      const t = m[k];
      if (t && t.encoding !== T.sRGBEncoding && !t.isRenderTargetTexture && !t.prlDane) { t.encoding = T.sRGBEncoding; m.needsUpdate = true; }
    }
  });
}
S.koloryTekstur = koloryTekstur;

const _init = S.init;
S.init = async function (k) {
  await _init(k);
  try {
    ustawRenderer();
    for (const W of Object.values(S.WNETRZA || {})) if (W.g) W.g.userData.wnetrze = true;
    zrobNiebo();
    if (S.zrobKrajobraz) S.zrobKrajobraz();      // swiat_h.js
    S.scal();
    koloryTekstur();
    S.ustawCienie();
    odbicia();
  } catch (e) { console.error('grafika', e); }
};
// po zmianie miasta (podróż) i po dekoracjach – nowe obiekty dostają cienie
const _um = S.ustawMiasto;
S.ustawMiasto = function (m, z, w) {
  const r = _um(m, z, w);
  if (NIEBO) { koloryTekstur(); S.ustawCienie(); }
  return r;
};
const _stan = S.stan;
let ileDyn = -1;
S.stan = function (st) {
  ustawPogode(st);
  const r = _stan(st);
  if (NIEBO && S.dyn && S.dyn.children.length !== ileDyn) { ileDyn = S.dyn.children.length; S.ustawCienie(S.dyn); }
  if (S.poraKrajobrazu) S.poraKrajobrazu(st);
  return r;
};

/* ------------------------------------------------------------ automatyczne obniżenie jakości */
const pomiar = { t: 0, n: 0, suma: 0, ost: performance.now(), zrobione: false };
function mierz() {
  const t = performance.now(), dt = t - pomiar.ost; pomiar.ost = t;
  if (pomiar.zrobione || window.PRL_BEZ_AUTOGRAFIKI || S.demo || !S.aktywny || document.hidden || dt > 250) return;
  pomiar.suma += dt; pomiar.n++;
  if (pomiar.n < 240) return;
  const sr = pomiar.suma / pomiar.n; pomiar.n = 0; pomiar.suma = 0;
  const pr = S.jakosc ? S.jakosc.pr() : 1;
  if (sr > 42 && pr <= 1.01) {
    const nast = S.jakoscG === 'wysoka' ? 'srednia' : S.jakoscG === 'srednia' ? 'niska' : null;
    if (!nast) { pomiar.zrobione = true; return; }
    S.ustawGrafike(nast);
    if (S.onAutoGrafika) S.onAutoGrafika(JAKOSC[nast].nazwa);
  }
}
const _dodO = S.dodatkoweOsoby;
S.dodatkoweOsoby = function (i, dt) { mierz(); return _dodO ? _dodO(i, dt) : i; };

/* ------------------------------------------------------------ zmiana jakości w trakcie gry */
S.ustawGrafike = function (nazwa) {
  if (!JAKOSC[nazwa]) return;
  S.jakoscG = nazwa;
  try { localStorage.setItem('prl_grafika', nazwa); } catch (e) { /* nic */ }
  const R = S.renderer, q = S.q();
  R.shadowMap.enabled = q.cien > 0;
  S.slonce.castShadow = q.cien > 0;
  if (q.cien > 0) {
    S.slonce.shadow.mapSize.set(q.cien, q.cien);
    if (S.slonce.shadow.map) { S.slonce.shadow.map.dispose(); S.slonce.shadow.map = null; }
  }
  R.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pr));
  if (S.jakoscKrajobrazu) S.jakoscKrajobrazu(q);
  S.ustawCienie();
  S.scena.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
};
})();
