/* =====================================================================
   swiat_j.js – oprawa „filmowa”, realistyczna:
   • scena renderowana do bufora HDR (z wygładzaniem MSAA),
   • bloom (poświata świateł, okien, słońca), promienie słoneczne,
   • tone mapping ACES + korekcja kolorów (ciepłe światła, turkusowe cienie),
     kontrast, nasycenie, winieta, delikatna aberracja i ziarno filmu,
   • materiały PBR zamiast płaskich (szyby bloków odbijają niebo, mokry asfalt
     z kałużami po deszczu, lakier aut z warstwą bezbarwną).
   Jakość: wysoka – wszystko; średnia – lżejszy postprocessing; niska – wyłączone.
   ===================================================================== */
(function () {
'use strict';
const S = window.Swiat, T = THREE;

const UST = {
  wysoka:  { msaa: 4, bloomDziel: 2, poziomy: 5, promienie: true, ca: 0.45, ziarno: 0.022, pbr: true, odbicia: 2 },
  srednia: { msaa: 0, bloomDziel: 4, poziomy: 4, promienie: true, ca: 0.0, ziarno: 0.016, pbr: false },
};
const ust = () => (window.PRL_BEZ_FX ? null : UST[S.jakoscG] || null);

/* ------------------------------------------------------------ pełnoekranowe przebiegi */
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const kamQ = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const scQ = new T.Scene();
const quad = new T.Mesh(new T.PlaneGeometry(2, 2));
quad.frustumCulled = false; scQ.add(quad);
function shader(fs, u) {
  return new T.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, fog: false });
}
const NAGL = 'varying vec2 vUv; uniform sampler2D t; uniform vec2 px; vec3 s(float x, float y) { return texture2D(t, vUv + vec2(x, y) * px).rgb; }\n';

