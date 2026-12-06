import { useEffect, useState } from "react";
import { ImagePlus, UserRound } from "lucide-react";
import { Label } from "@/components/ui/label";

export default function ProfilePhotoPicker({ id = "profile-avatar", file, currentUrl = "", onChange, label = "Profile photo" }) {
  const [preview, setPreview] = useState(currentUrl);
  useEffect(() => {
    if (!file) { setPreview(currentUrl); return undefined; }
    const url = URL.createObjectURL(file); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file, currentUrl]);
  return <div className="flex items-center gap-4 sm:col-span-2">
    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--color-border)] bg-[var(--color-bg-card)] text-[var(--color-text-muted)]">{preview ? <img src={preview} alt="Profile photo preview" className="h-full w-full object-cover" /> : <UserRound className="h-7 w-7" />}</div>
    <div className="min-w-0 flex-1 space-y-1.5"><Label htmlFor={id}>{label}</Label><label htmlFor={id} className="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 py-2 text-sm text-[var(--color-text-main)] hover:bg-[var(--color-bg-main)]"><ImagePlus className="h-4 w-4 shrink-0 text-[var(--color-primary)]" /><span className="truncate">{file?.name || (currentUrl ? "Choose a new photo" : "Choose an image")}</span></label><input id={id} type="file" accept="image/*" className="sr-only" onChange={(event) => onChange(event.target.files?.[0] || null)} /></div>
  </div>;
}
