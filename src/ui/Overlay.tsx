import { useEffect, useRef, useState } from "react";
import type { Simulator, UiQual, UiQualBest, UiState, UiWeapon } from "@/sim/Simulator";
import type { QualResult } from "@/sim/scoring/Qualification";

const AMBER = "#d8a324";

/* ------------------------------------------------------------------ */
/* icons                                                               */
/* ------------------------------------------------------------------ */

function WeaponIcon({ kind, className }: { kind: string; className?: string }) {
  if (kind === "handgun") {
    return (
      <svg viewBox="0 0 64 28" className={className} fill="currentColor" aria-hidden>
        <rect x="6" y="7" width="36" height="7" rx="1" />
        <rect x="42" y="9" width="6" height="4" />
        <polygon points="17,14 27,14 24,26 13,26" />
        <rect x="28" y="16" width="10" height="2.2" rx="1" />
        <rect x="35" y="14" width="2.4" height="5" />
        <rect x="30.5" y="14" width="2.2" height="4.5" />
      </svg>
    );
  }
  if (kind === "rifle") {
    return (
      <svg viewBox="0 0 64 28" className={className} fill="currentColor" aria-hidden>
        <polygon points="2,15 9,11 15,11 15,20 2,22" />
        <rect x="15" y="11" width="22" height="7" rx="1" />
        <polygon points="16.5,18 21.5,18 19.5,24 14.5,24" />
        <polygon points="26,18 31,18 29,27 24,27" />
        <rect x="37" y="13" width="20" height="3" />
        <rect x="37" y="9.5" width="13" height="2.6" />
        <rect x="54" y="8" width="2.4" height="6" />
        <rect x="31" y="9" width="4" height="2" />
      </svg>
    );
  }
  if (kind === "launcher") {
    return (
      <svg viewBox="0 0 64 28" className={className} fill="currentColor" aria-hidden>
        <rect x="8" y="10" width="40" height="8" rx="1" />
        <polygon points="2,8 8,10 8,18 2,20" />
        <rect x="44" y="9" width="4" height="10" />
        <polygon points="48,9 62,14 48,19" />
        <rect x="14" y="18" width="4" height="8" />
        <rect x="28" y="18" width="4" height="7" />
        <rect x="22" y="5" width="3" height="5" />
      </svg>
    );
  }
  if (kind === "shotgun") {
    return (
      <svg viewBox="0 0 64 28" className={className} fill="currentColor" aria-hidden>
        <rect x="4" y="13" width="16" height="6" rx="1" />
        <polygon points="4,13 1,15 1,18 4,19" />
        <rect x="20" y="9" width="30" height="5" rx="1" />
        <rect x="20" y="16" width="24" height="4" rx="1" />
        <rect x="28" y="15" width="12" height="6" rx="1" />
        <rect x="50" y="9" width="10" height="4" />
        <rect x="18" y="20" width="4" height="6" />
        <rect x="25" y="20" width="3" height="5" />
      </svg>
    );
  }
  if (kind === "smg") {
    return (
      <svg viewBox="0 0 64 28" className={className} fill="currentColor" aria-hidden>
        <rect x="10" y="9" width="24" height="8" rx="1" />
        <rect x="34" y="11" width="20" height="4" />
        <rect x="52" y="10" width="5" height="6" />
        <polygon points="16,17 22,17 20,27 14,27" />
        <rect x="26" y="17" width="7" height="8" rx="1" />
        <rect x="38" y="17" width="3" height="5" />
        <rect x="44" y="6" width="10" height="3" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 28" className={className} fill="currentColor" aria-hidden>
      <rect x="8" y="11" width="46" height="6" rx="2" />
    </svg>
  );
}

function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="currentColor" stroke="none" />
      {muted ? (
        <>
          <path d="M16 9.5l4 5" />
          <path d="M20 9.5l-4 5" />
        </>
      ) : (
        <>
          <path d="M15.5 9a4.2 4.2 0 010 6" />
          <path d="M18 6.8a7.4 7.4 0 010 10.4" />
        </>
      )}
    </svg>
  );
}

function ExpandIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 9V4h5M20 15v5h-5M20 9V4h-5M4 15v5h5" />
    </svg>
  );
}

const chip =
  "pointer-events-auto flex h-9 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-black/50 px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-200 backdrop-blur-md transition active:scale-95 hover:bg-black/70";

/* ------------------------------------------------------------------ */
/* loading                                                             */
/* ------------------------------------------------------------------ */

function LoadingScreen({ state }: { state: UiState }) {
  return (
    <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-5 bg-[#07090b] px-6 text-center">
      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.4em] text-neutral-500">Ironwood Indoor Range</p>
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-100 sm:text-3xl">Bay A · Indoor Shooting Facility</h1>
        <p className="mx-auto max-w-sm text-[13px] leading-relaxed text-neutral-400">
          Three lanes, 25 metres, full walk-around simulation. Built in real-world scale.
        </p>
      </div>
      <div className="h-[3px] w-64 overflow-hidden rounded-full bg-white/8">
        <div className="anim-sweep h-full w-1/3 rounded-full" style={{ background: AMBER }} />
      </div>
      <p className="anim-soft text-[11px] font-medium uppercase tracking-[0.22em] text-neutral-500">
        {state.loading || "Preparing facility"}
      </p>
      <p className="text-[11px] text-neutral-600">Landscape orientation recommended on phones and tablets</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* virtual joystick                                                    */
/* ------------------------------------------------------------------ */

function Joystick({ sim }: { sim: Simulator | null }) {
  const baseRef = useRef<HTMLDivElement>(null);
  const pointerId = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const apply = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const max = r.width * 0.31;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const len = Math.hypot(dx, dy);
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    setKnob({ x: dx, y: dy });
    sim?.setMoveInput(dx / max, -dy / max);
  };

  const end = () => {
    pointerId.current = null;
    setKnob({ x: 0, y: 0 });
    sim?.setMoveInput(0, 0);
  };

  useEffect(() => () => sim?.setMoveInput(0, 0), [sim]);

  return (
    <div
      ref={baseRef}
      className="pointer-events-auto absolute bottom-0 left-0 touch-none rounded-full border border-white/12 bg-black/35 backdrop-blur-md"
      style={{
        width: 132,
        height: 132,
        marginLeft: "max(1rem, env(safe-area-inset-left))",
        marginBottom: "max(1rem, env(safe-area-inset-bottom))",
        boxShadow: "inset 0 0 30px rgba(0,0,0,0.5)",
      }}
      onPointerDown={(e) => {
        if (pointerId.current !== null) return;
        pointerId.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        apply(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointerId.current !== e.pointerId) return;
        apply(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (pointerId.current !== e.pointerId) return;
        end();
      }}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-white/25">Move</span>
      </div>
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 h-14 w-14 rounded-full border border-white/25 bg-white/12 shadow-lg backdrop-blur-sm transition-transform duration-75"
        style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* weapon bar + prompts                                                */
/* ------------------------------------------------------------------ */

function WeaponChip({
  w,
  active,
  compact,
  onSelect,
}: {
  w: UiWeapon;
  active: boolean;
  compact: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      onClick={onSelect}
      className={`pointer-events-auto flex items-center gap-2 rounded-xl border px-2.5 py-1.5 backdrop-blur-md transition active:scale-[0.97] ${
        active ? "bg-black/72" : "bg-black/45 hover:bg-black/60"
      }`}
      style={{
        borderColor: active ? w.accent : "rgba(255,255,255,0.10)",
        opacity: active ? 1 : 0.7,
      }}
      title={`${w.name} · v${w.version}`}
    >
      <span style={{ color: active ? w.accent : "#b9bdc2" }}>
        <WeaponIcon kind={w.icon} className="h-4 w-9" />
      </span>
      <span className={`${compact ? "hidden" : "hidden max-w-[9.5rem] truncate text-[11px] font-medium text-neutral-200 sm:block"}`}>
        {w.name.split("(")[0].trim()}
      </span>
      <span
        className="text-[11px] font-semibold tabular-nums"
        style={{ color: active ? w.accent : "#8b9198" }}
      >
        {active ? (w.reloading ? "···" : `${w.ammo}/${w.capacity}`) : w.place === "bench" ? "BENCH" : "RACK"}
      </span>
    </button>
  );
}

function WeaponBar({ sim, state }: { sim: Simulator | null; state: UiState }) {
  return (
    <div
      className="pointer-events-none absolute bottom-0 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-2 px-3"
      style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
    >
      {state.promptLabel && (
        <div className="flex max-w-[92vw] items-center gap-2 rounded-full border border-white/10 bg-black/68 py-1.5 pl-2 pr-3.5 backdrop-blur-md">
          {!state.touch && (
            <span
              className="flex h-5 min-w-5 items-center justify-center rounded-md px-1.5 text-[10px] font-bold text-black"
              style={{ background: AMBER }}
            >
              E
            </span>
          )}
          <span className="text-[12px] font-semibold text-neutral-100">{state.promptLabel}</span>
          {state.promptDetail && (
            <>
              <span className="text-neutral-500">·</span>
              <span className="truncate text-[12px] text-neutral-300">{state.promptDetail}</span>
            </>
          )}
        </div>
      )}
      <div className="flex max-w-[92vw] items-end gap-1.5">
        {state.weapons.map((w) => (
          <WeaponChip
            key={w.id}
            w={w}
            active={w.place === "hand"}
            compact={state.touch}
            onSelect={() => sim?.selectWeapon(w.id)}
          />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* touch actions                                                       */
/* ------------------------------------------------------------------ */

function TouchActions({ sim, state }: { sim: Simulator | null; state: UiState }) {
  const held = state.heldId !== null;
  return (
    <div
      className="pointer-events-none absolute bottom-0 right-0 z-10 flex items-end gap-2.5"
      style={{
        paddingRight: "max(1rem, env(safe-area-inset-right))",
        paddingBottom: "max(1rem, env(safe-area-inset-bottom))",
      }}
    >
      <button
        className={`pointer-events-auto flex min-w-[92px] touch-none flex-col items-center justify-center gap-0.5 rounded-2xl border px-3 py-3 backdrop-blur-md transition active:scale-95 ${
          state.promptLabel ? "border-white/25 bg-black/65" : "border-white/8 bg-black/35"
        }`}
        style={state.promptLabel ? { boxShadow: `0 0 0 1px ${AMBER}66` } : undefined}
        onPointerDown={(e) => {
          e.preventDefault();
          sim?.interact();
        }}
      >
        <span className={`text-[11px] font-bold uppercase tracking-[0.12em] ${state.promptLabel ? "text-white" : "text-neutral-500"}`}>
          {state.promptLabel ?? "Interact"}
        </span>
        {state.promptDetail && <span className="max-w-[7.5rem] truncate text-[9px] text-neutral-400">{state.promptDetail}</span>}
      </button>

      {held && (
        <div className="flex flex-col items-center gap-2">
          <button
            className="pointer-events-auto h-10 w-16 touch-none rounded-xl border border-white/12 bg-black/50 text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-200 backdrop-blur-md transition active:scale-95"
            onPointerDown={(e) => {
              e.preventDefault();
              sim?.reloadWeapon();
            }}
          >
            {state.reloading ? "···" : "Reload"}
          </button>
          <button
            className="pointer-events-auto h-[86px] w-[86px] touch-none rounded-full border-2 border-white/25 bg-black/45 text-[12px] font-bold uppercase tracking-[0.16em] text-white backdrop-blur-md transition active:scale-95 active:bg-black/70"
            style={{ boxShadow: "0 0 24px rgba(0,0,0,0.45)" }}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              sim?.pressTrigger();
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              sim?.releaseTrigger();
            }}
            onPointerCancel={() => sim?.releaseTrigger()}
            onLostPointerCapture={() => sim?.releaseTrigger()}
          >
            Fire
          </button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* help                                                                */
/* ------------------------------------------------------------------ */

function HelpPanel({ state, onClose }: { state: UiState; onClose: () => void }) {
  return (
    <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="scroll-thin max-h-[86vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/12 bg-[#0c1013]/95 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-neutral-500">Facility manual</p>
            <h2 className="text-lg font-semibold text-neutral-100">Range operations</h2>
          </div>
          <button className="rounded-lg border border-white/12 px-2.5 py-1 text-[11px] font-semibold text-neutral-300 hover:bg-white/5" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <section className="rounded-xl border border-white/8 bg-white/[0.03] p-3.5">
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em]" style={{ color: AMBER }}>
              Keyboard &amp; mouse
            </h3>
            <ul className="space-y-1.5 text-[12px] text-neutral-300">
              <li><b className="text-neutral-100">W A S D</b> — walk · <b className="text-neutral-100">Shift</b> — faster pace</li>
              <li><b className="text-neutral-100">Drag</b> — look around (Q turns slowly)</li>
              <li><b className="text-neutral-100">E</b> — use the highlighted object</li>
              <li><b className="text-neutral-100">Space / F / Left click</b> — release the trigger</li>
              <li><b className="text-neutral-100">R</b> — reload · <b className="text-neutral-100">1 – 6</b> — select a weapon at the rack</li>
              <li><b className="text-neutral-100">Wheel</b> — camera distance · <b className="text-neutral-100">M</b> — mute</li>
              <li>
                <b className="text-neutral-100">Q</b> — start or abort a qualification string (10 rounds, ring scored) ·{" "}
                <b className="text-neutral-100">Esc</b> — close the card
              </li>
            </ul>
          </section>
          <section className="rounded-xl border border-white/8 bg-white/[0.03] p-3.5">
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em]" style={{ color: AMBER }}>
              Touch
            </h3>
            <ul className="space-y-1.5 text-[12px] text-neutral-300">
              <li>Left thumb — virtual joystick to walk</li>
              <li>Drag anywhere else — look around</li>
              <li>Context button — pick up, place, operate the target control</li>
              <li>FIRE button — hold for automatic fire</li>
              <li>Weapon chips — exchange equipment when standing at the rack</li>
              <li>Landscape orientation gives the best view</li>
            </ul>
          </section>
        </div>

        <section className="mt-4 rounded-xl border border-white/8 bg-white/[0.03] p-3.5">
          <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em]" style={{ color: AMBER }}>
            Weapon modules
          </h3>
          <p className="mb-3 text-[12px] leading-relaxed text-neutral-400">
            Every weapon is a self-contained module registered with the central weapon manager. The range and the
            character never reference a specific weapon, so modules can be added or removed while the facility keeps
            running.
          </p>
          <div className="mb-3 space-y-1">
            {state.weapons.map((w) => (
              <div key={w.id} className="flex items-center justify-between gap-3 rounded-lg border border-white/8 bg-black/40 px-2.5 py-1.5">
                <span className="flex items-center gap-2 text-[12px] text-neutral-200">
                  <span style={{ color: w.accent }}>
                    <WeaponIcon kind={w.icon} className="h-3.5 w-8" />
                  </span>
                  {w.name}
                </span>
                <span className="text-[10px] font-medium tabular-nums text-neutral-500">
                  {w.id} · v{w.version} · {w.place === "hand" ? "in hand" : w.place === "bench" ? "on bench" : "on rack"}
                </span>
              </div>
            ))}
          </div>
          <pre className="scroll-thin overflow-x-auto rounded-lg border border-white/8 bg-black/60 p-3 text-[10.5px] leading-relaxed text-neutral-300">
{`import { myWeapon } from "./modules/myWeapon";

await sim.registerWeapon(myWeapon);      // module interface: metadata + config + build()

// or drive the manager directly:
weaponManager.register(module);
await weaponManager.load("my-weapon");
weaponManager.update("my-weapon", { magazineCapacity: 15 });
weaponManager.select("my-weapon");
weaponManager.attach("my-weapon", handMount, "held");
weaponManager.unload("my-weapon");
weaponManager.remove("my-weapon");`}
          </pre>
        </section>

        <p className="mt-4 text-[11px] leading-relaxed text-neutral-500">
          Qualification strings are the only scored activity: ten rounds on one lane, paid out on the rings printed on
          the paper, with the result card and the firing line scoreboard. Everything else — bullet holes, recoil, target
          travel — is still simulated for realism only.
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* overlay                                                             */
/* ------------------------------------------------------------------ */

function ErrorScreen({ message }: { message: string }) {
  return (
    <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#07090b] px-6 text-center">
      <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-neutral-500">Ironwood Indoor Range</p>
      <h1 className="text-xl font-semibold text-neutral-100">3D rendering unavailable</h1>
      <p className="max-w-md text-[13px] leading-relaxed text-neutral-400">
        The simulator needs WebGL 2. Please enable hardware acceleration, update your browser or try another device.
      </p>
      <code className="max-w-md overflow-hidden text-ellipsis rounded-lg border border-white/10 bg-black/60 px-3 py-2 text-[11px] text-neutral-500">
        {message}
      </code>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* qualification                                                       */
/* ------------------------------------------------------------------ */

const BAND_ORDER = [10, 9, 8, 7, 6, 5] as const;

/** slim standing scoreboard shown while a string is running */
function QualStrip({ qual }: { qual: UiQual }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[3.2rem] z-10 flex justify-center px-3">
      <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-black/62 px-3 py-1.5 backdrop-blur-md sm:gap-3">
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em]" style={{ color: AMBER }}>
          Qual · L{qual.laneIndex + 1} · {qual.distance.toFixed(1)} m
        </span>
        <span className="flex items-center gap-[3px]">
          {Array.from({ length: qual.max }).map((_, i) => (
            <span
              key={i}
              className="h-1.5 w-1.5 rounded-full"
              style={{ background: i < qual.shots ? AMBER : "rgba(255,255,255,0.16)" }}
            />
          ))}
        </span>
        <span className="text-[11px] font-semibold tabular-nums text-neutral-100">
          {qual.score}
          <span className="font-medium text-neutral-500">/100</span>
        </span>
        <span className="hidden text-[10px] font-medium uppercase tracking-[0.14em] text-neutral-500 sm:inline">
          {qual.shots}/{qual.max} rounds
        </span>
      </div>
    </div>
  );
}

/** the card you get when the string is over */
function QualCard({
  result,
  best,
  sim,
}: {
  result: QualResult;
  best: UiQualBest | null;
  sim: Simulator | null;
}) {
  const isBest = best !== null && best.score === result.score;
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center px-4 py-6">
      <div className="pointer-events-auto w-full max-w-[22rem] overflow-hidden rounded-2xl border border-white/12 bg-[#0a0d10]/95 shadow-[0_24px_70px_rgba(0,0,0,0.65)] backdrop-blur-md">
        <div className="flex items-center justify-between border-b border-white/8 px-4 py-2.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-neutral-400">
            Qualification · L{result.laneIndex + 1} · {result.distance.toFixed(1)} m
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.16em]" style={{ color: AMBER }}>
            {result.shots} rounds
          </span>
        </div>

        <div className="px-4 pt-3.5 text-center">
          <div className="flex items-end justify-center gap-1">
            <span className="text-5xl font-semibold tabular-nums leading-none" style={{ color: result.badge.colour }}>
              {result.score}
            </span>
            <span className="pb-1 text-sm font-medium text-neutral-500">/ 100</span>
          </div>
          <div className="mt-1.5 text-[13px] font-bold uppercase tracking-[0.24em]" style={{ color: result.badge.colour }}>
            {result.badge.name}
          </div>
          <p className="mt-1 text-[11.5px] leading-relaxed text-neutral-500">{result.badge.blurb}</p>
          {isBest && (
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em]" style={{ color: "#7ee0a3" }}>
              New personal best
            </div>
          )}
        </div>

        <div className="mt-3 grid grid-cols-6 gap-1 px-4">
          {BAND_ORDER.map((band) => {
            const count = result.bands[band] ?? 0;
            return (
              <div
                key={band}
                className="rounded-lg border border-white/8 bg-white/[0.02] py-1.5 text-center"
                style={{ opacity: count ? 1 : 0.35 }}
              >
                <div className="text-[13px] font-semibold tabular-nums text-neutral-100">{count}</div>
                <div className="text-[9px] font-semibold uppercase tracking-[0.1em] text-neutral-500">{band}</div>
              </div>
            );
          })}
        </div>

        <dl className="mt-3 space-y-1 px-4 text-[11.5px]">
          <div className="flex items-center justify-between">
            <dt className="text-neutral-500">On paper</dt>
            <dd className="font-medium tabular-nums text-neutral-200">
              {result.hits}/{result.shots} · {Math.round(result.accuracy * 100)}%
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-neutral-500">Group spread</dt>
            <dd className="font-medium tabular-nums text-neutral-200">
              {result.hits > 1 ? `${result.groupMm.toFixed(0)} mm` : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-neutral-500">Mean radius</dt>
            <dd className="font-medium tabular-nums text-neutral-200">
              {result.hits > 1 ? `${result.meanMm.toFixed(0)} mm` : "—"}
            </dd>
          </div>
          {result.headshots > 0 && (
            <div className="flex items-center justify-between">
              <dt className="text-neutral-500">Head hits</dt>
              <dd className="font-medium tabular-nums" style={{ color: "#7ee0a3" }}>
                {result.headshots}
              </dd>
            </div>
          )}
          <div className="flex items-center justify-between">
            <dt className="text-neutral-500">String time</dt>
            <dd className="font-medium tabular-nums text-neutral-200">{result.durationSec.toFixed(1)} s</dd>
          </div>
          {best && (
            <div className="flex items-center justify-between border-t border-white/8 pt-1">
              <dt className="text-neutral-500">Personal best</dt>
              <dd className="font-medium tabular-nums text-neutral-300">
                {best.score} · {best.badge}
              </dd>
            </div>
          )}
        </dl>

        <div className="mt-3 flex gap-2 border-t border-white/8 p-3">
          <button
            className="flex-1 rounded-xl border px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] transition active:scale-[0.98]"
            style={{ borderColor: "rgba(255,181,69,0.45)", color: AMBER, background: "rgba(255,181,69,0.10)" }}
            onClick={() => {
              sim?.dismissQualResult();
              sim?.startQualification();
            }}
          >
            Shoot again (Q)
          </button>
          <button
            className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-300 transition active:scale-[0.98] hover:bg-white/[0.06]"
            onClick={() => sim?.dismissQualResult()}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

export function Overlay({
  sim,
  state,
  error,
}: {
  sim: Simulator | null;
  state: UiState;
  error: string | null;
}) {
  const [help, setHelp] = useState(false);
  const held = state.heldId !== null;

  if (error) return <ErrorScreen message={error} />;
  if (!state.ready) return <LoadingScreen state={state} />;

  return (
    <>
      {/* top bar */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 p-3"
        style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))", paddingLeft: "max(0.75rem, env(safe-area-inset-left))", paddingRight: "max(0.75rem, env(safe-area-inset-right))" }}
      >
        <div className="ui-none">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: AMBER }} />
            <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-neutral-200">Ironwood Indoor Range</span>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {state.laneDistances.map((d, i) => (
              <span
                key={i}
                className="rounded-md border border-white/10 bg-black/45 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-neutral-300 backdrop-blur-md"
              >
                L{i + 1} · {d.toFixed(0)} m
              </span>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            className={chip}
            onClick={() => (state.qual?.phase === "running" ? sim?.abortQualification() : sim?.startQualification())}
            aria-label={state.qual?.phase === "running" ? "Abort the qualification string" : "Start a qualification string"}
            title={
              state.qual?.phase === "running"
                ? "Abort this string"
                : "Ten rounds on the lane you are standing behind (Q)"
            }
            style={state.qual?.phase === "running" ? { borderColor: "rgba(255,181,69,0.55)", color: AMBER } : undefined}
          >
            {state.qual?.phase === "running" ? "Abort" : "Qualify"}
          </button>
          {typeof window !== "undefined" && window.parent !== window && (
            <button
              className={chip}
              onClick={() => window.parent.postMessage("u2n-exit-range", "*")}
              aria-label="Back to Burn City"
            >
              ← Exit
            </button>
          )}
          <button className={chip} onClick={() => sim?.toggleMute()} aria-label="Toggle sound">
            <SoundIcon muted={state.muted} />
          </button>
          <button className={chip} onClick={() => sim?.setTouchMode(!state.touch)} aria-label="Toggle touch controls">
            {state.touch ? "Touch" : "Keys"}
          </button>
          <button className={chip} onClick={() => sim?.toggleFullscreen()} aria-label="Toggle fullscreen">
            <ExpandIcon />
          </button>
          <button className={chip} onClick={() => setHelp(true)} aria-label="Open help">
            ?
          </button>
        </div>
      </div>

      {state.qual && <QualStrip qual={state.qual} />}

      {state.qualResult && !help && <QualCard result={state.qualResult} best={state.qualBest} sim={sim} />}

      {/* crosshair */}
      <div
        className={`pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 transition-opacity duration-200 ${
          held ? "opacity-95" : "opacity-45"
        }`}
      >
        <div className="relative h-7 w-7">
          <span className="absolute left-1/2 top-1/2 h-[3px] w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/95 shadow-[0_0_6px_rgba(0,0,0,0.9)]" />
          {held && (
            <>
              <span className="absolute left-1/2 top-0 h-2 w-px -translate-x-1/2 bg-white/60" />
              <span className="absolute bottom-0 left-1/2 h-2 w-px -translate-x-1/2 bg-white/60" />
              <span className="absolute left-0 top-1/2 h-px w-2 -translate-y-1/2 bg-white/60" />
              <span className="absolute right-0 top-1/2 h-px w-2 -translate-y-1/2 bg-white/60" />
            </>
          )}
        </div>
      </div>

      {/* toast */}
      {state.message && (
        <div
          key={state.message}
          className="anim-toast pointer-events-none absolute left-1/2 top-16 z-20 -translate-x-1/2 rounded-full border border-white/10 bg-black/70 px-4 py-1.5 text-[12px] font-medium text-neutral-100 backdrop-blur-md"
        >
          {state.message}
        </div>
      )}

      {/* bottom stack */}
      <WeaponBar sim={sim} state={state} />

      {/* movement + actions */}
      {state.touch ? <Joystick sim={sim} /> : <DesktopHints held={held} reloading={state.reloading} />}
      {state.touch && <TouchActions sim={sim} state={state} />}

      {help && <HelpPanel state={state} onClose={() => setHelp(false)} />}
    </>
  );
}

function DesktopHints({ held, reloading }: { held: boolean; reloading: boolean }) {
  return (
    <div className="pointer-events-none absolute bottom-0 left-0 z-10 hidden flex-col gap-1 p-4 text-[10.5px] leading-relaxed text-neutral-400 sm:flex" style={{ paddingLeft: "max(1rem, env(safe-area-inset-left))", paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
      <span><b className="text-neutral-200">WASD</b> walk · <b className="text-neutral-200">Shift</b> faster · <b className="text-neutral-200">Drag</b> look</span>
      <span><b className="text-neutral-200">E</b> interact · <b className="text-neutral-200">Space</b> {held ? "fire" : "—"} · <b className="text-neutral-200">R</b> reload{reloading ? " (reloading)" : ""}</span>
    </div>
  );
}
