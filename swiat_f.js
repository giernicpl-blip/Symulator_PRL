/* =====================================================================
   swiat_f.js – optymalizacja renderowania:
   1) scalanie statycznej geometrii (setki siatek -> kilkadziesiąt wywołań rysowania),
   2) dynamiczna rozdzielczość (telefon sam zmniejsza ostrość, gdy nie wyrabia),
   3) oszczędzanie baterii, gdy scenę zasłania okno albo arkusz.
   ===================================================================== */
(function () {
'use strict';
const S = window.Swiat, T = THREE;

/* ------------------------------------------------------------ 1) scalanie */
const KOMORKA = 40;                      // metry – scalamy w obrębie kwadratów, żeby działało odcinanie poza kamerą
const przetworzone = new WeakSet();
const ATR = ['position', 'normal', 'uv', 'color'];
const _m = new T.Matrix4(), _n = new T.Matrix3(), _v = new T.Vector3(), _box = new T.Box3();

// Obiekty i materiały, do których kod gry trzyma referencje (animuje, przestawia, podmienia) – tych nie ruszamy.
function chronione() {
  const ob = new Set(), mat = new Set();
  const wez = (v, gl) => {
    if (!v || typeof v !== 'object') return;
    if (v.isObject3D) { ob.add(v); return; }
    if (v.isMaterial) { mat.add(v); return; }
    if (gl <= 0 || v.isTexture || v.isBufferGeometry || ArrayBuffer.isView(v)) return;
    if (Array.isArray(v)) { for (const e of v) wez(e, gl - 1); return; }
    if (v instanceof Map || v instanceof Set) { for (const e of v.values()) wez(e, gl - 1); return; }
    if (Object.getPrototypeOf(v) === Object.prototype) for (const e of Object.values(v)) wez(e, gl - 1);
  };
  for (const [k, v] of Object.entries(S)) {
    if (k === 'scena' || k === 'kamera' || k === 'renderer' || k === 'WNETRZA') continue;
    wez(v, 2);
  }
  for (const W of Object.values(S.WNETRZA || {})) for (const [k, v] of Object.entries(W)) if (k !== 'g') wez(v, 2);
  // materiały chronionych obiektów też są chronione
  for (const o of ob) o.traverse(x => { if (x.material) for (const m of [].concat(x.material)) mat.add(m); });
  return { ob, mat };
}

function kluczMat(m) {
  return [m.type, m.color && m.color.getHex(), m.emissive && m.emissive.getHex(), m.emissiveIntensity, m.map && m.map.uuid,
    m.emissiveMap && m.emissiveMap.uuid, m.transparent, m.opacity, m.side, m.depthWrite, m.depthTest, m.alphaTest, m.vertexColors,
    m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits, m.fog, m.flatShading, m.wireframe, m.blending, m.toneMapped].join('|');
}

// Wyciąga trójkąty (bez indeksu) z geometrii, w przedziale [start, start+count) indeksów / wierzchołków.
function kawalek(geo, start, count, rel, odwr) {
  const idx = geo.index, poz = geo.attributes.position;
  const n0 = idx ? idx.count : poz.count;
  const a = Math.max(0, start), b = Math.min(n0, start + (count === Infinity ? n0 : count));
  const ile = b - a - ((b - a) % 3);
  if (ile <= 0) return null;
  const out = { n: ile, atr: {} };
  for (const nazwa of ATR) {
    const at = geo.attributes[nazwa]; if (!at) continue;
    const k = at.itemSize, dst = new Float32Array(ile * k);
    for (let i = 0; i < ile; i++) {
      let w = a + i;
      if (odwr) { const r = i % 3; if (r === 1) w += 1; else if (r === 2) w -= 1; }   // odbicie lustrzane – odwróć kolejność wierzchołków
      const v = idx ? idx.getX(w) : w;
      if (at.isInterleavedBufferAttribute) { const w4 = [at.getX(v), at.getY(v), at.getZ(v), at.getW(v)]; for (let c = 0; c < k; c++) dst[i * k + c] = w4[c]; }
      else for (let c = 0; c < k; c++) dst[i * k + c] = at.array[v * k + c];
    }
    out.atr[nazwa] = dst;
  }
  // przekształcenie do układu korzenia
  const p = out.atr.position;
  for (let i = 0; i < ile; i++) { _v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]).applyMatrix4(rel); p[i * 3] = _v.x; p[i * 3 + 1] = _v.y; p[i * 3 + 2] = _v.z; }
  if (out.atr.normal) {
    _n.getNormalMatrix(rel); const q = out.atr.normal;
    for (let i = 0; i < ile; i++) { _v.set(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]).applyMatrix3(_n).normalize(); q[i * 3] = _v.x; q[i * 3 + 1] = _v.y; q[i * 3 + 2] = _v.z; }
  }
  return out;
}

