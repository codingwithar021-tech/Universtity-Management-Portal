import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useAuth } from "../context/AuthContext";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Lock,
  Loader2,
  Plus,
  Send,
  Unlock,
  Users,
  XCircle,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import EditRecordDialog from "@/components/ui/EditRecordDialog";
import DeleteConfirmPopover from "@/components/ui/DeleteConfirmPopover";
import { TableSkeleton } from "@/components/ui/SkeletonLoaders";

const PAGE_SIZE = 10;

const emptyForm = {
  course_id: "",
  title: "",
  description: "",
  due_date: "",
  resource_url: "",
  link_label: "",
};

const selectClass =
  "h-9 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 text-sm text-[var(--color-text-main)]";

const formatDate = (value) =>
  value
    ? new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString()
    : "No due date";

function isStrictHttpUrl(raw) {
  const clean = String(raw || "").trim();
  if (!clean) return false;
  try {
    const parsed = new URL(clean);
    return (
      ["http:", "https:"].includes(parsed.protocol) &&
      Boolean(parsed.hostname) &&
      parsed.hostname.includes(".")
    );
  } catch {
    return false;
  }
}

export default function Assignments() {
  const { user } = useAuth();
  const role = user?.role;
  const isAdmin = role === "Admin";
  const isFaculty = role === "Faculty";
  const isStudent = role === "Student";
  const canPost = isAdmin || isFaculty;

  const dispatch = useDispatch();
  const { courses, departments } = useSelector((state) => state.university);

  const [assignments, setAssignments] = useState([]);
  const [facultyCourses, setFacultyCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Filters & Pagination
  const [deptFilter, setDeptFilter] = useState("all");
  const [semesterFilter, setSemesterFilter] = useState("all");
  const [courseFilter, setCourseFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);

  // Create Assignment Modal (Faculty / Admin)
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState("");

  // Student Detail & Submit Modal (Opens when Student clicks any assignment)
  const [activeStudentAssignment, setActiveStudentAssignment] = useState(null);
  const [submitUrl, setSubmitUrl] = useState("");
  const [submitNote, setSubmitNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [studentModalError, setStudentModalError] = useState("");

  // Faculty / Admin Submissions Review Modal
  const [reviewModalAssignment, setReviewModalAssignment] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(false);
  const [remarksMap, setRemarksMap] = useState({});
  const [reviewingId, setReviewingId] = useState(null);

  async function loadAssignments() {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/ops/assignments");
      const list = Array.isArray(data) ? data : [];
      setAssignments(list);

      if (activeStudentAssignment) {
        const refreshed = list.find((item) => item.id === activeStudentAssignment.id);
        if (refreshed) {
          setActiveStudentAssignment(refreshed);
        }
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.response?.data?.error ||
          "Could not load assignments.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    dispatch(fetchDashboardData());
    loadAssignments();
    if (isFaculty) {
      api
        .get("/ops/assignments/faculty/courses")
        .then(({ data }) => setFacultyCourses(Array.isArray(data) ? data : []))
        .catch(() => setFacultyCourses([]));
    }
  }, [dispatch, isFaculty]);

  // Reset page to 1 whenever filters change
  useEffect(() => {
    setPage(1);
  }, [deptFilter, semesterFilter, courseFilter, statusFilter]);

  const availableCoursesForForm = isFaculty ? facultyCourses : courses;

  const filteredCoursesDropdown = useMemo(() => {
    if (isFaculty) return facultyCourses;
    return courses.filter((c) => {
      if (isAdmin && deptFilter !== "all" && String(c.department_id) !== String(deptFilter)) {
        return false;
      }
      if (isAdmin && semesterFilter !== "all" && String(c.semester) !== String(semesterFilter)) {
        return false;
      }
      return true;
    });
  }, [isFaculty, isAdmin, facultyCourses, courses, deptFilter, semesterFilter]);

  const filteredAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (isAdmin && deptFilter !== "all" && String(a.department_id) !== String(deptFilter)) {
        return false;
      }
      if (isAdmin && semesterFilter !== "all" && String(a.semester) !== String(semesterFilter)) {
        return false;
      }
      if (courseFilter !== "all" && String(a.course_id) !== String(courseFilter)) {
        return false;
      }
      if (statusFilter !== "all") {
        if (isStudent) {
          const st = a.submission_status || "Not Submitted";
          if (st !== statusFilter) return false;
        } else {
          const duePassed =
            a.due_date &&
            Date.now() > new Date(`${String(a.due_date).slice(0, 10)}T23:59:59`).getTime();
          if (statusFilter === "Active" && duePassed) return false;
          if (statusFilter === "Past Due" && !duePassed) return false;
        }
      }
      return true;
    });
  }, [assignments, isAdmin, isStudent, deptFilter, semesterFilter, courseFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredAssignments.length / PAGE_SIZE));
  const paginatedAssignments = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredAssignments.slice(start, start + PAGE_SIZE);
  }, [filteredAssignments, page]);

  // Student counts for quick filter tabs
  const studentCounts = useMemo(() => {
    if (!isStudent) return {};
    return {
      all: assignments.length,
      todo: assignments.filter((a) => !a.submission_status || a.submission_status === "Rejected")
        .length,
      pending: assignments.filter((a) => a.submission_status === "Pending").length,
      approved: assignments.filter((a) => a.submission_status === "Approved").length,
    };
  }, [assignments, isStudent]);

  const editFields = [
    {
      name: "course_id",
      label: "Course",
      type: "select",
      options: availableCoursesForForm.map((c) => ({
        value: c.id,
        label: `${c.course_code} — ${c.title}`,
      })),
    },
    { name: "title", label: "Assignment Title" },
    {
      name: "description",
      label: "Instructions / Description",
      type: "textarea",
      fullWidth: true,
    },
    { name: "due_date", label: "Due Date", type: "date" },
    {
      name: "resource_url",
      label: "Reference Link (Google Drive / GitHub / Web URL)",
    },
    {
      name: "link_label",
      label: "Link Label (Optional)",
    },
  ];

  async function handleCreateAssignment(event) {
    event.preventDefault();
    setModalError("");
    if (form.resource_url.trim() && !isStrictHttpUrl(form.resource_url)) {
      setModalError("Reference link must be a valid web URL starting with http:// or https://");
      return;
    }

    setSaving(true);
    try {
      await api.post("/ops/assignments", {
        ...form,
        course_id: Number(form.course_id),
      });
      setForm(emptyForm);
      setCreateOpen(false);
      setSuccess("Assignment posted successfully.");
      await loadAssignments();
      dispatch(fetchDashboardData());
    } catch (err) {
      setModalError(
        err.response?.data?.message ||
          err.response?.data?.error ||
          "Could not post assignment.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateAssignment(id, values) {
    if (values.resource_url?.trim() && !isStrictHttpUrl(values.resource_url)) {
      throw new Error("Reference link must be a valid URL starting with http:// or https://");
    }
    await api.put(`/ops/assignments/${id}`, {
      ...values,
      course_id: Number(values.course_id),
    });
    setSuccess("Assignment updated.");
    await loadAssignments();
    dispatch(fetchDashboardData());
  }

  async function handleDeleteAssignment(id) {
    await api.delete(`/ops/assignments/${id}`);
    setSuccess("Assignment deleted.");
    await loadAssignments();
    dispatch(fetchDashboardData());
    return true;
  }

  // Open Student Assignment Modal
  function openStudentModal(assignment) {
    setActiveStudentAssignment(assignment);
    setSubmitUrl(assignment.submission_url || "");
    setSubmitNote(assignment.student_note || "");
    setStudentModalError("");
  }

  // Student: Submit link inside modal
  async function handleStudentSubmit(event) {
    event.preventDefault();
    if (!activeStudentAssignment) return;
    setStudentModalError("");

    if (!isStrictHttpUrl(submitUrl)) {
      setStudentModalError(
        "Please enter a valid http:// or https:// link (Google Drive, GitHub, or live project URL).",
      );
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      const { data } = await api.post(
        `/ops/assignments/${activeStudentAssignment.id}/submit`,
        {
          submission_url: submitUrl.trim(),
          student_note: submitNote.trim(),
        },
      );
      setSuccess(data.message || "Assignment submitted!");
      await loadAssignments();
    } catch (err) {
      setStudentModalError(
        err.response?.data?.message || "Could not submit assignment link.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  // Faculty / Admin: Open Submissions Review Modal
  async function openReviewModal(assignment) {
    setReviewModalAssignment(assignment);
    setSubmissions([]);
    setSubmissionsLoading(true);
    try {
      const { data } = await api.get(`/ops/assignments/${assignment.id}/submissions`);
      const list = Array.isArray(data) ? data : [];
      setSubmissions(list);
      const initialRemarks = {};
      list.forEach((s) => {
        if (s.submission_id) {
          initialRemarks[s.submission_id] = s.teacher_remarks || "";
        }
      });
      setRemarksMap(initialRemarks);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load student submissions.");
    } finally {
      setSubmissionsLoading(false);
    }
  }

  async function handleReviewAction(submissionId, action) {
    setReviewingId(submissionId);
    setError("");
    setSuccess("");
    try {
      const { data } = await api.put(
        `/ops/assignments/submissions/${submissionId}/review`,
        {
          action,
          teacher_remarks: remarksMap[submissionId] || "",
        },
      );
      setSuccess(data.message || `Submission ${action}d.`);
      if (reviewModalAssignment) {
        await openReviewModal(reviewModalAssignment);
      }
      await loadAssignments();
    } catch (err) {
      setError(err.response?.data?.message || "Could not update submission status.");
    } finally {
      setReviewingId(null);
    }
  }

  const activeDuePassed =
    activeStudentAssignment?.due_date &&
    Date.now() >
      new Date(`${String(activeStudentAssignment.due_date).slice(0, 10)}T23:59:59`).getTime();

  const activeSubStatus = activeStudentAssignment?.submission_status || "Not Submitted";
  const activeIsLocked =
    Boolean(activeStudentAssignment?.submission_id) &&
    Number(activeStudentAssignment?.is_locked) === 1 &&
    activeSubStatus !== "Rejected";

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-main)]">
            {isAdmin
              ? "Assignments & Submissions Manager"
              : isFaculty
                ? "Course Assignments"
                : "My Assignments"}
          </h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            {isAdmin
              ? "Manage all department assignments, monitor submission progress, and moderate records."
              : isFaculty
                ? "Create course assignments and review student work links."
                : "Click any assignment card to view instructions and submit your work link."}
          </p>
        </div>

        {canPost && (
          <Dialog
            open={createOpen}
            onOpenChange={(v) => {
              setCreateOpen(v);
              setModalError("");
            }}
          >
            <DialogTrigger
              render={
                <Button className="w-full bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] sm:w-auto">
                  <Plus className="mr-1.5 h-4 w-4" />
                  Post Assignment
                </Button>
              }
            />
            <DialogContent className="w-[95vw] rounded-xl sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Post New Assignment</DialogTitle>
                <DialogDescription>
                  Share instructions and an optional Google Drive, GitHub, or web link for
                  students.
                </DialogDescription>
              </DialogHeader>

              <form
                id="assignment-form"
                onSubmit={handleCreateAssignment}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <Label htmlFor="assignment-course">Course</Label>
                  <select
                    id="assignment-course"
                    required
                    className={selectClass}
                    value={form.course_id}
                    onChange={(e) => setForm({ ...form, course_id: e.target.value })}
                  >
                    <option value="">Select Course</option>
                    {availableCoursesForForm.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.course_code} — {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="assignment-title">Assignment Title</Label>
                  <Input
                    id="assignment-title"
                    required
                    placeholder="e.g., Lab 04: REST API & Database Schema"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="assignment-description">Instructions / Details</Label>
                  <textarea
                    id="assignment-description"
                    required
                    rows={3}
                    placeholder="Write clear instructions and what link students should submit..."
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="assignment-due">Due Date</Label>
                    <Input
                      id="assignment-due"
                      type="date"
                      required
                      value={form.due_date}
                      onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="assignment-link-label">Link Label (Optional)</Label>
                    <Input
                      id="assignment-link-label"
                      placeholder="e.g., Assignment PDF / Dataset"
                      value={form.link_label}
                      onChange={(e) => setForm({ ...form, link_label: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="assignment-url">
                    Reference Link (Optional — Google Drive / Docs / GitHub)
                  </Label>
                  <Input
                    id="assignment-url"
                    type="url"
                    placeholder="https://drive.google.com/..."
                    value={form.resource_url}
                    onChange={(e) => setForm({ ...form, resource_url: e.target.value })}
                  />
                </div>

                {modalError && (
                  <p role="alert" className="text-sm text-destructive">
                    {modalError}
                  </p>
                )}
              </form>

              <DialogFooter>
                <DialogClose
                  render={
                    <Button type="button" variant="outline" className="w-full sm:w-auto">
                      Cancel
                    </Button>
                  }
                />
                <Button
                  form="assignment-form"
                  type="submit"
                  disabled={saving || !availableCoursesForForm.length}
                  className="w-full sm:w-auto"
                >
                  {saving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Posting...
                    </>
                  ) : (
                    "Post Assignment"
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

      {/* Clean Cascading Dropdown Filters */}
      <Card className="border-[var(--color-border)] shadow-none">
        <CardContent
          className={`grid grid-cols-1 gap-3 p-4 ${
            isAdmin ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2"
          }`}
        >
          {isAdmin && (
            <>
              <div className="space-y-1">
                <Label className="text-xs text-[var(--color-text-muted)]">Department</Label>
                <select
                  aria-label="Filter by department"
                  className={selectClass}
                  value={deptFilter}
                  onChange={(e) => {
                    setDeptFilter(e.target.value);
                    setCourseFilter("all");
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
                  aria-label="Filter by semester"
                  className={selectClass}
                  value={semesterFilter}
                  onChange={(e) => {
                    setSemesterFilter(e.target.value);
                    setCourseFilter("all");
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
            </>
          )}

          <div className="space-y-1">
            <Label className="text-xs text-[var(--color-text-muted)]">Course</Label>
            <select
              aria-label="Filter by course"
              className={selectClass}
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
            >
              <option value="all">All Courses</option>
              {filteredCoursesDropdown.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.course_code} — {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs text-[var(--color-text-muted)]">Status</Label>
            {isStudent ? (
              <select
                aria-label="Filter by submission status"
                className={selectClass}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All ({studentCounts.all ?? 0})</option>
                <option value="Not Submitted">Not Submitted</option>
                <option value="Pending">Pending Review ({studentCounts.pending ?? 0})</option>
                <option value="Approved">Approved ({studentCounts.approved ?? 0})</option>
                <option value="Rejected">Rejected (Resubmit)</option>
              </select>
            ) : (
              <select
                aria-label="Filter by deadline"
                className={selectClass}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All Assignments</option>
                <option value="Active">Active (Open)</option>
                <option value="Past Due">Past Due</option>
              </select>
            )}
          </div>
        </CardContent>
      </Card>

      {/* ==================== 1. STUDENT COMPACT CLICKABLE CARDS ==================== */}
      {isStudent && (
        <div className="space-y-4">
          {loading && !assignments.length ? (
            <TableSkeleton rows={5} cols={3} />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {paginatedAssignments.map((a) => {
                const duePassed =
                  a.due_date &&
                  Date.now() >
                    new Date(`${String(a.due_date).slice(0, 10)}T23:59:59`).getTime();
                const subStatus = a.submission_status || "Not Submitted";

                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => openStudentModal(a)}
                    className="group flex flex-col justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-4 text-left transition-all hover:border-[var(--color-primary)] hover:shadow-sm"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-primary)]">
                          <FileText className="h-3.5 w-3.5" />
                          {a.course_code}
                        </span>
                        <Badge
                          variant={
                            subStatus === "Approved"
                              ? "default"
                              : subStatus === "Rejected"
                                ? "destructive"
                                : subStatus === "Pending"
                                  ? "secondary"
                                  : "outline"
                          }
                        >
                          {subStatus === "Pending" ? "Pending Review" : subStatus}
                        </Badge>
                      </div>

                      <h3 className="line-clamp-2 text-base font-semibold text-[var(--color-text-main)] group-hover:text-[var(--color-primary)]">
                        {a.title}
                      </h3>

                      <p className="line-clamp-2 text-xs text-[var(--color-text-muted)]">
                        {a.course_title} {a.teacher_name ? `· ${a.teacher_name}` : ""}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[var(--color-border)] pt-3 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          duePassed ? "text-red-600" : "text-[var(--color-text-muted)]"
                        }`}
                      >
                        <CalendarClock className="h-3.5 w-3.5" />
                        Due {formatDate(a.due_date)}
                      </span>
                      <span className="font-semibold text-[var(--color-primary)] group-hover:underline">
                        {subStatus === "Not Submitted" || subStatus === "Rejected"
                          ? "Submit →"
                          : "Details →"}
                      </span>
                    </div>
                  </button>
                );
              })}

              {!loading && paginatedAssignments.length === 0 && (
                <Card className="border-[var(--color-border)] shadow-none sm:col-span-2 lg:col-span-3">
                  <CardContent className="p-8 text-center text-sm text-[var(--color-text-muted)]">
                    No assignments match your selected filter.
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== 2. FACULTY & ADMIN SCALABLE MANAGEMENT TABLE ==================== */}
      {canPost && (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-3 sm:p-5">
          {loading && !assignments.length ? (
            <TableSkeleton rows={6} cols={6} actions />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Course</TableHead>
                    <TableHead>Assignment</TableHead>
                    {isAdmin && <TableHead>Teacher</TableHead>}
                    <TableHead>Due Date</TableHead>
                    <TableHead>Submissions</TableHead>
                    <TableHead className="text-right">Manage</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedAssignments.map((a) => {
                    const duePassed =
                      a.due_date &&
                      Date.now() >
                        new Date(`${String(a.due_date).slice(0, 10)}T23:59:59`).getTime();

                    return (
                      <TableRow key={a.id}>
                        <TableCell className="whitespace-nowrap">
                          <div className="font-bold text-[var(--color-text-main)]">
                            {a.course_code}
                          </div>
                          <div className="text-xs text-[var(--color-text-muted)]">
                            {a.department_code} · Sem {a.semester}
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="font-semibold text-[var(--color-text-main)]">
                            {a.title}
                          </div>
                          <div className="line-clamp-1 max-w-xs text-xs text-[var(--color-text-muted)]">
                            {a.description}
                          </div>
                          {a.resource_url && (
                            <a
                              href={a.resource_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[var(--color-primary)] hover:underline"
                            >
                              <ExternalLink className="h-3 w-3" />
                              {a.link_label || "Reference Link"}
                            </a>
                          )}
                        </TableCell>

                        {isAdmin && (
                          <TableCell className="whitespace-nowrap text-xs text-[var(--color-text-muted)]">
                            {a.teacher_name || "—"}
                          </TableCell>
                        )}

                        <TableCell className="whitespace-nowrap">
                          <Badge variant={duePassed ? "destructive" : "secondary"}>
                            {formatDate(a.due_date)}
                          </Badge>
                        </TableCell>

                        <TableCell className="whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openReviewModal(a)}
                          >
                            <Users className="mr-1.5 h-3.5 w-3.5" />
                            {a.submitted_count || 0} / {a.total_students || 0}
                            {Number(a.pending_review_count || 0) > 0 && (
                              <Badge className="ml-2" variant="default">
                                {a.pending_review_count} New
                              </Badge>
                            )}
                          </Button>
                        </TableCell>

                        <TableCell className="whitespace-nowrap text-right">
                          <div className="flex items-center justify-end gap-1">
                            <EditRecordDialog
                              title="Edit Assignment"
                              initialValues={{
                                course_id: String(a.course_id),
                                title: a.title,
                                description: a.description || "",
                                due_date: String(a.due_date || "").slice(0, 10),
                                resource_url: a.resource_url || "",
                                link_label: a.link_label || "",
                              }}
                              fields={editFields}
                              onSave={(values) => handleUpdateAssignment(a.id, values)}
                            />
                            <DeleteConfirmPopover
                              label="assignment"
                              onConfirm={() => handleDeleteAssignment(a.id)}
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}

                  {!loading && paginatedAssignments.length === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={isAdmin ? 6 : 5}
                        className="h-24 text-center text-[var(--color-text-muted)]"
                      >
                        No assignments found for the selected filters.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}

      {/* Pagination Bar (Shows when items exceed 10) */}
      {filteredAssignments.length > PAGE_SIZE && (
        <div className="flex items-center justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] px-4 py-3 text-sm">
          <span className="text-[var(--color-text-muted)]">
            Showing {(page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, filteredAssignments.length)} of{" "}
            {filteredAssignments.length}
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

      {/* ==================== STUDENT ASSIGNMENT DETAIL & SUBMIT MODAL ==================== */}
      <Dialog
        open={Boolean(activeStudentAssignment)}
        onOpenChange={(val) => {
          if (!val) setActiveStudentAssignment(null);
        }}
      >
        <DialogContent className="w-[95vw] rounded-xl sm:max-w-lg">
          {activeStudentAssignment && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">
                    {activeStudentAssignment.course_code} ·{" "}
                    {activeStudentAssignment.course_title}
                  </Badge>
                  <Badge variant={activeDuePassed ? "destructive" : "secondary"}>
                    Due: {formatDate(activeStudentAssignment.due_date)}
                    {activeDuePassed ? " (Passed)" : ""}
                  </Badge>
                </div>
                <DialogTitle className="pt-1 text-lg">
                  {activeStudentAssignment.title}
                </DialogTitle>
                {activeStudentAssignment.teacher_name && (
                  <DialogDescription>
                    Assigned by {activeStudentAssignment.teacher_name}
                  </DialogDescription>
                )}
              </DialogHeader>

              <div className="space-y-4">
                <div className="max-h-40 overflow-y-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-main)] p-3 text-sm leading-6 text-[var(--color-text-main)]">
                  <p className="whitespace-pre-wrap">{activeStudentAssignment.description}</p>
                </div>

                {activeStudentAssignment.resource_url && (
                  <a
                    href={activeStudentAssignment.resource_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-main)] px-3 py-2 text-xs font-semibold text-[var(--color-primary)] hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    {activeStudentAssignment.link_label || "Open Assignment Reference Link"}
                  </a>
                )}

                {/* Submission Section inside Modal */}
                <div className="space-y-3 rounded-xl border border-[var(--color-border)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
                      Your Submission
                    </span>
                    <div className="flex items-center gap-1.5">
                      {Number(activeStudentAssignment.is_late) === 1 && (
                        <Badge variant="destructive">Due Date Passed (Late)</Badge>
                      )}
                      <Badge
                        variant={
                          activeSubStatus === "Approved"
                            ? "default"
                            : activeSubStatus === "Rejected"
                              ? "destructive"
                              : activeSubStatus === "Pending"
                                ? "secondary"
                                : "outline"
                        }
                      >
                        {activeSubStatus === "Pending"
                          ? "Pending Teacher Review"
                          : activeSubStatus}
                      </Badge>
                    </div>
                  </div>

                  {activeStudentAssignment.teacher_remarks && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                      <b>Teacher Remarks:</b> {activeStudentAssignment.teacher_remarks}
                    </div>
                  )}

                  {activeIsLocked ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-muted)]">
                        <Lock className="h-3.5 w-3.5 text-amber-600" />
                        Submitted & Locked (Teacher/Admin permission required to edit)
                      </div>
                      {activeStudentAssignment.submission_url && (
                        <a
                          href={activeStudentAssignment.submission_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-primary)] underline"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Open Your Submitted Link
                        </a>
                      )}
                    </div>
                  ) : (
                    <form
                      id="student-submit-form"
                      onSubmit={handleStudentSubmit}
                      className="space-y-3"
                    >
                      <div className="space-y-1">
                        <Label htmlFor="student-work-url" className="text-xs">
                          Work Link (Google Drive PDF/Image, GitHub Repo, or Hosted URL)
                        </Label>
                        <Input
                          id="student-work-url"
                          type="url"
                          required
                          placeholder="https://drive.google.com/... or https://github.com/..."
                          value={submitUrl}
                          onChange={(e) => setSubmitUrl(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="student-work-note" className="text-xs">
                          Note for Teacher (Optional)
                        </Label>
                        <Input
                          id="student-work-note"
                          placeholder="Add any short note..."
                          value={submitNote}
                          onChange={(e) => setSubmitNote(e.target.value)}
                        />
                      </div>

                      {studentModalError && (
                        <p role="alert" className="text-xs font-medium text-destructive">
                          {studentModalError}
                        </p>
                      )}
                    </form>
                  )}
                </div>
              </div>

              <DialogFooter>
                <DialogClose
                  render={
                    <Button type="button" variant="outline" className="w-full sm:w-auto">
                      Close
                    </Button>
                  }
                />
                {!activeIsLocked && (
                  <Button
                    form="student-submit-form"
                    type="submit"
                    disabled={submitting}
                    className="w-full sm:w-auto"
                  >
                    {submitting ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="mr-2 h-3.5 w-3.5" />
                    )}
                    {activeSubStatus === "Rejected"
                      ? "Resubmit Updated Link"
                      : "Submit Assignment"}
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ==================== SUBMISSIONS REVIEW MODAL (FACULTY & ADMIN) ==================== */}
      <Dialog
        open={Boolean(reviewModalAssignment)}
        onOpenChange={(val) => {
          if (!val) setReviewModalAssignment(null);
        }}
      >
        <DialogContent className="w-[96vw] sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>
              Student Submissions — {reviewModalAssignment?.title}
            </DialogTitle>
            <DialogDescription>
              {reviewModalAssignment?.course_code} · Due Date:{" "}
              {formatDate(reviewModalAssignment?.due_date)}
            </DialogDescription>
          </DialogHeader>

          {submissionsLoading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
            </div>
          ) : (
            <div className="max-h-[60vh] overflow-auto rounded-lg border border-[var(--color-border)]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Submitted Link</TableHead>
                    <TableHead>Status & Tags</TableHead>
                    <TableHead>Remarks</TableHead>
                    <TableHead className="text-right">Review Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {submissions.map((s) => (
                    <TableRow key={s.student_id}>
                      <TableCell>
                        <div className="font-semibold">{s.student_name}</div>
                        <div className="text-xs text-[var(--color-text-muted)]">
                          {s.roll_number} · Sec {s.section}
                        </div>
                      </TableCell>

                      <TableCell>
                        {s.submission_url ? (
                          <div className="space-y-1">
                            <a
                              href={s.submission_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-primary)] underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              Open Submitted Work
                            </a>
                            {s.student_note && (
                              <p className="max-w-xs text-xs text-[var(--color-text-muted)]">
                                Note: {s.student_note}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--color-text-muted)]">
                            Not submitted yet
                          </span>
                        )}
                      </TableCell>

                      <TableCell>
                        {s.submission_id ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                              variant={
                                s.status === "Approved"
                                  ? "default"
                                  : s.status === "Rejected"
                                    ? "destructive"
                                    : "secondary"
                              }
                            >
                              {s.status}
                            </Badge>
                            {Number(s.is_late) === 1 && (
                              <Badge variant="destructive">Due Date Passed</Badge>
                            )}
                            {Number(s.is_locked) === 0 && (
                              <Badge variant="outline">Unlocked</Badge>
                            )}
                          </div>
                        ) : (
                          <Badge variant="outline">Missing</Badge>
                        )}
                      </TableCell>

                      <TableCell>
                        {s.submission_id ? (
                          <Input
                            className="h-8 min-w-36 text-xs"
                            placeholder="Optional remarks..."
                            value={remarksMap[s.submission_id] ?? ""}
                            onChange={(e) =>
                              setRemarksMap((prev) => ({
                                ...prev,
                                [s.submission_id]: e.target.value,
                              }))
                            }
                          />
                        ) : (
                          "—"
                        )}
                      </TableCell>

                      <TableCell className="text-right">
                        {s.submission_id ? (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <Button
                              size="sm"
                              disabled={reviewingId === s.submission_id}
                              onClick={() => handleReviewAction(s.submission_id, "Approve")}
                            >
                              <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={reviewingId === s.submission_id}
                              onClick={() => handleReviewAction(s.submission_id, "Reject")}
                            >
                              <XCircle className="mr-1 h-3.5 w-3.5" />
                              Reject
                            </Button>
                            {Number(s.is_locked) === 1 && (
                              <Button
                                size="sm"
                                variant="outline"
                                title="Allow student to edit and resubmit"
                                disabled={reviewingId === s.submission_id}
                                onClick={() => handleReviewAction(s.submission_id, "Unlock")}
                              >
                                <Unlock className="mr-1 h-3.5 w-3.5" />
                                Unlock
                              </Button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--color-text-muted)]">
                            Awaiting student
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}

                  {!submissions.length && (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="h-24 text-center text-[var(--color-text-muted)]"
                      >
                        No students enrolled in this course.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          <DialogFooter>
            <DialogClose
              render={
                <Button type="button" variant="outline">
                  Close
                </Button>
              }
            />
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}