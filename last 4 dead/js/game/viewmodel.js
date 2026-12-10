import * as THREE from 'three';
import { buildWeapon } from '../models/weapons.js';
import { LOOKS } from '../models/survivors.js';
import { getTexture } from '../core/textures.js';
import { WEAPONS } from './data.js';
import { clamp, damp } from '../core/util.js';

const POSE = {
  pistol: { pos: [0.15, -0.16, -0.36], rot: [0, 0, 0] },
  smg: { pos: [0.16, -0.19, -0.4], rot: [0, 0, 0] },
  rifle: { pos: [0.17, -0.2, -0.46], rot: [0, 0, 0] },
  shotgun: { pos: [0.17, -0.2, -0.44], rot: [0, 0, 0] },
  sniper: { pos: [0.17, -0.19, -0.48], rot: [0, 0, 0] },
  launcher: { pos: [0.17, -0.21, -0.42], rot: [0, 0, 0] },
  melee: { pos: [0.3, -0.34, -0.5], rot: [0, 0, 0] },
  chainsaw: { pos: [0.18, -0.3, -0.5], rot: [0.08, 0, 0] },
  throw: { pos: [0.2, -0.22, -0.38], rot: [0.1, 0, 0] },
  heal: { pos: [0.2, -0.36, -0.62], rot: [0.35, 0.35, 0] },
  defib: { pos: [0.2, -0.36, -0.62], rot: [0.35, 0.35, 0] },
  pills: { pos: [0.16, -0.2, -0.36], rot: [0.2, 0, 0] },
};

export class ViewModel {
  constructor(engine) {
    this.engine = engine;
    this.scene = engine.vmScene;
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.holder = new THREE.Group();
    this.root.add(this.holder);
    this.model = null;
    this.model2 = null;
    this.kind = 'smg';
    this.id = null;
    this.bob = 0;
    this.t = 0;
    this.kick = 0;
    this.kickV = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.flashT = 0;
    this.arms = [this._arm(), this._arm()];
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: getTexture('glow'), color: 0xffc070, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.flash.visible = false;
    this.flash.scale.set(0.25, 0.25, 1);
    this.root.add(this.flash);
    this.anchorR = new THREE.Vector3(0.42, -0.7, -0.2);
    this.anchorL = new THREE.Vector3(-0.12, -0.72, -0.3);
    this._v = new THREE.Vector3();
    this.setClass('assault');
  }