// jasne miejsca (miękki próg) + pierwsze zmniejszenie
const M_JASNE = shader(NAGL + `
uniform float prog;
void main() {
  vec3 c = (s(-1.0, -1.0) + s(1.0, -1.0) + s(-1.0, 1.0) + s(1.0, 1.0)) * 0.25;
  c = min(c, vec3(30.0));
  float l = max(c.r, max(c.g, c.b)), k = prog * 0.5 + 1e-4;
  float m = clamp(l - prog + k, 0.0, 2.0 * k); m = m * m / (4.0 * k);
  c *= max(m, l - prog) / max(l, 1e-4);
  gl_FragColor = vec4(c, 1.0);
}`, { t: { value: null }, px: { value: new T.Vector2() }, prog: { value: 1 } });
const M_DOL = shader(NAGL + `
void main() { gl_FragColor = vec4((s(0.0, 0.0) * 4.0 + s(-1.0, -1.0) + s(1.0, -1.0) + s(-1.0, 1.0) + s(1.0, 1.0)) / 8.0, 1.0); }`,
{ t: { value: null }, px: { value: new T.Vector2() } });
const M_GORA = shader(NAGL + `
uniform sampler2D tDod;
void main() {
  vec3 c = s(-1.0, -1.0) + s(1.0, -1.0) + s(-1.0, 1.0) + s(1.0, 1.0) + 2.0 * (s(0.0, -1.0) + s(0.0, 1.0) + s(-1.0, 0.0) + s(1.0, 0.0)) + 4.0 * s(0.0, 0.0);
  gl_FragColor = vec4(c / 16.0 + texture2D(tDod, vUv).rgb, 1.0);
}`, { t: { value: null }, tDod: { value: null }, px: { value: new T.Vector2() } });
// promienie słońca: rozmycie promieniste jasnych miejsc w stronę słońca
const M_PROM = shader(`
varying vec2 vUv; uniform sampler2D t; uniform vec2 sl; uniform float asp;
void main() {
  const int N = 36;
  vec2 krok = (vUv - sl) / float(N) * 0.92, uv = vUv;
  float w = 1.0; vec3 suma = vec3(0.0);
  for (int i = 0; i < N; i++) {
    uv -= krok;
    vec2 d = (uv - sl) * vec2(asp, 1.0);
    suma += texture2D(t, uv).rgb * w * exp(-dot(d, d) * 5.0);
    w *= 0.955;
  }
  gl_FragColor = vec4(suma / float(N), 1.0);
}`, { t: { value: null }, sl: { value: new T.Vector2() }, asp: { value: 1 } });
// końcowe złożenie: bloom, promienie, ACES, korekcja kolorów, winieta, ziarno
const M_KONIEC = shader(`
varying vec2 vUv;
uniform sampler2D tSc, tBl, tPr;
uniform vec2 px, rozm;
uniform float ekspo, bloom, prom, ca, ziarno, fxaa, czas, cieplo, noc, nasyc, kontrast, winieta, split, mokro;
uniform vec3 promKol;
float luma(vec3 c) { float l = dot(c, vec3(0.299, 0.587, 0.114)); return l / (1.0 + l); }
vec3 fxaaF(vec2 uv) {
  vec3 nw = texture2D(tSc, uv + vec2(-1.0, -1.0) * px).rgb, ne = texture2D(tSc, uv + vec2(1.0, -1.0) * px).rgb;
  vec3 sw = texture2D(tSc, uv + vec2(-1.0, 1.0) * px).rgb, se = texture2D(tSc, uv + vec2(1.0, 1.0) * px).rgb;
  vec3 m = texture2D(tSc, uv).rgb;
  float lNW = luma(nw), lNE = luma(ne), lSW = luma(sw), lSE = luma(se), lM = luma(m);
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
  float red = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0);
  float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
  dir = clamp(dir * rcp, vec2(-8.0), vec2(8.0)) * px;
  vec3 A = 0.5 * (texture2D(tSc, uv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tSc, uv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 B = A * 0.5 + 0.25 * (texture2D(tSc, uv - dir * 0.5).rgb + texture2D(tSc, uv + dir * 0.5).rgb);
  float lB = luma(B);
  return (lB < lMin || lB > lMax) ? A : B;
}
vec3 rrt(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 aces(vec3 c) {
  const mat3 WE = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 WY = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  c *= ekspo / 0.6;
  return clamp(WY * rrt(WE * c), 0.0, 1.0);
}
vec3 doSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
float hash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
void main() {
  vec2 uv = vUv, od = uv - 0.5;
  float r2 = dot(od, od);
  vec3 c = fxaa > 0.5 ? fxaaF(uv) : texture2D(tSc, uv).rgb;
  if (ca > 0.0) {                                  // aberracja chromatyczna – tylko przy brzegach kadru
    vec2 o = od * r2 * ca * 0.02;
    c.r = texture2D(tSc, uv - o).r; c.b = texture2D(tSc, uv + o).b;
  }
  c += texture2D(tBl, uv).rgb * bloom;
  c += texture2D(tPr, uv).rgb * promKol * prom;
  c = aces(c);
  // balans bieli: złota godzina / chłodna noc
  c *= mix(vec3(1.0), vec3(1.07, 1.0, 0.88), cieplo);
  c *= mix(vec3(1.0), vec3(0.88, 0.97, 1.1), noc * 0.65);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // nasycenie (mocniej dla mało nasyconych barw – „vibrance”)
  float nas = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  c = mix(vec3(l), c, nasyc + (1.0 - nas) * 0.12);
  // dzielone tonowanie: turkusowe cienie, ciepłe światła
  c += split * (vec3(-0.012, 0.022, 0.036) * (1.0 - smoothstep(0.0, 0.45, l)) + vec3(0.045, 0.018, -0.022) * smoothstep(0.5, 1.0, l));
  vec3 s = doSRGB(clamp(c, 0.0, 1.0));
  s = mix(s, s * s * (3.0 - 2.0 * s), kontrast);     // krzywa S
  s *= 1.0 - winieta * smoothstep(0.12, 0.62, r2 * 1.35);
  float n = hash(uv * rozm + fract(czas) * 61.0) - 0.5;
  s += n * (ziarno + 0.004);                          // ziarno filmu + dithering (bez pasów na niebie)
  gl_FragColor = vec4(s, 1.0);
}`, {
  tSc: { value: null }, tBl: { value: null }, tPr: { value: null }, px: { value: new T.Vector2() }, rozm: { value: new T.Vector2() },
  ekspo: { value: 1 }, bloom: { value: 0.3 }, prom: { value: 0 }, ca: { value: 0 }, ziarno: { value: 0.02 }, fxaa: { value: 0 }, czas: { value: 0 },
  cieplo: { value: 0.2 }, noc: { value: 0 }, nasyc: { value: 1.12 }, kontrast: { value: 0.22 }, winieta: { value: 0.32 }, split: { value: 1 }, mokro: { value: 0 },
  promKol: { value: new T.Color('#fff1d6') },
});

