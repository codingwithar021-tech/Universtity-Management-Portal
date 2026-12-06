import { useEffect, useState } from "react";
import { Loader2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";

const emptyValues = {};
const selectClass = "h-9 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 text-sm";

export default function EditRecordDialog({ title, description, fields, initialValues = emptyValues, onSave }) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState(initialValues);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [filePreview, setFilePreview] = useState("");

  useEffect(() => {
    if (open) {
      setValues(initialValues);
      setError("");
      setFilePreview(initialValues.avatar_url || "");
    }
  }, [open]);
  useEffect(() => () => { if (filePreview.startsWith("blob:")) URL.revokeObjectURL(filePreview); }, [filePreview]);

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave(values);
      setOpen(false);
    } catch (err) {
      setError(err.message || "Could not save changes.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button type="button" variant="ghost" size="icon-sm" aria-label={`Edit ${title.toLowerCase()}`} className="h-8 w-8 text-[var(--color-text-muted)] hover:text-[var(--color-primary)]"><Pencil className="h-4 w-4" /></Button>} />
      <DialogContent className="w-[95vw] rounded-xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit {title.toLowerCase()}</DialogTitle>
          <DialogDescription>{description || `Update the ${title.toLowerCase()} details.`}</DialogDescription>
        </DialogHeader>
        <form id={`edit-${title.toLowerCase().replace(/\s+/g, "-")}`} onSubmit={submit} className="grid max-h-[65vh] grid-cols-1 gap-4 overflow-y-auto py-1 sm:grid-cols-2">
          {fields.map((field) => (
            <div className={`space-y-2 ${field.fullWidth ? "sm:col-span-2" : ""}`} key={field.name}>
              <Label htmlFor={`edit-${field.name}`}>{field.label}</Label>
              {field.type === "readonly" ? (
                <Badge variant="secondary" className="h-9 max-w-full justify-start overflow-hidden text-ellipsis px-3">{values[field.name] || "Assigned on save"}</Badge>
              ) : field.type === "file" ? (
                <div className="flex items-center gap-3"><div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--color-border)] bg-[var(--color-bg-card)]">{filePreview ? <img src={filePreview} alt="Avatar preview" className="h-full w-full object-cover" /> : <span className="text-xs text-[var(--color-text-muted)]">Photo</span>}</div><Input id={`edit-${field.name}`} type="file" accept="image/*" onChange={(event) => { const file = event.target.files?.[0] || null; setValues((prev) => ({ ...prev, [field.name]: file })); if (file) { setFilePreview(URL.createObjectURL(file)); } }} /></div>
              ) : field.type === "select" ? (
                <select id={`edit-${field.name}`} required={field.required !== false} className={selectClass} value={values[field.name] ?? ""} onChange={(e) => setValues((prev) => ({ ...prev, [field.name]: e.target.value }))}>
                  {field.placeholder && <option value="">{field.placeholder}</option>}
                  {field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              ) : field.type === "textarea" ? (
                <textarea id={`edit-${field.name}`} required={field.required !== false} rows={field.rows || 4} value={values[field.name] ?? ""} onChange={(e) => setValues((prev) => ({ ...prev, [field.name]: e.target.value }))} className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
              ) : (
                <Input id={`edit-${field.name}`} required={field.required !== false} type={field.type || "text"} min={field.min} step={field.step} value={values[field.name] ?? ""} onChange={(e) => setValues((prev) => ({ ...prev, [field.name]: e.target.value }))} />
              )}
            </div>
          ))}
          {error && <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p>}
        </form>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" className="w-full sm:w-auto">Cancel</Button>} />
          <Button type="submit" form={`edit-${title.toLowerCase().replace(/\s+/g, "-")}`} disabled={saving} className="w-full sm:w-auto">{saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Saving...</> : "Save changes"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
