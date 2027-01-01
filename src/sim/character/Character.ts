import * as THREE from "three";
import type { MaterialLibrary } from "../environment/materials";

export interface CharacterState {
  /** horizontal speed in m/s */
  speed: number;
  /** a weapon is in hand */
  aiming: boolean;
  /** radians, positive looks up */
  aimPitch: number;
}

function damp(current: number, target: number, rate: number, dt: number): number {
  return current + (target - current) * Math.min(1, rate * dt);
}

function capsule(len: number, r: number, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 4, 12);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Stylised cartoon range visitor. Built from real proportions (1.78 m tall,
 * slightly enlarged head for a friendly cartoon read) on a jointed hierarchy
 * that is driven procedurally: idle breathing, a full walk cycle, and a
 * weapon-ready pose blend. The character never knows anything about weapons;
 * it just exposes a hand mount.
 */
export class Character {
  root = new THREE.Group();
  /** attach point for anything the character holds (weapons use this) */
  handMount = new THREE.Object3D();
  /** secondary support mount on the left hand */
  supportMount = new THREE.Object3D();

  private bob = new THREE.Group();
  private pelvis = new THREE.Group();
  private spine = new THREE.Group();
  private neck = new THREE.Group();
  private head = new THREE.Group();

  private hipL = new THREE.Group();
  private hipR = new THREE.Group();
  private kneeL = new THREE.Group();
  private kneeR = new THREE.Group();
  private ankleL = new THREE.Group();
  private ankleR = new THREE.Group();

  private shoulderL = new THREE.Group();
  private shoulderR = new THREE.Group();
  private elbowL = new THREE.Group();
  private elbowR = new THREE.Group();
  private wristL = new THREE.Group();
  private wristR = new THREE.Group();

  private phase = 0;
  private time = 0;
  private aimW = 0;

  constructor(mats: MaterialLibrary) {
    this.root.name = "Character";
    this.root.add(this.bob);
    this.build(mats);
  }

  /* ------------------------------------------------------------------ */

