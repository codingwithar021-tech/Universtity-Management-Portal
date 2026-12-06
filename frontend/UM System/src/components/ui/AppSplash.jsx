import { useEffect, useState } from "react";
import { GraduationCap } from "lucide-react";

export default function AppSplash({ onRevealStart }) {
  const [visible, setVisible] = useState(true);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const exitTimer = window.setTimeout(() => {
      setExiting(true);
      onRevealStart?.();
    }, 1600);
    const fallbackTimer = window.setTimeout(() => setVisible(false), 2200);
    return () => { window.clearTimeout(exitTimer); window.clearTimeout(fallbackTimer); };
  }, [onRevealStart]);

  function finishExit(event) {
    if (event.target === event.currentTarget && event.propertyName === "transform") setVisible(false);
  }

  if (!visible) return null;

  return (
    <div aria-label="UM System loading" role="status" onTransitionEnd={finishExit} className={`app-splash fixed inset-0 z-[9999] flex items-center justify-center bg-[var(--color-bg-card)] ${exiting ? "app-splash-exit" : ""}`}>
      <div className="flex flex-col items-center">
        <div className="app-splash-mark flex h-20 w-20 items-center justify-center rounded-3xl bg-[var(--color-primary)] text-white shadow-xl">
          <GraduationCap className="h-10 w-10" strokeWidth={1.75} />
        </div>
        <div className="mt-6 flex h-10 items-center">
          <h1 className="app-splash-title text-3xl font-bold tracking-tight text-[var(--color-text-main)] sm:text-4xl" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>UM System</h1>
          <span aria-hidden="true" className="app-splash-cursor ml-1 h-8 border-r-2 border-[var(--color-accent)] sm:h-10" />
        </div>
        <p className="app-splash-subtitle mt-2 text-sm font-medium tracking-wide text-[var(--color-text-muted)]">University Management System</p>
      </div>
    </div>
  );
}
