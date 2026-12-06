import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useAuth } from "../context/AuthContext";
import { Plus, Search, Loader2 } from "lucide-react";
import api from "../api/axiosInstance";
import { fetchDashboardData } from "../store/universitySlice";
import FacultyLink from "../components/links/FacultyLink";
import ProfilePhotoPicker from "../components/ui/ProfilePhotoPicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TableSkeleton } from "@/components/ui/SkeletonLoaders";
import EditRecordDialog from "@/components/ui/EditRecordDialog";
import DeleteConfirmPopover from "@/components/ui/DeleteConfirmPopover";

const emptyForm = { name: "", email: "", password: "", department_id: "", designation: "", phone: "", qualification: "", specialization: "", gender: "", joining_date: "", address: "", avatar: null };
const selectClass = "h-9 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 text-sm";
const editFields = [
  { name: "employee_id", label: "Permanent faculty code", type: "readonly" }, { name: "avatar", label: "Profile photo", type: "file", fullWidth: true },
  { name: "name", label: "Full name" }, { name: "email", label: "Email address", type: "email" },
  { name: "department_id", label: "Department", type: "select", placeholder: "Select department" }, { name: "designation", label: "Designation", required: false },
  { name: "qualification", label: "Qualification", required: false }, { name: "specialization", label: "Specialization", required: false },
  { name: "gender", label: "Gender", type: "select", required: false, options: ["Female", "Male", "Other"].map((value) => ({ value, label: value })) },
  { name: "joining_date", label: "Joining date", type: "date", required: false }, { name: "phone", label: "Phone", required: false, type: "tel" },
  { name: "address", label: "Address", type: "textarea", required: false, fullWidth: true },
];
function requestBody(values) {
  const { avatar, ...data } = values;
  if (!(avatar instanceof File)) return data;
  const formData = new FormData(); Object.entries(data).forEach(([key, value]) => formData.append(key, value ?? "")); formData.append("avatar", avatar); return formData;
}

