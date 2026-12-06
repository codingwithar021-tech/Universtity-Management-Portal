import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useAuth } from "../context/AuthContext";
import { Award, Save, Loader2, TrendingUp } from "lucide-react";
import api from "../api/axiosInstance";
import { fetchDashboardData } from "../store/universitySlice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import EditRecordDialog from "@/components/ui/EditRecordDialog";
import { StatCardSkeleton, TableSkeleton } from "@/components/ui/SkeletonLoaders";
import StudentLink from "../components/links/StudentLink";

const selectClass = "h-9 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 text-sm";
export default function Results() {
  const { user } = useAuth(); const isStudent = user?.role === "Student"; const dispatch = useDispatch();
  const { students, departments, loading } = useSelector((state) => state.university);
  const [enrollments, setEnrollments] = useState([]); const [enrollmentsLoading, setEnrollmentsLoading] = useState(false); const [enrollmentError, setEnrollmentError] = useState("");
  const [studentId, setStudentId] = useState(""); const [results, setResults] = useState([]); const [requesting, setRequesting] = useState(false); const [error, setError] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("all"); const [semesterFilter, setSemesterFilter] = useState("all"); const [sectionFilter, setSectionFilter] = useState("all");
  const [open, setOpen] = useState(false); const [saving, setSaving] = useState(false); const [message, setMessage] = useState("");
  const [form, setForm] = useState({ enrollment_id: "", midterm_marks: "", final_marks: "", sessional_marks: "", grade: "" });
  const [evaluationOpen, setEvaluationOpen] = useState(false); const [evaluationBusy, setEvaluationBusy] = useState(false); const [evaluationError, setEvaluationError] = useState(""); const [evaluationPreview, setEvaluationPreview] = useState(null);
  const [evaluationForm, setEvaluationForm] = useState({ department_id: "all", semester: "1", semester_label: "Fall-2026", repeat_fee_per_course: "5000" });
  const editFields = [
    { name: "midterm_marks", label: "Midterm marks", type: "number", min: 0, step: "0.01" },
    { name: "final_marks", label: "Final marks", type: "number", min: 0, step: "0.01" },
    { name: "sessional_marks", label: "Sessional marks", type: "number", min: 0, step: "0.01" },
    { name: "grade", label: "Grade" },
  ];
  useEffect(() => { dispatch(fetchDashboardData()); }, [dispatch]);
  useEffect(() => {
    if (isStudent) return undefined;
    let active = true; setEnrollmentsLoading(true); setEnrollmentError("");
    api.get("/courses/enrollments").then(({ data }) => { if (active) setEnrollments(Array.isArray(data) ? data : []); })
      .catch((err) => { if (active) setEnrollmentError(err.response?.data?.message || err.response?.data?.error || "Could not load course enrollments."); })
      .finally(() => { if (active) setEnrollmentsLoading(false); });
    return () => { active = false; };
  }, [isStudent]);
  const profile = students.find((s) => s.email === user?.email || String(s.user_id) === String(user?.id)); const selectedStudent = isStudent ? profile?.id : studentId;
  const selectedProfile = students.find((student) => String(student.id) === String(selectedStudent));
  useEffect(() => {
    if (!selectedStudent) { setResults([]); return; }
    let active = true; setRequesting(true); setError("");
    api.get(`/academics/results/${selectedStudent}`).then(({ data }) => { if (active) setResults(Array.isArray(data) ? data : []); })
      .catch((err) => { if (active) setError(err.response?.data?.message || err.response?.data?.error || "Could not load results."); })
      .finally(() => { if (active) setRequesting(false); });
    return () => { active = false; };
  }, [selectedStudent]);
  const summary = useMemo(() => {
    const totals = results.map((result) => Number(result.midterm_marks || 0) + Number(result.final_marks || 0) + Number(result.sessional_marks || 0));
    return { count: results.length, average: totals.length ? (totals.reduce((sum, value) => sum + value, 0) / totals.length).toFixed(1) : "0.0", highest: totals.length ? Math.max(...totals).toFixed(1) : "0.0" };
  }, [results]);
  async function submit(event) {
    event.preventDefault(); setSaving(true); setMessage("");
    try { await api.post("/academics/results", { enrollment_id: Number(form.enrollment_id), midterm_marks: Number(form.midterm_marks), final_marks: Number(form.final_marks), sessional_marks: Number(form.sessional_marks), grade: form.grade }); setOpen(false); setForm({ enrollment_id: "", midterm_marks: "", final_marks: "", sessional_marks: "", grade: "" }); if (studentId) { const { data } = await api.get(`/academics/results/${studentId}`); setResults(data); } }
    catch (err) { setMessage(err.response?.data?.message || err.response?.data?.error || "Could not save result."); }
    finally { setSaving(false); }
  }
  async function updateResult(id, values) {
    try {
      await api.put(`/academics/results/${id}`, { ...values, midterm_marks: Number(values.midterm_marks), final_marks: Number(values.final_marks), sessional_marks: Number(values.sessional_marks) });
      if (selectedStudent) { const { data } = await api.get(`/academics/results/${selectedStudent}`); setResults(Array.isArray(data) ? data : []); }
    } catch (err) { throw new Error(err.response?.data?.message || err.response?.data?.error || "Could not update result."); }
  }
  async function runEvaluation(dryRun) {
    setEvaluationBusy(true); setEvaluationError("");
    try { const { data } = await api.post("/academics/evaluate-semester", { ...evaluationForm, semester: Number(evaluationForm.semester), repeat_fee_per_course: Number(evaluationForm.repeat_fee_per_course), dry_run: dryRun }); setEvaluationPreview(data); if (!dryRun) { dispatch(fetchDashboardData()); setMessage("Semester standings applied successfully."); } }
    catch (err) { setEvaluationError(err.response?.data?.message || "Could not evaluate semester."); }
    finally { setEvaluationBusy(false); }
  }
  return <div className="space-y-6">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-main)]">Results</h1><p className="text-sm text-[var(--color-text-muted)]">{isStudent ? "Your course results and transcript." : "Review results or save marks for a course enrollment."}</p></div>
      {!isStudent && <Dialog open={open} onOpenChange={(v) => { setOpen(v); setMessage(""); }}><DialogTrigger render={<Button className="w-full bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] sm:w-auto"><Save /> Save / Update Result</Button>} /><DialogContent className="w-[95vw] sm:max-w-lg"><DialogHeader><DialogTitle>Save or update result</DialogTitle><DialogDescription>Results are attached to a course enrollment.</DialogDescription></DialogHeader><form id="results-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2"><Label htmlFor="result-enrollment">Student enrollment</Label><select id="result-enrollment" required className={selectClass} value={form.enrollment_id} onChange={(e) => setForm({ ...form, enrollment_id: e.target.value })} disabled={enrollmentsLoading || enrollments.length === 0}><option value="">{enrollmentsLoading ? "Loading enrollments..." : "Select student and course"}</option>{enrollments.map((enrollment) => <option key={enrollment.id} value={enrollment.id}>{enrollment.roll_number} — {enrollment.student_name} ({enrollment.course_code} - {enrollment.course_title})</option>)}</select>{enrollmentError && <p role="alert" className="text-sm text-destructive">{enrollmentError}</p>}{!enrollmentsLoading && !enrollmentError && enrollments.length === 0 && <p className="text-sm text-[var(--color-text-muted)]">No enrollments exist yet. Enroll a student from the Courses page first.</p>}</div>
        {[['midterm_marks','Midterm marks'],['final_marks','Final marks'],['sessional_marks','Sessional marks']].map(([key,label]) => <div key={key} className="space-y-2"><Label htmlFor={`result-${key}`}>{label}</Label><Input id={`result-${key}`} type="number" min="0" step="0.01" required value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></div>)}
        <div className="space-y-2"><Label htmlFor="result-grade">Grade</Label><Input id="result-grade" required value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })} /></div>{message && <p role="alert" className="text-sm text-destructive sm:col-span-2">{message}</p>}
      </form><DialogFooter><DialogClose render={<Button type="button" variant="outline" className="w-full sm:w-auto">Cancel</Button>} /><Button form="results-form" type="submit" disabled={saving || enrollments.length === 0} className="w-full sm:w-auto">{saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Saving...</> : "Save result"}</Button></DialogFooter></DialogContent></Dialog>}
      {user?.role === "Admin" && <Dialog open={evaluationOpen} onOpenChange={(value) => { setEvaluationOpen(value); if (!value) setEvaluationPreview(null); }}><DialogTrigger render={<Button variant="outline" className="w-full sm:w-auto"><TrendingUp className="mr-2 h-4 w-4" />Evaluate & Promote Semester</Button>} /><DialogContent className="w-[96vw] sm:max-w-4xl"><DialogHeader><DialogTitle>Evaluate & Promote Semester</DialogTitle><DialogDescription>Preview HEC/SMIU standing before applying student updates.</DialogDescription></DialogHeader><div className="grid grid-cols-1 gap-3 sm:grid-cols-3"><div className="space-y-1"><Label>Department</Label><select className={selectClass} value={evaluationForm.department_id} onChange={(e) => { setEvaluationForm({ ...evaluationForm, department_id: e.target.value }); setEvaluationPreview(null); }}><option value="all">All departments</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.code} · {department.name}</option>)}</select></div><div className="space-y-1"><Label>Semester</Label><select className={selectClass} value={evaluationForm.semester} onChange={(e) => { setEvaluationForm({ ...evaluationForm, semester: e.target.value }); setEvaluationPreview(null); }}>{Array.from({ length: 8 }, (_, i) => String(i + 1)).map((semester) => <option key={semester}>{semester}</option>)}</select></div><div className="space-y-1"><Label>Semester Label</Label><Input value={evaluationForm.semester_label} onChange={(e) => setEvaluationForm({ ...evaluationForm, semester_label: e.target.value })} /></div></div>{evaluationError && <p role="alert" className="text-sm text-destructive">{evaluationError}</p>}{evaluationPreview && <div className="space-y-3"><div className="flex flex-wrap gap-2 text-sm"><Badge>Promoted {evaluationPreview.promoted_count}</Badge><Badge variant="secondary">Probation {evaluationPreview.probation_count}</Badge><Badge variant="outline">Repeat {evaluationPreview.repeat_semester_count}</Badge><Badge variant="destructive">Dropped {evaluationPreview.dropped_count}</Badge></div><div className="max-h-[45vh] overflow-auto rounded-lg border border-[var(--color-border)]"><Table><TableHeader><TableRow><TableHead>Student</TableHead><TableHead>GPA</TableHead><TableHead>CGPA</TableHead><TableHead>Failed subjects</TableHead><TableHead>Next status</TableHead></TableRow></TableHeader><TableBody>{evaluationPreview.preview.map((row) => <TableRow key={row.student_id}><TableCell>{row.roll_number} · {row.student_name}</TableCell><TableCell>{row.semester_gpa.toFixed(2)}</TableCell><TableCell>{row.cgpa.toFixed(2)}</TableCell><TableCell>{row.failed_subjects.map((subject) => subject.course_code).join(", ") || "None"}</TableCell><TableCell><Badge variant={row.next_status === "Dropped" ? "destructive" : row.next_status === "Repeat Semester" ? "secondary" : "outline"}>{row.next_status}</Badge></TableCell></TableRow>)}</TableBody></Table></div></div>}<DialogFooter className="flex-col sm:flex-row"><Button variant="outline" onClick={() => runEvaluation(true)} disabled={evaluationBusy}>{evaluationBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Award className="mr-2 h-4 w-4" />}Preview Standing (Dry Run)</Button>{evaluationPreview?.dry_run && <Button onClick={() => runEvaluation(false)} disabled={evaluationBusy}><TrendingUp className="mr-2 h-4 w-4" />Confirm & Apply Promotion</Button>}</DialogFooter></DialogContent></Dialog>}
    </div>
    {selectedStudent && <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{requesting ? Array.from({ length: 3 }, (_, index) => <StatCardSkeleton key={index} />) : <><Card className="border-[var(--color-border)] shadow-none"><CardContent className="p-4"><p className="text-sm text-[var(--color-text-muted)]">Courses graded</p><p className="mt-1 text-2xl font-bold text-[var(--color-text-main)]">{summary.count}</p></CardContent></Card><Card className="border-[var(--color-border)] shadow-none"><CardContent className="p-4"><p className="text-sm text-[var(--color-text-muted)]">Average total</p><p className="mt-1 text-2xl font-bold text-[var(--color-text-main)]">{summary.average}</p></CardContent></Card><Card className="border-[var(--color-border)] shadow-none"><CardContent className="p-4"><p className="text-sm text-[var(--color-text-muted)]">Highest total</p><p className="mt-1 text-2xl font-bold text-[var(--color-text-main)]">{summary.highest}</p></CardContent></Card></>}</div>}
    {selectedProfile && <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] p-3"><StudentLink id={selectedProfile.id} name={selectedProfile.name} rollNumber={selectedProfile.roll_number} avatarUrl={selectedProfile.avatar_url} /></div>}
    <Card className="border-[var(--color-border)] shadow-none"><CardContent className="space-y-4 p-4 sm:p-5">
      {!isStudent && <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4"><select aria-label="Department filter" className={selectClass} value={departmentFilter} onChange={(e) => setDepartmentFilter(e.target.value)}><option value="all">All departments</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}</select><select aria-label="Semester filter" className={selectClass} value={semesterFilter} onChange={(e) => setSemesterFilter(e.target.value)}><option value="all">All semesters</option>{[...new Set(students.map((s) => String(s.semester)))].sort((a,b) => Number(a)-Number(b)).map((v) => <option key={v}>{v}</option>)}</select><select aria-label="Section filter" className={selectClass} value={sectionFilter} onChange={(e) => setSectionFilter(e.target.value)}><option value="all">All sections</option>{["A","B","C","D"].map((v) => <option key={v}>{v}</option>)}</select><div className="flex flex-col gap-1"><Label htmlFor="result-student">Student results</Label><select id="result-student" className={selectClass} value={studentId} onChange={(e) => setStudentId(e.target.value)}><option value="">Select a student</option>{students.filter((s) => (departmentFilter === "all" || String(s.department_id) === departmentFilter) && (semesterFilter === "all" || String(s.semester) === semesterFilter) && (sectionFilter === "all" || String(s.section || "A") === sectionFilter)).map((s) => <option key={s.id} value={s.id}>{s.roll_number} — {s.name}</option>)}</select></div></div>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}{isStudent && !profile && !loading && <p className="text-sm text-[var(--color-text-muted)]">Your student profile could not be found.</p>}
      {requesting ? <TableSkeleton rows={5} cols={isStudent ? 6 : 7} actions={!isStudent} /> : <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead className="whitespace-nowrap">Course</TableHead><TableHead className="whitespace-nowrap">Midterm</TableHead><TableHead className="whitespace-nowrap">Final</TableHead><TableHead className="whitespace-nowrap">Sessional</TableHead><TableHead className="whitespace-nowrap">Total</TableHead><TableHead className="whitespace-nowrap">Grade</TableHead>{!isStudent && <TableHead className="whitespace-nowrap">Actions</TableHead>}</TableRow></TableHeader><TableBody>
        {results.map((r) => { const total = Number(r.midterm_marks || 0) + Number(r.final_marks || 0) + Number(r.sessional_marks || 0); return <TableRow key={r.id}><TableCell className="whitespace-nowrap"><span className="inline-flex items-center gap-2 font-medium"><Award className="h-4 w-4 text-[var(--color-primary)]" />{r.course_code} · {r.title}</span></TableCell><TableCell className="whitespace-nowrap">{r.midterm_marks}</TableCell><TableCell className="whitespace-nowrap">{r.final_marks}</TableCell><TableCell className="whitespace-nowrap">{r.sessional_marks}</TableCell><TableCell className="whitespace-nowrap font-medium">{total}</TableCell><TableCell className="whitespace-nowrap"><Badge variant="secondary">{r.grade}</Badge></TableCell>{!isStudent && <TableCell className="whitespace-nowrap"><EditRecordDialog title="Result" initialValues={{ midterm_marks: String(r.midterm_marks ?? ""), final_marks: String(r.final_marks ?? ""), sessional_marks: String(r.sessional_marks ?? ""), grade: r.grade || "" }} fields={editFields} onSave={(values) => updateResult(r.id, values)} /></TableCell>}</TableRow>; })}
        {results.length === 0 && (isStudent || studentId) && <TableRow><TableCell colSpan={isStudent ? 6 : 7} className="h-24 text-center text-[var(--color-text-muted)]">No results found.</TableCell></TableRow>}{!isStudent && !studentId && <TableRow><TableCell colSpan={7} className="h-24 text-center text-[var(--color-text-muted)]">Select a student to view results.</TableCell></TableRow>}
      </TableBody></Table></div>}
    </CardContent></Card>
  </div>;
}

