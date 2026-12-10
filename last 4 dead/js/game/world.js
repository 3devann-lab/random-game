import * as THREE from 'three';
import { CollisionWorld, NavGrid } from '../core/physics.js';
import { getTexture, facadeTextures, textTexture } from '../core/textures.js';
import { mat, boxUV, planeUV, mergeGeos, collectMeshes, G } from '../models/kit.js';
import { PROPS } from '../models/props.js';
import { mulberry32 } from '../core/util.js';

const FACADES = [
  { seed: 101, wall: '#59524c', lit: 0.18 },
  { seed: 202, wall: '#4a4f5a', lit: 0.14 },
  { seed: 303, wall: '#6b5a48', lit: 0.22 },
  { seed: 404, wall: '#3d3a38', lit: 0.1 },
  { seed: 505, wall: '#5e4038', lit: 0.16 },
  { seed: 606, wall: '#707068', lit: 0.12 },
];

const MATS = {
  asphalt: () => mat(0xbbbbbb, { map: 'asphalt' }),
  road: () => mat(0xc8c8c8, { map: 'road' }),
  sidewalk: () => mat(0xb0b0b0, { map: 'sidewalk' }),
  concrete: () => mat(0xb8b8b8, { map: 'concrete' }),
  brick: () => mat(0xc0c0c0, { map: 'brick' }),
  grass: () => mat(0xb0b8a0, { map: 'grass' }),
  dirt: () => mat(0xc0b8a8, { map: 'dirt' }),
  wood: () => mat(0xb0a090, { map: 'wood' }),
  redwood: () => mat(0x9a3a2a, { map: 'wood' }),
  metal: () => mat(0xb0b0b0, { map: 'metal' }),
  corrugated: () => mat(0xa8a8a0, { map: 'corrugated' }),
  roof: () => mat(0xa0a0a0, { map: 'roof' }),
  tile: () => mat(0xc8c8c8, { map: 'tile' }),
  plaster: () => mat(0xc0b8a8, { map: 'plaster' }),
  hazard: () => mat(0xffffff, { map: 'hazard' }),
  dark: () => mat(0x1a1a1c),
  rock: () => mat(0x8a8680, { map: 'concrete' }),
};

function facadeMat(i) {
  const f = FACADES[i % FACADES.length];
  const t = facadeTextures(f.seed, f.wall, f.lit);
  return mat(0xffffff, { map: t.map, emissiveMap: t.emissive, emissive: 0xffffff, emissiveIntensity: 0.85 });
}

const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3(1, 1, 1);
const _p = new THREE.Vector3();

export class MapBuilder {
  constructor(world, rng) {
    this.w = world;
    this.rng = rng;
    this.merge = new Map();
    this.nItem = 0;
    this.nExp = 0;
  }

  mat(key) {
    if (typeof key !== 'string') return key;
    if (key.startsWith('facade')) return facadeMat(parseInt(key.slice(6)) || 0);
    return (MATS[key] || MATS.concrete)();
  }

  add(geo, material, x, y, z, rx = 0, ry = 0, rz = 0, order = 'XYZ') {
    _e.set(rx, ry, rz, order);
    _q.setFromEuler(_e);
    _m4.compose(_p.set(x, y, z), _q, _s);
    const m = this.mat(material);
    let list = this.merge.get(m);
    if (!list) this.merge.set(m, (list = []));
    list.push({ geo, matrix: _m4.clone() });
  }

  ground(x0, z0, x1, z1, key = 'asphalt', scale = 6, y = 0) {
    const w = x1 - x0, d = z1 - z0;
    this.add(planeUV(w, d, scale), key, (x0 + x1) / 2, y, (z0 + z1) / 2, -Math.PI / 2);
  }

