/* =====================================================================
   swiat_k.js – budynki w 3D zamiast gładkich pudełek + neony:
   • parapety, opaski okien (wnęki rzucają cienie), gzymsy pięter i cokoły,
   • prawdziwe balkony na blokach z wielkiej płyty (płyta, balustrada z blachy falistej),
   • daszki nad witrynami, rynny,
   • dachy: las anten telewizyjnych, kominy wentylacyjne, maszynownie wind,
   • neony na dachach bloków („SPOŁEM”, „PIJ MLEKO!”…) – nocą świecą z poświatą.
   Wszystko z prostopadłościanów złożonych w jedną geometrię na budynek i materiał.
   ===================================================================== */
(function () {
'use strict';
const S = window.Swiat, T = THREE;

/* ------------------------------------------------------------ geometria z wielu prostopadłościanów */
class Paczka {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }
  quad(a, b, c, d, n, du, dv) {
    const k = this.p.length / 3;
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    for (let j = 0; j < 4; j++) this.n.push(n[0], n[1], n[2]);
    this.uv.push(0, 0, du, 0, du, dv, 0, dv);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  box(cx, cy, cz, sx, sy, sz, bezSpodu) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], sz, sy);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], sz, sy);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], sx, sy);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], sx, sy);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], sx, sz);
    if (!bezSpodu) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], sx, sz);
  }
  pusta() { return !this.i.length; }
  geometria() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.i.length > 65535 ? new T.Uint32BufferAttribute(this.i, 1) : new T.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
// prostopadłościan w układzie ściany: u – wzdłuż (w prawo), y – w górę, n – na zewnątrz
function naScianie(P, sc, u, y, n, su, sy, sn, bezSpodu) {
  const cx = sc.ox + sc.rx * u + sc.nx * n, cz = sc.oz + sc.rz * u + sc.nz * n;
  if (sc.rx !== 0) P.box(cx, y, cz, su, sy, sn, bezSpodu); else P.box(cx, y, cz, sn, sy, su, bezSpodu);
}

/* ------------------------------------------------------------ materiały (wspólne) */
let MAT = null;
function blachaFalista(kolor) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 16;
  const g = c.getContext('2d');
  for (let x = 0; x < 64; x++) { const v = 0.78 + 0.22 * Math.sin(x / 64 * Math.PI * 2 * 8); g.fillStyle = `rgba(${255 * v | 0},${255 * v | 0},${255 * v | 0},1)`; g.fillRect(x, 0, 1, 16); }
  g.fillStyle = 'rgba(70,55,40,0.25)'; for (let i = 0; i < 6; i++) g.fillRect(Math.random() * 64, 0, 2, 16);   // rdza i zacieki
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(0.8, 1); t.anisotropy = 4;
  return S.lam(kolor, { map: t });
}
function materialy() {
  if (MAT) return MAT;
  const M = S.M;
  MAT = {
    beton: S.lam('#c4beb2'),
    ciemny: S.lam('#8f8a80'),
    cokol: S.lam('#7c776e'),
    metal: M.metal || S.lam('#5b5f63'),
    antena: S.lam('#7a7e84'),
    cegla: S.lam('#8c4b3b'),
    blacha: S.lam('#6d7176'),
    daszek: S.lam('#3f4a4f'),
    balustrady: {},
    balustrada(kolor) { return this.balustrady[kolor] || (this.balustrady[kolor] = blachaFalista(kolor)); },
  };
  return MAT;
}

/* ------------------------------------------------------------ detale jednego budynku */
const NEONY_DACH = [['SPOŁEM', '#ff4a3a'], ['PIJ MLEKO!', '#7ad7ff'], ['OSZCZĘDZAJ W PKO', '#5aff8a'], ['TOTOLOTEK', '#ffcf3a'], ['POLSKIE LINIE LOTNICZE LOT', '#5aa8ff'],
  ['JEDŹ BEZPIECZNIE', '#ff5ad0'], ['CEPELIA', '#ff8a3a'], ['ORBIS', '#7ad7ff'], ['PZU', '#5aff8a'], ['DELIKATESY', '#ff4a8a']];
