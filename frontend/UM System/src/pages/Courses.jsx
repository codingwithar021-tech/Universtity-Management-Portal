import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Download,
  Edit3,
  FileText,
  Filter,
  GraduationCap,
  Loader2,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api from "../api/axiosInstance";
import { fetchDashboardData } from "../store/universitySlice";
import StudentLink from "../components/links/StudentLink";
import FacultyLink from "../components/links/FacultyLink";
import UserAvatar from "../components/ui/UserAvatar";
import DeleteConfirmPopover from "@/components/ui/DeleteConfirmPopover";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const selectClass =
  "h-9 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 text-sm text-[var(--color-text-main)]";

const emptyCourseForm = {
  course_code: "",
  title: "",
  department_id: "",
  semester: "1",
  section: "A",
  credit_hours: "3",
  faculty_id: "",
  prerequisite_course_id: "",
  max_seats: "50",
};

const emptyMaterialForm = {
  title: "",
  description: "",
  file: null,
};

export default function Courses() {
  const { user } = useAuth();
  const isAdmin = user?.role === "Admin";
  const isFaculty = user?.role === "Faculty";
  const isStudent = user?.role === "Student";
  const canManageMaterials = isAdmin || isFaculty;
  const dispatch = useDispatch();

  const {
    departments = [],
    faculty = [],
    students = [],
  } = useSelector((state) => state.university);

  const [courses, setCourses] = useState([]);
  const [registration, setRegistration] = useState(null);
  const [selectedCourseId, setSelectedCourseId] = useState(null);
  const [enrollments, setEnrollments] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [detailError, setDetailError] = useState("");
  const [busy, setBusy] = useState(null);

  // Admin-only Cascading Department & Semester Filters
  const [selectedDeptFilter, setSelectedDeptFilter] = useState("");
  const [selectedSemFilter, setSelectedSemFilter] = useState("");

  // Search Filters
  const [courseSearch, setCourseSearch] = useState("");
  const [studentSearch, setStudentSearch] = useState("");

  // Admin Course Create/Edit Modal
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [courseForm, setCourseForm] = useState(emptyCourseForm);
  const [savingCourse, setSavingCourse] = useState(false);

  // Admin Enroll Student Modal (Individual Auto-Suggest + Bulk Section Enroll)
  const [enrollModalOpen, setEnrollModalOpen] = useState(false);
  const [enrollSearch, setEnrollSearch] = useState("");
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [enrollingStudent, setEnrollingStudent] = useState(false);
  const [batchEnrolling, setBatchEnrolling] = useState(false);

  // Syllabus / Material Upload Modal
  const [materialModalOpen, setMaterialModalOpen] = useState(false);
  const [materialForm, setMaterialForm] = useState(emptyMaterialForm);
  const [uploadingMaterial, setUploadingMaterial] = useState(false);

  const reloadCourses = async () => {
    setLoadingList(true);
    try {
      const { data } = await api.get("/courses");
      setCourses(Array.isArray(data) ? data : []);
      if (isStudent) {
        const status = await api.get("/courses/registration-status");
        setRegistration(status.data);
      }
    } finally {
      setLoadingList(false);
    }
  };

  const loadCourseDetails = async (courseId) => {
    if (!courseId) return;
    setLoadingDetail(true);
    setDetailError("");
    try {
      const [enrRes, matRes] = await Promise.allSettled([
        api.get("/courses/enrollments", { params: { course_id: courseId } }),
        api.get(`/courses/${courseId}/materials`),
      ]);

      if (enrRes.status === "fulfilled") {
        setEnrollments(Array.isArray(enrRes.value.data) ? enrRes.value.data : []);
      } else {
        setEnrollments([]);
        setDetailError(
          enrRes.reason?.response?.data?.message ||
            "Could not load enrolled students."
        );
      }

      if (matRes.status === "fulfilled") {
        setMaterials(Array.isArray(matRes.value.data) ? matRes.value.data : []);
      } else {
        setMaterials([]);
      }
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    dispatch(fetchDashboardData());
    reloadCourses().catch((e) =>
      setError(e.response?.data?.message || "Could not load courses.")
    );
  }, [user?.role]);

  useEffect(() => {
    if (selectedCourseId) {
      loadCourseDetails(selectedCourseId);
    } else {
      setEnrollments([]);
      setMaterials([]);
      setStudentSearch("");
    }
  }, [selectedCourseId]);

  const selectedCourse = useMemo(
    () => courses.find((c) => Number(c.id) === Number(selectedCourseId)) || null,
    [courses, selectedCourseId]
  );

  const assignedTeacher = useMemo(() => {
    if (!selectedCourse) return null;
    if (selectedCourse.faculty_id) {
      const found = faculty.find(
        (f) => Number(f.id) === Number(selectedCourse.faculty_id)
      );
      if (found) return found;
    }
    if (selectedCourse.teacher_name) {
      return {
        id: selectedCourse.faculty_id || null,
        name: selectedCourse.teacher_name,
        employee_id: selectedCourse.employee_id || "",
        dept_name: selectedCourse.dept_name || "",
        avatar_url: selectedCourse.teacher_avatar || "",
      };
    }
    return null;
  }, [selectedCourse, faculty]);

  // SMIU Student Credit-Hour & Eligibility Lookup Map
  const studentCreditsUsed = useMemo(() => {
    if (!isStudent) return 0;
    return courses
      .filter((c) => Number(c.is_enrolled) === 1)
      .reduce((sum, c) => sum + Number(c.credit_hours || 0), 0);
  }, [courses, isStudent]);

  const maxAllowedCredits = Number(registration?.max_credits || 18);

  const eligibilityByCourseId = useMemo(() => {
    const map = new Map();
    const list = registration?.eligible_courses || [];
    for (const item of list) {
      map.set(Number(item.id), item);
    }
    return map;
  }, [registration]);

  // Role-Aware Course Filtering
const filteredCourses = useMemo(() => {
    let list = courses;

    if (isAdmin) {
      if (!selectedDeptFilter) return [];
      list = list.filter(
        (c) => Number(c.department_id) === Number(selectedDeptFilter)
      );
      if (selectedSemFilter) {
        list = list.filter(
          (c) => Number(c.semester) === Number(selectedSemFilter)
        );
      }
    }

    if (isStudent && registration?.student_semester) {
      const currentSem = Number(registration.student_semester);
      list = list.filter((c) => Number(c.semester) === currentSem);
    }

    const q = courseSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((c) =>
      `${c.course_code} ${c.title} ${c.dept_code || ""} ${c.dept_name || ""} ${c.teacher_name || ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [
    courses,
    isAdmin,
    isStudent,
    registration,
    selectedDeptFilter,
    selectedSemFilter,
    courseSearch,
  ]);

  const filteredEnrollments = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return enrollments;
    return enrollments.filter((e) =>
      `${e.student_name || e.name || ""} ${e.roll_number || ""} ${e.status || ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [enrollments, studentSearch]);

  // Matching Cohort Students for SMIU 1-Click Section Batch Enrollment
  const sectionCohortStudents = useMemo(() => {
    if (!selectedCourse) return [];
    const enrolledIds = new Set(
      enrollments.map((e) => Number(e.student_id || e.id))
    );
    const targetSec = String(selectedCourse.section || "A").toUpperCase();
    return students.filter(
      (s) =>
        !enrolledIds.has(Number(s.id)) &&
        Number(s.department_id) === Number(selectedCourse.department_id) &&
        Number(s.semester) === Number(selectedCourse.semester) &&
        String(s.section || "A").toUpperCase() === targetSec
    );
  }, [students, enrollments, selectedCourse]);

  // Smart Ranked Auto-Suggest Algorithm for Individual Student Enrollment
  const suggestedStudents = useMemo(() => {
    const enrolledIds = new Set(
      enrollments.map((e) => Number(e.student_id || e.id))
    );
    const available = students.filter((s) => !enrolledIds.has(Number(s.id)));
    const q = enrollSearch.trim().toLowerCase();

    if (!q) {
      return [...available]
        .sort((a, b) => {
          const aMatch =
            Number(a.department_id) === Number(selectedCourse?.department_id)
              ? 0
              : 1;
          const bMatch =
            Number(b.department_id) === Number(selectedCourse?.department_id)
              ? 0
              : 1;
          return aMatch - bMatch;
        })
        .slice(0, 8);
    }

    return available
      .map((s) => {
        const roll = String(s.roll_number || "").toLowerCase();
        const name = String(s.name || "").toLowerCase();
        const email = String(s.email || "").toLowerCase();
        const dept = String(s.dept_code || s.dept_name || "").toLowerCase();

        let score = 0;
        if (roll === q || name === q) score = 100;
        else if (roll.startsWith(q)) score = 85;
        else if (name.startsWith(q)) score = 75;
        else if (roll.includes(q)) score = 60;
        else if (name.includes(q)) score = 50;
        else if (email.includes(q) || dept.includes(q)) score = 30;

        return { student: s, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((item) => item.student);
  }, [students, enrollments, enrollSearch, selectedCourse]);

  // Student Self-Registration (SMIU PeopleSoft CMS SOP)
  async function register(course) {
    setBusy(course.id);
    setError("");
    setSuccessMsg("");
    try {
      await api.post("/courses/self-enroll", { course_id: course.id });
      setSuccessMsg(
        `Successfully enrolled in ${course.course_code} (${course.title}).`
      );
      await reloadCourses();
      if (Number(selectedCourseId) === Number(course.id)) {
        await loadCourseDetails(course.id);
      }
    } catch (e) {
      setError(
        e.response?.data?.message || "Could not register for this course."
      );
    } finally {
      setBusy(null);
    }
  }

  // Admin: Open Create / Edit Course Modal
  function openCreateModal() {
    setEditingCourse(null);
    setCourseForm({
      ...emptyCourseForm,
      department_id: selectedDeptFilter || "",
      semester: selectedSemFilter || "1",
    });
    setError("");
    setCourseModalOpen(true);
  }

  function openEditModal(course) {
    setEditingCourse(course);
    setCourseForm({
      course_code: course.course_code || "",
      title: course.title || "",
      department_id: String(course.department_id || ""),
      semester: String(course.semester || "1"),
      section: course.section || "A",
      credit_hours: String(course.credit_hours || "3"),
      faculty_id: course.faculty_id ? String(course.faculty_id) : "",
      prerequisite_course_id: course.prerequisite_course_id
        ? String(course.prerequisite_course_id)
        : "",
      max_seats: String(course.max_seats || "50"),
    });
    setDetailError("");
    setCourseModalOpen(true);
  }

  async function saveCourseForm(e) {
    e.preventDefault();
    setSavingCourse(true);
    setDetailError("");
    setError("");
    const payload = {
      ...courseForm,
      course_code: courseForm.course_code.trim().toUpperCase(),
      title: courseForm.title.trim(),
      department_id: Number(courseForm.department_id),
      semester: Number(courseForm.semester),
      credit_hours: Number(courseForm.credit_hours),
      faculty_id: courseForm.faculty_id ? Number(courseForm.faculty_id) : null,
      prerequisite_course_id: courseForm.prerequisite_course_id
        ? Number(courseForm.prerequisite_course_id)
        : null,
      max_seats: Number(courseForm.max_seats || 50),
    };

    try {
      if (editingCourse) {
        await api.put(`/courses/${editingCourse.id}`, payload);
      } else {
        await api.post("/courses", payload);
        if (isAdmin && !selectedDeptFilter) {
          setSelectedDeptFilter(String(payload.department_id));
        }
      }
      setCourseModalOpen(false);
      await reloadCourses();
      dispatch(fetchDashboardData());
    } catch (err) {
      const msg =
        err.response?.data?.message || "Could not save course details.";
      if (editingCourse) setDetailError(msg);
      else setError(msg);
    } finally {
      setSavingCourse(false);
    }
  }

  async function handleDeleteCourse(courseId) {
    setDetailError("");
    try {
      await api.delete(`/courses/${courseId}`);
      setSelectedCourseId(null);
      await reloadCourses();
      dispatch(fetchDashboardData());
      return true;
    } catch (err) {
      const msg =
        err.response?.data?.message || "Could not delete this course.";
      setDetailError(msg);
      throw new Error(msg);
    }
  }

  // Admin: Individual Student Enrollment
  async function handleEnrollStudent(e) {
    e.preventDefault();
    if (!selectedStudent || !selectedCourse) return;
    setEnrollingStudent(true);
    setDetailError("");
    try {
      await api.post("/courses/enroll", {
        student_id: Number(selectedStudent.id),
        course_id: Number(selectedCourse.id),
        section: selectedCourse.section || "A",
      });
      setSelectedStudent(null);
      setEnrollSearch("");
      setEnrollModalOpen(false);
      await loadCourseDetails(selectedCourse.id);
      await reloadCourses();
    } catch (err) {
      setDetailError(
        err.response?.data?.message || "Could not enroll student."
      );
    } finally {
      setEnrollingStudent(false);
    }
  }

  // Admin: Batch Enroll Entire Section Cohort (SMIU 1st Semester / Program Office SOP)
  async function handleBatchEnrollSection() {
    if (!selectedCourse || sectionCohortStudents.length === 0) return;
    setBatchEnrolling(true);
    setDetailError("");
    try {
      await api.post("/courses/enroll", {
        student_ids: sectionCohortStudents.map((s) => Number(s.id)),
        course_id: Number(selectedCourse.id),
        section: selectedCourse.section || "A",
      });
      setEnrollModalOpen(false);
      await loadCourseDetails(selectedCourse.id);
      await reloadCourses();
    } catch (err) {
      setDetailError(
        err.response?.data?.message || "Could not complete batch enrollment."
      );
    } finally {
      setBatchEnrolling(false);
    }
  }

  // Admin: Drop Student from Course
  async function handleDropStudent(studentId) {
    if (!selectedCourse) return;
    try {
      await api.delete(
        `/courses/${selectedCourse.id}/enrollments/${studentId}`
      );
      await loadCourseDetails(selectedCourse.id);
      await reloadCourses();
      return true;
    } catch (err) {
      const msg =
        err.response?.data?.message || "Could not drop student from course.";
      setDetailError(msg);
      throw new Error(msg);
    }
  }

  // Upload Syllabus / Study Material
  async function handleUploadMaterial(e) {
    e.preventDefault();
    if (!selectedCourse || !materialForm.file || !materialForm.title.trim()) {
      return;
    }
    setUploadingMaterial(true);
    setDetailError("");
    try {
      const fd = new FormData();
      fd.append("title", materialForm.title.trim());
      fd.append("description", materialForm.description.trim());
      fd.append("file", materialForm.file);

      await api.post(`/courses/${selectedCourse.id}/materials`, fd);
      setMaterialForm(emptyMaterialForm);
      setMaterialModalOpen(false);
      await loadCourseDetails(selectedCourse.id);
    } catch (err) {
      setDetailError(
        err.response?.data?.message || "Could not upload course material."
      );
    } finally {
      setUploadingMaterial(false);
    }
  }

  async function handleDeleteMaterial(materialId) {
    if (!selectedCourse) return;
    try {
      await api.delete(`/courses/${selectedCourse.id}/materials/${materialId}`);
      await loadCourseDetails(selectedCourse.id);
      return true;
    } catch (err) {
      const msg =
        err.response?.data?.message || "Could not remove material.";
      setDetailError(msg);
      throw new Error(msg);
    }
  }

  // ========================================================
  // DETAIL VIEW (WHATSAPP CHAT-STYLE COURSE INSPECTOR)
  // ========================================================
  if (selectedCourse) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => setSelectedCourseId(null)}
            className="gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Courses
          </Button>

          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => openEditModal(selectedCourse)}
                className="gap-1.5"
              >
                <Edit3 className="h-4 w-4" />
                Edit / Assign Teacher
              </Button>

              <Button
                type="button"
                onClick={() => {
                  setSelectedStudent(null);
                  setEnrollSearch("");
                  setDetailError("");
                  setEnrollModalOpen(true);
                }}
                className="gap-1.5 bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]"
              >
                <UserPlus className="h-4 w-4" />
                Enroll Students
              </Button>

              <DeleteConfirmPopover
                label="course"
                onConfirm={() => handleDeleteCourse(selectedCourse.id)}
              />
            </div>
          )}
        </div>

        {detailError && (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
          >
            {detailError}
          </p>
        )}

        {/* Course Header Card */}
        <Card className="border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none">
          <CardContent className="p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-[var(--color-primary)] text-white">
                    {selectedCourse.course_code}
                  </Badge>
                  <Badge variant="outline">
                    {selectedCourse.dept_code || selectedCourse.dept_name}
                  </Badge>
                  <Badge variant="secondary">
                    Semester {selectedCourse.semester} · Section{" "}
                    {selectedCourse.section || "A"}
                  </Badge>
                </div>
                <h1 className="text-xl font-extrabold tracking-tight text-[var(--color-text-main)] sm:text-2xl">
                  {selectedCourse.title}
                </h1>
              </div>

              <div className="flex items-center gap-3 self-start rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-main)] px-4 py-2.5 sm:self-center">
                <BookOpen className="h-5 w-5 text-[var(--color-primary)]" />
                <div>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Credit Hours
                  </p>
                  <p className="text-base font-bold text-[var(--color-text-main)]">
                    {selectedCourse.credit_hours} Credits
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Teacher & Class Strength Grid */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card className="border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                <UserCheck className="h-4 w-4 text-[var(--color-primary)]" />
                Course Instructor
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-1">
              {assignedTeacher ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-main)] p-3.5">
                  {assignedTeacher.id ? (
                    <FacultyLink
                      id={assignedTeacher.id}
                      name={assignedTeacher.name}
                      employeeId={assignedTeacher.employee_id}
                      avatarUrl={assignedTeacher.avatar_url}
                    />
                  ) : (
                    <div className="flex items-center gap-3">
                      <UserAvatar name={assignedTeacher.name} size="md" />
                      <div>
                        <p className="text-sm font-semibold text-[var(--color-text-main)]">
                          {assignedTeacher.name}
                        </p>
                        <p className="text-xs text-[var(--color-text-muted)]">
                          Assigned Faculty
                        </p>
                      </div>
                    </div>
                  )}
                  <Badge variant="outline">Instructor</Badge>
                </div>
              ) : (
                <div className="flex items-center justify-between rounded-xl border border-dashed border-[var(--color-border)] p-4">
                  <p className="text-sm text-[var(--color-text-muted)]">
                    No teacher assigned yet.
                  </p>
                  {isAdmin && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openEditModal(selectedCourse)}
                    >
                      Assign Teacher
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                <Users className="h-4 w-4 text-[var(--color-primary)]" />
                Class Strength &amp; Seats
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-1">
              <div className="flex items-center justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-main)] p-3.5">
                <div>
                  <p className="text-2xl font-extrabold text-[var(--color-primary)]">
                    {enrollments.length}{" "}
                    <span className="text-sm font-normal text-[var(--color-text-muted)]">
                      / {selectedCourse.max_seats || 50} seats
                    </span>
                  </p>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Registered Students in Section {selectedCourse.section || "A"}
                  </p>
                </div>
                <GraduationCap className="h-8 w-8 text-[var(--color-primary)]/40" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Course Outline & Teaching Materials */}
        <Card className="border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none">
          <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-bold">
                <FileText className="h-4 w-4 text-[var(--color-primary)]" />
                Course Outline &amp; Teaching Materials ({materials.length})
              </CardTitle>
              <p className="text-xs text-[var(--color-text-muted)]">
                Weekly topics, syllabus breakdown, and downloadable lecture files.
              </p>
            </div>

            {canManageMaterials && (
              <Button
                type="button"
                onClick={() => {
                  setMaterialForm(emptyMaterialForm);
                  setDetailError("");
                  setMaterialModalOpen(true);
                }}
                className="w-full gap-1.5 bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] sm:w-auto"
              >
                <Upload className="h-4 w-4" />
                Upload Syllabus / File
              </Button>
            )}
          </CardHeader>

          <CardContent>
            {materials.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--color-border)] py-8 text-center">
                <p className="text-sm font-medium text-[var(--color-text-main)]">
                  No syllabus or study material uploaded yet.
                </p>
                <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                  {canManageMaterials
                    ? 'Click "Upload Syllabus / File" to share weekly course topics and handouts.'
                    : "Uploaded lecture files and course outlines will appear here for download."}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)]">
                {materials.map((mat) => (
                  <div
                    key={mat.id}
                    className="flex flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-sm font-semibold text-[var(--color-text-main)]">
                        {mat.title}
                      </p>
                      {mat.description && (
                        <p className="line-clamp-2 text-xs text-[var(--color-text-muted)]">
                          {mat.description}
                        </p>
                      )}
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {mat.file_name}
                        {mat.uploader_name ? ` · Uploaded by ${mat.uploader_name}` : ""}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <a
                        href={mat.file_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={mat.file_name}
                      >
                        <Button type="button" size="sm" variant="outline" className="gap-1.5">
                          <Download className="h-3.5 w-3.5" />
                          Download
                        </Button>
                      </a>

                      {canManageMaterials && (
                        <DeleteConfirmPopover
                          label="file"
                          onConfirm={() => handleDeleteMaterial(mat.id)}
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Enrolled Students Roster */}
        <Card className="border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none">
          <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="text-base font-bold">
              Enrolled Students ({enrollments.length})
            </CardTitle>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
              <Input
                placeholder="Search enrolled student..."
                className="h-9 pl-9 text-sm"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
              />
            </div>
          </CardHeader>

          <CardContent>
            {loadingDetail ? (
              <div className="flex items-center justify-center py-10 text-sm text-[var(--color-text-muted)]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading class roster...
              </div>
            ) : filteredEnrollments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--color-border)] py-10 text-center">
                <p className="text-sm font-medium text-[var(--color-text-main)]">
                  No students enrolled in this course yet.
                </p>
                <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                  {isAdmin
                    ? 'Click "Enroll Students" above to register individual students or the entire section.'
                    : "Students will appear here once registered."}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)]">
                {filteredEnrollments.map((item, idx) => {
                  const sid = item.student_id || item.id;
                  const sName = item.student_name || item.name || "Student";
                  const matchedStudent = students.find(
                    (st) => Number(st.id) === Number(sid)
                  );
                  const studentAvatar =
                    item.avatar_url || matchedStudent?.avatar_url || "";

                  return (
                    <div
                      key={item.enrollment_id || `${sid}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 transition-colors hover:bg-[var(--color-bg-main)]"
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-6 text-xs font-semibold text-[var(--color-text-muted)]">
                          {idx + 1}.
                        </span>
                        <StudentLink
                          id={sid}
                          name={sName}
                          rollNumber={item.roll_number}
                          avatarUrl={studentAvatar}
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        {item.roll_number && (
                          <Badge variant="secondary" className="font-mono text-xs">
                            {item.roll_number}
                          </Badge>
                        )}
                        <Badge variant="outline" className="text-xs">
                          {item.status || "Enrolled"}
                        </Badge>
                        {isAdmin && (
                          <DeleteConfirmPopover
                            label="enrollment"
                            onConfirm={() => handleDropStudent(sid)}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Admin: Edit Course Modal */}
        <CourseFormDialog
          open={courseModalOpen}
          onOpenChange={setCourseModalOpen}
          editing={editingCourse}
          form={courseForm}
          setForm={setCourseForm}
          departments={departments}
          faculty={faculty}
          allCourses={courses}
          saving={savingCourse}
          error={detailError}
          onSubmit={saveCourseForm}
        />

        {/* Admin: Enroll Student Modal (Individual Search + 1-Click Section Batch Enroll) */}
        <Dialog open={enrollModalOpen} onOpenChange={setEnrollModalOpen}>
          <DialogContent className="w-[95vw] rounded-xl sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Enroll Students</DialogTitle>
              <DialogDescription>
                Enroll the full Section {selectedCourse.section || "A"} cohort or search an individual student for{" "}
                {selectedCourse.course_code}.
              </DialogDescription>
            </DialogHeader>

            {/* SMIU Program Office 1-Click Batch Section Enrollment */}
            {sectionCohortStudents.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-primary)]/30 bg-[var(--color-primary)]/5 p-3">
                <div>
                  <p className="text-xs font-bold text-[var(--color-text-main)]">
                    Batch Enroll Section {selectedCourse.section || "A"} Cohort
                  </p>
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {sectionCohortStudents.length} unenrolled students in{" "}
                    {selectedCourse.dept_code || "Dept"} Sem {selectedCourse.semester} Sec{" "}
                    {selectedCourse.section || "A"}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={batchEnrolling}
                  onClick={handleBatchEnrollSection}
                  className="bg-[var(--color-primary)] text-xs text-white hover:bg-[var(--color-primary-hover)]"
                >
                  {batchEnrolling ? (
                    <>
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      Enrolling All...
                    </>
                  ) : (
                    `Enroll All (${sectionCohortStudents.length})`
                  )}
                </Button>
              </div>
            )}

            <form id="enroll-student-form" onSubmit={handleEnrollStudent} className="space-y-3">
              {selectedStudent ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-primary)] bg-[var(--color-primary)]/5 p-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <UserAvatar
                      name={selectedStudent.name}
                      avatarUrl={selectedStudent.avatar_url}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--color-text-main)]">
                        {selectedStudent.name}
                      </p>
                      <p className="truncate font-mono text-xs text-[var(--color-text-muted)]">
                        {selectedStudent.roll_number} · {selectedStudent.dept_code || "SMIU"} · Sem{" "}
                        {selectedStudent.semester}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setSelectedStudent(null);
                      setEnrollSearch("");
                    }}
                    aria-label="Clear selected student"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
                    <Input
                      autoFocus
                      placeholder="Type roll number or student name..."
                      className="h-10 pl-9 text-sm"
                      value={enrollSearch}
                      onChange={(e) => setEnrollSearch(e.target.value)}
                    />
                  </div>

                  <div className="max-h-52 divide-y divide-[var(--color-border)] overflow-y-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-main)]">
                    {suggestedStudents.length === 0 ? (
                      <p className="p-4 text-center text-xs text-[var(--color-text-muted)]">
                        No matching unenrolled students found.
                      </p>
                    ) : (
                      suggestedStudents.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setSelectedStudent(s)}
                          className="flex w-full items-center justify-between gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-[var(--color-bg-card)]"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <UserAvatar
                              name={s.name}
                              avatarUrl={s.avatar_url}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-[var(--color-text-main)]">
                                {s.name}
                              </p>
                              <p className="truncate font-mono text-xs text-[var(--color-text-muted)]">
                                {s.roll_number} · {s.dept_code || "SMIU"} · Sem {s.semester}
                              </p>
                            </div>
                          </div>
                          <Check className="h-4 w-4 shrink-0 text-[var(--color-primary)] opacity-60" />
                        </button>
                      ))
                    )}
                  </div>
                </>
              )}
            </form>

            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline">Cancel</Button>} />
              <Button
                form="enroll-student-form"
                type="submit"
                disabled={enrollingStudent || !selectedStudent}
                className="bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]"
              >
                {enrollingStudent ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Enrolling...
                  </>
                ) : (
                  "Enroll Selected Student"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Upload Syllabus / Course Material Modal */}
        <Dialog open={materialModalOpen} onOpenChange={setMaterialModalOpen}>
          <DialogContent className="w-[95vw] rounded-xl sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Upload Course Outline / Material</DialogTitle>
              <DialogDescription>
                Add syllabus, weekly lecture plan, or notes for{" "}
                {selectedCourse.course_code}.
              </DialogDescription>
            </DialogHeader>

            <form
              id="upload-material-form"
              onSubmit={handleUploadMaterial}
              className="space-y-3"
            >
              <div className="space-y-1">
                <Label>Topic / Document Title</Label>
                <Input
                  required
                  placeholder="e.g. Complete Semester Syllabus & Weekly Plan"
                  value={materialForm.title}
                  onChange={(e) =>
                    setMaterialForm({ ...materialForm, title: e.target.value })
                  }
                />
              </div>

              <div className="space-y-1">
                <Label>Topics Covered (Optional)</Label>
                <textarea
                  rows={2}
                  placeholder="Week 1-4: Arrays, Linked Lists, Stacks..."
                  value={materialForm.description}
                  onChange={(e) =>
                    setMaterialForm({
                      ...materialForm,
                      description: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-1">
                <Label>Attach File (PDF, DOCX, PPTX, Image)</Label>
                <Input
                  type="file"
                  required
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.png,.jpg,.jpeg"
                  onChange={(e) =>
                    setMaterialForm({
                      ...materialForm,
                      file: e.target.files?.[0] || null,
                    })
                  }
                />
              </div>
            </form>

            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline">Cancel</Button>} />
              <Button
                form="upload-material-form"
                type="submit"
                disabled={uploadingMaterial || !materialForm.file}
                className="bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]"
              >
                {uploadingMaterial ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  "Upload File"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // ========================================================
  // MASTER VIEW
  // ========================================================
  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text-main)]">
            {isAdmin
              ? "Course Management"
              : isFaculty
              ? "My Assigned Courses"
              : "Course Registration & Catalog"}
          </h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            {isAdmin
              ? "Select a department and semester to manage SMIU course offerings and enrollments."
              : isFaculty
              ? "Select an assigned course to upload syllabus materials and inspect your class roster."
              : "SMIU PeopleSoft CMS Registration · Pay your semester fee voucher to unlock self-enrollment."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {(!isAdmin || selectedDeptFilter) && (
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
              <Input
                placeholder="Search courses..."
                className="h-9 pl-9 text-sm"
                value={courseSearch}
                onChange={(e) => setCourseSearch(e.target.value)}
              />
            </div>
          )}

          {isAdmin && (
            <Button
              type="button"
              onClick={openCreateModal}
              className="w-full gap-1.5 bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] sm:w-auto"
            >
              <Plus className="h-4 w-4" />
              Add Course
            </Button>
          )}
        </div>
      </header>

      {/* ADMIN-ONLY: Cascading Department + Semester Filter Bar */}
      {isAdmin && (
        <Card className="border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none">
          <CardContent className="p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  <Filter className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                  1. Department
                </Label>
                <select
                  className={selectClass}
                  value={selectedDeptFilter}
                  onChange={(e) => {
                    setSelectedDeptFilter(e.target.value);
                    setSelectedSemFilter("");
                  }}
                >
                  <option value="">-- Select Department --</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  2. Semester
                </Label>
                <select
                  className={selectClass}
                  disabled={!selectedDeptFilter}
                  value={selectedSemFilter}
                  onChange={(e) => setSelectedSemFilter(e.target.value)}
                >
                  <option value="">All Semesters</option>
                  {Array.from({ length: 8 }, (_, i) => String(i + 1)).map(
                    (sem) => (
                      <option key={sem} value={sem}>
                        Semester {sem}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div className="flex items-end">
                {selectedDeptFilter ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setSelectedDeptFilter("");
                      setSelectedSemFilter("");
                      setCourseSearch("");
                    }}
                    className="w-full sm:w-auto"
                  >
                    Clear Filter
                  </Button>
                ) : (
                  <p className="pb-2 text-xs text-[var(--color-text-muted)]">
                    Choose a department to load its courses.
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* STUDENT-ONLY: SMIU CMS Semester Summary & Fee Clearance Banner */}
      {isStudent && registration && (
        <Card className="border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none">
          <CardContent className="p-4">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex flex-wrap items-center gap-2.5">
                <Badge variant="outline" className="text-xs">
                  Allotted Section: {registration.student_section || "A"}
                </Badge>
                <Badge variant="secondary" className="font-mono text-xs">
                  Credits: {studentCreditsUsed} / {maxAllowedCredits}
                </Badge>
                {registration.is_unlocked ? (
                  <Badge className="gap-1 bg-emerald-600 text-xs text-white">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Fee Cleared · Registration Open
                  </Badge>
                ) : (
                  <Badge variant="destructive" className="gap-1 text-xs">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Financial Hold · Fee Unpaid
                  </Badge>
                )}
              </div>

              {!registration.is_unlocked && (
                <a href="/fees">
                  <Button
                    size="sm"
                    className="w-full bg-amber-600 text-white hover:bg-amber-700 sm:w-auto"
                  >
                    Pay Semester Fee Voucher
                  </Button>
                </a>
              )}
            </div>

            {!registration.is_unlocked && (
              <p className="mt-2.5 flex items-center gap-1.5 text-xs text-amber-800">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                Per SMIU CMS policy, clear your semester fee voucher to unlock self-enrollment and course materials.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {successMsg && (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800"
        >
          {successMsg}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      {/* ADMIN PROMPT WHEN NO DEPARTMENT IS SELECTED YET */}
      {isAdmin && !selectedDeptFilter ? (
        <div className="rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-bg-card)] p-10 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-[var(--color-primary)]/50" />
          <p className="mt-2 text-sm font-semibold text-[var(--color-text-main)]">
            Select a Department to View Courses
          </p>
          <p className="mt-1 text-xs text-[var(--color-text-muted)]">
            Choose any SMIU department from the dropdown above, then optionally narrow down by semester.
          </p>
        </div>
      ) : (
        /* Course Cards Grid */
        <div className="grid gap-3 sm:grid-cols-2">
          {filteredCourses.map((c) => {
            const studentEnrolled = !isStudent || Number(c.is_enrolled) === 1;
            const feePaid = Boolean(registration?.is_unlocked);
            const eligInfo = eligibilityByCourseId.get(Number(c.id));
            const assignedSection = String(
              registration?.student_section || "A"
            ).toUpperCase();
            const courseSection = String(c.section || "A").toUpperCase();
            const wrongSection =
              isStudent &&
              !studentEnrolled &&
              (eligInfo?.section_locked || courseSection !== assignedSection);
            const prereqBlocked =
              isStudent && !studentEnrolled && Boolean(eligInfo?.prerequisite_blocked);
            const creditOverflow =
              isStudent &&
              !studentEnrolled &&
              studentCreditsUsed + Number(c.credit_hours || 0) > maxAllowedCredits;

            return (
              <Card
                key={c.id}
                role={studentEnrolled ? "button" : undefined}
                tabIndex={studentEnrolled ? 0 : undefined}
                onClick={() => {
                  if (studentEnrolled) {
                    setError("");
                    setSelectedCourseId(c.id);
                  } else if (!feePaid) {
                    setError(
                      "Financial Hold: Pay your semester fee voucher first to enroll and enter this course."
                    );
                  } else if (wrongSection) {
                    setError(
                      `Section Restricted: You are allotted to Section ${assignedSection} and cannot enter Section ${courseSection}.`
                    );
                  } else {
                    setError(
                      "Click 'Enroll Now' on this course to register and unlock its syllabus and class roster."
                    );
                  }
                }}
                onKeyDown={(e) => {
                  if (studentEnrolled && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    setSelectedCourseId(c.id);
                  }
                }}
                className={`border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none transition-all duration-200 ${
                  studentEnrolled
                    ? "group cursor-pointer hover:-translate-y-0.5 hover:border-[var(--color-primary)]"
                    : "opacity-90"
                }`}
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p
                          className={`truncate font-semibold text-[var(--color-text-main)] ${
                            studentEnrolled
                              ? "group-hover:text-[var(--color-primary)]"
                              : ""
                          }`}
                        >
                          {c.course_code} · {c.title}
                        </p>

                        {isStudent &&
                          (studentEnrolled ? (
                            <Badge className="bg-[var(--color-primary)] text-[10px] text-white">
                              Enrolled
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="gap-1 border-amber-300 bg-amber-50 text-[10px] text-amber-700"
                            >
                              <Lock className="h-3 w-3" />
                              Locked
                            </Badge>
                          ))}
                      </div>

                      <p className="mt-0.5 truncate text-sm text-[var(--color-text-muted)]">
                        {c.dept_code || c.dept_name} · Semester {c.semester} ·
                        Section {c.section || "A"}
                      </p>
                      <p className="mt-1 truncate text-xs text-[var(--color-text-muted)]">
                        Instructor: {c.teacher_name || "Unassigned"}
                      </p>

                      {/* SMIU Student Registration Controls on Unenrolled Courses */}
                      {isStudent && !studentEnrolled && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {!feePaid ? (
                            <a
                              href="/fees"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                            >
                              <Lock className="h-3.5 w-3.5" />
                              Pay Fee to Enroll
                            </a>
                          ) : wrongSection ? (
                            <Badge variant="secondary" className="text-[11px]">
                              Allotted to Section {assignedSection} Only
                            </Badge>
                          ) : prereqBlocked ? (
                            <Badge variant="destructive" className="text-[11px]">
                              Prerequisite Course Required
                            </Badge>
                          ) : creditOverflow ? (
                            <Badge variant="secondary" className="text-[11px]">
                              Exceeds {maxAllowedCredits} Credit Limit
                            </Badge>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              disabled={busy === c.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                register(c);
                              }}
                              className="h-8 bg-[var(--color-primary)] text-xs text-white hover:bg-[var(--color-primary-hover)]"
                            >
                              {busy === c.id ? "Enrolling..." : "Enroll Now"}
                            </Button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-sm font-medium text-[var(--color-text-muted)]">
                        {c.credit_hours} credits
                      </span>
                      {studentEnrolled ? (
                        <ChevronRight className="h-4 w-4 text-[var(--color-text-muted)] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[var(--color-primary)]" />
                      ) : (
                        <Lock className="h-4 w-4 text-amber-600" />
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {!loadingList && filteredCourses.length === 0 && (
            <div className="rounded-xl border border-dashed border-[var(--color-border)] p-8 text-center text-sm text-[var(--color-text-muted)] sm:col-span-2">
              {isAdmin
                ? "No courses found for the selected department and semester."
                : isFaculty
                ? "No courses have been assigned to you yet."
                : "No courses found for your department."}
            </div>
          )}
        </div>
      )}

      {/* Admin: Create Course Modal */}
      <CourseFormDialog
        open={courseModalOpen}
        onOpenChange={setCourseModalOpen}
        editing={editingCourse}
        form={courseForm}
        setForm={setCourseForm}
        departments={departments}
        faculty={faculty}
        allCourses={courses}
        saving={savingCourse}
        error={error}
        onSubmit={saveCourseForm}
      />
    </div>
  );
}

function CourseFormDialog({
  open,
  onOpenChange,
  editing,
  form,
  setForm,
  departments,
  faculty,
  allCourses,
  saving,
  error,
  onSubmit,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] rounded-xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {editing ? "Edit Course & Instructor" : "Add New Course"}
          </DialogTitle>
          <DialogDescription>
            Configure SMIU course catalog details, prerequisite, and instructor.
          </DialogDescription>
        </DialogHeader>

        <form
          id="course-crud-form"
          onSubmit={onSubmit}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          <div className="space-y-1">
            <Label>Course Code</Label>
            <Input
              required
              placeholder="CS-301"
              value={form.course_code}
              onChange={(e) =>
                setForm({ ...form, course_code: e.target.value })
              }
            />
          </div>

          <div className="space-y-1">
            <Label>Credit Hours</Label>
            <Input
              type="number"
              min="1"
              max="6"
              required
              value={form.credit_hours}
              onChange={(e) =>
                setForm({ ...form, credit_hours: e.target.value })
              }
            />
          </div>

          <div className="space-y-1 sm:col-span-2">
            <Label>Course Title</Label>
            <Input
              required
              placeholder="Data Structures & Algorithms"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>

          <div className="space-y-1">
            <Label>Department</Label>
            <select
              required
              className={selectClass}
              value={form.department_id}
              onChange={(e) =>
                setForm({ ...form, department_id: e.target.value })
              }
            >
              <option value="">Select department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} - {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label>Semester</Label>
            <select
              className={selectClass}
              value={form.semester}
              onChange={(e) => setForm({ ...form, semester: e.target.value })}
            >
              {Array.from({ length: 8 }, (_, i) => String(i + 1)).map((sem) => (
                <option key={sem} value={sem}>
                  Semester {sem}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label>Section</Label>
            <select
              className={selectClass}
              value={form.section}
              onChange={(e) => setForm({ ...form, section: e.target.value })}
            >
              {["A", "B", "C", "D"].map((sec) => (
                <option key={sec} value={sec}>
                  Section {sec}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label>Assigned Teacher</Label>
            <select
              className={selectClass}
              value={form.faculty_id}
              onChange={(e) => setForm({ ...form, faculty_id: e.target.value })}
            >
              <option value="">Unassigned</option>
              {faculty.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.dept_code || "Faculty"})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1 sm:col-span-2">
            <Label>Prerequisite Course (Optional)</Label>
            <select
              className={selectClass}
              value={form.prerequisite_course_id}
              onChange={(e) =>
                setForm({ ...form, prerequisite_course_id: e.target.value })
              }
            >
              <option value="">None</option>
              {allCourses
                .filter((c) => !editing || Number(c.id) !== Number(editing.id))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.course_code} — {c.title}
                  </option>
                ))}
            </select>
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs font-medium text-red-600 sm:col-span-2"
            >
              {error}
            </p>
          )}
        </form>

        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline">Cancel</Button>} />
          <Button
            form="course-crud-form"
            type="submit"
            disabled={saving}
            className="bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]"
          >
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : editing ? (
              "Update Course"
            ) : (
              "Create Course"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
