import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useAuth } from "../context/AuthContext";
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pin,
  Plus,
  Search,
  Sparkles,
  UserCheck,
  X,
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
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import DeleteConfirmPopover from "@/components/ui/DeleteConfirmPopover";
import { CardGridSkeleton } from "@/components/ui/SkeletonLoaders";

const PAGE_SIZE = 10;

const selectClass =
  "h-9 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 text-sm text-[var(--color-text-main)]";

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "";

const initialForm = {
  title: "",
  description: "",
  audience_mode: "all", // all | students | faculty | department | dept_semester | single_student | single_faculty | course
  department_id: "",
  semester: "",
  course_id: "",
  target_student_id: "",
  target_faculty_id: "",
  is_urgent: false,
};

function getScopeLabel(notice) {
  if (notice.target_student_id) {
    return `Personal · ${notice.target_student_name || "Student"} (${notice.target_student_roll || ""})`;
  }
  if (notice.target_faculty_id) {
    return `Personal · ${notice.target_faculty_name || "Faculty"} (${notice.target_faculty_emp_id || ""})`;
  }
  if (notice.course_id) {
    return `Course · ${notice.course_code || "Course"}`;
  }
  if (notice.department_id && notice.semester) {
    return `${notice.department_code || "Dept"} · Semester ${notice.semester}`;
  }
  if (notice.department_id) {
    return `${notice.department_code || "Department"} (${notice.target_role === "All" ? "Students & Faculty" : notice.target_role})`;
  }
  if (notice.target_role === "Student") return "All Students";
  if (notice.target_role === "Faculty") return "All Faculty";
  return "Everyone (University-Wide)";
}