let nrNeonu = 0;
const BUD = [];
S.detaleBudynku = function (g, o, w, d, h, ukZ, ukX) {
  if (o.bezDetali) return;
  const M = materialy(), q = S.jakoscG || 'srednia', pelne = q !== 'niska';
  const P = { beton: new Paczka(), ciemny: new Paczka(), cokol: new Paczka(), metal: new Paczka(), antena: new Paczka(), cegla: new Paczka(), blacha: new Paczka(), daszek: new Paczka() };
  const PB = {};                                        // balustrady wg koloru
  const sciany = [
    { ox: -w / 2, oz: d / 2, rx: 1, rz: 0, nx: 0, nz: 1, uk: ukZ, front: true },
    { ox: w / 2, oz: -d / 2, rx: -1, rz: 0, nx: 0, nz: -1, uk: ukZ, front: true },
    { ox: w / 2, oz: d / 2, rx: 0, rz: -1, nx: 1, nz: 0, uk: ukX },
    { ox: -w / 2, oz: -d / 2, rx: 0, rz: 1, nx: -1, nz: 0, uk: ukX },
  ];
  for (const sc of sciany) {
    const u = sc.uk; if (!u) continue;
    const szer = u.szer;
    // cokół
    naScianie(P.cokol, sc, szer / 2, 0.3, 0.04, szer + 0.08, 0.6, 0.08, true);
    // gzymsy międzypiętrowe (kamienice i starsze budynki)
    if (!u.plyta && pelne) for (let f = 1; f < u.pietra; f++) naScianie(P.beton, sc, szer / 2, u.parter + f * u.fh - 0.05, 0.06, szer + 0.04, 0.14, 0.12);
    if (!u.plyta && u.parter > 2 && pelne) naScianie(P.beton, sc, szer / 2, u.parter - 0.1, 0.09, szer + 0.08, 0.22, 0.18);
    // balkony w kolumnach, gdzie dawniej były malowane pasy
    const balk = new Set();
    if (u.pasy) {
      const kol = u.pasy.kolor || '#8a8f94';
      const Pb = PB[kol] || (PB[kol] = new Paczka());
      for (let c = 0; c < u.kol; c++) {
        if (c % u.pasy.co !== u.pasy.od) continue;
        const uc = u.off + c * u.ws + u.ws / 2, bw = u.ws - 0.2;
        for (let f = 1; f < u.pietra; f++) {
          const yf = u.parter + f * u.fh;
          balk.add(c + ':' + f);
          naScianie(P.beton, sc, uc, yf - 0.08, 0.62, bw, 0.16, 1.24);                       // płyta balkonu
          naScianie(Pb, sc, uc, yf + 0.5, 1.21, bw - 0.04, 0.95, 0.04, true);                 // balustrada z blachy
          for (const s of [-1, 1]) naScianie(Pb, sc, uc + s * (bw / 2 - 0.03), yf + 0.5, 0.62, 0.04, 0.95, 1.16, true);
          naScianie(P.metal, sc, uc, yf + 1.0, 1.21, bw, 0.05, 0.08);                         // poręcz
          if (pelne && f === 1) naScianie(P.ciemny, sc, uc - bw / 2 + 0.2, yf + 1.4, 0.95, 0.03, 0.8, 0.03);   // sznur na pranie / antenka
        }
      }
    }
    // okna: parapety i opaski (wnęki)
    const gl = u.plyta ? 0.07 : 0.11;
    for (let f = 0; f < u.pietra; f++) {
      for (let c = 0; c < u.kol; c++) {
        if (balk.has(c + ':' + f)) continue;
        const uc = u.off + c * u.ws + u.ws / 2, yb = u.parter + f * u.fh + u.parapet;
        naScianie(P.beton, sc, uc, yb - 0.06, 0.12, u.ww + 0.26, 0.09, 0.24);                // parapet
        if (!pelne) continue;
        naScianie(P.beton, sc, uc, yb + u.wh + 0.08, gl / 2, u.ww + 0.3, 0.16, gl);          // nadproże
        for (const s of [-1, 1]) naScianie(P.beton, sc, uc + s * (u.ww / 2 + 0.07), yb + u.wh / 2, gl / 2, 0.14, u.wh + 0.02, gl, true);
      }
    }
    // daszek nad witrynami
    if (u.witryna && u.parter > 2) {
      naScianie(P.daszek, sc, szer / 2, u.parter - 0.32, 0.75, szer - 0.4, 0.1, 1.5);
      if (pelne) for (let x = 1.5; x < szer - 1; x += 4) naScianie(P.metal, sc, x, u.parter - 0.15, 0.75, 0.04, 0.3, 1.4, true);
    }
    // rynny na narożnikach ścian frontowych
    if (sc.front && pelne && h > 5) for (const x of [0.18, szer - 0.18]) naScianie(P.blacha, sc, x, h / 2, 0.1, 0.11, h, 0.11);
  }
  // dach: kominy, maszynownie wind, anteny
  const y0 = h + (o.attyka !== false ? 0.35 : 0);
  const los = (() => { let z = (Math.abs(o.x * 73 + o.z * 151 + w * 7 + d * 13) | 0) + 1; return () => (z = (z * 16807) % 2147483647) / 2147483647; })();
  const wolne = (m) => [(los() - 0.5) * (w - 2 * m), (los() - 0.5) * (d - 2 * m)];
  if (h > 6) {
    const ile = Math.max(2, Math.min(9, Math.round(w * d / 110)));
    for (let i = 0; i < ile; i++) { const [x, z] = wolne(1.4); P.cegla.box(x, y0 + 0.55, z, 0.75, 1.1, 0.75); P.beton.box(x, y0 + 1.14, z, 0.95, 0.08, 0.95); }
  }
  const blok = (ukZ && ukZ.plyta) || h > 13;
  if (blok && h > 18) {
    const n = w > 34 ? 2 : 1;
    for (let i = 0; i < n; i++) { const x = n === 1 ? 0 : (i ? 1 : -1) * w * 0.22; P.beton.box(x, y0 + 1.3, 0, 3.4, 2.6, Math.min(4.5, d * 0.4)); P.blacha.box(x, y0 + 2.65, 0, 3.6, 0.1, Math.min(4.7, d * 0.42)); }
  }
  if (blok && pelne) {
    const ile = Math.max(4, Math.min(26, Math.round(w / 2.4)));
    for (let i = 0; i < ile; i++) {
      const [x, z] = wolne(0.8), hh = 2.2 + los() * 1.6;
      P.antena.box(x, y0 + hh / 2, z, 0.05, hh, 0.05, true);
      const wzdX = los() < 0.5;
      for (let k = 0; k < 3; k++) {
        const yk = y0 + hh - 0.15 - k * 0.32, dl = 1.1 - k * 0.22;
        if (wzdX) P.antena.box(x, yk, z, dl, 0.025, 0.025); else P.antena.box(x, yk, z, 0.025, 0.025, dl);
      }
      if (los() < 0.5) P.antena.box(x, y0 + hh * 0.55, z, wzdX ? 0.025 : 0.6, 0.025, wzdX ? 0.6 : 0.025);
    }
  }
  // złożenie
  const dodaj = (pk, mat) => { if (pk.pusta()) return; const m = new T.Mesh(pk.geometria(), mat); m.userData.detal = true; g.add(m); };
  for (const k of Object.keys(P)) dodaj(P[k], M[k]);
  for (const kol of Object.keys(PB)) dodaj(PB[kol], M.balustrada(kol));
  // neon na dachu wysokiego bloku
  if (blok && h > 14 && w > 20) {
    const [txt, kol] = NEONY_DACH[nrNeonu++ % NEONY_DACH.length];
    const wys = Math.min(2.6, 1.3 + h / 30), n = neon(txt, kol, wys, Math.min(w * 0.75, txt.length * wys * 0.62));
    const zn = o.z > 0 ? -1 : 1;                       // neon od strony centrum miasta
    n.position.set(0, y0 + 0.8 + wys / 2, zn * (d / 2 + 0.05)); if (zn < 0) n.rotation.y = Math.PI; g.add(n);
    // stalowa konstrukcja pod neonem
    const pk = new Paczka(), sz = n.userData.szer, zk = zn * (d / 2 - 0.15);
    for (let x = -sz / 2; x <= sz / 2 + 0.01; x += Math.max(1.2, sz / 8)) pk.box(x, y0 + 0.4 + wys / 2, zk, 0.06, wys + 0.8, 0.06, true);
    pk.box(0, y0 + 0.45, zk, sz + 0.2, 0.08, 0.08); pk.box(0, y0 + 0.8 + wys + 0.05, zk, sz + 0.2, 0.06, 0.06);
    dodaj(pk, M.metal);
  }
  BUD.push(g); S.statDetale = (S.statDetale || 0) + 1;
};