function zlacz(lista) {
  let n = 0; for (const k of lista) n += k.n;
  const geo = new T.BufferGeometry();
  for (const nazwa of Object.keys(lista[0].atr)) {
    const k = lista[0].atr[nazwa].length / lista[0].n, dst = new Float32Array(n * k);
    let o = 0; for (const x of lista) { dst.set(x.atr[nazwa], o); o += x.atr[nazwa].length; }
    geo.setAttribute(nazwa, new T.BufferAttribute(dst, k));
  }
  geo.computeBoundingSphere(); geo.computeBoundingBox();
  return geo;
}

S.statSc = { przed: 0, po: 0, czas: 0 };
S.scal = function () {
  const t0 = performance.now();
  const sc = S.scena; if (!sc || window.PRL_BEZ_SCALANIA) return;
  const korzenie = sc.children.filter(c => !przetworzone.has(c));
  if (!korzenie.length) return;
  sc.updateMatrixWorld(true);
  const { ob: chr, mat: chrMat } = chronione();
  // kto używa której geometrii / materiału (do zwalniania pamięci i wykrywania materiałów jednorazowych)
  const uzGeo = new Map(), uzMat = new Map();
  sc.traverse(o => { if (o.isMesh) { uzGeo.set(o.geometry, (uzGeo.get(o.geometry) || 0) + 1); for (const m of [].concat(o.material)) uzMat.set(m, (uzMat.get(m) || 0) + 1); } });
  const kanon = new Map();     // materiały jednorazowe o identycznym wyglądzie -> jeden wspólny
  const mat = (m) => {
    if (chrMat.has(m) || uzMat.get(m) !== 1) return m;
    const k = kluczMat(m); const c = kanon.get(k);
    if (c) return c;
    kanon.set(k, m); return m;
  };
  let przed = 0, po = 0;
  const scalGrupe = (kor, start) => {
    const odw = new T.Matrix4().copy(kor.matrixWorld).invert();
    const kubly = new Map(), zabrane = [];
    const idz = (o) => {
      if (chr.has(o) || o.visible === false) return;
      if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o !== kor) {
        const g = o.geometry;
        if (g && g.isBufferGeometry && g.attributes.position && !(g.morphAttributes.position) && !Object.keys(g.attributes).some(a => !ATR.includes(a))) {
          const rel = _m.multiplyMatrices(odw, o.matrixWorld);
          const odwr = rel.determinant() < 0;
          _box.setFromObject(o); _box.getCenter(_v);
          const kom = Math.floor(_v.x / KOMORKA) + ',' + Math.floor(_v.z / KOMORKA);
          const syg = Object.keys(g.attributes).sort().join(',');
          const czesci = Array.isArray(o.material)
            ? (g.groups.length ? g.groups.map(gr => [o.material[gr.materialIndex], gr.start, gr.count]) : [])
            : [[o.material, 0, Infinity]];
          if (czesci.length && czesci.every(c => c[0])) {
            for (const [m0, st, cnt] of czesci) {
              const m = mat(m0);
              const kaw = kawalek(g, st, cnt, rel, odwr); if (!kaw) continue;
              const klucz = m.uuid + '|' + syg + '|' + kom + '|' + o.renderOrder;
              let k = kubly.get(klucz); if (!k) kubly.set(klucz, k = { m, ro: o.renderOrder, czesci: [] });
              k.czesci.push(kaw);
            }
            zabrane.push(o); przed++;
            return;
          }
        }
      }
      for (const c of o.children.slice()) idz(c);
    };
    for (const o of start) idz(o);
    if (zabrane.length < 2) return;
    for (const o of zabrane) {
      for (const c of o.children.slice()) o.parent.attach(c);      // dzieci przepinamy, zachowując położenie
      o.parent.remove(o);
      const u = uzGeo.get(o.geometry) - 1; uzGeo.set(o.geometry, u);
      if (u === 0) o.geometry.dispose();
    }
    for (const k of kubly.values()) {
      const me = new T.Mesh(zlacz(k.czesci), k.m);
      me.matrixAutoUpdate = false; me.renderOrder = k.ro; me.name = 'scalone';
      przetworzone.add(me);
      kor.add(me); po++;
    }
    const puste = (o) => { for (const c of o.children.slice()) puste(c); if (o !== kor && o.type === 'Group' && !o.children.length && !chr.has(o)) o.parent.remove(o); };
    if (kor !== sc) puste(kor);
    kor.updateMatrixWorld(true);
  };
  const luzne = [];
  for (const kor of korzenie) {
    przetworzone.add(kor);
    if (chr.has(kor) || kor.isLight || kor.isInstancedMesh || kor.isPoints || kor.isSprite) continue;
    if (kor.isMesh) luzne.push(kor);          // pojedyncze siatki wprost w scenie – scalamy razem
    else scalGrupe(kor, kor.children.slice());
  }
  if (luzne.length) scalGrupe(sc, luzne);
  S.statSc.przed += przed; S.statSc.po += po; S.statSc.czas += Math.round(performance.now() - t0);
};