  _arm() {
    const g = new THREE.Group();
    const sg = new THREE.BoxGeometry(0.055, 0.055, 1);
    sg.translate(0, 0, 0.5);
    const sleeve = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.95, map: getTexture('cloth') }));
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.075, 0.09), new THREE.MeshStandardMaterial({ color: 0xc89070, roughness: 0.8 }));
    g.add(sleeve);
    this.root.add(g);
    this.root.add(hand);
    return { sleeve, hand, g };
  }

  setClass(cls) {
    const L = LOOKS[cls] || LOOKS.assault;
    const sleeveCol = cls === 'assault' ? 0x6b6f72 : cls === 'brawler' ? 0x161618 : L.shirt;
    const handCol = cls === 'assault' ? 0xb08a50 : cls === 'brawler' ? 0x1a1a1a : L.skin;
    for (const a of this.arms) {
      a.sleeve.material.color.setHex(sleeveCol);
      a.hand.material.color.setHex(handCol);
    }
  }

  setWeapon(id) {
    if (this.id === id) return;
    this.id = id;
    if (this.model && this.model.parent) this.model.parent.remove(this.model);
    if (this.model2 && this.model2.parent) this.model2.parent.remove(this.model2);
    this.model = this.model2 = null;
    if (!id) return;
    const w = WEAPONS[id];
    this.kind = w.type === 'smg' ? 'smg' : w.type === 'lmg' ? 'rifle' : w.type;
    if (!POSE[this.kind]) this.kind = 'rifle';
    this.model = buildWeapon(id);
    this.model.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    if (!this.poseG) {
      this.poseG = new THREE.Group();
      this.holder.add(this.poseG);
    }
    this.poseG.quaternion.identity();
    this.poseG.position.set(0, 0, 0);
    if (this.kind === 'melee') {
      this.poseG.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-0.32, 0.62, -0.72).normalize());
      this.poseG.position.set(0, -0.05, 0.08);
    }
    this.poseG.add(this.model);
    if (id === 'pistols') {
      this.model2 = buildWeapon('pistol');
      this.model2.position.set(-0.3, 0, 0);
      this.holder.add(this.model2);
    }
    const u = this.model.userData;
    this.magBase = u.mag ? u.mag.position.clone() : null;
    this.pumpBase = u.pump ? u.pump.position.z : 0;
    const gr = new THREE.Object3D();
    gr.position.set(0, -0.06, 0.03);
    this.model.add(gr);
    this.gripR = gr;
    const gl = new THREE.Object3D();
    if (this.kind === 'melee') gl.position.set(0, -0.01, 0.1);
    else if (id === 'pistols' && this.model2) {
      gl.position.set(0, -0.06, 0.03);
      this.model2.add(gl);
    } else gl.position.copy(u.gripL);
    if (!(id === 'pistols' && this.model2)) this.model.add(gl);
    this.gripL = gl;
  }

  fire(big = 1) {
    this.kickV += 3.2 * big;
    this.flashT = 0.045;
    const m = this.model && this.model.userData.muzzle;
    if (m) {
      m.getWorldPosition(this._v);
      this.flash.position.copy(this._v);
      this.flash.material.rotation = Math.random() * 6;
      const s = 0.18 + Math.random() * 0.12 * big;
      this.flash.scale.set(s, s, 1);
      this.engine.vmFlash.position.copy(this._v);
    }
    this.engine.vmFlash.intensity = 4;
  }

  muzzleWorld(out) {
    const m = this.model && this.model.userData.muzzle;
    if (!m) return null;
    m.getWorldPosition(out);
    return out;
  }

  update(dt, s) {
    this.t += dt;
    const P = POSE[this.kind] || POSE.rifle;
    this.bob += dt * (s.move > 0.1 ? 7 + 4 * s.move : 1.5);
    const bx = Math.sin(this.bob) * 0.013 * s.move;
    const by = Math.abs(Math.cos(this.bob)) * 0.015 * s.move + Math.sin(this.t * 1.7) * 0.003;
    this.swayX = damp(this.swayX, clamp(-s.lookX * 0.9, -0.06, 0.06), 9, dt);
    this.swayY = damp(this.swayY, clamp(s.lookY * 0.9, -0.05, 0.05), 9, dt);
    this.kickV += (-this.kick * 260 - this.kickV * 24) * dt;
    this.kick += this.kickV * dt;
    const h = this.holder;
    h.position.set(P.pos[0] + bx + this.swayX * 0.5, P.pos[1] + by - (1 - s.switchP) * 0.38 - (s.down ? 0.06 : 0) + this.swayY * 0.3, P.pos[2] + this.kick * 0.06);
    h.rotation.set(P.rot[0] + this.kick * 0.12 + this.swayY, P.rot[1] + this.swayX * 1.5, P.rot[2] + this.swayX * 0.8 + (s.down ? 0.35 : 0));
    if (s.air) h.position.y += 0.02;
    if (s.reloadP >= 0) {
      const k = Math.sin(clamp(s.reloadP, 0, 1) * Math.PI);
      if (s.shell) {
        h.rotation.z += 0.35;
        h.rotation.x += Math.abs(Math.sin(s.reloadP * Math.PI * 2)) * 0.1;
      } else {
        h.rotation.x -= k * 0.45;
        h.rotation.z += k * 0.45;
        h.position.y -= k * 0.06;
        if (this.magBase && this.model.userData.mag) {
          const m = this.model.userData.mag;
          const r = s.reloadP;
          const off = r < 0.2 ? r / 0.2 : r < 0.55 ? 1 : r < 0.75 ? 1 - (r - 0.55) / 0.2 : 0;
          m.position.set(this.magBase.x, this.magBase.y - off * 0.25, this.magBase.z);
        }
      }
    } else if (this.magBase && this.model && this.model.userData.mag) this.model.userData.mag.position.copy(this.magBase);
    if (this.model && this.model.userData.pump) this.model.userData.pump.position.z = this.pumpBase + Math.sin(clamp(s.pump, 0, 1) * Math.PI) * 0.08;
    if (s.swingP >= 0) {
      const e = s.swingP < 0.5 ? 2 * s.swingP * s.swingP : 1 - Math.pow(-2 * s.swingP + 2, 2) / 2;
      h.rotation.z += 1.2 - e * 2.6;
      h.rotation.x -= Math.sin(s.swingP * Math.PI) * 0.9;
      h.position.x += 0.12 - e * 0.32;
      h.position.y += Math.sin(s.swingP * Math.PI) * 0.06;
    }
    if (s.shoveP >= 0) {
      const k = Math.sin(clamp(s.shoveP, 0, 1) * Math.PI);
      h.position.x -= k * 0.14;
      h.position.z -= k * 0.12;
      h.rotation.z += k * 0.8;
      h.rotation.y += k * 0.5;
    }
    if (s.useP >= 0) {
      h.position.y -= 0.08;
      h.position.x += Math.sin(this.t * 22) * 0.004;
      h.rotation.x -= 0.4;
    }
    if (s.arm) {
      h.position.z += 0.1;
      h.position.y += 0.06;
      h.rotation.x += 0.5;
    }
    if (s.saw) {
      h.position.x += (Math.random() - 0.5) * 0.006;
      h.position.y += (Math.random() - 0.5) * 0.006;
    }
    if (this.model && this.model.userData.light) this.model.userData.light.visible = Math.sin(this.t * 10) > 0;
    this.root.visible = !s.scoped && !s.hide;
    this.flashT -= dt;
    this.flash.visible = this.flashT > 0 && this.root.visible;
    if (this.flashT <= 0) this.engine.vmFlash.intensity = Math.max(0, this.engine.vmFlash.intensity - dt * 60);
    this.root.updateMatrixWorld(true);
    if (this.model && this.gripR && this.gripL) {
      this._place(this.arms[0], this.gripR, this.anchorR);
      this._place(this.arms[1], this.gripL, this.kind === 'melee' || this.kind === 'heal' || this.kind === 'pills' || this.kind === 'defib' || this.kind === 'throw' ? null : this.anchorL);
    }
  }

  _place(arm, grip, anchor) {
    if (!anchor) {
      arm.g.visible = false;
      arm.hand.visible = false;
      return;
    }
    arm.g.visible = true;
    arm.hand.visible = true;
    grip.getWorldPosition(this._v);
    arm.hand.position.copy(this._v);
    arm.hand.quaternion.copy(this.holder.quaternion);
    arm.g.position.copy(this._v);
    arm.g.lookAt(anchor);
    arm.g.scale.set(1, 1, this._v.distanceTo(anchor));
  }
}