/* ------------------------------------------------------------ neony */
const NEONY = S.NEONY = [];
function neonTex(txt, kolor) {
  const h = 160, fs = 112;
  const c0 = document.createElement('canvas').getContext('2d');
  c0.font = `700 ${fs}px ${S.FONT}`;
  const w = Math.min(2048, Math.ceil(c0.measureText(txt).width + 70));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.font = `700 ${fs}px ${S.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineCap = 'round';
  g.shadowColor = kolor; g.shadowBlur = 22;
  g.strokeStyle = kolor; g.lineWidth = 9; g.strokeText(txt, w / 2, h / 2 + 6);
  g.shadowBlur = 8; g.lineWidth = 5; g.strokeText(txt, w / 2, h / 2 + 6);
  g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.8; g.strokeText(txt, w / 2, h / 2 + 6);   // gorący rdzeń rurki
  const t = new T.CanvasTexture(c); t.anisotropy = 4;
  return { t, prop: w / h };
}
function neon(txt, kolor, wys, szerMax) {
  const { t, prop } = neonTex(txt, kolor);
  const szer = Math.min(szerMax || 99, wys * prop), hh = szerMax && wys * prop > szerMax ? szer / prop : wys;
  const mat = new T.MeshBasicMaterial({ map: t, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: true });
  const m = new T.Mesh(new T.PlaneGeometry(szer, hh), mat);
  m.userData.szer = szer; m.userData.bezCienia = true; m.renderOrder = 3;
  NEONY.push(m);
  return m;
}
S.neon = neon;
// jasność neonów: w dzień zgaszone rurki, nocą świecą (w obrazie HDR mocniej – stąd poświata)
S.jasnoscNeonu = function (noc) {
  const fx = S.fxAktywny && S.fxAktywny();
  const on = Math.max(0, Math.min(1, (noc - 0.25) / 0.35));
  return 1 + on * (fx ? 2.4 : 0.15);
};
const _sw = S.swiatloWnetrza;
S.swiatloWnetrza = function (L, niebo) {
  if (_sw) _sw(L, niebo);
  const noc = 1 - L, on = Math.max(0, Math.min(1, (noc - 0.25) / 0.35));
  const fx = S.fxAktywny && S.fxAktywny();
  const v = 0.22 + on * (fx ? 3.2 : 1.0);
  for (const n of NEONY) { n.material.color.setScalar(v); n.visible = !S.wnetrze; }
};
})();