/* ------------------------------------------------------------ odbicia w mokrej nawierzchni (lustro płaszczyzny y = 0) */
const ODB = { rt: null, kam: new T.PerspectiveCamera(), U: { tOdb: { value: null }, mOdb: { value: new T.Matrix4() }, uOdbSila: { value: 0 } },
  ciecie: [new T.Plane(new T.Vector3(0, 1, 0), -0.04)], cel: new T.Vector3(), kier: new T.Vector3(), gora: new T.Vector3() };
const BIAS = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
function renderOdbicia(render, R, u) {
  const w = Math.max(2, Math.round(B.w / u.odbicia)), h = Math.max(2, Math.round(B.h / u.odbicia));
  if (!ODB.rt || ODB.rt.width !== w || ODB.rt.height !== h) {
    if (ODB.rt) ODB.rt.dispose();
    ODB.rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: true, stencilBuffer: false });
    ODB.rt.texture.generateMipmaps = false;
  }
  const c = S.kamera, k = ODB.kam;
  c.updateMatrixWorld();
  k.fov = c.fov; k.aspect = c.aspect; k.near = c.near; k.far = c.far; k.updateProjectionMatrix();
  k.position.set(c.position.x, -c.position.y, c.position.z);
  c.getWorldDirection(ODB.kier); ODB.kier.y = -ODB.kier.y;
  ODB.gora.set(0, 1, 0).applyQuaternion(c.quaternion); ODB.gora.y = -ODB.gora.y;
  k.up.copy(ODB.gora);
  k.lookAt(ODB.cel.copy(k.position).add(ODB.kier));
  k.updateMatrixWorld(); k.matrixWorldInverse.copy(k.matrixWorld).invert();
  ODB.U.mOdb.value.copy(BIAS).multiply(k.projectionMatrix).multiply(k.matrixWorldInverse);
  const stareCiecie = R.clippingPlanes, sc = S.scena;
  R.clippingPlanes = ODB.ciecie;
  const neb = S.niebo; if (neb) neb.position.copy(k.position);
  R.setRenderTarget(ODB.rt); render(sc, k);
  if (neb) neb.position.copy(c.position);
  R.clippingPlanes = stareCiecie;
  ODB.U.tOdb.value = ODB.rt.texture;
}
// wstrzyknięcie odbić do materiału nawierzchni (asfalt, chodnik)
function mokraNawierzchnia(m) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tOdb = ODB.U.tOdb; sh.uniforms.mOdb = ODB.U.mOdb; sh.uniforms.uOdbSila = ODB.U.uOdbSila;
    sh.vertexShader = 'uniform mat4 mOdb;\nvarying vec4 vOdb;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vOdb = mOdb * modelMatrix * vec4(transformed, 1.0);');
    sh.fragmentShader = 'uniform sampler2D tOdb;\nuniform float uOdbSila;\nvarying vec4 vOdb;\n' + sh.fragmentShader.replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', `
  if (uOdbSila > 0.001) {
    vec2 uvO = vOdb.xy / vOdb.w;
    float zm = fract(sin(dot(floor(gl_FragCoord.xy * 0.5), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    uvO.x += zm * 0.004 * roughnessFactor;                                  // drobne zmarszczki wody
    vec3 odb = texture2D(tOdb, uvO).rgb;
    float fr = 0.03 + 0.97 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0);
    float gl = clamp(1.0 - roughnessFactor * 1.25, 0.0, 1.0);
    outgoingLight = mix(outgoingLight, odb, clamp(0.12 + fr * 0.9, 0.0, 1.0) * gl * uOdbSila);
    if (uOdbSila > 9.0) outgoingLight = odb;
  }
  gl_FragColor = vec4( outgoingLight, diffuseColor.a );`);
  };
  m.customProgramCacheKey = () => 'prl-mokro';
}

/* ------------------------------------------------------------ bufory */
const B = { w: 0, h: 0, klucz: '', sc: null, jas: [], gora: [], prom: null, czarny: null };
function cel(w, h, typ, msaa, glebia) {
  const o = { type: typ, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: !!glebia, stencilBuffer: false };
  let r;
  if (msaa && T.WebGLMultisampleRenderTarget) { r = new T.WebGLMultisampleRenderTarget(w, h, o); r.samples = msaa; } else r = new T.WebGLRenderTarget(w, h, o);
  r.texture.generateMipmaps = false;
  return r;
}
function zwolnij() {
  for (const r of [B.sc, B.prom, ...B.jas, ...B.gora]) if (r) r.dispose();
  B.sc = B.prom = null; B.jas = []; B.gora = [];
}
const vRoz = new T.Vector2();
function bufory(R, u) {
  R.getDrawingBufferSize(vRoz);
  const w = Math.max(2, vRoz.x | 0), h = Math.max(2, vRoz.y | 0);
  const klucz = w + 'x' + h + '|' + S.jakoscG;
  if (klucz === B.klucz) return;
  zwolnij(); B.klucz = klucz; B.w = w; B.h = h;
  const typ = T.HalfFloatType;
  B.sc = cel(w, h, typ, u.msaa, true);
  let bw = Math.max(1, Math.round(w / u.bloomDziel)), bh = Math.max(1, Math.round(h / u.bloomDziel));
  for (let i = 0; i < u.poziomy; i++) { B.jas.push(cel(bw, bh, typ)); bw = Math.max(1, bw >> 1); bh = Math.max(1, bh >> 1); }
  for (let i = 0; i < u.poziomy - 1; i++) B.gora.push(cel(B.jas[i].width, B.jas[i].height, typ));
  B.prom = cel(B.jas[Math.min(1, u.poziomy - 1)].width, B.jas[Math.min(1, u.poziomy - 1)].height, typ);
  if (!B.czarny) { B.czarny = new T.DataTexture(new Uint8Array(4), 1, 1, T.RGBAFormat); B.czarny.needsUpdate = true; }
}

/* ------------------------------------------------------------ czy karta graficzna to udźwignie */
let wsparcie = null;
function obsluguje(R) {
  if (wsparcie !== null) return wsparcie;
  try {
    wsparcie = !!(R.capabilities.isWebGL2 && (R.extensions.get('EXT_color_buffer_float') || R.extensions.get('EXT_color_buffer_half_float')));
  } catch (e) { wsparcie = false; }
  return wsparcie;
}
S.fxAktywny = () => !!(S.renderer && ust() && obsluguje(S.renderer));
function ustawToneMapping() {
  const R = S.renderer; if (!R) return;
  const fx = S.fxAktywny();
  const tm = fx ? T.NoToneMapping : T.ACESFilmicToneMapping;     // przy FX tone mapping robi ostatni przebieg
  if (R.toneMapping !== tm) {
    R.toneMapping = tm;
    S.scena.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
  }
  if (!fx) zwolnij();
}

/* ------------------------------------------------------------ stan sceny -> parametry obrazu */
const vSl = new T.Vector3(), vKam = new T.Vector3();
function parametry(u) {
  const U = M_KONIEC.uniforms, L = S.akt ? S.akt.L : 1, noc = 1 - L, p = S.pogoda || {};
  const zm = S.akt ? S.akt.zmierzch : 0, szary = p.szary || 0, wn = !!S.wnetrze;
  U.ekspo.value = S.renderer.toneMappingExposure;
  U.cieplo.value = wn ? 0.35 : Math.min(1, 0.32 * L * (1 - szary) + zm * 0.9 * (1 - szary * 0.6));
  U.noc.value = wn ? 0 : noc;
  U.nasyc.value = wn ? 1.08 : 1.2 - szary * 0.14 - (p.smog ? 0.12 : 0);
  U.kontrast.value = wn ? 0.2 : 0.34 - szary * 0.1;
  U.split.value = wn ? 0.5 : 1.0;
  U.winieta.value = 0.34;
  U.ca.value = u.ca; U.ziarno.value = u.ziarno; U.fxaa.value = u.msaa ? 0 : 1;
  U.czas.value = performance.now() / 1000;
  // bloom: w dzień tylko naprawdę jasne miejsca, w nocy świecą lampy i okna
  M_JASNE.uniforms.prog.value = wn ? 1.4 : 1.15 - noc * 0.72;
  U.bloom.value = wn ? 0.22 : 0.3 + noc * 0.95 + szary * 0.1;
  // promienie słońca
  U.prom.value = 0;
  if (u.promienie && !wn && S.niebo && S.niebo.visible) {
    const NU = S.niebo.material.uniforms;
    vSl.copy(NU.uSlonce.value);
    S.kamera.getWorldDirection(vKam);
    const przod = vKam.dot(vSl);
    if (vSl.y > -0.02 && przod > 0.05) {
      const pkt = vSl.clone().multiplyScalar(1000).add(S.kamera.position).project(S.kamera);
      M_PROM.uniforms.sl.value.set(pkt.x * 0.5 + 0.5, pkt.y * 0.5 + 0.5);
      U.prom.value = (0.9 + zm * 1.2) * Math.min(1, przod * 2.2) * (1 - szary * 0.85) * Math.min(1, L * 1.6) * Math.min(1, (vSl.y + 0.02) * 12);
      U.promKol.value.copy(NU.uSlonceKol.value);
    }
  }
  if (S.fxNadpisz) for (const [k, v] of Object.entries(S.fxNadpisz)) { if (U[k]) U[k].value = v; else if (k === 'prog') M_JASNE.uniforms.prog.value = v; }
}

/* ------------------------------------------------------------ renderowanie klatki */
function przebieg(render, R, mat, docel) { quad.material = mat; R.setRenderTarget(docel); render(scQ, kamQ); }
S.fxRender = function (render, sc, cam) {
  if (sc !== S.scena || cam !== S.kamera) return false;
  const u = ust(), R = S.renderer;
  if (!u || !obsluguje(R)) return false;
  if (R.toneMapping !== T.NoToneMapping) ustawToneMapping();
  try {
    bufory(R, u);
    parametry(u);
    const stary = R.getRenderTarget();
    // 0) odbicia w mokrej nawierzchni
    const silaOdb = u.odbicia && !S.wnetrze ? (window.PRL_ODB_TEST ? 10 : ODB.mokro) : 0;
    ODB.U.uOdbSila.value = silaOdb;
    let autoCien = R.shadowMap.autoUpdate;
    if (silaOdb > 0.02) { renderOdbicia(render, R, u); R.shadowMap.autoUpdate = false; }
    else if (!ODB.U.tOdb.value) ODB.U.tOdb.value = B.czarny;
    // 1) scena do HDR
    R.setRenderTarget(B.sc); render(sc, cam);
    R.shadowMap.autoUpdate = autoCien;
    // 2) bloom: jasne miejsca -> piramida w dół -> w górę z sumowaniem
    const J = B.jas, G = B.gora, n = J.length;
    M_JASNE.uniforms.t.value = B.sc.texture; M_JASNE.uniforms.px.value.set(1 / B.w, 1 / B.h);
    przebieg(render, R, M_JASNE, J[0]);
    for (let i = 1; i < n; i++) { M_DOL.uniforms.t.value = J[i - 1].texture; M_DOL.uniforms.px.value.set(1 / J[i - 1].width, 1 / J[i - 1].height); przebieg(render, R, M_DOL, J[i]); }
    let wyzej = J[n - 1];
    for (let i = n - 2; i >= 0; i--) {
      M_GORA.uniforms.t.value = wyzej.texture; M_GORA.uniforms.tDod.value = J[i].texture; M_GORA.uniforms.px.value.set(1 / wyzej.width, 1 / wyzej.height);
      przebieg(render, R, M_GORA, G[i]); wyzej = G[i];
    }
    const U = M_KONIEC.uniforms;
    U.tBl.value = G.length ? G[0].texture : J[0].texture;
    U.bloom.value /= n;
    // 3) promienie słońca
    if (U.prom.value > 0.01) {
      M_PROM.uniforms.t.value = J[Math.min(1, n - 1)].texture; M_PROM.uniforms.asp.value = B.w / B.h;
      przebieg(render, R, M_PROM, B.prom); U.tPr.value = B.prom.texture;
    } else U.tPr.value = B.czarny;
    // 4) złożenie na ekran
    U.tSc.value = window.PRL_POKAZ_ODB && ODB.rt ? ODB.rt.texture : B.sc.texture; U.px.value.set(1 / B.w, 1 / B.h); U.rozm.value.set(B.w, B.h);
    przebieg(render, R, M_KONIEC, stary);
    return true;
  } catch (e) {
    console.error('FX', e); window.PRL_BEZ_FX = true; R.shadowMap.autoUpdate = true; R.clippingPlanes = []; ODB.U.uOdbSila.value = 0; ustawToneMapping();
    return false;
  }
};

/* ------------------------------------------------------------ materiały PBR (jakość wysoka) */
const ZAMIANY = new Map();       // stary materiał (Lambert) -> nowy (Standard)
const SIATKI = [];               // [siatka, indeks w tablicy materiałów | -1, stary, nowy]
const DOMYSLNY_OBC = T.Material.prototype.onBeforeCompile;
const PRZEKAZ = ['map', 'emissiveMap', 'emissiveIntensity', 'opacity', 'transparent', 'visible', 'side', 'alphaTest', 'alphaMap', 'depthWrite', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits'];
let kaluze = null;
function teksturaKaluz() {
  if (kaluze) return kaluze;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#d0d0d0'; g.fillRect(0, 0, 256, 256);
  let z = 7; const r = () => { z = (z * 16807) % 2147483647; return z / 2147483647; };
  for (let i = 0; i < 9000; i++) { const v = 170 + r() * 85 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(r() * 256, r() * 256, 2, 2); }
  for (let i = 0; i < 7; i++) {                         // kałuże – miękkie plamy
    const x = r() * 256, y = r() * 256, rr = 14 + r() * 34;
    for (const [dx, dy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) {
      const gr = g.createRadialGradient(x + dx, y + dy, rr * 0.2, x + dx, y + dy, rr);
      gr.addColorStop(0, 'rgba(18,18,18,1)'); gr.addColorStop(0.7, 'rgba(30,30,30,0.85)'); gr.addColorStop(1, 'rgba(30,30,30,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x + dx, y + dy, rr * 1.4, rr, r() * 3, 0, 7); g.fill();
    }
  }
  kaluze = new T.CanvasTexture(c); kaluze.prlDane = true; kaluze.encoding = T.LinearEncoding;
  kaluze.wrapS = kaluze.wrapT = T.RepeatWrapping;
  return kaluze;
}
function rodzaj(m) {
  const M = S.M || {}, img = m.map && m.map.image;
  if (M.ulica && M.ulica.map && img === M.ulica.map.image) return 'asfalt';
  if (M.chodnik && M.chodnik.map && img === M.chodnik.map.image) return 'chodnik';
  if (m.userData.szyby) return 'elewacja';
  return 'inny';
}
const ASFALT = [], CHODNIK = [];
function zamien(stary) {
  let n = ZAMIANY.get(stary);
  if (n) return n;
  const r = rodzaj(stary);
  n = new T.MeshStandardMaterial({ roughness: 0.9, metalness: 0, envMapIntensity: 0.28 });
  n.name = stary.name; n.userData = stary.userData;
  n.color = stary.color; n.emissive = stary.emissive;                 // te same obiekty kolorów – zmiany pory roku działają dalej
  for (const k of PRZEKAZ) n[k] = stary[k];
  n.vertexColors = stary.vertexColors; n.fog = stary.fog; n.blending = stary.blending; n.depthTest = stary.depthTest;
  if (r === 'elewacja') { n.roughnessMap = stary.userData.szyby; n.roughness = 0.88; n.envMapIntensity = 0.5; }
  else if (r === 'asfalt') { n.roughness = 0.78; n.envMapIntensity = 0.35; n.userData = Object.assign({}, stary.userData, { asfalt: true }); ASFALT.push(n); mokraNawierzchnia(n); }
  else if (r === 'chodnik') { n.roughness = 0.86; n.envMapIntensity = 0.3; n.userData = Object.assign({}, stary.userData, { chodnik: true }); CHODNIK.push(n); mokraNawierzchnia(n); }
  // stary materiał przekazuje dalsze zmiany (np. tekstura śniegu, świecenie okien) do nowego
  for (const k of PRZEKAZ) Object.defineProperty(stary, k, { get: () => n[k], set: (v) => { n[k] = v; }, configurable: true });
  Object.defineProperty(stary, 'needsUpdate', { set: (v) => { if (v) n.needsUpdate = true; }, configurable: true });
  ZAMIANY.set(stary, n);
  return n;
}
function nadajeSie(m) {
  return m && m.isMeshLambertMaterial && m.onBeforeCompile === DOMYSLNY_OBC && !m.userData.bezPBR;
}
function ulepsz(korzen) {
  const u = ust();
  if (!u || !u.pbr || !S.renderer || !obsluguje(S.renderer)) return;
  (korzen || S.scena).traverse(o => {
    if (!o.isMesh || !o.material || o.userData.bezPBR) return;
    if (Array.isArray(o.material)) {
      o.material.forEach((m, i) => { if (nadajeSie(m)) { const n = zamien(m); o.material[i] = n; SIATKI.push([o, i, m, n]); } });
    } else if (nadajeSie(o.material)) { const m = o.material, n = zamien(m); o.material = n; SIATKI.push([o, -1, m, n]); }
  });
}
function cofnij() {
  for (const [o, i, m] of SIATKI) { if (i < 0) o.material = m; else o.material[i] = m; }
  SIATKI.length = 0;
}
S.ulepszMaterialy = ulepsz;
S._fx = { UST, ZAMIANY, ODB };

// mokry asfalt: po deszczu (pochmurno, bez śniegu) – kałuże i połysk
let ostMokro = -1;
ODB.mokro = 0;
function mokro() {
  const p = S.pogoda || {}, L = S.cel ? S.cel.L : 1;
  let w = Math.max(0, Math.min(1, ((p.szary || 0) - 0.25) / 0.5));
  w = Math.max(w, 0.55 * Math.max(0, Math.min(1, (0.75 - L) / 0.5)));      // wieczorem i w nocy mokry asfalt (rosa, polewaczki)
  if (p.snieg || p.zima) w *= 0.35;
  ODB.mokro = w;
  const klucz = Math.round(w * 10);
  if (klucz === ostMokro) return;
  ostMokro = klucz;
  const tk = teksturaKaluz();
  for (const m of ASFALT) {
    const maMape = !!m.roughnessMap, chce = w > 0.15;
    if (maMape !== chce) { m.roughnessMap = chce ? tk : null; m.needsUpdate = true; }
    m.roughness = chce ? 0.95 - w * 0.3 : 0.78;
    m.envMapIntensity = 0.35 + w * 0.9;
    if (!p.zima) m.color.setScalar(1 - w * 0.3);       // mokry asfalt jest ciemniejszy (zimą kolor ustawia śnieg)
  }
  for (const m of CHODNIK) { m.roughness = 0.86 - w * 0.36; if (!p.zima) m.color.setScalar(1 - w * 0.18); }
}

/* ------------------------------------------------------------ światło pod obraz filmowy */
const _sw = S.swiatloWnetrza;
S.swiatloWnetrza = function (L, niebo) {
  if (_sw) _sw(L, niebo);
  if (!S.fxAktywny() || S.wnetrze || !S.hemi) return;
  const pbr = SIATKI.length > 0;
  S.hemi.intensity *= pbr ? 0.7 : 0.85;
  if (L > 0.3) S.slonce.intensity *= 1.22;
  // gęstsze powietrze – głębia kadru jak w filmie (mgiełka w oddali)
  const f = S.scena.fog; f.far *= 0.62; f.near *= 0.5;
};

/* ------------------------------------------------------------ podpięcie */
const _init = S.init;
S.init = async function (k) {
  await _init(k);
  try {
    ustawToneMapping();
    ulepsz();
    // ostrzejsze cienie w wysokiej jakości
    if (S.jakoscG === 'wysoka' && S.slonce && S.renderer.capabilities.maxTextureSize >= 4096) { S.JAKOSC.wysoka.cien = 3072; S.slonce.shadow.mapSize.set(3072, 3072); }
  } catch (e) { console.error('fx init', e); }
};
const _um = S.ustawMiasto;
S.ustawMiasto = function (m, z, w) { const r = _um(m, z, w); try { ulepsz(); } catch (e) { console.error(e); } return r; };
const _stan = S.stan;
let ileDyn = -1;
S.stan = function (st) {
  const r = _stan(st);
  try {
    if (S.dyn && S.dyn.children.length !== ileDyn) { ileDyn = S.dyn.children.length; ulepsz(S.dyn); }
    mokro();
  } catch (e) { console.error(e); }
  return r;
};
const _ug = S.ustawGrafike;
S.ustawGrafike = function (nazwa) {
  const r = _ug(nazwa);
  try {
    const u = ust();
    if (u && u.pbr) ulepsz(); else cofnij();
    ustawToneMapping();
    B.klucz = '';
  } catch (e) { console.error(e); }
  return r;
};
})();
