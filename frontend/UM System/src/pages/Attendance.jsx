import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Camera,
  CameraOff,
  QrCode,
  Search,
  UserRound,
  UserX,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api from "../api/axiosInstance";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const todayStr = () => new Date().toLocaleDateString("en-CA");

export default function Attendance() {
  const { user } = useAuth();
  const isAdmin = user?.role === "Admin";
  const isStudent = user?.role === "Student";

  const [mode, setMode] = useState("manual"); // 'manual' | 'qr'
  const [roleType, setRoleType] = useState("Student"); // Admin: 'Student' | 'Faculty'
  const [status, setStatus] = useState("Auto"); // 'Auto' | 'Present' | 'Late' | 'Absent'
  const [date, setDate] = useState(todayStr);
  const [courseId, setCourseId] = useState("");

  const [students, setStudents] = useState([]);
  const [faculty, setFaculty] = useState([]);
  const [courses, setCourses] = useState([]);
  const [records, setRecords] = useState([]);
  const [facultyRecords, setFacultyRecords] = useState([]);

  const [query, setQuery] = useState("");
  const [qrText, setQrText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [log, setLog] = useState([]);

  // Camera Scanner
  const [camOn, setCamOn] = useState(false);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const lastCodeRef = useRef("");

  async function refresh() {
    const reqs = [api.get("/academics/attendance")];
    if (!isStudent) {
      reqs.push(api.get("/students"), api.get("/courses"));
    }
    if (isAdmin) {
      reqs.push(api.get("/faculty"), api.get("/academics/attendance/faculty"));
    }
    const [att, stu, crs, fac, facAtt] = await Promise.allSettled(reqs);
    if (att?.status === "fulfilled") setRecords(att.value.data || []);
    if (stu?.status === "fulfilled") setStudents(stu.value.data || []);
    if (crs?.status === "fulfilled") {
      const list = crs.value.data || [];
      setCourses(list);
      if (!courseId && list[0]) setCourseId(String(list[0].id));
    }
    if (fac?.status === "fulfilled") setFaculty(fac.value.data || []);
    if (facAtt?.status === "fulfilled")
      setFacultyRecords(facAtt.value.data || []);
  }

  useEffect(() => {
    refresh();
    return () => stopCamera();
  }, []);

  // Strict isolated search: Faculty searches ONLY faculty; Student searches ONLY students
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const list = isAdmin && roleType === "Faculty" ? faculty : students;
    return list
      .filter((x) => {
        const name = String(x.name || "").toLowerCase();
        const id = String(x.roll_number || x.employee_id || "").toLowerCase();
        return name.includes(q) || id.includes(q);
      })
      .slice(0, 6);
  }, [query, roleType, isAdmin, students, faculty]);

  async function submitMark(identifier, method = "Manual") {
    const code = String(identifier || "").trim();
    if (!code || busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const targetRole = !isAdmin
        ? "Student"
        : method === "QR"
          ? "Auto"
          : roleType;
      const { data } = await api.post("/academics/attendance/quick-mark", {
        targetRole,
        identifier: code,
        course_id:
          targetRole === "Student" && courseId ? Number(courseId) : null,
        date,
        status: method === "QR" ? "Auto" : status,
        scan_method: method,
      });

      const p = data.person;
      const role = data.personRole;
      const idStr = p.roll_number || p.employee_id || code;

      setMsg({
        type: "ok",
        text: `${p.name} (${idStr}) marked ${data.record.status}.`,
      });
      setLog((prev) => [
        {
          key: `${Date.now()}-${idStr}`,
          name: p.name,
          idStr,
          role,
          link: role === "Faculty" ? `/faculty/${p.id}` : `/students/${p.id}`,
          status: data.record.status,
          method,
          time: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        },
        ...prev,
      ]);
      setQuery("");
      setQrText("");
      refresh();
    } catch (e) {
      setMsg({
        type: "err",
        text: e.response?.data?.message || "Could not mark attendance.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function markAbsentAll() {
    if (!courseId || busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const { data } = await api.post("/academics/attendance/mark-absent", {
        course_id: Number(courseId),
        date,
      });
      setMsg({
        type: "ok",
        text: `Marked ${data.marked_absent_count || 0} remaining student(s) Absent.`,
      });
      refresh();
    } catch (e) {
      setMsg({
        type: "err",
        text: e.response?.data?.message || "Failed to mark absent.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function startCamera() {
    setMsg(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMsg({
        type: "err",
        text: "Mobile browser requires HTTPS for live camera. Open via https:// or enter ID below.",
      });
      return;
    }
    try {
      let stream;
try {
  stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: "environment" } },
    audio: false,
  });
} catch {
  stream = await navigator.mediaDevices.getUserMedia({
    video: true,
    audio: false,
  });
}
      streamRef.current = stream;
      setCamOn(true);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      if (!window.jsQR) {
        const mod = await import(
          /* @vite-ignore */ "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/+esm"
        ).catch(() => null);
        if (mod?.default) window.jsQR = mod.default;
      }

      const detector =
        "BarcodeDetector" in window
          ? new window.BarcodeDetector({ formats: ["qr_code"] })
          : null;

      const tick = async () => {
        if (!streamRef.current || !videoRef.current) return;
        const v = videoRef.current;
        const c = canvasRef.current;
        if (v.readyState >= 2 && c) {
          let code = "";
          if (window.jsQR) {
            c.width = 480;
            c.height = 360;
            const ctx = c.getContext("2d", { willReadFrequently: true });
            ctx.drawImage(v, 0, 0, c.width, c.height);
            const hit = window.jsQR(
              ctx.getImageData(0, 0, c.width, c.height).data,
              c.width,
              c.height,
            );
            if (hit?.data) code = hit.data.trim();
          } else if (detector) {
            const found = await detector.detect(v).catch(() => []);
            if (found[0]?.rawValue) code = found[0].rawValue.trim();
          }

          if (code && code !== lastCodeRef.current) {
            lastCodeRef.current = code;
            submitMark(code, "QR");
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      setCamOn(false);
      setMsg({
        type: "err",
        text: `Camera error: ${err?.message || "Permission denied"}`,
      });
    }
  }

  function stopCamera() {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    lastCodeRef.current = "";
    setCamOn(false);
  }

  const showFacultyTable =
    isAdmin && mode === "manual" && roleType === "Faculty";

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Attendance</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            {isStudent
              ? "Your daily attendance record."
              : "Search by name/ID or scan SMIU ID card QR."}
          </p>
        </div>

        {!isStudent && (
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-9 w-auto text-xs"
            />
            <Button
              size="sm"
              variant={mode === "manual" ? "default" : "outline"}
              onClick={() => {
                stopCamera();
                setMode("manual");
                setMsg(null);
              }}
            >
              <Search className="mr-1.5 h-3.5 w-3.5" /> Manual Search
            </Button>
            <Button
              size="sm"
              variant={mode === "qr" ? "default" : "outline"}
              onClick={() => {
                setMode("qr");
                setQuery("");
                setMsg(null);
              }}
            >
              <QrCode className="mr-1.5 h-3.5 w-3.5" /> QR Scan
            </Button>
          </div>
        )}
      </div>

      {!isStudent && (
        <Card className="border-[var(--color-border)] shadow-none">
          <CardContent className="space-y-4 p-4">
            {/* MANUAL SEARCH MODE */}
            {mode === "manual" && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {isAdmin && (
                      <select
                        value={roleType}
                        onChange={(e) => {
                          setRoleType(e.target.value);
                          setQuery("");
                          setMsg(null);
                        }}
                        className="h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-3 text-xs font-semibold"
                      >
                        <option value="Student">Students</option>
                        <option value="Faculty">Faculty</option>
                      </select>
                    )}

                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-3 text-xs"
                    >
                      <option value="Auto">Auto (Present / Late)</option>
                      <option value="Present">Present</option>
                      <option value="Late">Late</option>
                      <option value="Absent">Absent</option>
                    </select>
                  </div>

                  {(!isAdmin || roleType === "Student") &&
                    courses.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={courseId}
                          onChange={(e) => setCourseId(e.target.value)}
                          className="h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-2.5 text-xs"
                        >
                          {courses.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.course_code} (Sec {c.section || "A"})
                            </option>
                          ))}
                        </select>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={markAbsentAll}
                          className="h-9 text-xs"
                        >
                          <UserX className="mr-1.5 h-3.5 w-3.5" /> Mark
                          Remaining Absent
                        </Button>
                      </div>
                    )}
                </div>

                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    isAdmin && roleType === "Faculty"
                      ? "Search faculty name or Employee ID..."
                      : "Search student name or Roll Number..."
                  }
                  className="h-10"
                />

                {/* IN-FLOW CLEAN RESULTS (ZERO OVERLAP) */}
                {query.trim() !== "" && (
                  <div className="divide-y divide-[var(--color-border)] rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-main)]">
                    {matches.length > 0 ? (
                      matches.map((p) => {
                        const code = p.roll_number || p.employee_id;
                        return (
                          <div
                            key={code}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <UserRound className="h-4 w-4 shrink-0 text-[var(--color-primary)]" />
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium">
                                  {p.name}
                                </p>
                                <p className="truncate text-xs text-[var(--color-text-muted)]">
                                  {code} · {p.dept_code || "SMIU"}
                                </p>
                              </div>
                            </div>
                            <Button
                              size="sm"
                              disabled={busy}
                              onClick={() => submitMark(code, "Manual")}
                            >
                              Mark {status === "Auto" ? "Attendance" : status}
                            </Button>
                          </div>
                        );
                      })
                    ) : (
                      <p className="px-3.5 py-2.5 text-xs text-[var(--color-text-muted)]">
                        No matching record found.
                      </p>
                    )}
                  </div>
                )}
              </>
            )}

            {/* DIRECT QR SCAN MODE (NO ROLE DROPDOWN) */}
            {mode === "qr" && (
              <div className="space-y-3">
                <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-[var(--color-border)] p-4">
                  <canvas ref={canvasRef} className="hidden" />
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    className={
                      camOn
                        ? "h-52 w-full max-w-xs rounded bg-black object-cover"
                        : "hidden"
                    }
                  />
                  {camOn ? (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={stopCamera}
                    >
                      <CameraOff className="mr-1.5 h-4 w-4" /> Stop Camera
                    </Button>
                  ) : (
                    <Button size="sm" onClick={startCamera}>
                      <Camera className="mr-1.5 h-4 w-4" /> Start Camera Scanner
                    </Button>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitMark(qrText, "QR");
                  }}
                  className="flex gap-2"
                >
                  <Input
                    value={qrText}
                    onChange={(e) => setQrText(e.target.value)}
                    placeholder="Scan ID card QR or enter ID..."
                    className="h-10"
                  />
                  <Button type="submit" disabled={busy || !qrText.trim()}>
                    Scan
                  </Button>
                </form>
              </div>
            )}

            {msg && (
              <p
                className={`rounded-md p-2.5 text-xs font-medium ${msg.type === "err" ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}
              >
                {msg.text}
              </p>
            )}

            {/* CLICKABLE LIVE SESSION LOG */}
            {log.length > 0 && (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>ID</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Time</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {log.map((item) => (
                    <TableRow key={item.key}>
                      <TableCell>
                        <Link
                          to={item.link}
                          className="font-medium text-[var(--color-primary)] hover:underline"
                        >
                          {item.name}
                        </Link>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {item.idStr}
                      </TableCell>
                      <TableCell className="text-xs">{item.role}</TableCell>
                      <TableCell className="text-xs font-semibold">
                        {item.status}
                      </TableCell>
                      <TableCell className="text-xs text-[var(--color-text-muted)]">
                        {item.time}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* SAVED ATTENDANCE HISTORY */}
      <Card className="border-[var(--color-border)] shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">
            {showFacultyTable ? "Faculty Attendance" : "Attendance History"}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>ID</TableHead>
                <TableHead>{showFacultyTable ? "Dept" : "Course"}</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(showFacultyTable ? facultyRecords : records).map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    {showFacultyTable && r.faculty_id ? (
                      <Link
                        to={`/faculty/${r.faculty_id}`}
                        className="font-medium text-[var(--color-primary)] hover:underline"
                      >
                        {r.name}
                      </Link>
                    ) : !isStudent && r.student_id ? (
                      <Link
                        to={`/students/${r.student_id}`}
                        className="font-medium text-[var(--color-primary)] hover:underline"
                      >
                        {r.student_name}
                      </Link>
                    ) : (
                      r.student_name || user?.name
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {r.employee_id || r.roll_number || "—"}
                  </TableCell>
                  <TableCell className="text-xs">
                    {showFacultyTable
                      ? r.department_code
                      : `${r.course_code} — ${r.title}`}
                  </TableCell>
                  <TableCell className="text-xs">
                    {String(r.date || r.attendance_date).slice(0, 10)}
                  </TableCell>
                  <TableCell className="text-xs font-semibold">
                    {r.status}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
