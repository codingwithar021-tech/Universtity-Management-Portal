import { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { ArrowLeft, ArrowRight, BookOpen, GraduationCap, Loader2, Plus, Users } from "lucide-react";
import api from "../api/axiosInstance";
import { fetchDashboardData } from "../store/universitySlice";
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
import ProfilePhotoPicker from "../components/ui/ProfilePhotoPicker";
import StudentLink from "../components/links/StudentLink";
import FacultyLink from "../components/links/FacultyLink";

const selectClass = "h-9 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 text-sm";
const emptyFaculty = { name: "", email: "", password: "", designation: "", phone: "", qualification: "", specialization: "", gender: "", joining_date: "", address: "", avatar: null };
const emptyCourse = { course_code: "", title: "", credit_hours: "", semester: "", faculty_id: "" };
const emptyStudent = { name: "", email: "", password: "", semester: "", phone: "", father_name: "", cnic: "", gender: "", date_of_birth: "", admission_year: String(new Date().getFullYear()), address: "", avatar: null };

export default function DepartmentDetail() {
  const { id } = useParams(); const dispatch = useDispatch();
  const { departments, faculty, courses, students, loading, error } = useSelector((state) => state.university);
  const department = departments.find((item) => String(item.id) === String(id));
  const [tab, setTab] = useState("Faculty"); const [addOpen, setAddOpen] = useState(false); const [saving, setSaving] = useState(false); const [message, setMessage] = useState("");
  const [forms, setForms] = useState({ Faculty: emptyFaculty, Courses: emptyCourse, Students: emptyStudent });
  useEffect(() => { dispatch(fetchDashboardData()); }, [dispatch]);
  const scoped = useMemo(() => ({
    Faculty: faculty.filter((record) => String(record.department_id) === String(id)),
    Courses: courses.filter((record) => String(record.department_id) === String(id)),
    Students: students.filter((record) => String(record.department_id) === String(id)),
  }), [faculty, courses, students, id]);
  const setValue = (key, value) => setForms((current) => ({ ...current, [tab]: { ...current[tab], [key]: value } }));
  const changeTab = (next) => { setTab(next); setMessage(""); };
  const title = department?.dept_name || department?.name || "Department";
  const code = department?.dept_code || department?.code || "—";

  const fields = {
    Faculty: [{ name: "employee_id", label: "Permanent faculty code", type: "readonly" }, { name: "avatar", label: "Profile photo", type: "file", fullWidth: true }, { name: "name", label: "Full name" }, { name: "email", label: "Email address", type: "email" }, { name: "department_id", label: "Department", type: "select", options: department ? [{ value: department.id, label: `${code} - ${title}` }] : [] }, { name: "designation", label: "Designation", required: false }, { name: "qualification", label: "Qualification", required: false }, { name: "specialization", label: "Specialization", required: false }, { name: "gender", label: "Gender", type: "select", required: false, options: ["Female", "Male", "Other"].map((value) => ({ value, label: value })) }, { name: "joining_date", label: "Joining date", type: "date", required: false }, { name: "phone", label: "Phone", required: false }, { name: "address", label: "Address", type: "textarea", required: false, fullWidth: true }],
    Courses: [{ name: "course_code", label: "Course code" }, { name: "title", label: "Title" }, { name: "credit_hours", label: "Credit hours", type: "number", min: 1 }, { name: "semester", label: "Semester", type: "number", min: 1 }, { name: "department_id", label: "Department", type: "select", options: department ? [{ value: department.id, label: `${code} — ${title}` }] : [] }, { name: "faculty_id", label: "Faculty", type: "select", required: false, options: faculty.filter((person) => String(person.department_id) === String(id)).map((person) => ({ value: person.id, label: person.name })) }],
    Students: [{ name: "roll_number", label: "Permanent roll number", type: "readonly" }, { name: "avatar", label: "Profile photo", type: "file", fullWidth: true }, { name: "name", label: "Full name" }, { name: "email", label: "Email address", type: "email" }, { name: "department_id", label: "Department", type: "select", options: department ? [{ value: department.id, label: `${code} - ${title}` }] : [] }, { name: "semester", label: "Semester", type: "number", min: 1 }, { name: "father_name", label: "Father name", required: false }, { name: "cnic", label: "CNIC", required: false }, { name: "gender", label: "Gender", type: "select", required: false, options: ["Female", "Male", "Other"].map((value) => ({ value, label: value })) }, { name: "date_of_birth", label: "Date of birth", type: "date", required: false }, { name: "admission_year", label: "Admission year", type: "number", min: 1900, required: false }, { name: "phone", label: "Phone", required: false }, { name: "address", label: "Address", type: "textarea", required: false, fullWidth: true }],
  };
  const editFields = {
    Faculty: fields.Faculty,
    Courses: fields.Courses.map((field) => field.name === "department_id" ? { ...field, options: [{ value: department?.id, label: `${code} — ${title}` }] } : field),
    Students: fields.Students.map((field) => field.name === "department_id" ? { ...field, options: [{ value: department?.id, label: `${code} — ${title}` }] } : field),
  };
  async function addRecord(event) {
    event.preventDefault(); setSaving(true); setMessage("");
    const form = forms[tab];
    const endpoint = tab.toLowerCase();
    const payload = { ...form, department_id: Number(id) };
    if (tab === "Courses") Object.assign(payload, { credit_hours: Number(form.credit_hours), semester: Number(form.semester), faculty_id: form.faculty_id ? Number(form.faculty_id) : null });
    if (tab === "Students") payload.semester = Number(form.semester);
    let body = payload;
    if (tab === "Faculty" || tab === "Students") {
      const avatar = body.avatar; delete body.avatar;
      if (avatar instanceof File) { const data = new FormData(); Object.entries(body).forEach(([key, value]) => data.append(key, value ?? "")); data.append("avatar", avatar); body = data; }
    }
    try { await api.post(`/${endpoint}`, body); setAddOpen(false); setForms((current) => ({ ...current, [tab]: tab === "Faculty" ? emptyFaculty : tab === "Courses" ? emptyCourse : emptyStudent })); dispatch(fetchDashboardData()); }
    catch (err) { setMessage(err.response?.data?.message || err.response?.data?.error || `Could not add ${tab.toLowerCase().slice(0, -1)}.`); }
    finally { setSaving(false); }
  }
  async function saveRecord(kind, recordId, values) {
    const endpoint = kind.toLowerCase(); const payload = { ...values, department_id: Number(id) };
    if (kind === "Courses") Object.assign(payload, { credit_hours: Number(values.credit_hours), semester: Number(values.semester), faculty_id: values.faculty_id ? Number(values.faculty_id) : null });
    if (kind === "Students") payload.semester = Number(values.semester);
    let body = payload;
    if (kind === "Faculty" || kind === "Students") {
      const avatar = body.avatar; delete body.avatar;
      if (avatar instanceof File) { const data = new FormData(); Object.entries(body).forEach(([key, value]) => data.append(key, value ?? "")); data.append("avatar", avatar); body = data; }
    }
    try { await api.put(`/${endpoint}/${recordId}`, body); dispatch(fetchDashboardData()); }
    catch (err) { throw new Error(err.response?.data?.message || err.response?.data?.error || `Could not update ${kind.toLowerCase().slice(0, -1)}.`); }
  }
  async function removeRecord(kind, recordId) {
    try { await api.delete(`/${kind.toLowerCase()}/${recordId}`); dispatch(fetchDashboardData()); return true; }
    catch (err) { throw new Error(err.response?.data?.message || err.response?.data?.error || `Could not delete ${kind.toLowerCase().slice(0, -1)}.`); }
  }
  const tabConfig = [{ name: "Faculty", icon: Users }, { name: "Courses", icon: BookOpen }, { name: "Students", icon: GraduationCap }];

  if (!department && loading) return <div className="space-y-5"><div className="h-8 w-56 animate-pulse rounded bg-[var(--color-border)]" /><TableSkeleton rows={5} cols={5} actions /></div>;
  if (!department) return <Card className="border-[var(--color-border)] shadow-none"><CardContent className="space-y-4 p-6"><p className="font-semibold">Department not found.</p><Button render={<Link to="/departments" />} variant="outline"><ArrowLeft className="mr-2 h-4 w-4" />Back to departments</Button></CardContent></Card>;

  const currentRows = scoped[tab];
  return <div className="space-y-5 sm:space-y-6">
    <div><Link to="/departments" className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-[var(--color-text-muted)] hover:text-[var(--color-primary)]"><ArrowLeft className="h-4 w-4" />Departments</Link>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><Badge className="mb-2 bg-[var(--color-primary)] text-white">{code}</Badge><h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-main)]">{title}</h1><p className="text-sm text-[var(--color-text-muted)]">Head of department: {department.hod_name || "Not assigned"}</p></div>
        <Dialog open={addOpen} onOpenChange={(open) => { setAddOpen(open); setMessage(""); }}><DialogTrigger render={<Button className="w-full sm:w-auto"><Plus className="mr-2 h-4 w-4" />{tab === "Faculty" ? `Add Teacher to ${code}` : `Add ${tab.slice(0, -1)}`}</Button>} /><DialogContent className="w-[95vw] rounded-xl sm:max-w-lg"><DialogHeader><DialogTitle>{tab === "Faculty" ? `Add teacher to ${code}` : `Add ${tab.slice(0, -1)}`}</DialogTitle><DialogDescription>This record will be assigned to {title}.</DialogDescription></DialogHeader>
          <form id="department-record-form" onSubmit={addRecord} className="grid max-h-[60vh] grid-cols-1 gap-4 overflow-y-auto py-1 sm:grid-cols-2">
            {(tab === "Faculty" || tab === "Students") && <ProfilePhotoPicker file={forms[tab].avatar} onChange={(avatar) => setValue("avatar", avatar)} />}
            {(tab === "Faculty" || tab === "Students") && <div className="sm:col-span-2"><Badge variant="secondary">Auto-generated unique SMIU ID on save</Badge></div>}
            {(tab === "Faculty" ? [["name", "Full name", "text"], ["email", "Email address", "email"], ["password", "Temporary password", "password"], ["designation", "Designation", "text"], ["qualification", "Qualification", "text"], ["specialization", "Specialization", "text"], ["phone", "Phone", "tel"]] : tab === "Courses" ? [["course_code", "Course code", "text"], ["title", "Title", "text"], ["credit_hours", "Credit hours", "number"], ["semester", "Semester", "number"]] : [["name", "Full name", "text"], ["email", "Email address", "email"], ["password", "Temporary password", "password"], ["semester", "Semester", "number"], ["father_name", "Father name", "text"], ["cnic", "CNIC", "text"], ["admission_year", "Admission year", "number"], ["phone", "Phone", "tel"]]).map(([key, label, type]) => <div key={key} className="space-y-2"><Label htmlFor={`new-${key}`}>{label}</Label><Input id={`new-${key}`} type={type} min={type === "number" ? 1 : undefined} required={!["phone", "designation", "qualification", "specialization", "father_name", "cnic", "admission_year"].includes(key)} value={formValue(forms[tab][key])} onChange={(event) => setValue(key, event.target.value)} /></div>)}
            {(tab === "Faculty" || tab === "Students") && <div className="space-y-2"><Label htmlFor="new-gender">Gender</Label><select id="new-gender" className={selectClass} value={forms[tab].gender} onChange={(event) => setValue("gender", event.target.value)}><option value="">Select gender</option>{["Female", "Male", "Other"].map((value) => <option key={value}>{value}</option>)}</select></div>}
            {(tab === "Faculty" || tab === "Students") && <div className="space-y-2"><Label htmlFor="new-profile-date">{tab === "Faculty" ? "Joining date" : "Date of birth"}</Label><Input id="new-profile-date" type="date" value={forms[tab][tab === "Faculty" ? "joining_date" : "date_of_birth"]} onChange={(event) => setValue(tab === "Faculty" ? "joining_date" : "date_of_birth", event.target.value)} /></div>}
            {(tab === "Faculty" || tab === "Students") && <div className="space-y-2 sm:col-span-2"><Label htmlFor="new-address">Address</Label><textarea id="new-address" rows={2} value={forms[tab].address} onChange={(event) => setValue("address", event.target.value)} className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 py-2 text-sm" /></div>}
            <div className="space-y-2 sm:col-span-2"><Label>Department</Label><select aria-label="Department" disabled value={id} className={selectClass}><option value={id}>{code} — {title}</option></select></div>
            {tab === "Courses" && <div className="space-y-2 sm:col-span-2"><Label htmlFor="new-faculty">Faculty</Label><select id="new-faculty" value={forms.Courses.faculty_id} onChange={(event) => setValue("faculty_id", event.target.value)} className={selectClass}><option value="">Unassigned</option>{faculty.filter((person) => String(person.department_id) === String(id)).map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></div>}
            {message && <p role="alert" className="text-sm text-destructive sm:col-span-2">{message}</p>}
          </form><DialogFooter><DialogClose render={<Button type="button" variant="outline" className="w-full sm:w-auto">Cancel</Button>} /><Button form="department-record-form" type="submit" disabled={saving} className="w-full sm:w-auto">{saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Saving...</> : "Save record"}</Button></DialogFooter>
        </DialogContent></Dialog>
      </div>
    </div>
    <Card className="border-[var(--color-border)] shadow-none"><CardContent className="space-y-4 p-3 sm:p-5">
      <div role="tablist" aria-label="Department records" className="grid grid-cols-3 gap-2">{tabConfig.map(({ name, icon: Icon }) => <button key={name} type="button" role="tab" aria-selected={tab === name} onClick={() => changeTab(name)} className={`flex min-w-0 items-center justify-center gap-2 rounded-lg px-2 py-2.5 text-sm font-medium transition-colors ${tab === name ? "bg-[var(--color-primary)] text-white" : "text-[var(--color-text-muted)] hover:bg-[var(--color-bg-main)]"}`}><Icon className="h-4 w-4 shrink-0" /><span className="truncate">{name}</span><Badge variant={tab === name ? "secondary" : "outline"} className="px-1.5">{scoped[name].length}</Badge></button>)}</div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}{loading && !currentRows.length ? <TableSkeleton rows={5} cols={5} actions /> : <div className="overflow-x-auto"><Table><TableHeader><TableRow>{tab === "Faculty" ? <><TableHead>Teacher</TableHead><TableHead>Employee ID</TableHead><TableHead>Designation</TableHead><TableHead>Contact</TableHead></> : tab === "Courses" ? <><TableHead>Course</TableHead><TableHead>Title</TableHead><TableHead>Credits</TableHead><TableHead>Semester</TableHead></> : <><TableHead>Student</TableHead><TableHead>Roll number</TableHead><TableHead>Semester</TableHead><TableHead>Contact</TableHead></>}<TableHead>Actions</TableHead></TableRow></TableHeader><TableBody>
        {currentRows.map((record) => <TableRow key={record.id}>{tab === "Faculty" ? <><TableCell className="whitespace-nowrap"><FacultyLink id={record.id} name={record.name} employeeId={record.employee_id} avatarUrl={record.avatar_url} /></TableCell><TableCell><Badge variant="secondary">{record.employee_id}</Badge></TableCell><TableCell>{record.designation || "—"}</TableCell><TableCell>{record.phone || "—"}</TableCell></> : tab === "Courses" ? <><TableCell className="whitespace-nowrap font-medium">{record.course_code}</TableCell><TableCell className="whitespace-nowrap">{record.title}</TableCell><TableCell>{record.credit_hours}</TableCell><TableCell><Badge variant="secondary">Semester {record.semester}</Badge></TableCell></> : <><TableCell className="whitespace-nowrap"><StudentLink id={record.id} name={record.name} rollNumber={record.roll_number} avatarUrl={record.avatar_url} /></TableCell><TableCell><Badge variant="secondary">{record.roll_number}</Badge></TableCell><TableCell><Badge variant="secondary">Semester {record.semester}</Badge></TableCell><TableCell>{record.phone || "—"}</TableCell></>}<TableCell><div className="flex items-center gap-1"><EditRecordDialog title={tab === "Faculty" ? "Faculty member" : tab.slice(0, -1)} initialValues={tab === "Faculty" ? { ...record, joining_date: record.joining_date ? String(record.joining_date).slice(0, 10) : "", avatar: null } : tab === "Courses" ? { course_code: record.course_code, title: record.title, credit_hours: record.credit_hours, department_id: id, semester: record.semester, faculty_id: record.faculty_id || "" } : { ...record, department_id: id, date_of_birth: record.date_of_birth ? String(record.date_of_birth).slice(0, 10) : "", avatar: null }} fields={editFields[tab]} onSave={(values) => saveRecord(tab, record.id, values)} /><DeleteConfirmPopover label={tab === "Faculty" ? "faculty member" : tab.slice(0, -1).toLowerCase()} onConfirm={() => removeRecord(tab, record.id)} /></div></TableCell></TableRow>)}
        {!loading && !currentRows.length && <TableRow><TableCell colSpan={5} className="h-24 text-center text-[var(--color-text-muted)]">No {tab.toLowerCase()} assigned to this department yet.</TableCell></TableRow>}
      </TableBody></Table></div>}
    </CardContent></Card>
  </div>;
}

function formValue(value) { return value ?? ""; }