const _init = S.init;
S.init = async function (k) {
  await _init(k);
  try { S.scal(); } catch (e) { console.error('scalanie', e); }
  ustawJakosc();
};
const _um = S.ustawMiasto;
S.ustawMiasto = function (m, z, w) {
  const r = _um(m, z, w);
  if (S.scena && S.renderer) { try { S.scal(); } catch (e) { console.error('scalanie', e); } }
  return r;
};

/* ------------------------------------------------------------ 2) i 3) jakość i oszczędzanie */
function ustawJakosc() {
  const R = S.renderer; if (!R || R._prl) return;
  R._prl = true;
  const MAX = Math.min(window.devicePixelRatio || 1, 1.75), MIN = Math.min(1, MAX);
  let pr = MAX, n = 0, suma = 0, ost = performance.now(), dobre = 0, pomin = 0;
  const render = R.render.bind(R);
  S.jakosc = { pr: () => pr };
  R.render = function (sc, cam) {
    const t = performance.now(), dt = t - ost;
    // zasłonięta scena (arkusz, okno dialogowe) – wystarczy ~15 klatek/s
    if (S.wstrzymany) return;                                          // bijatyka na pełnym ekranie – świat 3D czeka
    if (!S.aktywny && !S.demo && ++pomin % 4) return;
    if (window.PRL_RZADKO && ++pomin % window.PRL_RZADKO) return;      // testy automatyczne: rzadziej rysuj
    ost = t;
    if (dt < 250 && !document.hidden) { suma += dt; n++; }
    if (n >= 60 && S.aktywny) {
      const sr = suma / n; n = 0; suma = 0;
      if (sr > 30 && pr > MIN) { pr = Math.max(MIN, pr - 0.25); R.setPixelRatio(pr); dobre = 0; }
      else if (sr < 18 && pr < MAX) { if (++dobre >= 3) { pr = Math.min(MAX, pr + 0.25); R.setPixelRatio(pr); dobre = 0; } }
      else dobre = 0;
    }
    if (!(S.fxRender && S.fxRender(render, sc, cam))) render(sc, cam);      // swiat_j.js: obraz filmowy
  };
}
})();
