import * as THREE from "three";
import { ROOM } from "../config";
import type { MaterialLibrary } from "./materials";
import { box, cyl } from "./geo";
import type { QualResult } from "../scoring/Qualification";
import { BOARD_H, BOARD_W, paintBoard, type BoardState } from "./scoreboardArt";

/**
 * Standing scoreboard on the firing line: a self lit LCD panel on the right
 * hand wall, fed by the qualification course. Shows the standing string while
 * it runs and the result card when it finishes.
 */
export class Scoreboard {
  group = new THREE.Group();
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private texture: THREE.CanvasTexture;
  private mat: THREE.MeshBasicMaterial;

  constructor(
    private mats: MaterialLibrary,
    /** wall mount on the right hand side, level with the firing line */
    x = ROOM.halfWidth - 0.05,
    z = ROOM.firingLineZ + 0.55,
  ) {
    this.group.name = "Scoreboard";

    this.canvas = document.createElement("canvas");
    this.canvas.width = BOARD_W;
    this.canvas.height = BOARD_H;
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas unavailable");
    this.ctx = ctx;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    // self lit, so it reads in the dim downrange lighting
    this.mat = new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false });

    const faceW = 0.58;
    const faceH = (faceW * BOARD_H) / BOARD_W;
    const panelY = 1.44;

    const frameMat = this.mats.pbr("board-frame", { color: 0x14181a, roughness: 0.62, metalness: 0.35 });
    const back = box(faceW + 0.05, faceH + 0.05, 0.03, frameMat, 0, 0, 0.032, { cast: true });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(faceW, faceH), this.mat);
    face.position.z = 0.048;
    const hood = box(faceW + 0.07, 0.012, 0.07, frameMat, 0, faceH / 2 + 0.031, 0.035, { cast: true });

    // small amber status lamp in the corner, so the board reads as live
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffb545 });
    const lamp = cyl(0.011, 0.011, 0.006, lampMat, faceW / 2 - 0.032, faceH / 2 - 0.03, 0.05, 10);
    lamp.rotation.x = Math.PI / 2;

    const mount = new THREE.Group();
    mount.position.y = panelY;
    mount.add(back, face, hood, lamp);
    this.group.add(mount);

    this.group.position.set(x, 0, z);
    // face into the range (-X) from the right hand wall
    this.group.rotation.y = -Math.PI / 2;

    this.drawIdle();
  }

  private paint(state: BoardState): void {
    paintBoard(this.ctx, state);
    this.texture.needsUpdate = true;
  }

  drawIdle(): void {
    this.paint({ mode: "idle" });
  }

  drawRunning(shot: number, score: number, distance: number): void {
    this.paint({ mode: "running", shot, score, distance });
  }

  drawResult(result: QualResult): void {
    this.paint({ mode: "result", result });
  }
}
