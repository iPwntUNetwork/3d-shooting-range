import { TARGET_ART } from "../textures";

/**
 * Qualification course: a fixed string of rounds on one lane, scored off the
 * rings that are actually printed on the paper target.
 *
 * The ring boundaries live in `TARGET_ART` (texture pixels) and are the same
 * numbers `targetTexture()` draws with, so the band the player sees and the
 * band we score can never drift apart.
 */

export const QUAL_SHOTS = 10;
export const QUAL_MAX_SCORE = QUAL_SHOTS * 10;

/** pad the target sits at when a string starts; also the lane's live distance */
export interface QualShotRecord {
  /** band value, 5..10 (head shots count 10) */
  points: number;
  /** same as points, kept named for the scorecard breakdown */
  ring: number;
  head: boolean;
  /** hit offset from the centre of the ring stack, millimetres */
  xMm: number;
  yMm: number;
}

export interface QualBadge {
  key: "expert" | "sharpshooter" | "marksman" | "unqualified";
  name: string;
  blurb: string;
  colour: string;
}

export interface QualResult {
  laneIndex: number;
  distance: number;
  score: number;
  hits: number;
  shots: number;
  /** 0..1 */
  accuracy: number;
  headshots: number;
  /** extreme spread of the group, millimetres (0 when fewer than 2 hits) */
  groupMm: number;
  /** mean distance from the group centroid, millimetres */
  meanMm: number;
  /** band value (5..10) -> number of shots in that band */
  bands: Record<number, number>;
  badge: QualBadge;
  durationSec: number;
}

const BADGES: QualBadge[] = [
  { key: "expert", name: "Expert", blurb: "Ironwood record board material.", colour: "#7ee0a3" },
  { key: "sharpshooter", name: "Sharpshooter", blurb: "Tight, deliberate, repeatable.", colour: "#ffc14d" },
  { key: "marksman", name: "Marksman", blurb: "Qualified. Keep the group together.", colour: "#e8a33c" },
  { key: "unqualified", name: "Unqualified", blurb: "Slow down and hold the sight picture.", colour: "#8b9198" },
];

const THRESHOLDS: [number, QualBadge["key"]][] = [
  [95, "expert"],
  [88, "sharpshooter"],
  [78, "marksman"],
];

export function badgeFor(score: number): QualBadge {
  for (const [min, key] of THRESHOLDS) {
    if (score >= min) return BADGES.find((b) => b.key === key)!;
  }
  return BADGES[BADGES.length - 1];
}

/**
 * Score one bullet hole. `u`/`v` are the impact's UV on the paper plane
 * (`PlaneGeometry` UVs run 0..1 left to right, bottom to top, and the texture
 * is flipped in Y, so canvas y = (1 - v) * texH).
 */
export function scoreAtUV(u: number, v: number, widthM: number, heightM: number): QualShotRecord {
  const { texW, texH, ringX, ringY, ringRadii, headX, headY, headR } = TARGET_ART;
  const px = u * texW;
  const py = (1 - v) * texH;

  const mmPerPxX = (widthM * 1000) / texW;
  const mmPerPxY = (heightM * 1000) / texH;

  const dx = px - ringX;
  const dy = py - ringY;
  const r = Math.hypot(dx, dy);

  const xMm = dx * mmPerPxX;
  const yMm = dy * mmPerPxY;

  // head ring: worth a full 10 and called out separately
  if (Math.hypot(px - headX, py - headY) <= headR) {
    return { points: 10, ring: 10, head: true, xMm, yMm };
  }

  // inside the innermost printed circle is the 10 band, each circle outwards
  // drops one point; the paper outside the last circle is still a 5
  let points = 5;
  for (let i = 0; i < ringRadii.length; i++) {
    if (r <= ringRadii[i]) {
      points = 10 - i;
      break;
    }
  }
  return { points, ring: points, head: false, xMm, yMm };
}

export class QualificationCourse {
  phase: "idle" | "running" | "finished" = "idle";
  laneIndex = 0;
  distance = 0;
  shots: (QualShotRecord | null)[] = [];
  private startedAt = 0;
  private endedAt = 0;

  get score(): number {
    return this.shots.reduce((sum, s) => sum + (s ? s.points : 0), 0);
  }

  get hits(): number {
    return this.shots.reduce((n, s) => n + (s ? 1 : 0), 0);
  }

  get remaining(): number {
    return Math.max(0, QUAL_SHOTS - this.shots.length);
  }

  start(laneIndex: number, distance: number, now: number): void {
    this.phase = "running";
    this.laneIndex = laneIndex;
    this.distance = distance;
    this.shots = [];
    this.startedAt = now;
    this.endedAt = 0;
  }

  /** one trigger pull: `null` means nothing landed on the paper */
  record(shot: QualShotRecord | null, now: number): boolean {
    if (this.phase !== "running") return false;
    this.shots.push(shot);
    if (this.shots.length >= QUAL_SHOTS) {
      this.phase = "finished";
      this.endedAt = now;
      return true;
    }
    return false;
  }

  abort(): void {
    this.phase = "idle";
    this.shots = [];
  }

  result(): QualResult {
    const hits = this.shots.filter((s): s is QualShotRecord => s !== null);
    const score = this.score;
    const bands: Record<number, number> = { 10: 0, 9: 0, 8: 0, 7: 0, 6: 0, 5: 0 };
    for (const h of hits) bands[h.ring] = (bands[h.ring] ?? 0) + 1;

    let groupMm = 0;
    for (let i = 0; i < hits.length; i++) {
      for (let j = i + 1; j < hits.length; j++) {
        groupMm = Math.max(groupMm, Math.hypot(hits[i].xMm - hits[j].xMm, hits[i].yMm - hits[j].yMm));
      }
    }
    let meanMm = 0;
    if (hits.length) {
      let cx = 0;
      let cy = 0;
      for (const h of hits) {
        cx += h.xMm;
        cy += h.yMm;
      }
      cx /= hits.length;
      cy /= hits.length;
      meanMm =
        hits.reduce((sum, h) => sum + Math.hypot(h.xMm - cx, h.yMm - cy), 0) / hits.length;
    }

    return {
      laneIndex: this.laneIndex,
      distance: this.distance,
      score,
      hits: hits.length,
      shots: this.shots.length,
      accuracy: this.shots.length ? hits.length / this.shots.length : 0,
      headshots: hits.filter((h) => h.head).length,
      groupMm,
      meanMm,
      bands,
      badge: badgeFor(score),
      durationSec: Math.max(0, (this.endedAt || this.startedAt) - this.startedAt) / 1000,
    };
  }
}
