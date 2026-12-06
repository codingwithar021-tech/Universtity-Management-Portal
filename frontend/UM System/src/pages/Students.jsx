import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Plus, Search, Loader2, Users, GraduationCap, Layers } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api from "../api/axiosInstance";
import { fetchDashboardData } from "../store/universitySlice";
import StudentLink from "../components/links/StudentLink";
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

function AnimatedStudentCount({ value = 0, duration = 600 }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const target = Math.max(0, Number(value) || 0);
    if (target === 0) {
      setDisplay(0);
      return;
    }

    let rafId;
    const start = performance.now();

    const tick = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(target * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, duration]);

  return <span>{display}</span>;
}

const emptyForm = { name: "", email: "", password: "", department_id: "", semester: "1", section: "A", batch: "Fall-2026", phone: "", father_name: "", cnic: "", gender: "", date_of_birth: "", address: "", admission_year: String(new Date().getFullYear()), avatar: null };
const selectClass = "h-9 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 text-sm";
const editFields = [
  { name: "roll_number", label: "Permanent roll number", type: "readonly" }, { name: "avatar", label: "Profile photo", type: "file", fullWidth: true },
  { name: "name", label: "Full name" }, { name: "email", label: "Email address", type: "email" },
  { name: "department_id", label: "Department", type: "select", placeholder: "Select department" },
  { name: "semester", label: "Semester", type: "number", min: 1 }, { name: "father_name", label: "Father name", required: false },
  { name: "section", label: "Section", type: "select", options: ["A", "B", "C", "D"].map((value) => ({ value, label: `Section ${value}` })) }, { name: "batch", label: "Batch" },
  { name: "cnic", label: "CNIC", required: false }, { name: "gender", label: "Gender", type: "select", required: false, options: ["Female", "Male", "Other"].map((value) => ({ value, label: value })) },
  { name: "date_of_birth", label: "Date of birth", type: "date", required: false }, { name: "admission_year", label: "Admission year", type: "number", min: 1900, required: false },
  { name: "phone", label: "Phone", required: false, type: "tel" }, { name: "address", label: "Address", type: "textarea", required: false, fullWidth: true },
];

function requestBody(values) {
  const { avatar, ...data } = values;
  if (!(avatar instanceof File)) return { ...data, department_id: Number(data.department_id), semester: Number(data.semester), admission_year: Number(data.admission_year) || "" };
  const formData = new FormData();
  Object.entries({ ...data, department_id: Number(data.department_id), semester: Number(data.semester), admission_year: Number(data.admission_year) || "" }).forEach(([key, value]) => formData.append(key, value ?? ""));
  formData.append("avatar", avatar);
  return formData;
}