  private build(mats: MaterialLibrary) {
    const skin = mats.pbr("char-skin", { color: 0xd8a480, roughness: 0.62, metalness: 0, envMapIntensity: 0.35 });
    const shirt = mats.pbr("char-shirt", { color: 0x33486a, roughness: 0.82, metalness: 0 });
    const shirtTrim = mats.pbr("char-shirt-trim", { color: 0x22314a, roughness: 0.8 });
    const pants = mats.pbr("char-pants", { color: 0x4a5154, roughness: 0.88 });
    const pantsDark = mats.pbr("char-pants-dark", { color: 0x2f3437, roughness: 0.9 });
    const boots = mats.pbr("char-boots", { color: 0x24262a, roughness: 0.55, metalness: 0.08, envMapIntensity: 0.5 });
    const hair = mats.pbr("char-hair", { color: 0x3a2b22, roughness: 0.72 });
    const eyeWhite = mats.pbr("char-eye-white", { color: 0xf4f2ee, roughness: 0.3 });
    const pupil = mats.pbr("char-pupil", { color: 0x2b3340, roughness: 0.22 });
    const brow = mats.pbr("char-brow", { color: 0x2b211b, roughness: 0.7 });
    const muffs = mats.pbr("earcup", { color: 0xd2571c, roughness: 0.55, metalness: 0.1 });
    const bandMat = mats.powderCoat("earband", 0x22252a, 0.5);

    /* ---------------- pelvis & torso ---------------- */
    this.bob.add(this.pelvis);
    this.pelvis.position.set(0, 0.94, 0);

    // hips block
    const hips = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.12, 4, 14), pants);
    hips.scale.set(1.18, 0.82, 0.86);
    hips.position.y = -0.01;
    hips.castShadow = true;
    hips.receiveShadow = true;
    this.pelvis.add(hips);

    // belt
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.026, 6, 20), mats.pbr("char-belt", { color: 0x211d1a, roughness: 0.6 }));
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.05, 0.86, 1);
    belt.position.y = 0.11;
    belt.castShadow = true;
    this.pelvis.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, 0.02), mats.steel());
    buckle.position.set(0, 0.11, -0.165);
    this.pelvis.add(buckle);

    this.pelvis.add(this.spine);
    this.spine.position.set(0, 0.08, 0);

    // torso: tapered capsule, flattened front-to-back
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.175, 0.16, 5, 16), shirt);
    torso.scale.set(1.12, 1.0, 0.74);
    torso.position.y = 0.2;
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.spine.add(torso);
    // chest yoke / shoulders
    const yoke = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.36, 4, 12), shirt);
    yoke.rotation.z = Math.PI / 2;
    yoke.scale.set(1, 1, 0.8);
    yoke.position.set(0, 0.41, 0);
    yoke.castShadow = true;
    this.spine.add(yoke);
    // collar
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.05, 14), shirtTrim);
    collar.position.y = 0.5;
    this.spine.add(collar);
    // placket + ID badge for a range-staff look
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 0.012), shirtTrim);
    placket.position.set(0, 0.32, -0.152);
    this.spine.add(placket);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.05, 0.006), mats.plastic("badge", 0xd9d6cb, 0.5));
    badge.position.set(0.1, 0.36, -0.146);
    badge.rotation.y = -0.18;
    this.spine.add(badge);

    /* ---------------- head ---------------- */
    this.spine.add(this.neck);
    this.neck.position.set(0, 0.515, 0);
    const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.075, 12), skin);
    neckMesh.position.y = 0.03;
    neckMesh.castShadow = true;
    this.neck.add(neckMesh);

    this.neck.add(this.head);
    this.head.position.set(0, 0.13, 0);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.125, 22, 16), skin);
    skull.scale.set(1, 1.06, 0.96);
    skull.castShadow = true;
    skull.receiveShadow = true;
    this.head.add(skull);
    // jaw / chin
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.084, 16, 12), skin);
    jaw.scale.set(1.02, 0.82, 0.95);
    jaw.position.set(0, -0.068, -0.02);
    jaw.castShadow = true;
    this.head.add(jaw);

    // hair cap
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.131, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), hair);
    hairCap.scale.set(1.01, 1.06, 0.99);
    hairCap.position.y = 0.006;
    hairCap.rotation.x = -0.16;
    hairCap.castShadow = true;
    this.head.add(hairCap);
    const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.093, 14, 10), hair);
    fringe.scale.set(1.1, 0.42, 0.5);
    fringe.position.set(0.02, 0.078, -0.097);
    fringe.rotation.x = 0.35;
    this.head.add(fringe);

    // face
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 14, 12), eyeWhite);
      eye.scale.set(1, 1.05, 0.65);
      eye.position.set(sx * 0.048, 0.012, -0.105);
      this.head.add(eye);
      const pupilMesh = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 12, 10), pupil);
      pupilMesh.position.set(sx * 0.048, 0.008, -0.119);
      this.head.add(pupilMesh);
      const browMesh = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.013, 0.014), brow);
      browMesh.position.set(sx * 0.05, 0.055, -0.113);
      browMesh.rotation.z = sx * -0.12;
      this.head.add(browMesh);
    }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.021, 12, 10), skin);
    nose.scale.set(0.9, 1.25, 1.1);
    nose.position.set(0, -0.02, -0.129);
    this.head.add(nose);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.011, 0.014), mats.pbr("char-mouth", { color: 0x7a3b34, roughness: 0.7 }));
    mouth.position.set(0, -0.066, -0.109);
    this.head.add(mouth);
    // ears (just visible below the earmuffs)
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), skin);
      ear.scale.set(0.42, 1, 0.7);
      ear.position.set(sx * 0.122, -0.01, 0.006);
      this.head.add(ear);
    }

    // ear defenders worn on the head
    for (const sx of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 10), muffs);
      cup.scale.set(0.62, 1.05, 1.05);
      cup.position.set(sx * 0.138, 0.005, 0.012);
      cup.castShadow = true;
      this.head.add(cup);
      const seal = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 6, 14), mats.powderCoat("earseal", 0x1a1c1e, 0.7));
      seal.rotation.y = Math.PI / 2;
      seal.position.set(sx * 0.126, 0.005, 0.012);
      this.head.add(seal);
    }
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.141, 0.013, 6, 20, Math.PI), bandMat);
    band.position.set(0, 0.02, 0.012);
    band.castShadow = true;
    this.head.add(band);

    /* ---------------- legs ---------------- */
    for (const side of [-1, 1] as const) {
      const hip = side < 0 ? this.hipL : this.hipR;
      const knee = side < 0 ? this.kneeL : this.kneeR;
      const ankle = side < 0 ? this.ankleL : this.ankleR;
      this.pelvis.add(hip);
      hip.position.set(side * 0.098, -0.03, 0);

      const thigh = capsule(0.45, 0.092, pants);
      thigh.position.y = -0.225;
      thigh.scale.set(0.95, 1, 1);
      hip.add(thigh);

      hip.add(knee);
      knee.position.set(0, -0.43, 0);
      // knee pad
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), pantsDark);
      pad.scale.set(0.85, 0.9, 0.7);
      pad.position.set(0, 0.0, -0.03);
      knee.add(pad);

      const shin = capsule(0.44, 0.072, pants);
      shin.position.y = -0.215;
      shin.scale.set(1, 1, 0.94);
      knee.add(shin);
      // cuff
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.082, 0.06, 14), pantsDark);
      cuff.position.y = -0.39;
      knee.add(cuff);

      knee.add(ankle);
      ankle.position.set(0, -0.42, 0);
      // boot
      const bootUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.066, 0.06, 4, 12), boots);
      bootUpper.rotation.x = Math.PI / 2;
      bootUpper.scale.set(1, 1, 0.85);
      bootUpper.position.set(0, 0.028, -0.03);
      bootUpper.castShadow = true;
      ankle.add(bootUpper);
      const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.075, 4, 12), boots);
      toe.rotation.z = Math.PI / 2;
      toe.scale.set(0.9, 1, 1);
      toe.position.set(0, 0.005, -0.085);
      toe.castShadow = true;
      ankle.add(toe);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.028, 0.27), boots);
      sole.position.set(0, -0.052, -0.055);
      sole.castShadow = true;
      ankle.add(sole);
    }

    /* ---------------- arms ---------------- */
    for (const side of [-1, 1] as const) {
      const shoulder = side < 0 ? this.shoulderL : this.shoulderR;
      const elbow = side < 0 ? this.elbowL : this.elbowR;
      const wrist = side < 0 ? this.wristL : this.wristR;
      this.spine.add(shoulder);
      shoulder.position.set(side * 0.215, 0.43, 0);

      // deltoid / sleeve
      const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 12), shirt);
      deltoid.scale.set(1, 0.98, 0.95);
      deltoid.castShadow = true;
      shoulder.add(deltoid);
      const upper = capsule(0.32, 0.072, shirt);
      upper.position.y = -0.16;
      upper.scale.set(1, 1, 0.95);
      shoulder.add(upper);
      // sleeve hem
      const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.081, 0.079, 0.035, 12), shirtTrim);
      hem.position.y = -0.275;
      shoulder.add(hem);

      shoulder.add(elbow);
      elbow.position.set(0, -0.3, 0);
      const fore = capsule(0.28, 0.058, skin);
      fore.position.y = -0.14;
      elbow.add(fore);
      // rolled cuff at elbow
      const cuff2 = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.07, 0.04, 12), shirtTrim);
      cuff2.position.y = -0.025;
      elbow.add(cuff2);

      elbow.add(wrist);
      wrist.position.set(0, -0.28, 0);
      // mitten hand
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 12), skin);
      hand.scale.set(0.9, 1.15, 0.72);
      hand.position.y = -0.045;
      hand.castShadow = true;
      wrist.add(hand);
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.019, 0.032, 3, 8), skin);
      thumb.rotation.z = side * 0.9;
      thumb.position.set(side * -0.04, -0.045, -0.02);
      wrist.add(thumb);
    }

    // weapon mounts: the hand's local -Y axis points along the forearm, so the
    // mount is rolled -90° about X to make its -Z face character-forward when
    // the arm is raised into the ready pose.
    this.handMount.name = "handMount";
    this.handMount.position.set(0, -0.055, -0.005);
    this.handMount.rotation.set(-Math.PI / 2 - 0.27, 0, 0);
    this.wristR.add(this.handMount);

    this.supportMount.name = "supportMount";
    this.supportMount.position.set(0, -0.055, -0.005);
    this.supportMount.rotation.set(-Math.PI / 2 - 0.27, 0, 0);
    this.wristL.add(this.supportMount);
  }

  /* ------------------------------------------------------------------ */
  /* animation                                                           */
  /* ------------------------------------------------------------------ */

  update(dt: number, state: CharacterState): void {
    this.time += dt;
    const t = this.time;
    const amp = Math.min(1.15, state.speed / 1.45);
    this.phase += dt * (2.4 + state.speed * 2.5);
    const p = this.phase;
    this.aimW = damp(this.aimW, state.aiming ? 1 : 0, 7, dt);
    const w = this.aimW;

    /* torso & head base -------------------------------------------------- */
    const breath = Math.sin(t * 1.45) * (1 - w * 0.5);
    const idleSway = Math.sin(t * 0.72) * (1 - w * 0.6);

    this.bob.position.y = -0.02 * amp + Math.abs(Math.sin(p)) * 0.022 * amp + breath * 0.005 - w * 0.014;
    this.bob.rotation.x = -0.04 * amp - w * 0.03;

    this.pelvis.rotation.y = Math.sin(p) * 0.1 * amp;
    this.pelvis.rotation.z = -Math.sin(p) * 0.045 * amp + idleSway * 0.01;
    this.spine.rotation.y = -Math.sin(p) * 0.11 * amp;
    this.spine.rotation.x = 0.02 * amp + w * 0.05 + Math.sin(t * 1.45) * 0.008;
    this.spine.rotation.z = idleSway * 0.008;

    this.head.rotation.y = -this.spine.rotation.y * 0.6 + Math.sin(t * 0.42) * 0.16 * (1 - w * 0.7);
    this.head.rotation.x = -state.aimPitch * 0.55 - 0.02 + Math.sin(t * 0.63) * 0.03 * (1 - w);
    this.head.rotation.z = Math.sin(t * 0.31) * 0.025 * (1 - w);

    /* legs --------------------------------------------------------------- */
    const legSwing = Math.sin(p) * 0.6 * amp;
    const legBack = 0.22 * amp;
    const kneeLbend = Math.max(0, -Math.sin(p - 0.55)) * 1.35 * amp;
    const kneeRbend = Math.max(0, Math.sin(p + 0.55)) * 1.35 * amp;

    this.hipL.rotation.x = legSwing + legBack;
    this.hipR.rotation.x = -legSwing + legBack;
    this.hipL.rotation.z = 0.035 + 0.02 * amp;
    this.hipR.rotation.z = -0.035 - 0.02 * amp;
    this.kneeL.rotation.x = -kneeLbend - 0.06;
    this.kneeR.rotation.x = -kneeRbend - 0.06;
    this.ankleL.rotation.x = -(this.hipL.rotation.x + this.kneeL.rotation.x) * 0.72 + 0.02;
    this.ankleR.rotation.x = -(this.hipR.rotation.x + this.kneeR.rotation.x) * 0.72 + 0.02;

    /* arms --------------------------------------------------------------- */
    const swing = Math.sin(p) * 0.55 * amp;
    // relaxed carry
    const rxL = -swing + 0.06;
    const rxR = swing + 0.06;
    const relShoulderZ = 0.14;
    const relElbow = 0.22 + Math.max(0, -Math.sin(p)) * 0.35 * amp;

    // weapon-ready pose: both arms forward, elbows softened, hands together
    const aimPitch = THREE.MathUtils.clamp(-state.aimPitch, -0.55, 0.75);
    const aimRxR = 1.33 + aimPitch * 0.85;
    const aimRxL = 1.2 + aimPitch * 0.8;

    const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

    this.shoulderR.rotation.x = lerp(rxR, aimRxR, w);
    this.shoulderR.rotation.y = lerp(0, -0.16, w);
    this.shoulderR.rotation.z = lerp(-relShoulderZ, -0.06, w);
    this.elbowR.rotation.x = lerp(relElbow, 0.6, w);
    this.elbowR.rotation.z = lerp(0, 0.06, w);
    this.wristR.rotation.x = lerp(0, -0.1, w);

    this.shoulderL.rotation.x = lerp(rxL, aimRxL, w);
    this.shoulderL.rotation.y = lerp(0, 0.3, w);
    this.shoulderL.rotation.z = lerp(relShoulderZ, 0.45, w);
    this.elbowL.rotation.x = lerp(relElbow, 0.95, w);
    this.elbowL.rotation.y = lerp(0, 0.25, w);
    this.wristL.rotation.x = lerp(0, -0.15, w);

    // subtle life in the shoulders while idle
    this.shoulderL.position.y = 0.43 + breath * 0.004;
    this.shoulderR.position.y = 0.43 + breath * 0.004;
  }

  /** place the character instantly */
  place(x: number, z: number, yaw: number): void {
    this.root.position.set(x, 0, z);
    this.root.rotation.y = yaw;
  }
}
