import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useAuth } from "../context/AuthContext";
import { CalendarClock, FileText, Plus, Search, Loader2 } from "lucide-react";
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

const emptyForm = { course_id: "", title: "", description: "", due_date: "" };
const selectClass = "h-9 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 text-sm";
const formatDate = (value) => value ? new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString() : "No due date";

export default function Assignments() {
  const { user } = useAuth(); const dispatch = useDispatch();
  const { assignments, courses, loading, error } = useSelector((state) => state.university);
  const [query, setQuery] = useState(""); const [courseFilter, setCourseFilter] = useState("all");
  const [open, setOpen] = useState(false); const [form, setForm] = useState(emptyForm); const [saving, setSaving] = useState(false); const [message, setMessage] = useState("");
  const canPost = user?.role === "Admin" || user?.role === "Faculty";
  const editFields = [
    { name: "course_id", label: "Course", type: "select", options: courses.map((c) => ({ value: c.id, label: `${c.course_code} — ${c.title}` })) },
    { name: "title", label: "Title" },
    { name: "description", label: "Description", type: "textarea", fullWidth: true },
    { name: "due_date", label: "Due date", type: "date" },
  ];
  useEffect(() => { dispatch(fetchDashboardData()); }, [dispatch]);
  const filtered = useMemo(() => assignments.filter((a) => {
    const matchesQuery = `${a.title} ${a.course_code} ${a.course_title} ${a.teacher_name} ${a.description || ""}`.toLowerCase().includes(query.toLowerCase());
    return matchesQuery && (courseFilter === "all" || String(a.course_id) === courseFilter);
  }), [assignments, query, courseFilter]);
  async function submit(event) {
    event.preventDefault(); setSaving(true); setMessage("");
    try { await api.post("/ops/assignments", { ...form, course_id: Number(form.course_id) }); setForm(emptyForm); setOpen(false); dispatch(fetchDashboardData()); }
    catch (err) { setMessage(err.response?.data?.message || err.response?.data?.error || "Could not post assignment."); }
    finally { setSaving(false); }
  }
  async function updateAssignment(id, values) {
    try { await api.put(`/ops/assignments/${id}`, { ...values, course_id: Number(values.course_id) }); dispatch(fetchDashboardData()); }
    catch (err) { throw new Error(err.response?.data?.message || err.response?.data?.error || "Could not update assignment."); }
  }
  async function deleteAssignment(id) {
    try { await api.delete(`/ops/assignments/${id}`); dispatch(fetchDashboardData()); return true; }
    catch (err) { throw new Error(err.response?.data?.message || err.response?.data?.error || "Could not delete assignment."); }
  }
  return <div className="space-y-6">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-main)]">Assignments</h1><p className="text-sm text-[var(--color-text-muted)]">Course work, instructions, and due dates.</p></div>
      {canPost && <Dialog open={open} onOpenChange={(v) => { setOpen(v); setMessage(""); }}><DialogTrigger render={<Button className="w-full bg-[var(--color-primary)] text-[var(--color-bg-card)] hover:bg-[var(--color-primary-hover)] sm:w-auto"><Plus /> Post Assignment</Button>} /><DialogContent className="w-[95vw] rounded-xl sm:max-w-lg"><DialogHeader><DialogTitle>Post assignment</DialogTitle><DialogDescription>Add an assignment to one of the available courses.</DialogDescription></DialogHeader>
        <form id="assignment-form" onSubmit={submit} className="space-y-4"><div className="space-y-2"><Label htmlFor="assignment-course">Course</Label><select id="assignment-course" required className={selectClass} value={form.course_id} onChange={(e) => setForm({ ...form, course_id: e.target.value })}><option value="">Select course</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.course_code} — {c.title}</option>)}</select></div>
          <div className="space-y-2"><Label htmlFor="assignment-title">Title</Label><Input id="assignment-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
          <div className="space-y-2"><Label htmlFor="assignment-description">Description</Label><textarea id="assignment-description" required rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" /></div>
          <div className="space-y-2"><Label htmlFor="assignment-due">Due date</Label><Input id="assignment-due" type="date" required value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></div>
          {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
        </form><DialogFooter><DialogClose render={<Button type="button" variant="outline" className="w-full sm:w-auto">Cancel</Button>} /><Button form="assignment-form" type="submit" disabled={saving || !courses.length} className="w-full sm:w-auto">{saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Posting...</> : "Post assignment"}</Button></DialogFooter>
      </DialogContent></Dialog>}
    </div>
    <div className="flex flex-col gap-3 sm:flex-row"><div className="relative w-full sm:max-w-sm"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" /><Input aria-label="Search assignments" className="pl-9" placeholder="Search assignments…" value={query} onChange={(e) => setQuery(e.target.value)} /></div><select aria-label="Filter assignments by course" className={`${selectClass} sm:w-64`} value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)}><option value="all">All courses</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.course_code} — {c.title}</option>)}</select></div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {loading && !assignments.length ? <CardGridSkeleton count={4} /> : <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{filtered.map((a) => <Card key={a.id} className="border-[var(--color-border)] shadow-none"><CardHeader className="space-y-2"><div className="flex items-start justify-between gap-3"><CardTitle className="text-base font-semibold text-[var(--color-text-main)]">{a.title}</CardTitle><Badge variant="secondary" className="shrink-0"><CalendarClock className="mr-1 h-3 w-3" />{formatDate(a.due_date)}</Badge></div><CardDescription className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5" />{a.course_code} · {a.course_title}</span>{a.teacher_name && <span>Posted by {a.teacher_name}</span>}</CardDescription></CardHeader><CardContent><p className="whitespace-pre-wrap text-sm leading-6 text-[var(--color-text-muted)]">{a.description}</p>{canPost && <div className="mt-4 flex justify-end gap-1 border-t border-[var(--color-border)] pt-3"><EditRecordDialog title="Assignment" initialValues={{ course_id: String(a.course_id), title: a.title, description: a.description || "", due_date: String(a.due_date || "").slice(0, 10) }} fields={editFields} onSave={(values) => updateAssignment(a.id, values)} /><DeleteConfirmPopover label="assignment" onConfirm={() => deleteAssignment(a.id)} /></div>}</CardContent></Card>)}
      {!loading && filtered.length === 0 && <Card className="border-[var(--color-border)] shadow-none lg:col-span-2"><CardContent className="p-8 text-center text-sm text-[var(--color-text-muted)]">No assignments match your filters.</CardContent></Card>}
    </div>}
  </div>;
}

