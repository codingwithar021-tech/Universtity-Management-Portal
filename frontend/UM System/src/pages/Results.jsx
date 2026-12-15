import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useAuth } from "../context/AuthContext";
import {
  Award,
  CheckCircle2,
  Clock,
  Loader2,
  Save,
  Send,
  TrendingUp,
  AlertCircle,
} from "lucide-react";
import api from "../api/axiosInstance";
import { fetchDashboardData } from "../store/universitySlice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import EditRecordDialog from "@/components/ui/EditRecordDialog";

const selectClass =
  "h-9 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 text-sm text-[var(--color-text-main)]";

const gradePoints = {
  "A+": 4.0,
  A: 4.0,
  "A-": 3.7,
  "B+": 3.3,
  B: 3.0,
  "B-": 2.7,
  "C+": 2.3,
  C: 2.0,
  "C-": 1.7,
  D: 1.0,
  F: 0.0,
};

function autoGrade(total) {
  const s = Number(total || 0);
  if (s >= 90) return "A+";
  if (s >= 85) return "A";
  if (s >= 80) return "A-";
  if (s >= 75) return "B+";
  if (s >= 70) return "B";
  if (s >= 65) return "B-";
  if (s >= 60) return "C+";
  if (s >= 55) return "C";
  if (s >= 50) return "D";
  return "F";
}

