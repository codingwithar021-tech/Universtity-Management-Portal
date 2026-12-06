import { useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DeleteConfirmPopover({ label = "record", onConfirm, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      const succeeded = await onConfirm();
      if (succeeded !== false) setOpen(false);
    } catch (err) {
      setError(err.message || `Could not delete ${label}.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Popover.Root open={open} onOpenChange={(next) => { setOpen(next); if (!next) setError(""); }}>
      <Popover.Trigger
        aria-label={`Delete ${label}`}
        disabled={disabled || busy}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-destructive transition-colors duration-200 hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] disabled:pointer-events-none disabled:opacity-50"
      >
        <Trash2 className="h-4 w-4" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" align="end" sideOffset={8} className="z-50 outline-none">
          <Popover.Popup className="w-64 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-4 text-[var(--color-text-main)] shadow-lg ring-1 ring-[var(--color-border)] data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0">
            <Popover.Title className="text-sm font-semibold">Delete this {label}?</Popover.Title>
            <Popover.Description className="mt-1 text-xs text-[var(--color-text-muted)]">This action cannot be undone.</Popover.Description>
            {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <Popover.Close render={<Button type="button" size="sm" variant="outline" disabled={busy}>Cancel</Button>} />
              <Button type="button" size="sm" variant="destructive" disabled={busy} onClick={confirm}>{busy ? "Deleting…" : "Delete"}</Button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