  road(x0, z0, x1, z1, axis = 'z') {
    const w = x1 - x0, d = z1 - z0;
    const g = new THREE.PlaneGeometry(w, d);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      if (axis === 'z') uv.setXY(i, u, (v * d) / 16);
      else uv.setXY(i, v, (u * w) / 16);
    }
    this.add(g, 'road', (x0 + x1) / 2, 0.01, (z0 + z1) / 2, -Math.PI / 2);
  }

  box(x, y0, z, w, h, d, key = 'concrete', o = {}) {
    const uv = o.uv ?? 2;
    if (o.mesh !== false) this.add(boxUV(w, h, d, uv), key, x, y0 + h / 2, z, 0, o.rot || 0, 0);
    if (o.col !== false) this.w.collision.addBox(x, y0, z, w, h, d, o.rot || 0, o);
  }

  wall(x0, z0, x1, z1, h = 3, t = 0.3, key = 'brick', o = {}) {
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const rot = Math.atan2(dx, dz);
    this.box((x0 + x1) / 2, o.y0 || 0, (z0 + z1) / 2, t, h, len, key, { ...o, rot });
  }

  invisible(x0, z0, x1, z1, h = 6) {
    this.w.collision.addBox((x0 + x1) / 2, -1, (z0 + z1) / 2, Math.abs(x1 - x0), h + 1, Math.abs(z1 - z0), 0, { shoot: false, sight: false });
  }

  bounds(x0, z0, x1, z1) {
    this.invisible(x0 - 1, z0, x0, z1, 12);
    this.invisible(x1, z0, x1 + 1, z1, 12);
    this.invisible(x0, z0 - 1, x1, z0, 12);
    this.invisible(x0, z1, x1, z1 + 1, 12);
  }

  building(x0, z0, x1, z1, h, style = 0, o = {}) {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const fm = typeof style === 'string' ? style : 'facade' + style;
    const sc = o.scale || 12;
    const sides = [
      [w, cx, cz - d / 2, Math.PI],
      [w, cx, cz + d / 2, 0],
      [d, cx - w / 2, cz, -Math.PI / 2],
      [d, cx + w / 2, cz, Math.PI / 2],
    ];
    for (const [len, x, z, ry] of sides) {
      const g = new THREE.PlaneGeometry(len, h);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * len) / sc, (uv.getY(i) * h) / sc);
      this.add(g, fm, x, h / 2, z, 0, ry, 0);
    }
    this.add(planeUV(w, d, 8), o.roof || 'roof', cx, h, cz, -Math.PI / 2);
    const lt = 0.3, lh = 0.6;
    this.add(boxUV(w + 0.3, lh, lt, 2), 'concrete', cx, h + lh / 2, z0 - 0.0);
    this.add(boxUV(w + 0.3, lh, lt, 2), 'concrete', cx, h + lh / 2, z1 + 0.0);
    this.add(boxUV(lt, lh, d, 2), 'concrete', x0, h + lh / 2, cz);
    this.add(boxUV(lt, lh, d, 2), 'concrete', x1, h + lh / 2, cz);
    if (h > 6 && o.clutter !== false) {
      const n = Math.floor((w * d) / 120) + 1;
      for (let i = 0; i < Math.min(5, n); i++) {
        const bx = x0 + 2 + this.rng() * Math.max(0.1, w - 4), bz = z0 + 2 + this.rng() * Math.max(0.1, d - 4);
        const s = 1 + this.rng() * 2;
        this.add(boxUV(s, s * 0.7, s * 1.2, 2), 'metal', bx, h + s * 0.35, bz, 0, this.rng() * 3, 0);
      }
    }
    if (o.awning) {
      const [side, color] = o.awning;
      const aw = mat(color, { map: 'cloth' });
      if (side === 'w') this.add(G.box(1.6, 0.08, d * 0.8), aw, x0 - 0.8, 3.2, cz, 0, 0, 0.25);
      if (side === 'e') this.add(G.box(1.6, 0.08, d * 0.8), aw, x1 + 0.8, 3.2, cz, 0, 0, -0.25);
      if (side === 'n') this.add(G.box(w * 0.8, 0.08, 1.6), aw, cx, 3.2, z0 - 0.8, -0.25, 0, 0);
      if (side === 's') this.add(G.box(w * 0.8, 0.08, 1.6), aw, cx, 3.2, z1 + 0.8, 0.25, 0, 0);
    }
    this.w.collision.addBox(cx, 0, cz, w, h, d, 0, {});
  }

  gable(x, z, w, d, h, roofH, rot = 0, wallKey = 'plaster', roofKey = 'roof') {
    const grp = new THREE.Group();
    const wm = this.mat(wallKey), rm = this.mat(roofKey);
    const body = new THREE.Mesh(boxUV(w, h, d, 3), wm);
    body.position.y = h / 2;
    grp.add(body);
    const slope = Math.hypot(w / 2, roofH);
    const ang = Math.atan2(roofH, w / 2);
    for (const s of [-1, 1]) {
      const r = new THREE.Mesh(boxUV(slope + 0.4, 0.15, d + 0.6, 3), rm);
      r.position.set((s * w) / 4, h + roofH / 2, 0);
      r.rotation.z = -s * ang;
      grp.add(r);
    }
    const tri = new THREE.Shape();
    tri.moveTo(-w / 2, 0);
    tri.lineTo(w / 2, 0);
    tri.lineTo(0, roofH);
    tri.lineTo(-w / 2, 0);
    const tg = new THREE.ShapeGeometry(tri);
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(tg, wm);
      m.position.set(0, h, (s * d) / 2);
      if (s < 0) m.rotation.y = Math.PI;
      grp.add(m);
    }
    grp.position.set(x, 0, z);
    grp.rotation.y = rot;
    collectMeshes(grp, this.merge);
    this.w.collision.addBox(x, 0, z, w, h + roofH * 0.6, d, rot, {});
  }

  prop(name, x, z, rot = 0, ...args) {
    const p = PROPS[name](...args);
    p.g.position.set(x, p.y || 0, z);
    p.g.rotation.y = rot;
    collectMeshes(p.g, this.merge);
    const c = Math.cos(rot), s = Math.sin(rot);
    for (const b of p.col) {
      const [lx, y0, lz, w, h, d, r2 = 0] = b;
      const wx = x + c * lx + s * lz, wz = z - s * lx + c * lz;
      this.w.collision.addBox(wx, y0, wz, w, h, d, rot + r2, { shoot: p.shoot !== false, sight: p.sight !== false, nav: !p.nonav });
    }
    if (p.light) {
      const [lx, ly, lz] = p.light;
      this.w.lightSpots.push({ x: x + c * lx + s * lz, y: ly, z: z - s * lx + c * lz, color: 0xffc27a, intensity: 45, dist: 26, flicker: this.rng() < 0.15 ? 1 : 0, glow: true });
    }
    if (p.fire) {
      const [lx, ly, lz] = p.fire;
      const fx = x + c * lx + s * lz, fz = z - s * lx + c * lz;
      this.w.fireSpots.push({ x: fx, y: ly, z: fz, r: 0.28 });
      this.w.lightSpots.push({ x: fx, y: ly + 0.8, z: fz, color: 0xff8a3a, intensity: 24, dist: 16, flicker: 2 });
    }
    return p;
  }

  lamp(x, z, rot, on = true) {
    const p = this.prop('lamp', x, z, rot);
    if (!on) this.w.lightSpots.pop();
    return p;
  }

  light(x, y, z, color = 0xffd0a0, intensity = 18, dist = 16, flicker = 0, glow = false) {
    this.w.lightSpots.push({ x, y, z, color, intensity, dist, flicker, glow });
  }

  fire(x, y, z, r = 0.4) {
    this.w.fireSpots.push({ x, y, z, r });
    this.w.lightSpots.push({ x, y: y + 0.8, z, color: 0xff8a3a, intensity: 16, dist: 15, flicker: 2 });
  }

  item(type, x, y, z, rot = 0, o = {}) {
    const it = { id: 'i' + this.nItem++, type, x, y, z, rot, infinite: !!o.infinite, ammo: o.ammo };
    this.w.items.push(it);
    return it;
  }

  table(x, z, rot, items, infinite = true) {
    this.prop('table', x, z, rot, 2.0, 0.8);
    const c = Math.cos(rot), s = Math.sin(rot);
    items.forEach((t, i) => {
      const lx = -0.7 + (i * 1.4) / Math.max(1, items.length - 1);
      this.item(t, x + c * lx, 0.88, z - s * lx, rot + Math.PI / 2 + (this.rng() - 0.5) * 0.2, { infinite });
    });
  }

  ammo(x, z, rot = 0) {
    this.prop('ammo', x, z, rot);
    this.item('ammo', x, 0.55, z, rot, { infinite: true });
  }

  explosive(type, x, z, y = 0) {
    this.w.explosives.push({ id: 'e' + this.nExp++, type, x, y, z });
  }

  text(str, x, y, z, rot, w = 4, h = 1, color = '#9a1010', o = {}) {
    const t = textTexture(str, { w: 512, h: 128, color, font: o.font || 'bold 72px Impact, Arial Black, sans-serif', drip: o.drip !== false, seed: Math.floor(x * 7 + z * 13) });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, emissive: o.emissive || 0x000000, emissiveMap: o.emissive ? t : null }));
    m.position.set(x, y, z);
    m.rotation.y = rot;
    m.renderOrder = 1;
    this.w.root.add(m);
  }

  trees(x0, z0, x1, z1, n, kinds = ['leafy', 'pine', 'dead'], minS = 0.9, maxS = 1.6) {
    for (let i = 0; i < n; i++) {
      const x = x0 + this.rng() * (x1 - x0), z = z0 + this.rng() * (z1 - z0);
      this.prop('tree', x, z, this.rng() * 6, minS + this.rng() * (maxS - minS), kinds[Math.floor(this.rng() * kinds.length)]);
    }
  }

  rocks(x0, z0, x1, z1, n) {
    for (let i = 0; i < n; i++) {
      const x = x0 + this.rng() * (x1 - x0), z = z0 + this.rng() * (z1 - z0), s = 0.5 + this.rng() * 1.3;
      this.add(G.dode(s), 'rock', x, s * 0.5, z, this.rng(), this.rng(), this.rng());
      this.w.collision.addBox(x, 0, z, s * 1.4, s * 1.2, s * 1.4, 0, {});
    }
  }

  corn(x0, z0, x1, z1, spacing = 1.15) {
    this.w.cornAreas.push([x0, z0, x1, z1, spacing]);
  }

  water(x0, z0, x1, z1, y = -0.35) {
    this.w.waters.push([x0, z0, x1, z1, y]);
  }

  finish() {
    for (const [m, list] of this.merge) {
      const CH = 6000;
      let chunk = [], verts = 0;
      const flush = () => {
        if (!chunk.length) return;
        const mesh = new THREE.Mesh(mergeGeos(chunk), m);
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        mesh.matrixAutoUpdate = false;
        this.w.root.add(mesh);
        chunk = [];
        verts = 0;
      };
      for (const e of list) {
        chunk.push(e);
        verts += e.geo.attributes.position.count;
        if (verts > CH * 8) flush();
      }
      flush();
    }
    this.merge.clear();
  }
}

