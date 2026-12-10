import * as THREE from 'three';
import { getTexture } from '../core/textures.js';

const matCache = new Map();

export function mat(color, o = {}) {
  const key = color + '|' + JSON.stringify(o);
  let m = matCache.get(key);
  if (m) return m;
  const p = { color };
  if (o.map) p.map = typeof o.map === 'string' ? getTexture(o.map) : o.map;
  if (o.emissive !== undefined) p.emissive = o.emissive;
  if (o.emissiveIntensity !== undefined) p.emissiveIntensity = o.emissiveIntensity;
  if (o.emissiveMap) p.emissiveMap = typeof o.emissiveMap === 'string' ? getTexture(o.emissiveMap) : o.emissiveMap;
  if (o.transparent) {
    p.transparent = true;
    p.opacity = o.opacity ?? 1;
    p.depthWrite = o.depthWrite ?? false;
  }
  if (o.side === 'double') p.side = THREE.DoubleSide;
  if (o.vertexColors) p.vertexColors = true;
  if (o.alphaTest) p.alphaTest = o.alphaTest;
  if (o.basic) {
    m = new THREE.MeshBasicMaterial(p);
    if (o.fog === false) m.fog = false;
  } else if (o.standard) {
    p.roughness = o.rough ?? 0.7;
    p.metalness = o.metal ?? 0;
    m = new THREE.MeshStandardMaterial(p);
  } else {
    m = new THREE.MeshLambertMaterial(p);
  }
  if (o.additive) {
    m.blending = THREE.AdditiveBlending;
    m.transparent = true;
    m.depthWrite = false;
  }
  matCache.set(key, m);
  return m;
}

const geoCache = new Map();
function cached(key, fn) {
  let g = geoCache.get(key);
  if (!g) geoCache.set(key, (g = fn()));
  return g;
}

export const G = {
  box: (w, h, d) => cached(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)),
  cyl: (rt, rb, h, s = 10, open = false) => cached(`c${rt},${rb},${h},${s},${open}`, () => new THREE.CylinderGeometry(rt, rb, h, s, 1, open)),
  sph: (r, ws = 10, hs = 8) => cached(`s${r},${ws},${hs}`, () => new THREE.SphereGeometry(r, ws, hs)),
  cone: (r, h, s = 8, open = false) => cached(`k${r},${h},${s},${open}`, () => new THREE.ConeGeometry(r, h, s, 1, open)),
  ico: (r, d = 0) => cached(`i${r},${d}`, () => new THREE.IcosahedronGeometry(r, d)),
  dode: (r) => cached(`d${r}`, () => new THREE.DodecahedronGeometry(r, 0)),
  torus: (r, t, rs = 6, ts = 12, arc = Math.PI * 2) => cached(`t${r},${t},${rs},${ts},${arc}`, () => new THREE.TorusGeometry(r, t, rs, ts, arc)),
  plane: (w, h) => cached(`p${w},${h}`, () => new THREE.PlaneGeometry(w, h)),
  capsule: (r, l, cs = 4, rs = 8) => cached(`cap${r},${l},${cs},${rs}`, () => new THREE.CapsuleGeometry(r, l, cs, rs)),
};

export function part(parent, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  if (sx !== 1 || sy !== 1 || sz !== 1) m.scale.set(sx, sy, sz);
  parent.add(m);
  return m;
}

export function pivot(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

export function boxUV(w, h, d, scale = 1, scaleV = scale) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    const [du, dv] = dims[f];
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, (uv.getX(i) * du) / scale, (uv.getY(i) * dv) / scaleV);
    }
  }
  return g;
}

export function planeUV(w, h, scale = 1) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / scale, (uv.getY(i) * h) / scale);
  return g;
}

const _n3 = new THREE.Matrix3();
const _v = new THREE.Vector3();

export function mergeGeos(entries, withColor = false) {
  let vcount = 0, icount = 0;
  for (const e of entries) {
    const g = e.geo;
    const n = g.attributes.position.count;
    vcount += n;
    icount += g.index ? g.index.count : n;
  }
  const pos = new Float32Array(vcount * 3);
  const nor = new Float32Array(vcount * 3);
  const uvs = new Float32Array(vcount * 2);
  const col = withColor ? new Float32Array(vcount * 3) : null;
  const idx = vcount > 65535 ? new Uint32Array(icount) : new Uint16Array(icount);
  let vo = 0, io = 0;
  for (const e of entries) {
    const g = e.geo;
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color;
    const n = P.count;
    const m = e.matrix;
    _n3.getNormalMatrix(m);
    for (let i = 0; i < n; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(m);
      pos[(vo + i) * 3] = _v.x;
      pos[(vo + i) * 3 + 1] = _v.y;
      pos[(vo + i) * 3 + 2] = _v.z;
      if (N) {
        _v.fromBufferAttribute(N, i).applyMatrix3(_n3).normalize();
        nor[(vo + i) * 3] = _v.x;
        nor[(vo + i) * 3 + 1] = _v.y;
        nor[(vo + i) * 3 + 2] = _v.z;
      }
      if (U) {
        uvs[(vo + i) * 2] = U.getX(i);
        uvs[(vo + i) * 2 + 1] = U.getY(i);
      }
      if (col) {
        const c = e.color;
        if (C) {
          col[(vo + i) * 3] = C.getX(i);
          col[(vo + i) * 3 + 1] = C.getY(i);
          col[(vo + i) * 3 + 2] = C.getZ(i);
        } else {
          col[(vo + i) * 3] = c ? c.r : 1;
          col[(vo + i) * 3 + 1] = c ? c.g : 1;
          col[(vo + i) * 3 + 2] = c ? c.b : 1;
        }
      }
    }
    if (g.index) {
      const I = g.index;
      for (let i = 0; i < I.count; i++) idx[io + i] = I.getX(i) + vo;
      io += I.count;
    } else {
      for (let i = 0; i < n; i++) idx[io + i] = vo + i;
      io += n;
    }
    vo += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  out.computeBoundingBox();
  return out;
}

export function collectMeshes(root, byMat) {
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || o.userData.noMerge) return;
    let list = byMat.get(o.material);
    if (!list) byMat.set(o.material, (list = []));
    list.push({ geo: o.geometry, matrix: o.matrixWorld.clone() });
  });
}

export function flattenGroup(group) {
  const byMat = new Map();
  collectMeshes(group, byMat);
  const out = new THREE.Group();
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  for (const [m, list] of byMat) {
    for (const e of list) e.matrix.premultiply(inv);
    const mesh = new THREE.Mesh(mergeGeos(list), m);
    out.add(mesh);
  }
  return out;
}

export function setShadows(root, cast = true, receive = false) {
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
}

export function colorGeo(geo, hex) {
  const g = geo.clone();
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

export function geoAt(geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  return { geo, matrix: m };
}