export default function Results() {
  const { user } = useAuth();
  const role = user?.role;
  const isAdmin = role === "Admin";
  const isFaculty = role === "Faculty";
  const isStudent = role === "Student";

  const dispatch = useDispatch();
  const { students, departments, courses } = useSelector((state) => state.university);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  // ==================== FACULTY STATE ====================
  const [facultyCourses, setFacultyCourses] = useState([]);
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [courseRoster, setCourseRoster] = useState([]);
  const [facultyTab, setFacultyTab] = useState("pending");
  const [draftMarks, setDraftMarks] = useState({});
  const [savingEnrollmentId, setSavingEnrollmentId] = useState(null);

  // ==================== ADMIN STATE ====================
  const [adminDept, setAdminDept] = useState("all");
  const [adminSem, setAdminSem] = useState("all");
  const [adminCourse, setAdminCourse] = useState("all");
  const [adminStatus, setAdminStatus] = useState("Pending");
  const [adminResults, setAdminResults] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [publishing, setPublishing] = useState(false);

  // Semester Evaluation Modal (Admin)
  const [evaluationOpen, setEvaluationOpen] = useState(false);
  const [evaluationBusy, setEvaluationBusy] = useState(false);
  const [evaluationError, setEvaluationError] = useState("");
  const [evaluationPreview, setEvaluationPreview] = useState(null);
  const [evaluationForm, setEvaluationForm] = useState({
    department_id: "all",
    semester: "1",
    semester_label: "Fall-2026",
    repeat_fee_per_course: "5000",
  });

  // ==================== STUDENT STATE ====================
  const [studentResults, setStudentResults] = useState([]);

  useEffect(() => {
    dispatch(fetchDashboardData());
  }, [dispatch]);

  // 1. Load Faculty Assigned Courses
  useEffect(() => {
    if (!isFaculty) return;
    setLoading(true);
    api
      .get("/academics/results/faculty/courses")
      .then(({ data }) => setFacultyCourses(Array.isArray(data) ? data : []))
      .catch((err) =>
        setError(err.response?.data?.message || "Could not load your assigned courses."),
      )
      .finally(() => setLoading(false));
  }, [isFaculty]);

  // 2. Load Selected Course Student Roster (Faculty)
  async function loadCourseRoster(courseId) {
    if (!courseId) {
      setCourseRoster([]);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get(`/academics/results/course/${courseId}`);
      const list = Array.isArray(data) ? data : [];
      setCourseRoster(list);
      const initial = {};
      list.forEach((row) => {
        if (!row.result_id) {
          initial[row.enrollment_id] = {
            midterm_marks: "",
            sessional_marks: "",
            final_marks: "",
          };
        }
      });
      setDraftMarks(initial);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load enrolled students.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (isFaculty) {
      loadCourseRoster(selectedCourseId);
    }
  }, [isFaculty, selectedCourseId]);

  const pendingRoster = useMemo(
    () => courseRoster.filter((r) => !r.result_id),
    [courseRoster],
  );
  const savedRoster = useMemo(
    () => courseRoster.filter((r) => Boolean(r.result_id)),
    [courseRoster],
  );

  async function handleSaveStudentResult(row) {
    const entry = draftMarks[row.enrollment_id] || {};
    if (
      entry.midterm_marks === "" ||
      entry.sessional_marks === "" ||
      entry.final_marks === ""
    ) {
      setError(`Please enter Midterm, Sessional, and Final marks for ${row.student_name}.`);
      return;
    }
    const total =
      Number(entry.midterm_marks) +
      Number(entry.sessional_marks) +
      Number(entry.final_marks);

    setSavingEnrollmentId(row.enrollment_id);
    setError("");
    setSuccess("");
    try {
      await api.post("/academics/results", {
        enrollment_id: row.enrollment_id,
        midterm_marks: Number(entry.midterm_marks),
        sessional_marks: Number(entry.sessional_marks),
        final_marks: Number(entry.final_marks),
        grade: autoGrade(total),
      });
      setSuccess(`Saved result for ${row.roll_number} — ${row.student_name}.`);
      await loadCourseRoster(selectedCourseId);
    } catch (err) {
      setError(err.response?.data?.message || "Could not save result.");
    } finally {
      setSavingEnrollmentId(null);
    }
  }

  // 3. Load Admin Results List
  async function loadAdminResults() {
    if (!isAdmin) return;
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/academics/results/admin/list", {
        params: {
          department_id: adminDept,
          semester: adminSem,
          course_id: adminCourse,
          status: adminStatus,
        },
      });
      const rows = Array.isArray(data) ? data : [];
      setAdminResults(rows);
      setSelectedIds([]);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load results.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (isAdmin) {
      loadAdminResults();
    }
  }, [isAdmin, adminDept, adminSem, adminCourse, adminStatus]);

  const adminFilteredCourses = useMemo(() => {
    return courses.filter((c) => {
      if (adminDept !== "all" && String(c.department_id) !== String(adminDept)) return false;
      if (adminSem !== "all" && String(c.semester) !== String(adminSem)) return false;
      return true;
    });
  }, [courses, adminDept, adminSem]);

  const pendingAdminRows = useMemo(
    () => adminResults.filter((r) => r.status === "Pending"),
    [adminResults],
  );

  function toggleSelectAll() {
    if (selectedIds.length === pendingAdminRows.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(pendingAdminRows.map((r) => r.id));
    }
  }

  function toggleRowSelection(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleBulkPublish() {
    if (!selectedIds.length) return;
    setPublishing(true);
    setError("");
    setSuccess("");
    try {
      const { data } = await api.post("/academics/results/publish", {
        result_ids: selectedIds,
      });
      setSuccess(data.message || "Selected results approved and published!");
      await loadAdminResults();
      dispatch(fetchDashboardData());
    } catch (err) {
      setError(err.response?.data?.message || "Could not publish results.");
    } finally {
      setPublishing(false);
    }
  }

  async function handleUpdateResult(id, values, reloadFn) {
    const mid = Number(values.midterm_marks || 0);
    const ses = Number(values.sessional_marks || 0);
    const fin = Number(values.final_marks || 0);
    await api.put(`/academics/results/${id}`, {
      midterm_marks: mid,
      sessional_marks: ses,
      final_marks: fin,
      grade: values.grade?.trim() || autoGrade(mid + ses + fin),
    });
    setSuccess("Marks updated successfully.");
    await reloadFn();
  }

  async function runEvaluation(dryRun) {
    setEvaluationBusy(true);
    setEvaluationError("");
    try {
      const { data } = await api.post("/academics/evaluate-semester", {
        ...evaluationForm,
        semester: Number(evaluationForm.semester),
        repeat_fee_per_course: Number(evaluationForm.repeat_fee_per_course),
        dry_run: dryRun,
      });
      setEvaluationPreview(data);
      if (!dryRun) {
        dispatch(fetchDashboardData());
        setSuccess("Semester standings applied successfully.");
      }
    } catch (err) {
      setEvaluationError(err.response?.data?.message || "Could not evaluate semester.");
    } finally {
      setEvaluationBusy(false);
    }
  }

  // 4. Student Results & CGPA Summary
  const studentProfile = useMemo(
    () =>
      students.find(
        (s) => s.email === user?.email || String(s.user_id) === String(user?.id),
      ),
    [students, user],
  );

  useEffect(() => {
    if (!isStudent || !studentProfile?.id) return;
    setLoading(true);
    api
      .get(`/academics/results/${studentProfile.id}`)
      .then(({ data }) => setStudentResults(Array.isArray(data) ? data : []))
      .catch((err) =>
        setError(err.response?.data?.message || "Could not load your results."),
      )
      .finally(() => setLoading(false));
  }, [isStudent, studentProfile?.id]);

  const studentSummary = useMemo(() => {
    const totalCredits = studentResults.reduce(
      (sum, r) => sum + Number(r.credit_hours || 3),
      0,
    );
    const qualityPoints = studentResults.reduce((sum, r) => {
      const total =
        Number(r.midterm_marks || 0) +
        Number(r.sessional_marks || 0) +
        Number(r.final_marks || 0);
      const gp = gradePoints[String(r.grade || "").toUpperCase()] ?? (total >= 50 ? 2 : 0);
      return sum + gp * Number(r.credit_hours || 3);
    }, 0);
    const computedCgpa = totalCredits ? (qualityPoints / totalCredits).toFixed(2) : "0.00";
    return {
      subjects: studentResults.length,
      credits: totalCredits,
      cgpa: Number(studentProfile?.cgpa || 0) > 0
        ? Number(studentProfile.cgpa).toFixed(2)
        : computedCgpa,
    };
  }, [studentResults, studentProfile]);

  const editFields = [
    { name: "midterm_marks", label: "Midterm Marks", type: "number", min: 0, step: "0.01" },
    { name: "sessional_marks", label: "Sessional Marks", type: "number", min: 0, step: "0.01" },
    { name: "final_marks", label: "Final Marks", type: "number", min: 0, step: "0.01" },
    { name: "grade", label: "Grade (Auto if blank)" },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-main)]">
            {isAdmin
              ? "Results Approval & Publishing"
              : isFaculty
                ? "Course Marks Entry"
                : "My Academic Results"}
          </h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            {isAdmin
              ? "Review faculty-submitted results, approve in bulk, and publish student CGPA."
              : isFaculty
                ? "Select your course to enter marks for pending students and track saved results."
                : "Your official published semester results and cumulative GPA."}
          </p>
        </div>

        {isAdmin && (
          <Dialog
            open={evaluationOpen}
            onOpenChange={(val) => {
              setEvaluationOpen(val);
              if (!val) setEvaluationPreview(null);
            }}
          >
            <DialogTrigger
              render={
                <Button variant="outline" className="w-full sm:w-auto">
                  <TrendingUp className="mr-2 h-4 w-4" />
                  Promote Semester
                </Button>
              }
            />
            <DialogContent className="w-[96vw] sm:max-w-4xl">
              <DialogHeader>
                <DialogTitle>Evaluate & Promote Semester</DialogTitle>
                <DialogDescription>
                  Preview HEC/SMIU academic standing based on published results before promoting.
                </DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Department</Label>
                  <select
                    className={selectClass}
                    value={evaluationForm.department_id}
                    onChange={(e) => {
                      setEvaluationForm({ ...evaluationForm, department_id: e.target.value });
                      setEvaluationPreview(null);
                    }}
                  >
                    <option value="all">All Departments</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} · {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Semester</Label>
                  <select
                    className={selectClass}
                    value={evaluationForm.semester}
                    onChange={(e) => {
                      setEvaluationForm({ ...evaluationForm, semester: e.target.value });
                      setEvaluationPreview(null);
                    }}
                  >
                    {Array.from({ length: 8 }, (_, i) => String(i + 1)).map((sem) => (
                      <option key={sem} value={sem}>
                        Semester {sem}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Semester Label</Label>
                  <Input
                    value={evaluationForm.semester_label}
                    onChange={(e) =>
                      setEvaluationForm({ ...evaluationForm, semester_label: e.target.value })
                    }
                  />
                </div>
              </div>

              {evaluationError && (
                <p role="alert" className="text-sm text-destructive">
                  {evaluationError}
                </p>
              )}

              {evaluationPreview && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2 text-sm">
                    <Badge>Promoted {evaluationPreview.promoted_count}</Badge>
                    <Badge variant="secondary">Probation {evaluationPreview.probation_count}</Badge>
                    <Badge variant="outline">
                      Repeat {evaluationPreview.repeat_semester_count}
                    </Badge>
                    <Badge variant="destructive">Dropped {evaluationPreview.dropped_count}</Badge>
                  </div>
                  <div className="max-h-[45vh] overflow-auto rounded-lg border border-[var(--color-border)]">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Student</TableHead>
                          <TableHead>GPA</TableHead>
                          <TableHead>CGPA</TableHead>
                          <TableHead>Failed Subjects</TableHead>
                          <TableHead>Next Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {evaluationPreview.preview.map((row) => (
                          <TableRow key={row.student_id}>
                            <TableCell>
                              {row.roll_number} · {row.student_name}
                            </TableCell>
                            <TableCell>{row.semester_gpa.toFixed(2)}</TableCell>
                            <TableCell>{row.cgpa.toFixed(2)}</TableCell>
                            <TableCell>
                              {row.failed_subjects.map((s) => s.course_code).join(", ") || "None"}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline">{row.next_status}</Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}

              <DialogFooter className="flex-col sm:flex-row">
                <Button
                  variant="outline"
                  onClick={() => runEvaluation(true)}
                  disabled={evaluationBusy}
                >
                  {evaluationBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Award className="mr-2 h-4 w-4" />
                  )}
                  Preview Standing
                </Button>
                {evaluationPreview?.dry_run && (
                  <Button onClick={() => runEvaluation(false)} disabled={evaluationBusy}>
                    <TrendingUp className="mr-2 h-4 w-4" />
                    Confirm & Apply Promotion
                  </Button>
                )}
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Banners */}
      {success && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {success}
          </span>
          <button
            type="button"
            onClick={() => setSuccess("")}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* ==================== 1. FACULTY PORTAL VIEW ==================== */}
      {isFaculty && (
        <div className="space-y-5">
          {/* Step 1: Select Assigned Course */}
          <Card className="border-[var(--color-border)] shadow-none">
            <CardContent className="p-4 sm:p-5">
              <div className="max-w-lg space-y-1.5">
                <Label htmlFor="faculty-course-select" className="text-sm font-semibold">
                  Select Your Assigned Course
                </Label>
                <select
                  id="faculty-course-select"
                  className={selectClass}
                  value={selectedCourseId}
                  onChange={(e) => {
                    setError("");
                    setSuccess("");
                    setSelectedCourseId(e.target.value);
                    setFacultyTab("pending");
                  }}
                >
                  <option value="">-- Choose a Course to Enter Marks --</option>
                  {facultyCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.course_code} — {c.title} ({c.department_code} · Sem {c.semester} · Sec{" "}
                      {c.section || "A"})
                    </option>
                  ))}
                </select>
              </div>
            </CardContent>
          </Card>

          {/* Step 2: Only show students once a course is selected */}
          {selectedCourseId && (
            <>
              {/* Split Tabs: Pending Marks vs Saved Results */}
              <div
                role="tablist"
                className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-1 sm:max-w-md"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={facultyTab === "pending"}
                  onClick={() => setFacultyTab("pending")}
                  className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                    facultyTab === "pending"
                      ? "bg-[var(--color-primary)] text-white"
                      : "text-[var(--color-text-muted)]"
                  }`}
                >
                  <Clock className="h-4 w-4" />
                  Pending Marks ({pendingRoster.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={facultyTab === "saved"}
                  onClick={() => setFacultyTab("saved")}
                  className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                    facultyTab === "saved"
                      ? "bg-[var(--color-primary)] text-white"
                      : "text-[var(--color-text-muted)]"
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Saved Results ({savedRoster.length})
                </button>
              </div>

              {facultyTab === "pending" ? (
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-3 sm:p-5">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Roll No</TableHead>
                          <TableHead>Student Name</TableHead>
                          <TableHead className="w-28">Midterm</TableHead>
                          <TableHead className="w-28">Sessional</TableHead>
                          <TableHead className="w-28">Final</TableHead>
                          <TableHead>Total / Grade</TableHead>
                          <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pendingRoster.map((row) => {
                          const entry = draftMarks[row.enrollment_id] || {
                            midterm_marks: "",
                            sessional_marks: "",
                            final_marks: "",
                          };
                          const hasAny =
                            entry.midterm_marks !== "" ||
                            entry.sessional_marks !== "" ||
                            entry.final_marks !== "";
                          const total =
                            Number(entry.midterm_marks || 0) +
                            Number(entry.sessional_marks || 0) +
                            Number(entry.final_marks || 0);
                          return (
                            <TableRow key={row.enrollment_id}>
                              <TableCell className="font-semibold">{row.roll_number}</TableCell>
                              <TableCell>{row.student_name}</TableCell>
                              <TableCell>
                                <Input
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="0.5"
                                  placeholder="0"
                                  value={entry.midterm_marks}
                                  onChange={(e) =>
                                    setDraftMarks((prev) => ({
                                      ...prev,
                                      [row.enrollment_id]: {
                                        ...entry,
                                        midterm_marks: e.target.value,
                                      },
                                    }))
                                  }
                                />
                              </TableCell>
                              <TableCell>
                                <Input
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="0.5"
                                  placeholder="0"
                                  value={entry.sessional_marks}
                                  onChange={(e) =>
                                    setDraftMarks((prev) => ({
                                      ...prev,
                                      [row.enrollment_id]: {
                                        ...entry,
                                        sessional_marks: e.target.value,
                                      },
                                    }))
                                  }
                                />
                              </TableCell>
                              <TableCell>
                                <Input
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="0.5"
                                  placeholder="0"
                                  value={entry.final_marks}
                                  onChange={(e) =>
                                    setDraftMarks((prev) => ({
                                      ...prev,
                                      [row.enrollment_id]: {
                                        ...entry,
                                        final_marks: e.target.value,
                                      },
                                    }))
                                  }
                                />
                              </TableCell>
                              <TableCell>
                                {hasAny ? (
                                  <span className="text-sm font-bold">
                                    {total} ·{" "}
                                    <Badge variant="secondary">{autoGrade(total)}</Badge>
                                  </span>
                                ) : (
                                  <span className="text-xs text-[var(--color-text-muted)]">
                                    —
                                  </span>
                                )}
                              </TableCell>
                              <TableCell className="text-right">
                                <Button
                                  size="sm"
                                  disabled={savingEnrollmentId === row.enrollment_id}
                                  onClick={() => handleSaveStudentResult(row)}
                                >
                                  {savingEnrollmentId === row.enrollment_id ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <>
                                      <Save className="mr-1.5 h-3.5 w-3.5" />
                                      Save
                                    </>
                                  )}
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                        {!loading && !pendingRoster.length && (
                          <TableRow>
                            <TableCell
                              colSpan={7}
                              className="h-24 text-center text-[var(--color-text-muted)]"
                            >
                              All enrolled students in this course have been graded! Check the
                              "Saved Results" tab.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              ) : (
                /* Saved Results Section */
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-3 sm:p-5">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Roll No</TableHead>
                          <TableHead>Student Name</TableHead>
                          <TableHead>Midterm</TableHead>
                          <TableHead>Sessional</TableHead>
                          <TableHead>Final</TableHead>
                          <TableHead>Total / Grade</TableHead>
                          <TableHead>Approval Status</TableHead>
                          <TableHead className="text-right">Edit</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {savedRoster.map((row) => {
                          const total =
                            Number(row.midterm_marks || 0) +
                            Number(row.sessional_marks || 0) +
                            Number(row.final_marks || 0);
                          return (
                            <TableRow key={row.result_id}>
                              <TableCell className="font-semibold">{row.roll_number}</TableCell>
                              <TableCell>{row.student_name}</TableCell>
                              <TableCell>{row.midterm_marks}</TableCell>
                              <TableCell>{row.sessional_marks}</TableCell>
                              <TableCell>{row.final_marks}</TableCell>
                              <TableCell className="font-bold">
                                {total} · <Badge variant="secondary">{row.grade}</Badge>
                              </TableCell>
                              <TableCell>
                                <Badge
                                  variant={
                                    row.result_status === "Published" ? "default" : "outline"
                                  }
                                >
                                  {row.result_status === "Published"
                                    ? "Published"
                                    : "Sent to Admin"}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right">
                                {row.result_status !== "Published" ? (
                                  <EditRecordDialog
                                    title={`Edit Marks — ${row.roll_number}`}
                                    initialValues={{
                                      midterm_marks: String(row.midterm_marks ?? ""),
                                      sessional_marks: String(row.sessional_marks ?? ""),
                                      final_marks: String(row.final_marks ?? ""),
                                      grade: row.grade || "",
                                    }}
                                    fields={editFields}
                                    onSave={(vals) =>
                                      handleUpdateResult(row.result_id, vals, () =>
                                        loadCourseRoster(selectedCourseId),
                                      )
                                    }
                                  />
                                ) : (
                                  <span className="text-xs text-[var(--color-text-muted)]">
                                    Locked
                                  </span>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                        {!loading && !savedRoster.length && (
                          <TableRow>
                            <TableCell
                              colSpan={8}
                              className="h-24 text-center text-[var(--color-text-muted)]"
                            >
                              No results saved yet for this course.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ==================== 2. ADMIN PORTAL VIEW ==================== */}
      {isAdmin && (
        <div className="space-y-5">
          {/* Smooth Cascading Filters */}
          <Card className="border-[var(--color-border)] shadow-none">
            <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label className="text-xs text-[var(--color-text-muted)]">Department</Label>
                <select
                  aria-label="Department filter"
                  className={selectClass}
                  value={adminDept}
                  onChange={(e) => {
                    setAdminDept(e.target.value);
                    setAdminCourse("all");
                  }}
                >
                  <option value="all">All Departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs text-[var(--color-text-muted)]">Semester</Label>
                <select
                  aria-label="Semester filter"
                  className={selectClass}
                  value={adminSem}
                  onChange={(e) => {
                    setAdminSem(e.target.value);
                    setAdminCourse("all");
                  }}
                >
                  <option value="all">All Semesters</option>
                  {Array.from({ length: 8 }, (_, i) => String(i + 1)).map((sem) => (
                    <option key={sem} value={sem}>
                      Semester {sem}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs text-[var(--color-text-muted)]">Course</Label>
                <select
                  aria-label="Course filter"
                  className={selectClass}
                  value={adminCourse}
                  onChange={(e) => setAdminCourse(e.target.value)}
                >
                  <option value="all">All Courses</option>
                  {adminFilteredCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.course_code} · {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs text-[var(--color-text-muted)]">Approval Status</Label>
                <select
                  aria-label="Status filter"
                  className={selectClass}
                  value={adminStatus}
                  onChange={(e) => setAdminStatus(e.target.value)}
                >
                  <option value="Pending">Pending Approval</option>
                  <option value="Published">Published</option>
                  <option value="all">All Results</option>
                </select>
              </div>
            </CardContent>
          </Card>

          {/* Bulk Approve & Publish Action Bar */}
          {pendingAdminRows.length > 0 && (
            <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm text-emerald-950">
                <b>{selectedIds.length}</b> of <b>{pendingAdminRows.length}</b> pending result(s)
                selected for approval.
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={toggleSelectAll}>
                  {selectedIds.length === pendingAdminRows.length
                    ? "Unselect All"
                    : "Select All Pending"}
                </Button>
                <Button
                  size="sm"
                  disabled={!selectedIds.length || publishing}
                  onClick={handleBulkPublish}
                >
                  {publishing ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="mr-2 h-4 w-4" />
                  )}
                  Approve & Publish Selected
                </Button>
              </div>
            </div>
          )}

          {/* Admin Results Table */}
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-3 sm:p-5">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <input
                        type="checkbox"
                        aria-label="Select all pending results"
                        disabled={!pendingAdminRows.length}
                        checked={
                          pendingAdminRows.length > 0 &&
                          selectedIds.length === pendingAdminRows.length
                        }
                        onChange={toggleSelectAll}
                        className="h-4 w-4 rounded border-slate-300"
                      />
                    </TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>Course</TableHead>
                    <TableHead>Marks (M / S / F)</TableHead>
                    <TableHead>Total & Grade</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Edit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {adminResults.map((row) => {
                    const total =
                      Number(row.midterm_marks || 0) +
                      Number(row.sessional_marks || 0) +
                      Number(row.final_marks || 0);
                    const isPending = row.status === "Pending";
                    return (
                      <TableRow key={row.id}>
                        <TableCell>
                          {isPending ? (
                            <input
                              type="checkbox"
                              aria-label={`Select ${row.roll_number}`}
                              checked={selectedIds.includes(row.id)}
                              onChange={() => toggleRowSelection(row.id)}
                              className="h-4 w-4 rounded border-slate-300"
                            />
                          ) : (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="font-semibold">{row.student_name}</div>
                          <div className="text-xs text-[var(--color-text-muted)]">
                            {row.roll_number} · {row.department_code} Sem {row.semester} (Sec{" "}
                            {row.section})
                          </div>
                        </TableCell>
                        <TableCell>
                          <b>{row.course_code}</b> · {row.course_title}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs">
                          {row.midterm_marks} / {row.sessional_marks} / {row.final_marks}
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-bold">
                          {total} · <Badge variant="secondary">{row.grade}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={isPending ? "outline" : "default"}>
                            {isPending ? "Pending Approval" : "Published"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <EditRecordDialog
                            title={`Edit Result — ${row.roll_number}`}
                            initialValues={{
                              midterm_marks: String(row.midterm_marks ?? ""),
                              sessional_marks: String(row.sessional_marks ?? ""),
                              final_marks: String(row.final_marks ?? ""),
                              grade: row.grade || "",
                            }}
                            fields={editFields}
                            onSave={(vals) =>
                              handleUpdateResult(row.id, vals, loadAdminResults)
                            }
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {!loading && !adminResults.length && (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="h-24 text-center text-[var(--color-text-muted)]"
                      >
                        No results found for the selected filters.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 3. STUDENT PORTAL VIEW ==================== */}
      {isStudent && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card className="border-[var(--color-border)] shadow-none">
              <CardContent className="p-4">
                <p className="text-xs text-[var(--color-text-muted)]">Cumulative GPA (CGPA)</p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">{studentSummary.cgpa}</p>
              </CardContent>
            </Card>
            <Card className="border-[var(--color-border)] shadow-none">
              <CardContent className="p-4">
                <p className="text-xs text-[var(--color-text-muted)]">Published Courses</p>
                <p className="mt-1 text-2xl font-bold text-[var(--color-text-main)]">
                  {studentSummary.subjects}
                </p>
              </CardContent>
            </Card>
            <Card className="border-[var(--color-border)] shadow-none">
              <CardContent className="p-4">
                <p className="text-xs text-[var(--color-text-muted)]">Academic Standing</p>
                <p className="mt-1 text-xl font-bold text-[var(--color-text-main)]">
                  {studentProfile?.academic_status || "Promoted"}
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-3 sm:p-5">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Semester</TableHead>
                    <TableHead>Course</TableHead>
                    <TableHead>Midterm</TableHead>
                    <TableHead>Sessional</TableHead>
                    <TableHead>Final</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Grade</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {studentResults.map((r) => {
                    const total =
                      Number(r.midterm_marks || 0) +
                      Number(r.sessional_marks || 0) +
                      Number(r.final_marks || 0);
                    return (
                      <TableRow key={r.id}>
                        <TableCell>Sem {r.semester}</TableCell>
                        <TableCell className="font-medium">
                          <b>{r.course_code}</b> · {r.title}
                        </TableCell>
                        <TableCell>{r.midterm_marks}</TableCell>
                        <TableCell>{r.sessional_marks}</TableCell>
                        <TableCell>{r.final_marks}</TableCell>
                        <TableCell className="font-bold">{total}</TableCell>
                        <TableCell>
                          <Badge variant="secondary">{r.grade}</Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {!loading && !studentResults.length && (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="h-24 text-center text-[var(--color-text-muted)]"
                      >
                        No published results available yet.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}