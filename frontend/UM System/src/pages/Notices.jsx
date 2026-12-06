import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useAuth } from "../context/AuthContext";
import { Bell, Plus, Search, Loader2 } from "lucide-react";
import api from "../api/axiosInstance";
import { fetchDashboardData } from "../store/universitySlice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import EditRecordDialog from "@/components/ui/EditRecordDialog";
import DeleteConfirmPopover from "@/components/ui/DeleteConfirmPopover";
import { CardGridSkeleton } from "@/components/ui/SkeletonLoaders";

const emptyNotice = { title: "", description: "", target_role: "All" };
const audienceOptions = ["All", "Student", "Faculty"];
const formatDate = (value) => value ? new Date(value).toLocaleDateString() : "";

export default function Notices() {
  const { user } = useAuth(); const dispatch = useDispatch();
  const { notices, loading, error } = useSelector((state) => state.university);
  const [query, setQuery] = useState(""); const [audience, setAudience] = useState("All audiences");
  const [open, setOpen] = useState(false); const [form, setForm] = useState(emptyNotice); const [saving, setSaving] = useState(false); const [message, setMessage] = useState("");
  const canPublish = user?.role === "Admin" || user?.role === "Faculty";
  const editFields = [{ name: "title", label: "Title" }, { name: "description", label: "Description", type: "textarea", fullWidth: true }, { name: "target_role", label: "Audience", type: "select", options: audienceOptions.map((role) => ({ value: role, label: role === "All" ? "Everyone" : role })) }];
  useEffect(() => { dispatch(fetchDashboardData()); }, [dispatch]);
  const relevant = useMemo(() => notices.filter((notice) => {
    const allowed = user?.role === "Admin" || notice.target_role === "All" || notice.target_role === user?.role;
    const matchesAudience = audience === "All audiences" || notice.target_role === audience;
    const matchesQuery = `${notice.title} ${notice.description} ${notice.target_role}`.toLowerCase().includes(query.toLowerCase());
    return allowed && matchesAudience && matchesQuery;
  }), [notices, user?.role, audience, query]);
  async function submit(event) {
    event.preventDefault(); setSaving(true); setMessage("");
    try { await api.post("/ops/notices", form); setForm(emptyNotice); setOpen(false); dispatch(fetchDashboardData()); }
    catch (err) { setMessage(err.response?.data?.message || err.response?.data?.error || "Could not publish notice."); }
    finally { setSaving(false); }
  }
  async function updateNotice(id, values) { try { await api.put(`/ops/notices/${id}`, values); dispatch(fetchDashboardData()); } catch (err) { throw new Error(err.response?.data?.message || err.response?.data?.error || "Could not update notice."); } }
  async function deleteNotice(id) { try { await api.delete(`/ops/notices/${id}`); dispatch(fetchDashboardData()); return true; } catch (err) { throw new Error(err.response?.data?.message || err.response?.data?.error || "Could not delete notice."); } }
  return <div className="space-y-6">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-main)]">Notices</h1><p className="text-sm text-[var(--color-text-muted)]">University announcements for your role.</p></div>
      {canPublish && <Dialog open={open} onOpenChange={(v) => { setOpen(v); setMessage(""); }}><DialogTrigger render={<Button className="w-full bg-[var(--color-primary)] text-[var(--color-bg-card)] hover:bg-[var(--color-primary-hover)] sm:w-auto"><Plus /> Publish Notice</Button>} /><DialogContent className="w-[95vw] rounded-xl sm:max-w-lg"><DialogHeader><DialogTitle>Publish notice</DialogTitle><DialogDescription>Write an announcement and choose who can see it.</DialogDescription></DialogHeader><form id="notice-form" onSubmit={submit} className="space-y-4">
        <div className="space-y-2"><Label htmlFor="notice-title">Title</Label><Input id="notice-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
        <div className="space-y-2"><Label htmlFor="notice-description">Description</Label><textarea id="notice-description" required rows={5} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" /></div>
        <div className="space-y-2"><Label htmlFor="notice-audience">Audience</Label><select id="notice-audience" className="h-9 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 text-sm" value={form.target_role} onChange={(e) => setForm({ ...form, target_role: e.target.value })}>{audienceOptions.map((role) => <option key={role} value={role}>{role === "All" ? "Everyone" : role}</option>)}</select></div>
        {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
      </form><DialogFooter><DialogClose render={<Button type="button" variant="outline" className="w-full sm:w-auto">Cancel</Button>} /><Button form="notice-form" type="submit" disabled={saving} className="w-full sm:w-auto">{saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Publishing...</> : "Publish notice"}</Button></DialogFooter></DialogContent></Dialog>}
    </div>
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center"><div className="relative w-full sm:max-w-sm"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" /><Input aria-label="Search notices" className="pl-9" placeholder="Search notices…" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter notices by audience">{["All audiences", ...audienceOptions].map((option) => <Button key={option} type="button" size="sm" variant={audience === option ? "default" : "outline"} onClick={() => setAudience(option)} className={audience === option ? "bg-[var(--color-primary)] text-[var(--color-bg-card)] hover:bg-[var(--color-primary-hover)]" : "border-[var(--color-border)]"}>{option}</Button>)}</div>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {loading && !notices.length ? <CardGridSkeleton count={4} /> : <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{relevant.map((notice) => <Card key={notice.id} className="border-[var(--color-border)] shadow-none"><CardHeader className="space-y-2"><div className="flex items-start justify-between gap-3"><CardTitle className="flex items-center gap-2 text-base font-semibold text-[var(--color-text-main)]"><Bell className="h-4 w-4 shrink-0 text-[var(--color-primary)]" />{notice.title}</CardTitle><Badge variant="secondary" className="shrink-0">{notice.target_role === "All" ? "Everyone" : notice.target_role}</Badge></div><CardDescription>{formatDate(notice.created_at)}</CardDescription></CardHeader><CardContent><p className="whitespace-pre-wrap text-sm leading-6 text-[var(--color-text-muted)]">{notice.description}</p>{canPublish && <div className="mt-4 flex justify-end gap-1 border-t border-[var(--color-border)] pt-3"><EditRecordDialog title="Notice" initialValues={{ title: notice.title, description: notice.description, target_role: notice.target_role }} fields={editFields} onSave={(values) => updateNotice(notice.id, values)} /><DeleteConfirmPopover label="notice" onConfirm={() => deleteNotice(notice.id)} /></div>}</CardContent></Card>)}
      {!loading && relevant.length === 0 && <Card className="border-[var(--color-border)] shadow-none lg:col-span-2"><CardContent className="p-8 text-center text-sm text-[var(--color-text-muted)]">No notices match your filters.</CardContent></Card>}
    </div>}
  </div>;
}

