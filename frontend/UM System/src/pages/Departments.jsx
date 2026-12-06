import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Loader2, Plus, Search } from "lucide-react";
import api from "../api/axiosInstance";
import { fetchDashboardData } from "../store/universitySlice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TableSkeleton } from "@/components/ui/SkeletonLoaders";
import EditRecordDialog from "@/components/ui/EditRecordDialog";
import DeleteConfirmPopover from "@/components/ui/DeleteConfirmPopover";

export default function Departments() {
  const dispatch = useDispatch(); const navigate = useNavigate();
  const { departments, faculty, courses, students, loading, error } = useSelector((state) => state.university);
  const [query, setQuery] = useState(""); const [open, setOpen] = useState(false); const [saving, setSaving] = useState(false); const [message, setMessage] = useState("");
  const [form, setForm] = useState({ code: "", name: "", hod_name: "" });
  useEffect(() => { dispatch(fetchDashboardData()); }, [dispatch]);
  const filtered = departments.filter((item) => `${item.code || item.dept_code} ${item.name || item.dept_name} ${item.hod_name || ""}`.toLowerCase().includes(query.toLowerCase()));
  async function submit(event) {
    event.preventDefault(); setSaving(true); setMessage("");
    try { await api.post("/departments", form); setForm({ code: "", name: "", hod_name: "" }); setOpen(false); dispatch(fetchDashboardData()); }
    catch (err) { setMessage(err.response?.data?.message || err.response?.data?.error || "Could not add department. Please try again."); }
    finally { setSaving(false); }
  }
  const editFields = [{ name: "code", label: "Department code" }, { name: "name", label: "Department name" }, { name: "hod_name", label: "Head of department", required: false }];
  async function saveDepartment(id, values) { try { await api.put(`/departments/${id}`, values); dispatch(fetchDashboardData()); } catch (err) { throw new Error(err.response?.data?.message || err.response?.data?.error || "Could not update department."); } }
  async function removeDepartment(id) { try { await api.delete(`/departments/${id}`); dispatch(fetchDashboardData()); return true; } catch (err) { throw new Error(err.response?.data?.message || err.response?.data?.error || "Could not delete department."); } }
  return <div className="space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-main)]">Departments</h1><p className="text-sm text-[var(--color-text-muted)]">Manage academic departments and their heads.</p></div>
      <Dialog open={open} onOpenChange={setOpen}><DialogTrigger render={<Button className="w-full bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] sm:w-auto"><Plus /> Add Department</Button>} /><DialogContent className="w-[95vw] sm:max-w-lg"><DialogHeader><DialogTitle>Add department</DialogTitle><DialogDescription>Enter the department details below.</DialogDescription></DialogHeader><form id="department-form" onSubmit={submit} className="space-y-4">{[["code", "Department code"], ["name", "Department name"], ["hod_name", "Head of department"]].map(([key, label]) => <div key={key} className="space-y-2"><Label htmlFor={`department-${key}`}>{label}</Label><Input id={`department-${key}`} required={key !== "hod_name"} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></div>)}{message && <p role="alert" className="text-sm text-destructive">{message}</p>}</form><DialogFooter><DialogClose render={<Button type="button" variant="outline" className="w-full sm:w-auto">Cancel</Button>} /><Button form="department-form" type="submit" disabled={saving} className="w-full sm:w-auto">{saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Saving...</> : "Save department"}</Button></DialogFooter></DialogContent></Dialog>
    </div>
    <Card className="border-[var(--color-border)] shadow-none"><CardContent className="space-y-4 p-4 sm:p-5"><div className="relative w-full max-w-sm"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" /><Input aria-label="Search departments" className="pl-9" placeholder="Search departments…" value={query} onChange={(event) => setQuery(event.target.value)} /></div>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {loading && !departments.length ? <TableSkeleton rows={5} cols={5} actions /> : <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Department</TableHead><TableHead>Head of department</TableHead><TableHead>Faculty / Courses / Students</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader><TableBody>
        {filtered.map((item) => { const facultyCount = faculty.filter((record) => String(record.department_id) === String(item.id)).length; const courseCount = courses.filter((record) => String(record.department_id) === String(item.id)).length; const studentCount = students.filter((record) => String(record.department_id) === String(item.id)).length; const code = item.code || item.dept_code; const name = item.name || item.dept_name; return <TableRow key={item.id} className="cursor-pointer" onClick={() => navigate(`/departments/${item.id}`)}><TableCell className="whitespace-nowrap font-medium">{code}</TableCell><TableCell className="whitespace-nowrap">{name}</TableCell><TableCell className="whitespace-nowrap">{item.hod_name || "—"}</TableCell><TableCell className="whitespace-nowrap text-xs">{facultyCount} faculty · {courseCount} courses · {studentCount} students</TableCell><TableCell className="whitespace-nowrap" onClick={(event) => event.stopPropagation()}><div className="flex items-center gap-1"><Button type="button" variant="outline" size="sm" onClick={() => navigate(`/departments/${item.id}`)}><ArrowRight className="mr-1 h-4 w-4" />Open</Button><EditRecordDialog title="Department" initialValues={{ code, name, hod_name: item.hod_name || "" }} fields={editFields} onSave={(values) => saveDepartment(item.id, values)} /><DeleteConfirmPopover label="department" onConfirm={() => removeDepartment(item.id)} /></div></TableCell></TableRow>; })}
        {!loading && filtered.length === 0 && <TableRow><TableCell colSpan={5} className="h-24 text-center text-[var(--color-text-muted)]">No departments found.</TableCell></TableRow>}
      </TableBody></Table></div>}
    </CardContent></Card>
  </div>;
}
