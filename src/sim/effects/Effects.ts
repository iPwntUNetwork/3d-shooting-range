import * as THREE from "three";
import { sharedTextures } from "../textures";
import type { MuzzleFlashSpec, RaycastHit } from "../weapons/types";
import { createSaluteProp } from "./SaluteProp";

export type RaycastFn = (origin: THREE.Vector3, direction: THREE.Vector3, maxDistance: number) => RaycastHit;

interface SmokeParticle {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  life: number;
  maxLife: number;
  vel: THREE.Vector3;
  size0: number;
  size1: number;
  opacity: number;
  drag: number;
  spin: number;
  buoyancy: number;
}

interface FlashItem {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  life: number;
  maxLife: number;
  base: number;
}

interface Glow {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  life: number;
  maxLife: number;
  size: number;
}

interface Spark {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
}

interface FloatScore {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  life: number;
  maxLife: number;
  rise: number;
  drift: THREE.Vector3;
  base: number;
}

interface ConeFlash {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
}

interface Tracer {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
}

interface Casing {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
  life: number;
  resting: boolean;
  bounces: number;
}

interface Hole {
  mesh: THREE.Mesh;
  parent: THREE.Object3D;
}

interface Projectile {
  group: THREE.Group;
  /** the saluting passenger riding the rocket, facing back at the shooter */
  figure: THREE.Object3D;
  saluteArm: THREE.Object3D;
  head: THREE.Object3D;
  /** resting height of the figure above the projectile origin */
  figureRestY: number;
  /** soft orange halo riding with the passenger */
  aura: THREE.Sprite;
  /** warm light on the uniform itself */
  setGlow: (intensity: number, color?: number) => void;
  active: boolean;
  dir: THREE.Vector3;
  speed: number;
  range: number;
  traveled: number;
  trailColor: number;
  trailTimer: number;
  life: number;
  /** seconds since launch, drives the salute animation */
  age: number;
}

export interface EffectsOptions {
  raycast: RaycastFn;
  onShake?: (amount: number) => void;
  /** called when a projectile detonates: the report, plus whatever it hit */
  onDetonate?: (point: THREE.Vector3, object: THREE.Object3D | null) => void;
}

/**
 * Pooled visual effects for simulated firing: muzzle flashes, tracers, smoke,
 * ejected casings, bullet holes in whatever was hit, and rocket projectiles.
 * Nothing here knows about specific weapons - it is driven by the weapon
 * manager's effect calls.
 */
export class Effects {
  group = new THREE.Group();

  private smokePool: SmokeParticle[] = [];
  private flashes: FlashItem[] = [];
  private cones: ConeFlash[] = [];
  private tracers: Tracer[] = [];
  private casings: Casing[] = [];
  private holes: Hole[] = [];
  private holeCursor = 0;
  private projectiles: Projectile[] = [];
  private sparks: Spark[] = [];
  private glows: Glow[] = [];
  private floats: FloatScore[] = [];
  /** cached score labels, keyed by text + colour */
  private labelTextures = new Map<string, THREE.Texture>();
  private flashLight: THREE.PointLight;
  private flashLightLife = 0;
  private readonly maxHoles = 110;

  constructor(private opts: EffectsOptions) {
    this.group.name = "Effects";
    const tex = sharedTextures();

    /* smoke ---------------------------------------------------------- */
    for (let i = 0; i < 54; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex.smoke,
        transparent: true,
        depthWrite: false,
        opacity: 0,
        color: 0xc8c4bc,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.frustumCulled = true;
      this.group.add(sprite);
      this.smokePool.push({
        sprite,
        mat,
        life: 0,
        maxLife: 1,
        vel: new THREE.Vector3(),
        size0: 0.1,
        size1: 0.6,
        opacity: 0.3,
        drag: 1.6,
        spin: 0,
        buoyancy: 0.25,
      });
    }

    /* muzzle flashes -------------------------------------------------- */
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex.flash,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0,
        color: 0xffd28a,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.group.add(sprite);
      this.flashes.push({ sprite, mat, life: 0, maxLife: 0.06, base: 0.4 });
    }
    const coneGeo = new THREE.ConeGeometry(0.5, 1.5, 10, 1, true);
    coneGeo.rotateX(-Math.PI / 2);
    coneGeo.translate(0, 0, -0.75);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffc987,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(coneGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.cones.push({ mesh, mat, life: 0 });
    }