export default function Notices() {
  const { user } = useAuth();
  const role = user?.role;
  const isAdmin = role === "Admin";
  const isFaculty = role === "Faculty";
  const isStudent = role === "Student";
  const canPublish = isAdmin || isFaculty;

  const dispatch = useDispatch();
  const { departments, students, faculty } = useSelector(
    (state) => state.university,
  );

  const [notices, setNotices] = useState([]);
  const [facultyCourses, setFacultyCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Filters & Pagination
  const [scopeFilter, setScopeFilter] = useState("all");
  const [deptFilter, setDeptFilter] = useState("all");
  const [page, setPage] = useState(1);

  // Create Modal & Personal Recipient Search
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [recipientQuery, setRecipientQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState("");

  // Read-Only Detail Modal
  const [selectedNotice, setSelectedNotice] = useState(null);

  async function loadNotices() {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/ops/notices");
      setNotices(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.response?.data?.error ||
          "Could not load notices.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    dispatch(fetchDashboardData());
    loadNotices();
    if (isFaculty) {
      api
        .get("/ops/assignments/faculty/courses")
        .then(({ data }) => setFacultyCourses(Array.isArray(data) ? data : []))
        .catch(() => setFacultyCourses([]));
    }
  }, [dispatch, isFaculty]);

  useEffect(() => {
    setPage(1);
  }, [scopeFilter, deptFilter]);

  // Filtered matches for Personal Student Search (top 8 for instant performance even with 1000+ students)
  const matchingStudents = useMemo(() => {
    if (form.audience_mode !== "single_student") return [];
    const q = recipientQuery.trim().toLowerCase();
    const list = q
      ? students.filter((s) =>
          `${s.roll_number || ""} ${s.name || ""} ${s.dept_code || ""} sem ${s.semester || ""}`
            .toLowerCase()
            .includes(q),
        )
      : students;
    return list.slice(0, 8);
  }, [students, recipientQuery, form.audience_mode]);

  // Filtered matches for Personal Teacher Search
  const matchingFaculty = useMemo(() => {
    if (form.audience_mode !== "single_faculty") return [];
    const q = recipientQuery.trim().toLowerCase();
    const list = q
      ? faculty.filter((f) =>
          `${f.employee_id || ""} ${f.name || ""} ${f.dept_code || ""}`
            .toLowerCase()
            .includes(q),
        )
      : faculty;
    return list.slice(0, 8);
  }, [faculty, recipientQuery, form.audience_mode]);

  const selectedStudentObj = useMemo(
    () =>
      students.find((s) => String(s.id) === String(form.target_student_id)) ||
      null,
    [students, form.target_student_id],
  );

  const selectedFacultyObj = useMemo(
    () =>
      faculty.find((f) => String(f.id) === String(form.target_faculty_id)) ||
      null,
    [faculty, form.target_faculty_id],
  );

  const filteredNotices = useMemo(() => {
    return notices.filter((n) => {
      if (scopeFilter === "urgent" && Number(n.is_urgent) !== 1) return false;
      if (scopeFilter === "auto" && Number(n.is_auto) !== 1) return false;
      if (scopeFilter === "manual" && Number(n.is_auto) === 1) return false;
      if (
        isAdmin &&
        deptFilter !== "all" &&
        String(n.department_id || "") !== String(deptFilter)
      ) {
        return false;
      }
      return true;
    });
  }, [notices, scopeFilter, deptFilter, isAdmin]);

  const totalPages = Math.max(1, Math.ceil(filteredNotices.length / PAGE_SIZE));
  const paginatedNotices = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredNotices.slice(start, start + PAGE_SIZE);
  }, [filteredNotices, page]);

  async function handlePublishNotice(event) {
    event.preventDefault();
    setModalError("");

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      is_urgent: form.is_urgent ? 1 : 0,
      target_role: "All",
      department_id: null,
      semester: null,
      course_id: null,
      target_student_id: null,
      target_faculty_id: null,
    };

    if (isFaculty) {
      payload.target_role = "Student";
      if (form.course_id) {
        payload.course_id = Number(form.course_id);
      }
    } else if (isAdmin) {
      switch (form.audience_mode) {
        case "all":
          payload.target_role = "All";
          break;
        case "students":
          payload.target_role = "Student";
          break;
        case "faculty":
          payload.target_role = "Faculty";
          break;
        case "department":
          if (!form.department_id) {
            setModalError("Please select a department.");
            return;
          }
          payload.target_role = "All";
          payload.department_id = Number(form.department_id);
          break;
        case "dept_semester":
          if (!form.department_id || !form.semester) {
            setModalError("Please select both department and semester.");
            return;
          }
          payload.target_role = "Student";
          payload.department_id = Number(form.department_id);
          payload.semester = Number(form.semester);
          break;
        case "single_student":
          if (!form.target_student_id) {
            setModalError("Please search and select a student.");
            return;
          }
          payload.target_role = "Student";
          payload.target_student_id = Number(form.target_student_id);
          break;
        case "single_faculty":
          if (!form.target_faculty_id) {
            setModalError("Please search and select a teacher.");
            return;
          }
          payload.target_role = "Faculty";
          payload.target_faculty_id = Number(form.target_faculty_id);
          break;
        default:
          break;
      }
    }

    setSaving(true);
    try {
      await api.post("/ops/notices", payload);
      setForm(initialForm);
      setRecipientQuery("");
      setCreateOpen(false);
      setSuccess("Notice published successfully.");
      await loadNotices();
      dispatch(fetchDashboardData());
    } catch (err) {
      setModalError(
        err.response?.data?.message ||
          err.response?.data?.error ||
          "Could not publish notice.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteNotice(id) {
    await api.delete(`/ops/notices/${id}`);
    setSuccess("Notice deleted.");
    if (selectedNotice?.id === id) setSelectedNotice(null);
    await loadNotices();
    dispatch(fetchDashboardData());
    return true;
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-main)]">
            {isStudent ? "My Notices & Alerts" : "Notices & Announcements"}
          </h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            {isAdmin
              ? "Send targeted announcements by role, department, semester, or individual user."
              : isFaculty
                ? "Post announcements for your students and view university updates."
                : "Your course alerts, result updates, and official university notices."}
          </p>
        </div>

        {canPublish && (
          <Dialog
            open={createOpen}
            onOpenChange={(v) => {
              setCreateOpen(v);
              setModalError("");
              if (!v) setRecipientQuery("");
            }}
          >
            <DialogTrigger
              render={
                <Button className="w-full bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] sm:w-auto">
                  <Plus className="mr-1.5 h-4 w-4" />
                  Publish Notice
                </Button>
              }
            />
            <DialogContent className="w-[95vw] rounded-xl sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Publish Scoped Notice</DialogTitle>
                <DialogDescription>
                  Choose the exact audience so only intended recipients can see this
                  announcement.
                </DialogDescription>
              </DialogHeader>

              <form
                id="notice-form"
                onSubmit={handlePublishNotice}
                className="space-y-4"
              >
                {/* Admin Audience Selector */}
                {isAdmin && (
                  <div className="space-y-1.5">
                    <Label htmlFor="notice-mode">Target Audience</Label>
                    <select
                      id="notice-mode"
                      className={selectClass}
                      value={form.audience_mode}
                      onChange={(e) => {
                        setRecipientQuery("");
                        setForm({
                          ...form,
                          audience_mode: e.target.value,
                          department_id: "",
                          semester: "",
                          target_student_id: "",
                          target_faculty_id: "",
                        });
                      }}
                    >
                      <option value="all">Everyone (All Students & Faculty)</option>
                      <option value="students">All Students Only</option>
                      <option value="faculty">All Faculty Only</option>
                      <option value="department">Specific Department</option>
                      <option value="dept_semester">
                        Specific Department + Semester
                      </option>
                      <option value="single_student">
                        Single Student (Personal Notice)
                      </option>
                      <option value="single_faculty">
                        Single Teacher (Personal Notice)
                      </option>
                    </select>
                  </div>
                )}

                {/* Conditional Targeting Inputs for Admin */}
                {isAdmin &&
                  (form.audience_mode === "department" ||
                    form.audience_mode === "dept_semester") && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label>Department</Label>
                        <select
                          className={selectClass}
                          value={form.department_id}
                          onChange={(e) =>
                            setForm({ ...form, department_id: e.target.value })
                          }
                        >
                          <option value="">Select Department</option>
                          {departments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.code} — {d.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      {form.audience_mode === "dept_semester" && (
                        <div className="space-y-1.5">
                          <Label>Semester</Label>
                          <select
                            className={selectClass}
                            value={form.semester}
                            onChange={(e) =>
                              setForm({ ...form, semester: e.target.value })
                            }
                          >
                            <option value="">Select Semester</option>
                            {Array.from({ length: 8 }, (_, i) => String(i + 1)).map(
                              (sem) => (
                                <option key={sem} value={sem}>
                                  Semester {sem}
                                </option>
                              ),
                            )}
                          </select>
                        </div>
                      )}
                    </div>
                  )}

                {/* Searchable Personal Student Selector */}
                {isAdmin && form.audience_mode === "single_student" && (
                  <div className="space-y-2">
                    <Label htmlFor="personal-student-search">
                      Search Student (by Name or Roll Number)
                    </Label>

                    {selectedStudentObj ? (
                      <div className="flex items-center justify-between rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-950">
                        <span className="flex items-center gap-2 font-medium">
                          <UserCheck className="h-4 w-4 text-emerald-600" />
                          {selectedStudentObj.roll_number} — {selectedStudentObj.name} (
                          {selectedStudentObj.dept_code} Sem {selectedStudentObj.semester})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setForm({ ...form, target_student_id: "" });
                            setRecipientQuery("");
                          }}
                          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          <X className="h-3.5 w-3.5" />
                          Change
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
                          <Input
                            id="personal-student-search"
                            type="text"
                            autoComplete="off"
                            className="pl-9"
                            placeholder="Type student name or roll no (e.g. CSC-26-001)..."
                            value={recipientQuery}
                            onChange={(e) => setRecipientQuery(e.target.value)}
                          />
                        </div>

                        <div className="max-h-44 overflow-y-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] divide-y divide-[var(--color-border)]">
                          {matchingStudents.length > 0 ? (
                            matchingStudents.map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => {
                                  setForm({ ...form, target_student_id: String(s.id) });
                                  setRecipientQuery("");
                                }}
                                className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-[var(--color-bg-main)]"
                              >
                                <span>
                                  <strong className="text-[var(--color-text-main)]">
                                    {s.roll_number}
                                  </strong>{" "}
                                  — {s.name}
                                </span>
                                <span className="text-[var(--color-text-muted)]">
                                  {s.dept_code} · Sem {s.semester}
                                </span>
                              </button>
                            ))
                          ) : (
                            <p className="px-3 py-3 text-center text-xs text-[var(--color-text-muted)]">
                              No student matched "{recipientQuery}".
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Searchable Personal Teacher Selector */}
                {isAdmin && form.audience_mode === "single_faculty" && (
                  <div className="space-y-2">
                    <Label htmlFor="personal-faculty-search">
                      Search Teacher (by Name or Employee ID)
                    </Label>

                    {selectedFacultyObj ? (
                      <div className="flex items-center justify-between rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-950">
                        <span className="flex items-center gap-2 font-medium">
                          <UserCheck className="h-4 w-4 text-emerald-600" />
                          {selectedFacultyObj.employee_id} — {selectedFacultyObj.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setForm({ ...form, target_faculty_id: "" });
                            setRecipientQuery("");
                          }}
                          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          <X className="h-3.5 w-3.5" />
                          Change
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
                          <Input
                            id="personal-faculty-search"
                            type="text"
                            autoComplete="off"
                            className="pl-9"
                            placeholder="Type teacher name or employee ID..."
                            value={recipientQuery}
                            onChange={(e) => setRecipientQuery(e.target.value)}
                          />
                        </div>

                        <div className="max-h-44 overflow-y-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] divide-y divide-[var(--color-border)]">
                          {matchingFaculty.length > 0 ? (
                            matchingFaculty.map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => {
                                  setForm({ ...form, target_faculty_id: String(f.id) });
                                  setRecipientQuery("");
                                }}
                                className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-[var(--color-bg-main)]"
                              >
                                <span>
                                  <strong className="text-[var(--color-text-main)]">
                                    {f.employee_id}
                                  </strong>{" "}
                                  — {f.name}
                                </span>
                                {f.dept_code && (
                                  <span className="text-[var(--color-text-muted)]">
                                    {f.dept_code}
                                  </span>
                                )}
                              </button>
                            ))
                          ) : (
                            <p className="px-3 py-3 text-center text-xs text-[var(--color-text-muted)]">
                              No teacher matched "{recipientQuery}".
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Faculty Course Scope Selector */}
                {isFaculty && (
                  <div className="space-y-1.5">
                    <Label>Target Class / Course</Label>
                    <select
                      className={selectClass}
                      value={form.course_id}
                      onChange={(e) =>
                        setForm({ ...form, course_id: e.target.value })
                      }
                    >
                      <option value="">All Students in My Department</option>
                      {facultyCourses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.course_code} — {c.title} (Sem {c.semester})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="notice-title">Notice Title</Label>
                  <Input
                    id="notice-title"
                    required
                    placeholder="e.g., Midterm Viva Schedule / Lab Room Change"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="notice-description">Message / Details</Label>
                  <textarea
                    id="notice-description"
                    required
                    rows={4}
                    placeholder="Write clear details..."
                    value={form.description}
                    onChange={(e) =>
                      setForm({ ...form, description: e.target.value })
                    }
                    className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-[var(--color-text-main)]">
                  <input
                    type="checkbox"
                    checked={form.is_urgent}
                    onChange={(e) =>
                      setForm({ ...form, is_urgent: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  Mark as Important / Pin to Top
                </label>

                {modalError && (
                  <p role="alert" className="text-sm text-destructive">
                    {modalError}
                  </p>
                )}
              </form>

              <DialogFooter>
                <DialogClose
                  render={
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full sm:w-auto"
                    >
                      Cancel
                    </Button>
                  }
                />
                <Button
                  form="notice-form"
                  type="submit"
                  disabled={saving}
                  className="w-full sm:w-auto"
                >
                  {saving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Publishing...
                    </>
                  ) : (
                    "Publish Notice"
                  )}
                </Button>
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

      {/* Clean Dropdown Filters */}
      <Card className="border-[var(--color-border)] shadow-none">
        <CardContent
          className={`grid grid-cols-1 gap-3 p-4 ${
            isAdmin ? "sm:grid-cols-2" : "sm:max-w-xs"
          }`}
        >
          <div className="space-y-1">
            <Label className="text-xs text-[var(--color-text-muted)]">
              Notice Type
            </Label>
            <select
              aria-label="Filter by notice type"
              className={selectClass}
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value)}
            >
              <option value="all">All Notices ({notices.length})</option>
              <option value="urgent">Important / Pinned</option>
              <option value="auto">System Alerts (Results, Assignments, Fees)</option>
              <option value="manual">Manual Announcements</option>
            </select>
          </div>

          {isAdmin && (
            <div className="space-y-1">
              <Label className="text-xs text-[var(--color-text-muted)]">
                Department Scope
              </Label>
              <select
                aria-label="Filter by department"
                className={selectClass}
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
              >
                <option value="all">All Departments & University-Wide</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Compact Clickable Notice Cards */}
      {loading && !notices.length ? (
        <CardGridSkeleton count={4} />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {paginatedNotices.map((notice) => {
            const isUrgent = Number(notice.is_urgent) === 1;
            const isAuto = Number(notice.is_auto) === 1;
            const canDelete =
              isAdmin ||
              (isFaculty && String(notice.created_by) === String(user?.id));

            return (
              <div
                key={notice.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedNotice(notice)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") setSelectedNotice(notice);
                }}
                className={`group flex cursor-pointer flex-col justify-between rounded-xl border bg-[var(--color-bg-card)] p-4 text-left transition-all hover:border-[var(--color-primary)] hover:shadow-sm ${
                  isUrgent
                    ? "border-amber-300 bg-amber-50/20"
                    : "border-[var(--color-border)]"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isUrgent && (
                        <Badge variant="destructive" className="gap-1">
                          <Pin className="h-3 w-3" />
                          Important
                        </Badge>
                      )}
                      {isAuto ? (
                        <Badge variant="secondary" className="gap-1">
                          <Sparkles className="h-3 w-3" />
                          System Alert
                        </Badge>
                      ) : (
                        <Badge variant="outline">{getScopeLabel(notice)}</Badge>
                      )}
                    </div>
                    <span className="text-xs text-[var(--color-text-muted)]">
                      {formatDate(notice.created_at)}
                    </span>
                  </div>

                  <h3 className="line-clamp-1 flex items-center gap-2 text-base font-semibold text-[var(--color-text-main)] group-hover:text-[var(--color-primary)]">
                    <Bell className="h-4 w-4 shrink-0 text-[var(--color-primary)]" />
                    {notice.title}
                  </h3>

                  <p className="line-clamp-2 text-sm text-[var(--color-text-muted)]">
                    {notice.description}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-[var(--color-border)] pt-2.5 text-xs">
                  <span className="text-[var(--color-text-muted)]">
                    {isAuto
                      ? getScopeLabel(notice)
                      : notice.author_name
                        ? `By ${notice.author_name}`
                        : "Official Notice"}
                  </span>

                  <div
                    className="flex items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span
                      onClick={() => setSelectedNotice(notice)}
                      className="font-semibold text-[var(--color-primary)] group-hover:underline"
                    >
                      Read →
                    </span>
                    {canDelete && (
                      <DeleteConfirmPopover
                        label="notice"
                        onConfirm={() => handleDeleteNotice(notice.id)}
                      />
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {!loading && paginatedNotices.length === 0 && (
            <Card className="border-[var(--color-border)] shadow-none md:col-span-2">
              <CardContent className="p-8 text-center text-sm text-[var(--color-text-muted)]">
                No notices found for your account.
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Pagination Bar */}
      {filteredNotices.length > PAGE_SIZE && (
        <div className="flex items-center justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] px-4 py-3 text-sm">
          <span className="text-[var(--color-text-muted)]">
            Showing {(page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, filteredNotices.length)} of{" "}
            {filteredNotices.length}
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="mr-1 h-4 w-4" />
              Prev
            </Button>
            <span className="text-xs font-semibold">
              Page {page} of {totalPages}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
              <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Full Notice Detail Modal */}
      <Dialog
        open={Boolean(selectedNotice)}
        onOpenChange={(val) => {
          if (!val) setSelectedNotice(null);
        }}
      >
        <DialogContent className="w-[95vw] rounded-xl sm:max-w-lg">
          {selectedNotice && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  {Number(selectedNotice.is_urgent) === 1 && (
                    <Badge variant="destructive">Important</Badge>
                  )}
                  <Badge variant="outline">{getScopeLabel(selectedNotice)}</Badge>
                  <span className="text-xs text-[var(--color-text-muted)]">
                    {formatDate(selectedNotice.created_at)}
                  </span>
                </div>
                <DialogTitle className="pt-1 text-lg">
                  {selectedNotice.title}
                </DialogTitle>
                {selectedNotice.author_name && Number(selectedNotice.is_auto) !== 1 && (
                  <DialogDescription>
                    Posted by {selectedNotice.author_name}
                  </DialogDescription>
                )}
              </DialogHeader>

              <div className="max-h-72 overflow-y-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-main)] p-4 text-sm leading-6 text-[var(--color-text-main)]">
                <p className="whitespace-pre-wrap">{selectedNotice.description}</p>
              </div>

              <DialogFooter>
                <DialogClose
                  render={
                    <Button type="button" variant="outline" className="w-full sm:w-auto">
                      Close
                    </Button>
                  }
                />
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}