import * as THREE from 'three';
import { setAnisotropy } from './textures.js';

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    this.quality = 'medium';
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
    const r = this.renderer;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.2;
    r.autoClear = false;
    r.shadowMap.enabled = false;
    r.shadowMap.type = THREE.PCFShadowMap;
    setAnisotropy(r.capabilities.getMaxAnisotropy());

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, 1, 0.05, 230);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.vmScene = new THREE.Scene();
    this.vmCamera = new THREE.PerspectiveCamera(60, 1, 0.01, 20);
    this.vmHemi = new THREE.HemisphereLight(0xb8c4e0, 0x3a3228, 2.6);
    this.vmScene.add(this.vmHemi);
    this.vmKey = new THREE.DirectionalLight(0xffe2c0, 2.8);
    this.vmKey.position.set(0.5, 1, 0.8);
    this.vmScene.add(this.vmKey);
    this.vmFill = new THREE.DirectionalLight(0x9ab0ff, 1.4);
    this.vmFill.position.set(-1, 0.3, -0.2);
    this.vmScene.add(this.vmFill);
    this.vmFlash = new THREE.PointLight(0xffbb66, 0, 3, 2);
    this.vmFlash.position.set(0.1, 0, -0.8);
    this.vmScene.add(this.vmFlash);

    this.baseFov = 75;
    this.onResize = null;
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  setQuality(q) {
    this.quality = q;
    this.renderer.shadowMap.enabled = q === 'high';
    this.resize();
  }

  pixelRatio() {
    const dpr = window.devicePixelRatio || 1;
    if (this.quality === 'low') return Math.min(0.75, dpr);
    if (this.quality === 'high') return Math.min(2, dpr);
    return Math.min(1, dpr);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.vmCamera.aspect = w / h;
    this.vmCamera.updateProjectionMatrix();
    if (this.onResize) this.onResize();
  }

  pixelScale() {
    return this.renderer.domElement.height * 0.5 * this.camera.projectionMatrix.elements[5];
  }

  setFov(f) {
    if (Math.abs(this.camera.fov - f) < 0.01) return;
    this.camera.fov = f;
    this.camera.updateProjectionMatrix();
    if (this.onResize) this.onResize();
  }

  render(showVM = true) {
    const r = this.renderer;
    r.clear();
    r.render(this.scene, this.camera);
    if (showVM) {
      r.clearDepth();
      r.render(this.vmScene, this.vmCamera);
    }
  }
}