    /* tracer pool ----------------------------------------------------- */
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffcc88,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6, 1, true), mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.tracers.push({ mesh, mat, life: 0 });
    }

    /* casings --------------------------------------------------------- */
    const brass = new THREE.MeshStandardMaterial({ color: 0xb58a3a, metalness: 1, roughness: 0.32, envMapIntensity: 1.0 });
    for (let i = 0; i < 22; i++) {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.022, 8), brass);
      mesh.visible = false;
      mesh.castShadow = false;
      this.group.add(mesh);
      this.casings.push({
        mesh,
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        life: 0,
        resting: false,
        bounces: 0,
      });
    }

    /* bullet holes ---------------------------------------------------- */
    const holeMat = new THREE.MeshBasicMaterial({
      map: tex.hole,
      transparent: true,
      depthWrite: false,
      opacity: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    for (let i = 0; i < this.maxHoles; i++) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), holeMat);
      mesh.visible = false;
      mesh.frustumCulled = true;
      mesh.matrixAutoUpdate = true;
      this.holes.push({ mesh, parent: this.group });
    }

    /* blast glows ----------------------------------------------------- */
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex.flash,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0,
        color: 0xff3a10,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.frustumCulled = false;
      this.group.add(sprite);
      this.glows.push({ sprite, mat, life: 0, maxLife: 1, size: 1 });
    }

    /* sparks (rocket blast) -------------------------------------------- */
    for (let i = 0; i < 26; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex.flash,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0,
        color: 0xffc06a,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.frustumCulled = false;
      this.group.add(sprite);
      this.sparks.push({ sprite, mat, vel: new THREE.Vector3(), life: 0, maxLife: 1, size: 0.05 });
    }

    /* floating score labels ------------------------------------------- */
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.SpriteMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        opacity: 0,
        toneMapped: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.frustumCulled = false;
      sprite.renderOrder = 20;
      this.group.add(sprite);
      this.floats.push({
        sprite,
        mat,
        life: 0,
        maxLife: 1.1,
        rise: 0.5,
        drift: new THREE.Vector3(),
        base: 0.13,
      });
    }

    /* rocket projectiles ---------------------------------------------- */
    // A saluting passenger stands on the rocket stage and rides it downrange.
    // The figure is built facing -Z (the travel direction) and the holder is
    // turned around, so the salute faces the shooter instead of their back.
    const rocketMat = new THREE.MeshStandardMaterial({ color: 0x6d7550, metalness: 0.4, roughness: 0.6 });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb055, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const coreFlameMat = new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    const stageY = 0;
    const figureY = stageY + 0.052;
    for (let i = 0; i < 3; i++) {
      const grp = new THREE.Group();

      // rocket stage under the boots
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.043, 0.44, 12), rocketMat);
      body.rotation.x = Math.PI / 2;
      body.position.set(0, stageY, 0.02);
      grp.add(body);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 12), rocketMat);
      nose.rotation.x = -Math.PI / 2;
      nose.position.set(0, stageY, -0.28);
      grp.add(nose);
      for (let f = 0; f < 3; f++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.13, 0.16), rocketMat);
        const a = (f / 3) * Math.PI * 2 + Math.PI / 3;
        fin.position.set(Math.cos(a) * 0.05, stageY + Math.sin(a) * 0.05, 0.17);
        fin.rotation.z = a - Math.PI / 2;
        grp.add(fin);
      }

      // exhaust
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.34, 10, 1, true), flameMat);
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(0, stageY, 0.34);
      grp.add(flame);
      const core = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.18, 8, 1, true), coreFlameMat);
      core.rotation.x = -Math.PI / 2;
      core.position.set(0, stageY, 0.26);
      grp.add(core);

      // the passenger, turned to face the firing line
      const prop = createSaluteProp();
      prop.group.scale.setScalar(1.3); // oversized so the salute reads at 15-22 m
      const figure = new THREE.Group();
      figure.position.set(0, figureY, 0);
      figure.rotation.y = Math.PI;
      figure.add(prop.group);
      grp.add(figure);

      // orange halo around the passenger while he is in the air
      const aura = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex.flash,
          color: 0xff8a2c,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          opacity: 0,
        }),
      );
      aura.position.set(0, figureY + 0.5, -0.02);
      aura.scale.setScalar(1.7);
      aura.visible = false;
      grp.add(aura);

      grp.visible = false;
      grp.frustumCulled = false;
      this.group.add(grp);
      this.projectiles.push({
        group: grp,
        figure,
        saluteArm: prop.saluteArm,
        head: prop.head,
        figureRestY: figureY,
        aura,
        setGlow: prop.setGlow,
        active: false,
        dir: new THREE.Vector3(),
        speed: 50,
        range: 300,
        traveled: 0,
        trailColor: 0x9aa2ab,
        trailTimer: 0,
        life: 0,
        age: 0,
      });
    }

    /* muzzle light ---------------------------------------------------- */
    this.flashLight = new THREE.PointLight(0xffd08a, 0, 14, 2);
    this.flashLight.position.set(0, 1.4, 0);
    this.group.add(this.flashLight);
  }

  /* ------------------------------------------------------------------ */
  /* effect triggers                                                     */
  /* ------------------------------------------------------------------ */

  muzzleFlash(spec: MuzzleFlashSpec): void {
    const f = this.flashes.find((x) => x.life <= 0) ?? this.flashes[0];
    f.sprite.position.copy(spec.position).addScaledVector(spec.direction, 0.05);
    f.base = 0.42 * spec.scale;
    f.sprite.scale.setScalar(f.base);
    f.mat.color.setHex(spec.color);
    f.mat.opacity = 1;
    f.mat.rotation = Math.random() * Math.PI * 2;
    f.sprite.visible = true;
    f.maxLife = 0.055 + 0.02 * Math.random();
    f.life = f.maxLife;

    const c = this.cones.find((x) => x.life <= 0);
    if (c) {
      c.mesh.position.copy(spec.position);
      c.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), spec.direction.clone().normalize());
      c.mesh.rotateZ(Math.random() * 6.28);
      c.mesh.scale.setScalar(0.28 * spec.scale);
      c.mat.color.setHex(spec.color);
      c.mat.opacity = 0.95;
      c.mesh.visible = true;
      c.life = 0.045;
    }

    if (spec.light > 0) {
      this.flashLight.position.copy(spec.position);
      this.flashLight.color.setHex(spec.color);
      this.flashLight.intensity = spec.light * 5.5;
      this.flashLightLife = 0.09;
    }
  }

  tracer(from: THREE.Vector3, to: THREE.Vector3, color: number): void {
    const t = this.tracers.find((x) => x.life <= 0);
    if (!t) return;
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    if (len < 0.3) return;
    t.mesh.position.copy(from).addScaledVector(dir, 0.5);
    t.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const r = 0.008 + len * 0.0012;
    t.mesh.scale.set(r / 0.012, len, r / 0.012);
    t.mat.color.setHex(color);
    t.mat.opacity = 0.85;
    t.mesh.visible = true;
    t.life = 0.075;
  }

  smoke(position: THREE.Vector3, direction: THREE.Vector3, amount: number, color = 0xbfbab1): void {
    const count = Math.min(4, Math.max(1, Math.round(amount * 2.4)));
    for (let i = 0; i < count; i++) {
      const p = this.smokePool.find((x) => x.life <= 0);
      if (!p) return;
      const spread = 0.35 + amount * 0.2;
      p.sprite.position
        .copy(position)
        .addScaledVector(direction, 0.12 + Math.random() * 0.2 * amount)
        .add(new THREE.Vector3((Math.random() - 0.5) * spread * 0.3, (Math.random() - 0.5) * spread * 0.3, (Math.random() - 0.5) * spread * 0.3));
      p.vel
        .copy(direction)
        .multiplyScalar(0.5 + Math.random() * 0.9 * amount)
        .add(new THREE.Vector3((Math.random() - 0.5) * 0.35, 0.18 + Math.random() * 0.32, (Math.random() - 0.5) * 0.35));
      p.size0 = 0.08 + amount * 0.07;
      p.size1 = p.size0 * (3.6 + Math.random() * 2.2);
      p.maxLife = 0.7 + Math.random() * 0.9 + amount * 0.35;
      p.life = p.maxLife;
      p.opacity = Math.min(0.42, 0.14 + amount * 0.13);
      p.drag = 1.1 + Math.random() * 0.8;
      p.spin = (Math.random() - 0.5) * 1.2;
      p.buoyancy = 0.22 + Math.random() * 0.3;
      p.sprite.visible = true;
      p.sprite.position.copy(p.sprite.position);
      p.sprite.scale.setScalar(p.size0);
      p.mat.color.setHex(color);
      p.mat.opacity = p.opacity;
      p.mat.rotation = Math.random() * 6.28;
    }
  }

  ejectCasing(position: THREE.Vector3, direction: THREE.Vector3, kind: "pistol" | "rifle" | "rocket"): void {
    const c = this.casings.find((x) => x.life <= 0);
    if (!c) return;
    const scale = kind === "rifle" ? 1.5 : 1;
    c.mesh.scale.setScalar(scale);
    c.mesh.visible = true;
    c.mesh.position.copy(position);
    c.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    const right = new THREE.Vector3().crossVectors(direction, new THREE.Vector3(0, 1, 0)).normalize();
    c.vel
      .copy(right)
      .multiplyScalar(1.4 + Math.random() * 1.3)
      .add(new THREE.Vector3(0, 1.1 + Math.random() * 0.9, 0))
      .addScaledVector(direction, -0.3 + Math.random() * 0.5);
    c.angVel.set((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 22, (Math.random() - 0.5) * 26);
    c.life = 7 + Math.random() * 3;
    c.resting = false;
    c.bounces = 0;
  }

  /**
   * Score label that floats up off a hit and fades - the "+10" pop that makes
   * a paper target feel like it is paying out.
   */
  floatScore(position: THREE.Vector3, text: string, color: number, size = 1): void {
    const f = this.floats.find((x) => x.life <= 0) ?? this.floats[0];
    const tex = this.labelTexture(text, color);
    f.mat.map = tex;
    f.mat.color.set(0xffffff);
    f.mat.opacity = 0;
    f.mat.needsUpdate = true;
    f.sprite.position.copy(position);
    f.sprite.position.y += 0.04;
    f.sprite.scale.setScalar(f.base * size);
    f.sprite.visible = true;
    f.life = f.maxLife;
    f.drift.set((Math.random() - 0.5) * 0.08, 0, (Math.random() - 0.5) * 0.08);
    f.base = 0.13 * size;
  }

  /** bright splat of light at a hit point, colour keyed to the ring */
  popAt(position: THREE.Vector3, color: number, scale = 0.16): void {
    const flash = this.flashes.find((f) => f.life <= 0);
    if (!flash) return;
    flash.mat.color.setHex(color);
    flash.mat.opacity = 0.9;
    flash.sprite.position.copy(position);
    flash.sprite.position.z += 0.01;
    flash.sprite.scale.setScalar(scale);
    flash.sprite.visible = true;
    flash.life = 0.16;
    flash.maxLife = 0.16;
    flash.base = scale;
  }

  /** cached canvas label, so popping "10" a hundred times builds one texture */
  private labelTexture(text: string, color: number): THREE.Texture {
    const key = `${text}|${color}`;
    const hit = this.labelTextures.get(key);
    if (hit) return hit;
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("2D canvas unavailable");
    ctx.clearRect(0, 0, 256, 128);
    const hex = `#${color.toString(16).padStart(6, "0")}`;
    ctx.font = "700 92px 'Helvetica Neue', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = 12;
    ctx.strokeStyle = "rgba(4,6,8,0.82)";
    ctx.strokeText(text, 128, 66, 236);
    ctx.fillStyle = hex;
    ctx.fillText(text, 128, 66, 236);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this.labelTextures.set(key, t);
    return t;
  }

  impact(hit: RaycastHit, direction: THREE.Vector3, holeRadius: number): void {
    if (hit.object) this.addHole(hit, Math.max(0.006, holeRadius * 2.2));
    // small dust puff kicked back off the surface
    const pos = hit.point.clone().addScaledVector(hit.normal, 0.03);
    this.smoke(pos, hit.normal.clone().addScaledVector(direction, -0.55), 0.22, 0xc9c4b8);
  }

  private addHole(hit: RaycastHit, size: number): void {
    const object = hit.object;
    if (!object) return;
    const h = this.holes[this.holeCursor % this.holes.length];
    this.holeCursor++;
    if (h.mesh.parent && h.mesh.parent !== this.group) h.mesh.parent.remove(h.mesh);
    const localPoint = object.worldToLocal(hit.point.clone());
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(object.matrixWorld).invert();
    const localNormal = hit.normal.clone().applyMatrix3(normalMatrix).normalize();
    h.mesh.position.copy(localPoint).addScaledVector(localNormal, 0.0035);
    h.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), localNormal);
    h.mesh.rotateZ(Math.random() * Math.PI * 2);
    h.mesh.scale.setScalar(size);
    h.mesh.visible = true;
    object.add(h.mesh);
    h.parent = object;
  }

  launchProjectile(position: THREE.Vector3, direction: THREE.Vector3, spec: { speed: number; range: number; trailColor: number }): void {
    const p = this.projectiles.find((x) => !x.active) ?? this.projectiles[0];
    p.active = true;
    p.dir.copy(direction).normalize();
    p.speed = spec.speed;
    p.range = spec.range;
    p.traveled = 0;
    p.trailColor = spec.trailColor;
    p.trailTimer = 0;
    p.life = 6;
    p.age = 0;
    p.figure.position.y = p.figureRestY;
    p.figure.rotation.set(0, Math.PI, 0);
    p.saluteArm.rotation.set(0, 0, 0);
    p.head.rotation.set(0, 0, 0);
    p.aura.material.opacity = 0;
    p.aura.visible = true;
    p.setGlow(0.35);
    p.group.position.copy(position);
    p.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), p.dir);
    p.group.visible = true;
  }

  /* ------------------------------------------------------------------ */
  /* update                                                              */
  /* ------------------------------------------------------------------ */

  update(dt: number): void {
    /* muzzle flash sprites */
    for (const f of this.flashes) {
      if (f.life <= 0) continue;
      f.life -= dt;
      const k = Math.max(0, f.life / f.maxLife);
      f.mat.opacity = k;
      f.sprite.scale.setScalar(f.base * (1 + (1 - k) * 0.9));
      if (f.life <= 0) {
        f.sprite.visible = false;
        f.mat.opacity = 0;
      }
    }
    for (const c of this.cones) {
      if (c.life <= 0) continue;
      c.life -= dt;
      c.mat.opacity = Math.max(0, c.life / 0.045) * 0.9;
      c.mesh.scale.setScalar(c.mesh.scale.x * (1 + dt * 4));
      if (c.life <= 0) c.mesh.visible = false;
    }
    /* tracers */
    for (const t of this.tracers) {
      if (t.life <= 0) continue;
      t.life -= dt;
      t.mat.opacity = Math.max(0, t.life / 0.075) * 0.85;
      if (t.life <= 0) t.mesh.visible = false;
    }
    /* smoke */
    for (const p of this.smokePool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.sprite.visible = false;
        p.mat.opacity = 0;
        continue;
      }
      const k = 1 - p.life / p.maxLife;
      p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.vel.y += p.buoyancy * dt;
      p.sprite.position.addScaledVector(p.vel, dt);
      p.sprite.scale.setScalar(p.size0 + (p.size1 - p.size0) * k);
      p.mat.opacity = p.opacity * (1 - k) * (1 - k * 0.2);
      p.mat.rotation += p.spin * dt;
      p.sprite.position.y = Math.max(0.03, p.sprite.position.y);
    }
    /* casings */
    for (const c of this.casings) {
      if (c.life <= 0) continue;
      c.life -= dt;
      if (c.life <= 0) {
        c.mesh.visible = false;
        continue;
      }
      if (c.resting) continue;
      c.vel.y -= 9.81 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.angVel.x * dt;
      c.mesh.rotation.y += c.angVel.y * dt;
      c.mesh.rotation.z += c.angVel.z * dt;
      if (c.mesh.position.y < 0.008) {
        c.mesh.position.y = 0.008;
        c.bounces++;
        if (c.bounces > 2 || Math.abs(c.vel.y) < 0.35) {
          c.resting = true;
          c.mesh.rotation.x = Math.PI / 2;
          c.mesh.rotation.z = 0;
        } else {
          c.vel.y = Math.abs(c.vel.y) * 0.34;
          c.vel.x *= 0.6;
          c.vel.z *= 0.6;
          c.angVel.multiplyScalar(0.5);
        }
      }
    }
    /* blast glows */
    for (const g of this.glows) {
      if (g.life <= 0) continue;
      g.life -= dt;
      if (g.life <= 0) {
        g.sprite.visible = false;
        g.mat.opacity = 0;
        continue;
      }
      const k = 1 - g.life / g.maxLife;
      g.sprite.scale.setScalar(g.size * (0.35 + k * 0.95));
      g.mat.opacity = Math.max(0, 1 - k * k) * 0.9;
    }
    /* sparks */
    for (const s of this.sparks) {
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.sprite.visible = false;
        s.mat.opacity = 0;
        continue;
      }
      const k = s.life / s.maxLife;
      s.vel.y -= 9.81 * dt;
      s.vel.multiplyScalar(Math.max(0, 1 - 1.4 * dt));
      s.sprite.position.addScaledVector(s.vel, dt);
      s.sprite.scale.setScalar(s.size * (0.6 + k * 0.8));
      s.mat.opacity = Math.min(1, k * 1.8);
    }

    /* floating score labels */
    for (const f of this.floats) {
      if (f.life <= 0) continue;
      f.life -= dt;
      const k = Math.max(0, f.life / f.maxLife);
      if (f.life <= 0) {
        f.sprite.visible = false;
        f.mat.opacity = 0;
        continue;
      }
      const age = 1 - k; // 0 at spawn, 1 when gone
      f.sprite.position.y += f.rise * dt * (1 - age * 0.55);
      f.sprite.position.addScaledVector(f.drift, dt);
      // fade in fast, hold, then fade out
      f.mat.opacity = Math.min(1, age * 6) * Math.min(1, k * 2.4);
      f.sprite.scale.setScalar(f.base * (0.82 + age * 0.35));
    }
    /* muzzle light decay */
    if (this.flashLightLife > 0) {
      this.flashLightLife -= dt;
      this.flashLight.intensity *= Math.max(0, 1 - dt * 16);
      if (this.flashLightLife <= 0) this.flashLight.intensity = 0;
    }
    /* projectiles */
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.life -= dt;
      const step = p.speed * dt;
      const hit = this.opts.raycast(p.group.position, p.dir, step + 0.05);
      if (hit.object && hit.distance <= step + 0.02) {
        this.detonate(hit.point, hit.normal, hit.object);
        this.deactivate(p);
        continue;
      }
      p.group.position.addScaledVector(p.dir, step);
      p.traveled += step;
      p.age += dt;
      // the passenger keeps saluting: a little bob, a sway, a wobbling hand
      const bob = Math.sin(p.age * 7.4);
      p.figure.position.y += (p.figureRestY + Math.abs(bob) * 0.022 - p.figure.position.y) * Math.min(1, dt * 18);
      p.figure.rotation.z = Math.sin(p.age * 5.1) * 0.05;
      p.figure.rotation.x = Math.sin(p.age * 3.3) * 0.035;
      p.saluteArm.rotation.z = Math.sin(p.age * 9.2) * 0.05;
      p.head.rotation.y = Math.sin(p.age * 2.2) * 0.16;
      // the flame under his boots lights him: fade the halo in, then flicker
      const flicker = 0.78 + Math.sin(p.age * 17.3) * 0.12 + Math.sin(p.age * 31.7) * 0.08;
      p.aura.material.opacity = Math.min(0.62, p.age * 6) * flicker;
      p.aura.scale.setScalar(1.7 + Math.sin(p.age * 12.5) * 0.12);
      p.setGlow(0.3 + flicker * 0.35);
      p.trailTimer -= dt;
      if (p.trailTimer <= 0) {
        p.trailTimer = 0.03;
        this.smoke(p.group.position.clone().addScaledVector(p.dir, -0.34), p.dir.clone().multiplyScalar(0.2), 0.55, 0xd2cec6);
      }
      if (p.traveled > p.range || p.life <= 0) this.deactivate(p);
    }
  }

  private deactivate(p: Projectile): void {
    p.active = false;
    p.group.visible = false;
  }

  /** expanding, fading light bloom - the red wash of the explosion */
  private bloom(position: THREE.Vector3, color: number, size: number, life: number, opacity = 0.9): void {
    const g = this.glows.find((x) => x.life <= 0);
    if (!g) return;
    g.sprite.position.copy(position);
    g.sprite.scale.setScalar(size * 0.35);
    g.mat.color.setHex(color);
    g.mat.opacity = opacity;
    g.size = size;
    g.maxLife = life;
    g.life = life;
    g.sprite.visible = true;
  }

  /** spray of hot sparks, used by the rocket blast */
  private sparkBurst(position: THREE.Vector3, normal: THREE.Vector3, count: number, power: number): void {
    for (let i = 0; i < count; i++) {
      const s = this.sparks.find((x) => x.life <= 0);
      if (!s) return;
      s.sprite.position.copy(position);
      const dir = new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        Math.random() * 1.4,
        (Math.random() - 0.5) * 2,
      )
        .normalize()
        .addScaledVector(normal, 0.75)
        .normalize();
      s.vel.copy(dir).multiplyScalar(power * (0.35 + Math.random() * 0.9));
      s.maxLife = 0.32 + Math.random() * 0.65;
      s.life = s.maxLife;
      s.size = 0.035 + Math.random() * 0.07;
      s.mat.opacity = 1;
      s.mat.color.setHex(Math.random() < 0.35 ? 0xfff0c0 : 0xffb457);
      s.sprite.scale.setScalar(s.size);
      s.sprite.visible = true;
    }
  }

  detonate(point: THREE.Vector3, normal: THREE.Vector3, object: THREE.Object3D | null = null): void {
    // fireball core + light, hot enough to wash red over the room
    this.muzzleFlash({ position: point, direction: normal, scale: 3.4, color: 0xff4a16, light: 9.5 });
    this.bloom(point, 0xff2a06, 4.2, 0.55, 0.95);
    this.bloom(point, 0xff5a1e, 2.6, 0.34, 0.85);
    this.sparkBurst(point, normal, 22, 7.5);

    // rolling fire, then the smoke cloud on top of it
    this.smoke(point, normal, 2.4, 0xff4d14);
    this.smoke(point, normal, 2.4, 0xff8a2c);
    this.smoke(point, normal, 2.8, 0x8d8078);
    for (let i = 0; i < 8; i++) {
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.1, Math.random() - 0.5).normalize();
      this.smoke(point.clone().addScaledVector(dir, 0.2), dir, 1.5, i % 3 === 0 ? 0x8f8a80 : 0xb0aaa0);
    }

    // shock ring
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff5a24, transparent: true, opacity: 0.62, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.16, 24), ringMat);
    ring.position.copy(point).addScaledVector(normal, 0.06);
    ring.lookAt(point.clone().add(normal));
    this.group.add(ring);
    const start = performance.now();
    const expand = () => {
      const t = (performance.now() - start) / 420;
      if (t >= 1) {
        this.group.remove(ring);
        ringMat.dispose();
        ring.geometry.dispose();
        return;
      }
      const sc = 1 + t * 13;
      ring.scale.setScalar(sc);
      ringMat.opacity = 0.62 * (1 - t);
      requestAnimationFrame(expand);
    };
    expand();
    this.opts.onShake?.(0.34);
    this.opts.onDetonate?.(point, object);
  }

  /** remove every visible effect (used when resetting the range) */
  clear(): void {
    for (const p of this.smokePool) {
      p.life = 0;
      p.sprite.visible = false;
    }
    for (const h of this.holes) {
      h.mesh.visible = false;
    }
    for (const c of this.casings) {
      c.life = 0;
      c.mesh.visible = false;
    }
    for (const p of this.projectiles) this.deactivate(p);
  }
}
