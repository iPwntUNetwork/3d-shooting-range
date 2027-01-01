import { useRef } from "react";
import { Overlay } from "@/ui/Overlay";
import { useSimulator } from "@/ui/useSimulator";

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const { sim, state, error } = useSimulator(mountRef);

  return (
    <div className="ui-none fixed inset-0 overflow-hidden bg-[#07090b] text-neutral-100">
      <div ref={mountRef} className="absolute inset-0" />
      <Overlay sim={sim} state={state} error={error} />
    </div>
  );
}
