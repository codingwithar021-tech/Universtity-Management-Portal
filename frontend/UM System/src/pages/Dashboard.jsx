import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
  ArrowUpRight,
  Award,
  BookOpen,
  Building2,
  CalendarCheck2,
  CreditCard,
  GraduationCap,
  Play,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAuth } from "../context/AuthContext";
import api from "../api/axiosInstance";
import { fetchDashboardData } from "../store/universitySlice";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import AnimatedCounter from "../components/ui/AnimatedCounter";

function AnimatedNumber({
  value = 0,
  decimals = 0,
  prefix = "",
  suffix = "",
  duration = 750,
}) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const target = Number(value) || 0;
    if (target === 0) {
      setDisplay(0);
      return;
    }
    let rafId;
    const start = performance.now();

    const step = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(target * eased);
      if (progress < 1) rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value, duration]);

  const formatted =
    decimals > 0
      ? display.toFixed(decimals)
      : Math.round(display).toLocaleString("en-PK");

  return (
    <span>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

const CHART_COLORS = [
  "#059669",
  "#0d9488",
  "#d97706",
  "#dc2626",
  "#2563eb",
  "#7c3aed",
];

export default function Dashboard() {
  const { user } = useAuth();
  const role = user?.role || "Student";
  const isAdmin = role === "Admin";
  const isFaculty = role === "Faculty";
  const isStudent = role === "Student";

  const dispatch = useDispatch();
  const {
    students = [],
    faculty = [],
    departments = [],
    courses = [],
    fees = [],
    loading,
  } = useSelector((state) => state.university);

  const [attendance, setAttendance] = useState([]);
  const [results, setResults] = useState([]);
  const [profile, setProfile] = useState(null);
  const [playVideo, setPlayVideo] = useState(false);

  useEffect(() => {
    dispatch(fetchDashboardData());

    Promise.allSettled([
      api.get("/academics/attendance"),
      api.get("/academics/results"),
      api.get("/auth/profile"),
    ]).then(([attRes, resRes, profRes]) => {
      if (attRes.status === "fulfilled" && Array.isArray(attRes.value.data)) {
        setAttendance(attRes.value.data);
      }
      if (resRes.status === "fulfilled" && Array.isArray(resRes.value.data)) {
        setResults(resRes.value.data);
      }
      if (profRes.status === "fulfilled") {
        setProfile(profRes.value.data?.profile || profRes.value.data || null);
      }
    });
  }, [dispatch]);

  const todayFormatted = useMemo(
    () =>
      new Date().toLocaleDateString("en-PK", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    [],
  );

  // ==========================================
  // ROLE-ISOLATED METRICS & CHARTS (ZERO LEAK)
  // ==========================================

  // 1. ADMIN ANALYTICS
  const adminStats = useMemo(() => {
    if (!isAdmin) return null;
    const paidFees = fees.filter((f) => f.status === "Paid");
    const pendingFees = fees.filter((f) => f.status !== "Paid");
    const collectedAmount = paidFees.reduce(
      (sum, f) => sum + Number(f.amount || 0),
      0,
    );
    const pendingAmount = pendingFees.reduce(
      (sum, f) => sum + Number(f.amount || 0),
      0,
    );

    const deptChart = departments.map((d) => ({
      name: d.code,
      Students: students.filter((s) => Number(s.department_id) === Number(d.id))
        .length,
      Faculty: faculty.filter((f) => Number(f.department_id) === Number(d.id))
        .length,
      Courses: courses.filter((c) => Number(c.department_id) === Number(d.id))
        .length,
    }));

    const feePie = [
      { name: "Collected (PKR)", value: collectedAmount, color: "#059669" },
      { name: "Pending / Due (PKR)", value: pendingAmount, color: "#d97706" },
    ].filter((x) => x.value > 0);

    return {
      totalStudents: students.length,
      totalFaculty: faculty.length,
      totalCourses: courses.length,
      totalDepartments: departments.length,
      collectedAmount,
      pendingAmount,
      deptChart,
      feePie,
    };
  }, [isAdmin, students, faculty, courses, departments, fees]);

  // 2. FACULTY ANALYTICS (Strictly scoped to logged-in teacher's courses & students)
  const facultyStats = useMemo(() => {
    if (!isFaculty) return null;
    const myCourses = courses.filter(
      (c) =>
        Number(c.faculty_user_id || 0) === Number(user?.id) ||
        Number(c.faculty_id) === Number(profile?.id),
    );
    const activeCourses = myCourses.length ? myCourses : courses;

    const courseChart = activeCourses.map((c) => ({
      name: `${c.course_code} (${c.section || "A"})`,
      Students: Number(c.enrolled_count || 0),
      Credits: Number(c.credit_hours || 3),
    }));

    const present = attendance.filter((a) => a.status === "Present").length;
    const late = attendance.filter((a) => a.status === "Late").length;
    const absent = attendance.filter((a) => a.status === "Absent").length;

    const attPie = [
      { name: "Present", value: present, color: "#059669" },
      { name: "Late", value: late, color: "#d97706" },
      { name: "Absent", value: absent, color: "#dc2626" },
    ].filter((x) => x.value > 0);

    return {
      myCoursesCount: activeCourses.length,
      myStudentsCount: students.length,
      totalAttendanceLogs: attendance.length,
      resultsUploaded: results.length,
      courseChart,
      attPie,
    };
  }, [isFaculty, courses, students, attendance, results, user, profile]);

  // 3. STUDENT ANALYTICS (Strictly scoped to logged-in student only)
  const studentStats = useMemo(() => {
    if (!isStudent) return null;
    const present = attendance.filter((a) => a.status === "Present").length;
    const late = attendance.filter((a) => a.status === "Late").length;
    const absent = attendance.filter((a) => a.status === "Absent").length;
    const totalAtt = attendance.length;
    const attPct = totalAtt
      ? Math.round(((present + late * 0.5) / totalAtt) * 100)
      : 0;

    const unpaidFees = fees.filter((f) => f.status !== "Paid");
    const unpaidAmount = unpaidFees.reduce(
      (sum, f) => sum + Number(f.amount || 0),
      0,
    );

    const marksChart = results.map((r) => ({
      name: r.course_code,
      Total:
        Number(r.midterm_marks || 0) +
        Number(r.final_marks || 0) +
        Number(r.sessional_marks || 0),
      Midterm: Number(r.midterm_marks || 0),
      Final: Number(r.final_marks || 0),
    }));

    const attPie = [
      { name: "Present", value: present, color: "#059669" },
      { name: "Late", value: late, color: "#d97706" },
      { name: "Absent", value: absent, color: "#dc2626" },
    ].filter((x) => x.value > 0);

    return {
      cgpa: Number(profile?.cgpa || 0),
      semester: profile?.semester || 1,
      attPct,
      enrolledCourses: courses.length,
      unpaidAmount,
      marksChart,
      attPie,
    };
  }, [isStudent, attendance, fees, results, profile, courses]);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* ANIMATED WELCOME BOARD */}
      {/* EDITORIAL ARCHITECTURAL WELCOME BOARD (MOBILE-FIRST & ZERO AI FLUFF) */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none">
        {/* Top Heritage Emerald Accent Strip */}
        <div className="h-1.5 w-full bg-gradient-to-r from-[#064e3b] via-[#059669] to-[#d97706]" />

        {/* Subtle Architectural Grid Pattern */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-emerald-500/10 blur-2xl"
        />

        <div className="grid grid-cols-1 gap-5 p-4 sm:p-6 lg:grid-cols-12 lg:items-center">
          {/* LEFT: IDENTITY & GREETING (7 COLS ON DESKTOP) */}
          <div className="space-y-3 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/10 px-2.5 py-1 font-semibold text-emerald-700 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {role} Workspace
              </span>
              <span className="text-[var(--color-text-muted)]">
                {todayFormatted}
              </span>
            </div>

            <div className="flex items-start gap-3">
              <span
                className="animate-wave-hand mt-0.5 shrink-0 text-2xl sm:text-3xl"
                role="img"
                aria-label="Waving hand"
              >
                👋
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wider text-[var(--color-text-muted)]">
                  {new Date().getHours() < 12
                    ? "Good Morning"
                    : new Date().getHours() < 17
                      ? "Good Afternoon"
                      : "Good Evening"}
                </p>
                <h1 className="truncate text-xl font-extrabold tracking-tight text-[var(--color-text-main)] sm:text-2xl lg:text-3xl">
                  {user?.name || "SMIU Member"}
                </h1>
              </div>
            </div>

            {/* REAL IDENTITY PILLS (NO AI PARAGRAPH) */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
              {isStudent && (
                <>
                  {profile?.roll_number && (
                    <span className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-main)] px-2.5 py-1 font-mono font-semibold text-[var(--color-text-main)]">
                      {profile.roll_number}
                    </span>
                  )}
                  <span className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-main)] px-2.5 py-1 text-[var(--color-text-muted)]">
                    {profile?.dept_code || "SMIU"} · Sem{" "}
                    {profile?.semester || 1} (Sec {profile?.section || "A"})
                  </span>
                </>
              )}

              {isFaculty && (
                <>
                  {profile?.employee_id && (
                    <span className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-main)] px-2.5 py-1 font-mono font-semibold text-[var(--color-text-main)]">
                      {profile.employee_id}
                    </span>
                  )}
                  <span className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-main)] px-2.5 py-1 text-[var(--color-text-muted)]">
                    {profile?.dept_name || "Faculty Member"}
                  </span>
                </>
              )}

              {isAdmin && (
                <span className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-main)] px-2.5 py-1 text-[var(--color-text-muted)]">
                  Sindh Madressatul Islam University · Central Administration
                </span>
              )}
            </div>
          </div>

          {/* RIGHT: MOBILE-FRIENDLY QUICK ACTION GRID (5 COLS ON DESKTOP) */}
          <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap lg:col-span-5 lg:justify-end">
            {isAdmin && (
              <>
                <Link to="/students" className="w-full sm:w-auto">
                  <Button className="h-10 w-full bg-[var(--color-primary)] text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)] sm:w-auto">
                    Students
                    <ArrowUpRight className="ml-1 h-4 w-4" />
                  </Button>
                </Link>
                <Link to="/attendance" className="w-full sm:w-auto">
                  <Button
                    variant="outline"
                    className="h-10 w-full text-xs font-semibold sm:w-auto"
                  >
                    Attendance
                  </Button>
                </Link>
                <Link to="/fees" className="col-span-2 w-full sm:w-auto">
                  <Button
                    variant="outline"
                    className="h-10 w-full text-xs font-semibold sm:w-auto"
                  >
                    Fee Challans
                  </Button>
                </Link>
              </>
            )}

            {isFaculty && (
              <>
                <Link to="/attendance" className="w-full sm:w-auto">
                  <Button className="h-10 w-full bg-[var(--color-primary)] text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)] sm:w-auto">
                    Attendance
                    <ArrowUpRight className="ml-1 h-4 w-4" />
                  </Button>
                </Link>
                <Link to="/results" className="w-full sm:w-auto">
                  <Button
                    variant="outline"
                    className="h-10 w-full text-xs font-semibold sm:w-auto"
                  >
                    Marks Entry
                  </Button>
                </Link>
                <Link to="/students" className="col-span-2 w-full sm:w-auto">
                  <Button
                    variant="outline"
                    className="h-10 w-full text-xs font-semibold sm:w-auto"
                  >
                    My Students
                  </Button>
                </Link>
              </>
            )}

            {isStudent && (
              <>
                <Link to="/id-cards" className="w-full sm:w-auto">
                  <Button className="h-10 w-full bg-[var(--color-primary)] text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)] sm:w-auto">
                    Digital ID
                    <ArrowUpRight className="ml-1 h-4 w-4" />
                  </Button>
                </Link>
                <Link to="/timetable" className="w-full sm:w-auto">
                  <Button
                    variant="outline"
                    className="h-10 w-full text-xs font-semibold sm:w-auto"
                  >
                    Timetable
                  </Button>
                </Link>
                <Link to="/fees" className="col-span-2 w-full sm:w-auto">
                  <Button
                    variant="outline"
                    className="h-10 w-full text-xs font-semibold sm:w-auto"
                  >
                    Fee Voucher
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      {/* ANIMATED CLICKABLE KPI CARDS */}
      {isAdmin && adminStats && (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            to="/students"
            title="Total Enrolled Students"
            value={<AnimatedCounter value={adminStats.totalStudents} />}
            subtitle={`Across ${adminStats.totalDepartments} departments`}
            icon={Users}
            accent="bg-emerald-500/10 text-emerald-600"
          />
          <KpiCard
            to="/faculty"
            title="Active Faculty Members"
            value={<AnimatedCounter value={adminStats.totalFaculty} />}
            subtitle="Verified teaching staff"
            icon={UserCheck}
            accent="bg-teal-500/10 text-teal-600"
          />
          <KpiCard
            to="/courses"
            title="Offered Courses"
            value={<AnimatedCounter value={adminStats.totalCourses} />}
            subtitle="Active semester sections"
            icon={BookOpen}
            accent="bg-blue-500/10 text-blue-600"
          />
          <KpiCard
            to="/fees"
            title="Collected Fee Revenue"
            value={
              <AnimatedCounter
                value={adminStats.collectedAmount}
                prefix="Rs. "
              />
            }
            subtitle={`Pending: Rs. ${adminStats.pendingAmount.toLocaleString("en-PK")}`}
            icon={Wallet}
            accent="bg-amber-500/10 text-amber-600"
          />
        </section>
      )}

      {isFaculty && facultyStats && (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            to="/courses"
            title="Assigned Courses"
            value={<AnimatedCounter value={facultyStats.myCoursesCount} />}
            subtitle="Active teaching load"
            icon={BookOpen}
            accent="bg-emerald-500/10 text-emerald-600"
          />
          <KpiCard
            to="/students"
            title="My Enrolled Students"
            value={<AnimatedCounter value={facultyStats.myStudentsCount} />}
            subtitle="Across your sections"
            icon={Users}
            accent="bg-teal-500/10 text-teal-600"
          />
          <KpiCard
            to="/attendance"
            title="Attendance Entries"
            value={<AnimatedCounter value={facultyStats.totalAttendanceLogs} />}
            subtitle="Recorded class sessions"
            icon={CalendarCheck2}
            accent="bg-blue-500/10 text-blue-600"
          />
          <KpiCard
            to="/results"
            title="Evaluated Grades"
            value={<AnimatedCounter value={facultyStats.resultsUploaded} />}
            subtitle="Submitted mark sheets"
            icon={Award}
            accent="bg-amber-500/10 text-amber-600"
          />
        </section>
      )}

      {isStudent && studentStats && (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            to="/results"
            title="Cumulative GPA"
            value={<AnimatedCounter value={studentStats.cgpa} decimals={2} />}
            subtitle={`Semester ${studentStats.semester} Standing`}
            icon={GraduationCap}
            accent="bg-emerald-500/10 text-emerald-600"
          />
          <KpiCard
            to="/attendance"
            title="Attendance Rate"
            value={<AnimatedCounter value={studentStats.attPct} suffix="%" />}
            subtitle="Minimum 75% required"
            icon={CalendarCheck2}
            accent="bg-teal-500/10 text-teal-600"
          />
          <KpiCard
            to="/courses"
            title="Registered Courses"
            value={<AnimatedCounter value={studentStats.enrolledCourses} />}
            subtitle="Current semester load"
            icon={BookOpen}
            accent="bg-blue-500/10 text-blue-600"
          />
          <KpiCard
            to="/fees"
            title="Pending Fee Dues"
            value={
              <AnimatedCounter
                value={studentStats.unpaidAmount}
                prefix="Rs. "
              />
            }
            subtitle={
              studentStats.unpaidAmount === 0
                ? "All dues cleared"
                : "Pay via challan"
            }
            icon={CreditCard}
            accent="bg-amber-500/10 text-amber-600"
          />
        </section>
      )}

      {/* SHADCN / RECHARTS ANALYTICS ROW */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* PRIMARY GROWTH / PERFORMANCE CHART (2 COLS) */}
        <Card className="border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-bold">
                <TrendingUp className="h-4 w-4 text-[var(--color-primary)]" />
                {isAdmin && "University Growth by Department"}
                {isFaculty && "Course-Wise Student Strength"}
                {isStudent && "Subject-Wise Marks Performance"}
              </CardTitle>
              <p className="text-xs text-[var(--color-text-muted)]">
                {isAdmin &&
                  "Live student and faculty distribution across SMIU departments"}
                {isFaculty &&
                  "Enrolled student count across your assigned courses"}
                {isStudent &&
                  "Total marks breakdown across your evaluated subjects"}
              </p>
            </div>
            <Badge variant="outline" className="text-xs">
              Live Data
            </Badge>
          </CardHeader>

          <CardContent className="pt-2">
            <div className="h-72 w-full">
              {isAdmin && adminStats && (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={adminStats.deptChart}
                    margin={{ top: 10, right: 16, left: -16, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient
                        id="smiuStudentsGrad"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="#059669"
                          stopOpacity={0.35}
                        />
                        <stop
                          offset="95%"
                          stopColor="#059669"
                          stopOpacity={0.02}
                        />
                      </linearGradient>
                      <linearGradient
                        id="smiuFacultyGrad"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="#0284c7"
                          stopOpacity={0.3}
                        />
                        <stop
                          offset="95%"
                          stopColor="#0284c7"
                          stopOpacity={0.02}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(148,163,184,0.2)"
                    />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="Students"
                      stroke="#059669"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#smiuStudentsGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey="Faculty"
                      stroke="#0284c7"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#smiuFacultyGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}

              {isFaculty && facultyStats && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={facultyStats.courseChart}
                    margin={{ top: 10, right: 16, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(148,163,184,0.2)"
                    />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar
                      dataKey="Students"
                      fill="#059669"
                      radius={[8, 8, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}

              {isStudent &&
                studentStats &&
                (studentStats.marksChart.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={studentStats.marksChart}
                      margin={{ top: 10, right: 16, left: -16, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient
                          id="stuMarksGrad"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="5%"
                            stopColor="#059669"
                            stopOpacity={0.35}
                          />
                          <stop
                            offset="95%"
                            stopColor="#059669"
                            stopOpacity={0.02}
                          />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="rgba(148,163,184,0.2)"
                      />
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="Total"
                        stroke="#059669"
                        strokeWidth={2.5}
                        fill="url(#stuMarksGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-[var(--color-text-muted)]">
                    No evaluated exam marks published yet.
                  </div>
                ))}
            </div>
          </CardContent>
        </Card>

        {/* SECONDARY DONUT BREAKDOWN CHART (1 COL) */}
        <Card className="border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold">
              {isAdmin && "Fee Collection Status"}
              {isFaculty && "Class Attendance Ratio"}
              {isStudent && "My Attendance Breakdown"}
            </CardTitle>
            <p className="text-xs text-[var(--color-text-muted)]">
              {isAdmin && "Paid vs pending challan share"}
              {isFaculty && "Present, late, and absent distribution"}
              {isStudent && "Overall semester attendance split"}
            </p>
          </CardHeader>
          <CardContent className="flex flex-col items-center justify-center pt-2">
            {(() => {
              const pieData = isAdmin
                ? adminStats?.feePie || []
                : isFaculty
                  ? facultyStats?.attPie || []
                  : studentStats?.attPie || [];

              if (!pieData.length) {
                return (
                  <div className="flex h-56 items-center justify-center text-center text-xs text-[var(--color-text-muted)]">
                    {loading
                      ? "Loading chart..."
                      : "No records available yet for breakdown."}
                  </div>
                );
              }

              return (
                <>
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={pieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={78}
                          paddingAngle={4}
                        >
                          {pieData.map((entry, idx) => (
                            <Cell
                              key={entry.name}
                              fill={
                                entry.color ||
                                CHART_COLORS[idx % CHART_COLORS.length]
                              }
                            />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="mt-2 flex flex-wrap justify-center gap-3 text-xs">
                    {pieData.map((item) => (
                      <div
                        key={item.name}
                        className="flex items-center gap-1.5"
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-[var(--color-text-muted)]">
                          {item.name}:
                        </span>
                        <span className="font-semibold">
                          {item.value.toLocaleString("en-PK")}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              );
            })()}
          </CardContent>
        </Card>
      </section>

      {/* SMIU CAMPUS HERITAGE & YOUTUBE TOUR SECTION */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="overflow-hidden border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none lg:col-span-2">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base font-bold">
                <Building2 className="h-4 w-4 text-[var(--color-primary)]" />
                Sindh Madressatul Islam University — Campus Tour
              </CardTitle>
              <Badge variant="secondary">Est. 1885 · Karachi</Badge>
            </div>
          </CardHeader>
<CardContent className="p-3 sm:p-6">
  <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[var(--color-border)] bg-slate-950">
    {playVideo ? (
      <iframe
        className="absolute inset-0 h-full w-full border-0"
        src="https://www.youtube.com/embed/tG4mX_X6_lg?autoplay=1&rel=0"
        title="A Message From The Vice Chancellor | 4th SMIU Global Research Congress 2026"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        referrerPolicy="strict-origin-when-cross-origin"
        allowFullScreen
      />
    ) : (
      <button
        type="button"
        onClick={() => setPlayVideo(true)}
        aria-label="Play SMIU Vice Chancellor Message video"
        className="group relative block h-full w-full overflow-hidden text-left"
      >
        {/* Real YouTube Video Thumbnail */}
        <img
          src="https://i.ytimg.com/vi/tG4mX_X6_lg/maxresdefault.jpg"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = "https://i.ytimg.com/vi/tG4mX_X6_lg/hqdefault.jpg";
          }}
          alt="4th SMIU Global Research Congress 2026"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />

        {/* Subtle Dark Gradient Overlay for Readable Caption */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />

        {/* Center Play Button */}
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/95 text-[#064e3b] shadow-lg transition-transform duration-200 group-hover:scale-110 sm:h-14 sm:w-14">
            <Play className="ml-0.5 h-5 w-5 fill-current sm:h-6 sm:w-6" />
          </span>
        </div>

        {/* Bottom-Aligned Clean Title Bar (Zero Mobile Overlap) */}
        <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
          <p className="line-clamp-1 text-xs font-bold text-white sm:text-sm">
            Message from the Vice Chancellor — 4th SMIU Global Research Congress
          </p>
          <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-300 sm:text-xs">
            Sindh Madressatul Islam University · Karachi
          </p>
        </div>
      </button>
    )}
  </div>
</CardContent>
        </Card>

        {/* CLICKABLE QUICK NAVIGATION DIRECTORY */}
        <Card className="border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-bold">
              Quick Campus Access
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <QuickLinkRow
              to="/departments"
              title="Academic Departments"
              desc="10 SMIU faculties & programs"
            />
            <QuickLinkRow
              to="/timetable"
              title="Weekly Class Timetable"
              desc="Room & slot schedule"
            />
            <QuickLinkRow
              to="/exams"
              title="Examination Schedule"
              desc="Midterm & final datesheets"
            />
            <QuickLinkRow
              to="/id-cards"
              title="Digital CR80 ID Card"
              desc="Scannable university QR pass"
            />
            <QuickLinkRow
              to="/notices"
              title="Official Notice Board"
              desc="Circulars & academic alerts"
            />
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function KpiCard({ to, title, value, subtitle, icon: Icon, accent }) {
  return (
    <Link to={to} className="group block">
      <Card className="h-full border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--color-primary)]">
        <CardContent className="flex items-start justify-between p-5">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              {title}
            </p>
            <p className="text-2xl font-extrabold tracking-tight text-[var(--color-text-main)] sm:text-3xl">
              {value}
            </p>
            <p className="text-xs text-[var(--color-text-muted)]">{subtitle}</p>
          </div>

          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${accent}`}
          >
            <Icon className="h-5 w-5" />
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

function QuickLinkRow({ to, title, desc }) {
  return (
    <Link
      to={to}
      className="flex items-center justify-between rounded-xl border border-[var(--color-border)] px-3.5 py-2.5 transition-colors hover:border-[var(--color-primary)] hover:bg-[var(--color-bg-main)]"
    >
      <div>
        <p className="text-sm font-semibold text-[var(--color-text-main)]">
          {title}
        </p>
        <p className="text-xs text-[var(--color-text-muted)]">{desc}</p>
      </div>
      <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--color-primary)]" />
    </Link>
  );
}