export default function Faculty() {
  const { user } = useAuth(); const isAdmin = user?.role === "Admin"; const dispatch = useDispatch();
  const { faculty, departments, loading, error } = useSelector((state) => state.university);
  const [query, setQuery] = useState(""); const [open, setOpen] = useState(false); const [saving, setSaving] = useState(false); const [message, setMessage] = useState(""); const [form, setForm] = useState(emptyForm);
  useEffect(() => { dispatch(fetchDashboardData()); }, [dispatch]);
  const filtered = faculty.filter((item) => `${item.name} ${item.email} ${item.employee_id} ${item.designation || ""} ${item.dept_code || ""}`.toLowerCase().includes(query.toLowerCase()));
  async function submit(event) {
    event.preventDefault(); setSaving(true); setMessage("");
    try { await api.post("/faculty", requestBody({ ...form, department_id: Number(form.department_id) })); setForm(emptyForm); setOpen(false); dispatch(fetchDashboardData()); }
    catch (err) { setMessage(err.response?.data?.message || err.response?.data?.error || "Could not add faculty member. Please try again."); }
    finally { setSaving(false); }
  }
  const recordFields = editFields.map((field) => field.name === "department_id" ? { ...field, options: departments.map((department) => ({ value: department.id, label: `${department.code} - ${department.name}` })) } : field);
  async function saveFaculty(id, values) { try { await api.put(`/faculty/${id}`, requestBody({ ...values, department_id: Number(values.department_id) })); dispatch(fetchDashboardData()); } catch (err) { throw new Error(err.response?.data?.message || err.response?.data?.error || "Could not update faculty member."); } }
  async function removeFaculty(id) { try { await api.delete(`/faculty/${id}`); dispatch(fetchDashboardData()); return true; } catch (err) { throw new Error(err.response?.data?.message || err.response?.data?.error || "Could not delete faculty member."); } }
  const fields = ["name", "email", "password", "designation", "qualification", "specialization", "phone"];
  return <div className="space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-main)]">Faculty</h1><p className="text-sm text-[var(--color-text-muted)]">Faculty directory and academic bio-data.</p></div>
      {isAdmin && <Dialog open={open} onOpenChange={(value) => { setOpen(value); setMessage(""); }}><DialogTrigger render={<Button className="w-full bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] sm:w-auto"><Plus /> Add Faculty</Button>} /><DialogContent className="w-[95vw] rounded-xl sm:max-w-xl"><DialogHeader><DialogTitle>Add faculty member</DialogTitle><DialogDescription>A unique SMIU faculty code will be generated when the account is saved.</DialogDescription></DialogHeader><form id="faculty-form" onSubmit={submit} className="grid max-h-[65vh] grid-cols-1 gap-4 overflow-y-auto py-1 sm:grid-cols-2">
        <ProfilePhotoPicker file={form.avatar} onChange={(avatar) => setForm({ ...form, avatar })} />
        <div className="flex items-center gap-2 sm:col-span-2"><Badge variant="secondary">Auto-generated unique SMIU ID on save</Badge></div>
        {fields.map((key) => <div key={key} className="space-y-2"><Label htmlFor={`faculty-${key}`}>{key.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())}</Label><Input id={`faculty-${key}`} type={key === "password" ? "password" : key === "email" ? "email" : "text"} required={key !== "designation" && key !== "qualification" && key !== "specialization" && key !== "phone"} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></div>)}
        <div className="space-y-2"><Label htmlFor="faculty-department">Department</Label><select id="faculty-department" required value={form.department_id} onChange={(event) => setForm({ ...form, department_id: event.target.value })} className={selectClass}><option value="">Select department</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.code} - {department.name}</option>)}</select></div>
        <div className="space-y-2"><Label htmlFor="faculty-gender">Gender</Label><select id="faculty-gender" className={selectClass} value={form.gender} onChange={(event) => setForm({ ...form, gender: event.target.value })}><option value="">Select gender</option>{["Female", "Male", "Other"].map((value) => <option key={value}>{value}</option>)}</select></div>
        <div className="space-y-2"><Label htmlFor="faculty-joining-date">Joining date</Label><Input id="faculty-joining-date" type="date" value={form.joining_date} onChange={(event) => setForm({ ...form, joining_date: event.target.value })} /></div>
        <div className="space-y-2 sm:col-span-2"><Label htmlFor="faculty-address">Address</Label><textarea id="faculty-address" rows={2} value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 py-2 text-sm" /></div>
        {message && <p role="alert" className="text-sm text-destructive sm:col-span-2">{message}</p>}
      </form><DialogFooter><DialogClose render={<Button type="button" variant="outline" className="w-full sm:w-auto">Cancel</Button>} /><Button form="faculty-form" type="submit" disabled={saving || departments.length === 0} className="w-full sm:w-auto">{saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Saving...</> : "Save faculty"}</Button></DialogFooter></DialogContent></Dialog>}
    </div>
    <Card className="border-[var(--color-border)] shadow-none"><CardContent className="space-y-4 p-4 sm:p-5"><div className="relative w-full max-w-sm"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" /><Input aria-label="Search faculty" className="pl-9" placeholder="Search faculty..." value={query} onChange={(event) => setQuery(event.target.value)} /></div>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {loading && !faculty.length ? <TableSkeleton rows={5} cols={isAdmin ? 5 : 4} actions={isAdmin} /> : <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Faculty member</TableHead><TableHead>Faculty code</TableHead><TableHead>Designation</TableHead><TableHead>Department</TableHead><TableHead>Contact</TableHead>{isAdmin && <TableHead>Actions</TableHead>}</TableRow></TableHeader><TableBody>{filtered.map((item) => <TableRow key={item.id}><TableCell><FacultyLink id={item.id} name={item.name} employeeId={item.employee_id} avatarUrl={item.avatar_url} /></TableCell><TableCell><Badge variant="secondary">{item.employee_id}</Badge></TableCell><TableCell>{item.designation || "—"}</TableCell><TableCell>{item.dept_code || "—"}</TableCell><TableCell>{item.phone || "—"}</TableCell>{isAdmin && <TableCell><div className="flex items-center gap-1"><EditRecordDialog title="Faculty member" initialValues={{ ...item, joining_date: item.joining_date ? String(item.joining_date).slice(0, 10) : "", avatar: null }} fields={recordFields} onSave={(values) => saveFaculty(item.id, values)} /><DeleteConfirmPopover label="faculty member" onConfirm={() => removeFaculty(item.id)} /></div></TableCell>}</TableRow>)}{!loading && !filtered.length && <TableRow><TableCell colSpan={isAdmin ? 6 : 5} className="h-24 text-center text-[var(--color-text-muted)]">No faculty members found.</TableCell></TableRow>}</TableBody></Table></div>}
    </CardContent></Card>
  </div>;
}