export class World {
  constructor(engine, def, seed) {
    this.engine = engine;
    this.scene = engine.scene;
    this.def = def;
    this.seed = seed;
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.collision = new CollisionWorld();
    this.lightSpots = [];
    this.fireSpots = [];
    this.items = [];
    this.explosives = [];
    this.cornAreas = [];
    this.waters = [];
    this.waterMeshes = [];
    this.time = 0;
  }

  build(quality) {
    const rng = mulberry32(this.seed);
    const B = new MapBuilder(this, rng);
    this.def.build(B, rng);
    B.finish();
    this.collision.build();
    const b = this.def.bounds;
    this.nav = new NavGrid(b[0], b[1], b[2], b[3], 1);
    this.nav.build(this.collision);
    this.goalField = this.nav.newField();
    this.nav.compute(this.goalField, [this.def.goal]);
    const s = this.def.spawns[0];
    this.startDist = this.nav.dist(this.goalField, s.x, s.z);
    if (!isFinite(this.startDist)) this.startDist = 250;
    this._buildEnv(quality);
    this._buildCorn(rng);
    this._buildWater();
    this._buildLights(quality);
  }

  progressAt(x, z) {
    const d = this.nav.dist(this.goalField, x, z);
    if (!isFinite(d)) return 0;
    return Math.max(0, Math.min(1, 1 - d / this.startDist));
  }

