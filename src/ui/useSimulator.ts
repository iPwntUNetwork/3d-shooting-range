import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { Simulator, type UiState } from "@/sim/Simulator";

const fallbackState: UiState = {
  ready: false,
  loading: "Preparing facility",
  promptLabel: null,
  promptDetail: null,
  heldId: null,
  weapons: [],
  laneDistances: [3, 3, 3],
  message: null,
  touch: false,
  muted: false,
  atRack: false,
  ammo: 0,
  capacity: 0,
  reloading: false,
  qual: null,
  qualResult: null,
  qualBest: null,
};

const noopSubscribe = () => () => undefined;
const getFallback = () => fallbackState;

/**
 * Boots the three.js simulator inside a container element and exposes its UI
 * state through useSyncExternalStore.
 */
export function useSimulator(containerRef: RefObject<HTMLDivElement | null>) {
  const [sim, setSim] = useState<Simulator | null>(null);
  const [error, setError] = useState<string | null>(null);
  const simRef = useRef<Simulator | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const instance = new Simulator(el);
    simRef.current = instance;
    setSim(instance);
    let cancelled = false;
    void instance.init().catch((err) => {
      console.error("Failed to start simulator", err);
      if (!cancelled) setError(err instanceof Error ? err.message : String(err));
    });
    return () => {
      cancelled = true;
      instance.dispose();
      simRef.current = null;
      setSim(null);
      void cancelled;
    };
  }, [containerRef]);

  const state = useSyncExternalStore(
    sim ? sim.subscribe : noopSubscribe,
    sim ? sim.getSnapshot : getFallback,
    sim ? sim.getSnapshot : getFallback,
  );

  return { sim, state, error };
}
