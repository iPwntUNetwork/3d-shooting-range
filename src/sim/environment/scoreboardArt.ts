import { QUAL_SHOTS, type QualResult } from "../scoring/Qualification";

/**
 * Canvas art for the firing line scoreboard, kept separate from the mesh so it
 * can be rendered and checked on its own (`npm run art` harnesses do exactly
 * that). Everything is drawn at 512 x 320 and mapped onto a 0.58 m panel.
 */

export const BOARD_W = 512;
export const BOARD_H = 320;

export type BoardState =
  | { mode: "idle" }
  | { mode: "running"; shot: number; score: number; distance: number }
  | { mode: "result"; result: QualResult };

type Ctx = CanvasRenderingContext2D;

const AMBER = "#ffb545";

function label(
  ctx: Ctx,
  text: string,
  y: number,
  size: number,
  colour: string,
  weight = 700,
  spacing = 2,
): void {
  ctx.font = `${weight} ${size}px 'Courier New', monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = colour;
  const spaced = ctx as Ctx & { letterSpacing: string };
  if (spacing && "letterSpacing" in ctx) spaced.letterSpacing = `${spacing}px`;
  ctx.fillText(text, BOARD_W / 2, y, BOARD_W - 40);
  if (spacing && "letterSpacing" in ctx) spaced.letterSpacing = "0px";
}

function frame(ctx: Ctx): void {
  ctx.fillStyle = "#05080a";
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);

  const glow = ctx.createRadialGradient(BOARD_W / 2, BOARD_H * 0.42, 20, BOARD_W / 2, BOARD_H * 0.42, BOARD_W * 0.75);
  glow.addColorStop(0, "rgba(255,181,69,0.10)");
  glow.addColorStop(1, "rgba(255,181,69,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);

  ctx.strokeStyle = "rgba(255,181,69,0.28)";
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, BOARD_W - 12, BOARD_H - 12);
}

export function paintBoard(ctx: Ctx, state: BoardState): void {
  frame(ctx);

  if (state.mode === "idle") {
    label(ctx, "IRONWOOD RANGE", 52, 26, "rgba(255,181,69,0.75)", 700, 5);
    label(ctx, "QUALIFICATION", 116, 44, AMBER, 700, 3);
    label(ctx, "10 ROUNDS · 100 POINTS", 176, 24, "rgba(232,228,214,0.72)", 400, 2);
    label(ctx, "SET YARDAGE  ·  PRESS  Q", 232, 26, "#7ee0a3", 700, 2);
    label(ctx, "RING SCORED · 10 AT THE CENTRE", 278, 20, "rgba(139,145,152,0.9)", 400, 1);
    return;
  }

  if (state.mode === "running") {
    label(ctx, `QUALIFICATION · ${state.distance.toFixed(1)} M`, 54, 28, "rgba(255,181,69,0.8)", 700, 3);
    label(ctx, `${state.score}`, 128, 76, AMBER, 700, 0);
    label(ctx, "POINTS", 178, 22, "rgba(232,228,214,0.6)", 400, 4);
    label(ctx, `ROUND ${Math.min(state.shot + 1, QUAL_SHOTS)} / ${QUAL_SHOTS}`, 226, 28, "#e8e4d6", 700, 2);

    // ten pips, filled as rounds are spent
    const pipW = 30;
    const gap = 12;
    const total = QUAL_SHOTS * pipW + (QUAL_SHOTS - 1) * gap;
    let x = (BOARD_W - total) / 2;
    for (let i = 0; i < QUAL_SHOTS; i++) {
      ctx.fillStyle = i < state.shot ? AMBER : "rgba(255,181,69,0.16)";
      ctx.fillRect(x, 262, pipW, 14);
      x += pipW + gap;
    }
    return;
  }

  const r = state.result;
  label(ctx, `QUALIFICATION · ${r.distance.toFixed(1)} M`, 48, 24, "rgba(255,181,69,0.75)", 700, 3);
  label(ctx, `${r.score}`, 122, 84, r.badge.colour, 700, 0);
  label(ctx, "/ 100", 168, 20, "rgba(232,228,214,0.5)", 400, 3);
  label(ctx, r.badge.name.toUpperCase(), 212, 34, r.badge.colour, 700, 6);
  label(
    ctx,
    `${r.hits}/${r.shots} ON PAPER · GROUP ${r.groupMm.toFixed(0)} MM`,
    252,
    22,
    "rgba(232,228,214,0.8)",
    700,
    1,
  );
  label(ctx, "PRESS Q TO SHOOT ANOTHER STRING", 290, 18, "#7ee0a3", 700, 1);
}