  _buildEnv(quality) {
    const e = this.def.env;
    const scene = this.scene;
    scene.fog = new THREE.FogExp2(e.fog, e.density);
    scene.background = new THREE.Color(e.fog);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uZenith: { value: new THREE.Color(e.zenith) }, uMid: { value: new THREE.Color(e.mid || e.fog) } }]),
      vertexShader: `varying vec3 vDir;
        #include <fog_pars_vertex>
        void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #ifdef USE_FOG
        vFogDepth = 0.0;
        #endif
        }`,
      fragmentShader: `uniform vec3 uZenith; uniform vec3 uMid; varying vec3 vDir;
        #include <fog_pars_fragment>
        void main(){
          float h = clamp(vDir.y, 0.0, 1.0);
          gl_FragColor = vec4(mix(uMid, uZenith, pow(h, 0.55)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #ifdef USE_FOG
          float f = 1.0 - smoothstep(0.0, 0.28, vDir.y);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, f);
          #endif
        }`,
      side: THREE.BackSide,
      depthWrite: false,
      fog: true,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(200, 24, 12), skyMat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.root.add(this.sky);
    if (e.stars) {
      const n = 900, p = new Float32Array(n * 3);
      const r = mulberry32(77);
      for (let i = 0; i < n; i++) {
        const th = r() * Math.PI * 2, ph = 0.12 + r() * 1.4;
        p[i * 3] = Math.cos(th) * Math.cos(ph) * 190;
        p[i * 3 + 1] = Math.sin(ph) * 190;
        p[i * 3 + 2] = Math.sin(th) * Math.cos(ph) * 190;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xc8d4ff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8, map: getTexture('stars'), depthWrite: false }));
      this.stars.frustumCulled = false;
      this.root.add(this.stars);
    }
    if (e.moon) {
      const mm = new THREE.SpriteMaterial({ map: getTexture('glow'), color: e.moonTint || 0xdde6ff, fog: false, depthWrite: false, transparent: true });
      this.moon = new THREE.Sprite(mm);
      this.moon.scale.set(30, 30, 1);
      this.moonDir = new THREE.Vector3(...e.moon).normalize();
      this.root.add(this.moon);
      const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: getTexture('glow'), color: 0xffffff, fog: false, depthWrite: false, transparent: true }));
      core.scale.set(9, 9, 1);
      this.moonCore = core;
      this.root.add(core);
    }
    this.hemi = new THREE.HemisphereLight(e.hemiSky, e.hemiGround, e.hemiI);
    this.root.add(this.hemi);
    this.sun = new THREE.DirectionalLight(e.moonColor, e.moonI);
    this.sun.position.set(...(e.moon || [0.3, 1, 0.2])).multiplyScalar(50);
    this.root.add(this.sun);
    this.root.add(this.sun.target);
    this.engine.renderer.toneMappingExposure = e.exposure || 1.2;
  }

  _buildCorn(rng) {
    if (!this.cornAreas.length) return;
    const geo = mergeGeos([
      { geo: new THREE.PlaneGeometry(1.5, 2.5).translate(0, 1.25, 0), matrix: new THREE.Matrix4() },
      { geo: new THREE.PlaneGeometry(1.5, 2.5).translate(0, 1.25, 0), matrix: new THREE.Matrix4().makeRotationY(Math.PI / 2) },
    ]);
    const m = new THREE.MeshLambertMaterial({ map: getTexture('corn'), alphaTest: 0.45, side: THREE.DoubleSide, color: 0xb8b8a0 });
    let count = 0;
    for (const [x0, z0, x1, z1, sp] of this.cornAreas) count += Math.ceil((x1 - x0) / sp) * Math.ceil((z1 - z0) / sp);
    const im = new THREE.InstancedMesh(geo, m, count);
    const d = new THREE.Object3D();
    let i = 0;
    for (const [x0, z0, x1, z1, sp] of this.cornAreas)
      for (let x = x0; x < x1; x += sp)
        for (let z = z0; z < z1; z += sp) {
          d.position.set(x + (rng() - 0.5) * sp * 0.8, 0, z + (rng() - 0.5) * sp * 0.8);
          d.rotation.set(0, rng() * Math.PI, (rng() - 0.5) * 0.12);
          const s = 0.85 + rng() * 0.35;
          d.scale.set(s, s * (0.9 + rng() * 0.25), s);
          d.updateMatrix();
          im.setMatrixAt(i++, d.matrix);
        }
    im.count = i;
    im.receiveShadow = true;
    this.root.add(im);
  }

  _buildWater() {
    for (const [x0, z0, x1, z1, y] of this.waters) {
      const t = getTexture('water').clone();
      t.needsUpdate = true;
      t.repeat.set((x1 - x0) / 10, (z1 - z0) / 10);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshStandardMaterial({ map: t, color: 0x5a7a8a, roughness: 0.12, metalness: 0.65 }));
      m.rotation.x = -Math.PI / 2;
      m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
      this.root.add(m);
      this.waterMeshes.push(t);
    }
  }

  _buildLights(quality) {
    const n = quality === 'low' ? 2 : 4;
    this.pool = [];
    for (let i = 0; i < n; i++) {
      const l = new THREE.PointLight(0xffc080, 0, 18, 1.6);
      l.userData.spot = null;
      this.root.add(l);
      this.pool.push(l);
    }
    const gm = new THREE.SpriteMaterial({ map: getTexture('glow'), color: 0xffc888, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 });
    for (const s of this.lightSpots) {
      if (!s.glow) continue;
      const sp = new THREE.Sprite(gm);
      sp.position.set(s.x, s.y, s.z);
      sp.scale.set(2.6, 2.6, 1);
      this.root.add(sp);
    }
    this._lt = 0;
  }

  update(dt, cam, effects) {
    this.time += dt;
    const t = this.time;
    if (this.sky) this.sky.position.copy(cam.position);
    if (this.stars) this.stars.position.copy(cam.position);
    if (this.moon) {
      this.moon.position.copy(cam.position).addScaledVector(this.moonDir, 180);
      this.moonCore.position.copy(this.moon.position);
    }
    this._lt -= dt;
    if (this._lt <= 0) {
      this._lt = 0.25;
      const cx = cam.position.x, cz = cam.position.z;
      const sorted = this.lightSpots
        .map((s) => [s, (s.x - cx) ** 2 + (s.z - cz) ** 2])
        .filter((a) => a[1] < 70 * 70)
        .sort((a, b) => a[1] - b[1]);
      for (let i = 0; i < this.pool.length; i++) {
        const l = this.pool[i];
        const s = sorted[i] ? sorted[i][0] : null;
        l.userData.spot = s;
        if (s) {
          l.position.set(s.x, s.y, s.z);
          l.color.setHex(s.color);
          l.distance = s.dist;
        } else l.intensity = 0;
      }
    }
    for (const l of this.pool) {
      const s = l.userData.spot;
      if (!s) continue;
      let k = 1;
      if (s.flicker === 1) k = Math.sin(t * 23 + s.x) > 0.7 || Math.sin(t * 3.1 + s.z) > 0.9 ? 0.15 : 1;
      else if (s.flicker === 2) k = 0.78 + Math.sin(t * 13 + s.x) * 0.12 + Math.sin(t * 29 + s.z) * 0.1;
      l.intensity = s.intensity * k;
    }
    if (effects) {
      const cx = cam.position.x, cz = cam.position.z;
      for (const f of this.fireSpots) {
        if ((f.x - cx) ** 2 + (f.z - cz) ** 2 > 60 * 60) continue;
        effects.fire(f.x, f.y, f.z, f.r, dt, 1.4);
      }
    }
    for (const w of this.waterMeshes) {
      w.offset.x = Math.sin(t * 0.07) * 0.4;
      w.offset.y = t * 0.02;
    }
  }

  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((o) => {
      if (o.isMesh || o.isPoints || o.isInstancedMesh) {
        if (o.geometry && !o.geometry.parameters) o.geometry.dispose();
      }
    });
    this.scene.fog = null;
  }
}
