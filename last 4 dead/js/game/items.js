import * as THREE from 'three';
import { buildWeapon } from '../models/weapons.js';
import { PROPS } from '../models/props.js';
import { WEAPONS } from './data.js';
import { getTexture } from '../core/textures.js';

const LIE_FLAT = ['smg', 'smg_silenced', 'pump', 'chrome', 'auto', 'combat', 'rifle', 'ak', 'desert', 'hunting', 'sniper', 'glauncher', 'lmg', 'axe', 'machete', 'bat', 'crowbar', 'katana', 'pan', 'chainsaw', 'pistol', 'pistols', 'magnum', 'adrenaline'];

export function itemName(type) {
  if (type === 'ammo') return 'Ammo';
  return (WEAPONS[type] && WEAPONS[type].name) || type;
}

export class Items {
  constructor(game) {
    this.game = game;
    this.root = new THREE.Group();
    game.engine.scene.add(this.root);
    this.items = new Map();
    this.props = new Map();
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: getTexture('glow'), color: 0x9fd0ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.halo.visible = false;
    this.root.add(this.halo);
    this.t = 0;
  }

  makeMesh(type) {
    const g = buildWeapon(type);
    if (LIE_FLAT.includes(type)) {
      const holder = new THREE.Group();
      g.rotation.z = Math.PI / 2;
      g.position.y = 0.03;
      holder.add(g);
      return holder;
    }
    return g;
  }

  load(list) {
    for (const it of list) this.add({ ...it });
  }

  add(it) {
    if (it.type !== 'ammo') {
      it.mesh = this.makeMesh(it.type);
      it.mesh.position.set(it.x, it.y, it.z);
      it.mesh.rotation.y = it.rot || 0;
      this.root.add(it.mesh);
    }
    it.taken = false;
    this.items.set(it.id, it);
    return it;
  }

  setTaken(id) {
    const it = this.items.get(id);
    if (!it || it.infinite) return;
    it.taken = true;
    if (it.mesh) it.mesh.visible = false;
    if (it.drop) {
      if (it.mesh) this.root.remove(it.mesh);
      this.items.delete(id);
    }
  }

  addDrop(key, d) {
    const id = 'd:' + key;
    if (this.items.has(id)) return;
    this.add({ id, key, type: d.t, x: d.x, y: d.y, z: d.z, rot: d.r || 0, ammo: d.a, mag: d.m, drop: true });
  }

  removeDrop(key) {
    const id = 'd:' + key;
    const it = this.items.get(id);
    if (!it) return;
    if (it.mesh) this.root.remove(it.mesh);
    this.items.delete(id);
  }

  pick(ox, oy, oz, dx, dy, dz, maxDist, feet) {
    let best = null, bestT = maxDist;
    for (const it of this.items.values()) {
      if (it.taken) continue;
      const cx = it.x - ox, cy = it.y + 0.12 - oy, cz = it.z - oz;
      const t = cx * dx + cy * dy + cz * dz;
      if (t < 0 || t > bestT + 0.4) continue;
      const px = cx - dx * t, py = cy - dy * t, pz = cz - dz * t;
      const r = it.type === 'ammo' ? 0.7 : 0.42;
      if (px * px + py * py + pz * pz < r * r && t < bestT) {
        bestT = t;
        best = it;
      }
    }
    if (!best && feet) {
      let bd = 1.1;
      for (const it of this.items.values()) {
        if (it.taken) continue;
        const d = Math.hypot(it.x - feet.x, it.z - feet.z);
        if (d < bd && Math.abs(it.y - feet.y) < 1.2) {
          const ax = it.x - ox, az = it.z - oz, l = Math.hypot(ax, az) || 1;
          if ((ax * dx + az * dz) / l > 0.3) {
            bd = d;
            best = it;
          }
        }
      }
    }
    if (best) {
      const len = Math.hypot(best.x - ox, best.y + 0.12 - oy, best.z - oz);
      if (len > 0.4) {
        const h = this.game.world.collision.raycast(ox, oy, oz, (best.x - ox) / len, (best.y + 0.12 - oy) / len, (best.z - oz) / len, len - 0.35, 'shoot', false);
        if (h) return null;
      }
    }
    return best;
  }

  loadProps(list) {
    for (const p of list) {
      const prop = PROPS[p.type]();
      prop.g.position.set(p.x, p.y, p.z);
      prop.g.rotation.y = (p.x * 13 + p.z * 7) % 6;
      prop.g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      this.root.add(prop.g);
      this.props.set(p.id, { ...p, mesh: prop.g, r: p.type === 'propane' ? 0.32 : 0.28, h: p.type === 'propane' ? 0.9 : 0.45, alive: true });
    }
  }

  propRay(ox, oy, oz, dx, dy, dz, maxDist) {
    let best = null, bestT = maxDist;
    for (const p of this.props.values()) {
      if (!p.alive) continue;
      const cx = p.x - ox, cy = p.y + p.h * 0.5 - oy, cz = p.z - oz;
      const t = cx * dx + cy * dy + cz * dz;
      if (t < 0 || t > bestT) continue;
      const px = cx - dx * t, py = cy - dy * t, pz = cz - dz * t;
      if (px * px + pz * pz < p.r * p.r && Math.abs(py) < p.h * 0.6) {
        bestT = t;
        best = p;
      }
    }
    return best ? { prop: best, t: bestT } : null;
  }

  removeProp(id) {
    const p = this.props.get(id);
    if (!p || !p.alive) return null;
    p.alive = false;
    this.root.remove(p.mesh);
    return p;
  }

  update(dt, target) {
    this.t += dt;
    if (target && !target.taken) {
      this.halo.visible = true;
      this.halo.position.set(target.x, target.y + 0.15, target.z);
      const s = (target.type === 'ammo' ? 1.6 : 0.9) + Math.sin(this.t * 6) * 0.1;
      this.halo.scale.set(s, s, 1);
    } else this.halo.visible = false;
  }

  clear() {
    this.game.engine.scene.remove(this.root);
  }
}