export default function Students() {
  const { user } = useAuth();
  const isAdmin = user?.role === "Admin";
  const isFaculty = user?.role === "Faculty";
  const dispatch = useDispatch();
  const { students, faculty = [], departments, loading, error } = useSelector((state) => state.university);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [semesterFilter, setSemesterFilter] = useState("all");
  const [sectionFilter, setSectionFilter] = useState("all");
  const [myDeptName, setMyDeptName] = useState("");

  useEffect(() => {
    dispatch(fetchDashboardData());
  }, [dispatch]);

  useEffect(() => {
    if (!isFaculty) return;
    api.get("/auth/profile")
      .then(({ data }) => {
        const dept = data?.profile?.dept_name || data?.dept_name || "";
        if (dept) setMyDeptName(dept);
      })
      .catch(() => {});
  }, [isFaculty]);

  const myFaculty = faculty.find((f) => Number(f.user_id) === Number(user?.id));
  const assignedDeptLabel =
    myDeptName ||
    myFaculty?.dept_name ||
    departments.find((d) => Number(d.id) === Number(myFaculty?.department_id))?.name ||
    "Assigned Department";

  const filtered = students.filter(
    (item) =>
      `${item.name} ${item.email} ${item.roll_number} ${item.dept_name || ""}`
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (!isAdmin || departmentFilter === "all" || String(item.department_id) === departmentFilter) &&
      (semesterFilter === "all" || String(item.semester) === semesterFilter) &&
      (sectionFilter === "all" || String(item.section || "A") === sectionFilter)
  );

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      await api.post("/students", requestBody(form));
      setForm(emptyForm);
      setOpen(false);
      dispatch(fetchDashboardData());
    } catch (err) {
      setMessage(err.response?.data?.message || err.response?.data?.error || "Could not add student. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const recordFields = editFields.map((field) =>
    field.name === "department_id"
      ? { ...field, options: departments.map((department) => ({ value: department.id, label: `${department.code} - ${department.name}` })) }
      : field
  );

  async function saveStudent(id, values) {
    try {
      await api.put(`/students/${id}`, requestBody(values));
      dispatch(fetchDashboardData());
    } catch (err) {
      throw new Error(err.response?.data?.message || err.response?.data?.error || "Could not update student.");
    }
  }

  async function removeStudent(id) {
    try {
      await api.delete(`/students/${id}`);
      dispatch(fetchDashboardData());
      return true;
    } catch (err) {
      throw new Error(err.response?.data?.message || err.response?.data?.error || "Could not delete student.");
    }
  }

  const fields = ["name", "email", "password", "father_name", "cnic", "date_of_birth", "admission_year", "phone"];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-main)]">
              {isFaculty ? "My Students" : "Students"}
            </h1>
            {isFaculty && (
              <Badge variant="outline" className="border-[var(--color-primary)] text-[var(--color-primary)]">
                {assignedDeptLabel}
              </Badge>
            )}
          </div>
          <p className="text-sm text-[var(--color-text-muted)]">
            {isFaculty
              ? "Filter your enrolled students by semester and section."
              : "Student directory and academic bio-data."}
          </p>
        </div>

        {isAdmin && (
          <Dialog open={open} onOpenChange={(value) => { setOpen(value); setMessage(""); }}>
            <DialogTrigger render={<Button className="w-full bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] sm:w-auto"><Plus /> Add Student</Button>} />
            <DialogContent className="w-[95vw] rounded-xl sm:max-w-xl">
              <DialogHeader>
                <DialogTitle>Add student</DialogTitle>
                <DialogDescription>A unique SMIU roll number will be generated when the account is saved.</DialogDescription>
              </DialogHeader>
              <form id="student-form" onSubmit={submit} className="grid max-h-[65vh] grid-cols-1 gap-4 overflow-y-auto py-1 sm:grid-cols-2">
                <ProfilePhotoPicker file={form.avatar} onChange={(avatar) => setForm({ ...form, avatar })} />
                <div className="flex items-center gap-2 sm:col-span-2">
                  <Badge variant="secondary">Auto-generated unique SMIU ID on save</Badge>
                </div>
                {fields.map((key) => (
                  <div key={key} className="space-y-2">
                    <Label htmlFor={`student-${key}`}>{key.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())}</Label>
                    <Input
                      id={`student-${key}`}
                      type={key === "date_of_birth" ? "date" : key === "password" ? "password" : key === "admission_year" ? "number" : key === "email" ? "email" : "text"}
                      min={key === "admission_year" ? 1900 : undefined}
                      required={!["father_name", "cnic", "date_of_birth", "phone"].includes(key)}
                      value={form[key]}
                      onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                    />
                  </div>
                ))}
                <div className="space-y-2">
                  <Label htmlFor="student-department">Department</Label>
                  <select id="student-department" required value={form.department_id} onChange={(event) => setForm({ ...form, department_id: event.target.value })} className={selectClass}>
                    <option value="">Select department</option>
                    {departments.map((department) => (
                      <option key={department.id} value={department.id}>
                        {department.code} - {department.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="student-semester">Semester</Label>
                  <Input id="student-semester" type="number" min="1" required value={form.semester} onChange={(event) => setForm({ ...form, semester: event.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="student-section">Section</Label>
                  <select id="student-section" className={selectClass} value={form.section} onChange={(event) => setForm({ ...form, section: event.target.value })}>
                    {["A", "B", "C", "D"].map((section) => (
                      <option key={section}>{section}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="student-batch">Batch</Label>
                  <Input id="student-batch" value={form.batch} onChange={(event) => setForm({ ...form, batch: event.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="student-gender">Gender</Label>
                  <select id="student-gender" className={selectClass} value={form.gender} onChange={(event) => setForm({ ...form, gender: event.target.value })}>
                    <option value="">Select gender</option>
                    {["Female", "Male", "Other"].map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="student-address">Address</Label>
                  <textarea id="student-address" rows={2} value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 py-2 text-sm" />
                </div>
                {message && <p role="alert" className="text-sm text-destructive sm:col-span-2">{message}</p>}
              </form>
              <DialogFooter>
                <DialogClose render={<Button type="button" variant="outline" className="w-full sm:w-auto">Cancel</Button>} />
                <Button form="student-form" type="submit" disabled={saving || departments.length === 0} className="w-full sm:w-auto">
                  {saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Saving...</> : "Save student"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* LIVE ANIMATED TOTAL STUDENTS KPI STRIP */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[var(--color-text-muted)]">
                Total Matching Students
              </p>
              <p className="mt-1 text-3xl font-extrabold tracking-tight text-[var(--color-primary)]">
                <AnimatedStudentCount value={filtered.length} />
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[var(--color-text-muted)]">
                Active Semester
              </p>
              <p className="mt-1 text-lg font-bold text-[var(--color-text-main)]">
                {semesterFilter === "all" ? "All Semesters" : `Semester ${semesterFilter}`}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
              <GraduationCap className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[var(--color-text-muted)]">
                Active Section
              </p>
              <p className="mt-1 text-lg font-bold text-[var(--color-text-main)]">
                {sectionFilter === "all" ? "All Sections" : `Section ${sectionFilter}`}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600">
              <Layers className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-[var(--color-border)] shadow-none">
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-col gap-3">
            <div className="relative w-full max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
              <Input
                aria-label="Search students"
                className="pl-9"
                placeholder="Search students..."
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>

            <div className={`grid grid-cols-1 gap-2 ${isAdmin ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
              {isAdmin && (
                <select
                  aria-label="Department filter"
                  className={selectClass}
                  value={departmentFilter}
                  onChange={(event) => setDepartmentFilter(event.target.value)}
                >
                  <option value="all">All departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code}
                    </option>
                  ))}
                </select>
              )}

              <select
                aria-label="Semester filter"
                className={selectClass}
                value={semesterFilter}
                onChange={(event) => setSemesterFilter(event.target.value)}
              >
                <option value="all">All semesters</option>
                {[...new Set(students.map((s) => String(s.semester)))]
                  .sort((a, b) => Number(a) - Number(b))
                  .map((semester) => (
                    <option key={semester} value={semester}>
                      Semester {semester}
                    </option>
                  ))}
              </select>

              <select
                aria-label="Section filter"
                className={selectClass}
                value={sectionFilter}
                onChange={(event) => setSectionFilter(event.target.value)}
              >
                <option value="all">All sections</option>
                {["A", "B", "C", "D"].map((section) => (
                  <option key={section} value={section}>
                    Section {section}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

          {loading && !students.length ? (
            <TableSkeleton rows={5} cols={isAdmin ? 5 : 4} actions={isAdmin} />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Roll number</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Semester / Standing</TableHead>
                    <TableHead>Contact</TableHead>
                    {isAdmin && <TableHead>Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <StudentLink id={item.id} name={item.name} rollNumber={item.roll_number} avatarUrl={item.avatar_url} />
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{item.roll_number}</Badge>
                      </TableCell>
                      <TableCell>{item.dept_name || "—"}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1">
                          <span>{item.semester} · {item.section || "A"}</span>
                          <Badge variant={item.academic_status === "Dropped" ? "destructive" : item.academic_status === "Repeat Semester" ? "secondary" : "outline"}>
                            {item.academic_status || "Promoted"}
                          </Badge>
                          <Badge variant="outline">CGPA {Number(item.cgpa || 0).toFixed(2)}</Badge>
                        </div>
                      </TableCell>
                      <TableCell>{item.phone || "—"}</TableCell>
                      {isAdmin && (
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <EditRecordDialog
                              title="Student"
                              initialValues={{ ...item, date_of_birth: item.date_of_birth ? String(item.date_of_birth).slice(0, 10) : "", avatar: null }}
                              fields={recordFields}
                              onSave={(values) => saveStudent(item.id, values)}
                            />
                            <DeleteConfirmPopover label="student" onConfirm={() => removeStudent(item.id)} />
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                  {!loading && !filtered.length && (
                    <TableRow>
                      <TableCell colSpan={isAdmin ? 6 : 5} className="h-24 text-center text-[var(--color-text-muted)]">
                        No students found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}