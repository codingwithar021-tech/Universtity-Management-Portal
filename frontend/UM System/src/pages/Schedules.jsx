import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Plus,
  WandSparkles,
  Printer,
  Trash2,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api from "../api/axiosInstance";
import { useDispatch, useSelector } from "react-redux";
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
import "./Schedules.css";

const selectClass =
  "h-9 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 text-sm";
const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const emptySlot = {
  course_id: "",
  day_of_week: "Monday",
  start_time: "09:00",
  end_time: "10:30",
  room_no: "",
  semester_label: "Fall-2026",
};
const emptyExam = {
  course_id: "",
  exam_type: "Midterm",
  exam_date: "",
  start_time: "09:00",
  end_time: "12:00",
  room_no: "",
  invigilator_id: "",
  semester_label: "Fall-2026",
};

export default function Schedules() {
  const { user } = useAuth();
  const isAdmin = user?.role === "Admin";
  const dispatch = useDispatch();
  const { courses, departments, faculty } = useSelector(
    (state) => state.university,
  );
  const [tab, setTab] = useState("timetable");
  const [timetable, setTimetable] = useState([]);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [department, setDepartment] = useState("all");
  const [semester, setSemester] = useState("all");
  const [section, setSection] = useState("all");
  const [room, setRoom] = useState("all");
  const [examType, setExamType] = useState("all");
  const [slotOpen, setSlotOpen] = useState(false);
  const [autoOpen, setAutoOpen] = useState(false);
  const [examOpen, setExamOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [slotForm, setSlotForm] = useState(emptySlot);
  const [examForm, setExamForm] = useState(emptyExam);
  const [autoForm, setAutoForm] = useState({
    department_id: "",
    semester: "1",
    section: "A",
    rooms: "Room-101, Room-102, Lab-1",
    semester_label: "Fall-2026",
  });
  const [autoResult, setAutoResult] = useState(null);
  useEffect(() => {
    dispatch(fetchDashboardData());
  }, [dispatch]);
  async function reload() {
    setLoading(true);
    setError("");
    try {
      const params = { department_id: department, semester, section };
      const [scheduleResult, examResult] = await Promise.all([
        api.get("/schedules/timetable", {
          params: { ...params, room_no: room },
        }),
        api.get("/schedules/exams", {
          params: { ...params, exam_type: examType },
        }),
      ]);
      setTimetable(
        Array.isArray(scheduleResult.data) ? scheduleResult.data : [],
      );
      setExams(Array.isArray(examResult.data) ? examResult.data : []);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load schedules.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    reload();
  }, [department, semester, section, room, examType]);
  const availableRooms = useMemo(
    () => [...new Set(timetable.map((row) => row.room_no).filter(Boolean))],
    [timetable],
  );
  async function saveSlot(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.post("/schedules/timetable", {
        ...slotForm,
        course_id: Number(slotForm.course_id),
      });
      setSlotOpen(false);
      setSlotForm(emptySlot);
      await reload();
    } catch (err) {
      setError(err.response?.data?.message || "Could not add timetable slot.");
    } finally {
      setSaving(false);
    }
  }
  async function runAutoGenerate(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setAutoResult(null);
    try {
      const { data } = await api.post("/schedules/timetable/auto-generate", {
        ...autoForm,
        department_id: Number(autoForm.department_id),
        semester: Number(autoForm.semester),
        rooms: autoForm.rooms
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
      });
      setAutoResult(data);
      await reload();
      setAutoOpen(false);
    } catch (err) {
      setError(
        err.response?.data?.message || "Could not generate a timetable.",
      );
    } finally {
      setSaving(false);
    }
  }
  async function saveExam(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.post("/schedules/exams", {
        ...examForm,
        course_id: Number(examForm.course_id),
        invigilator_id: examForm.invigilator_id
          ? Number(examForm.invigilator_id)
          : null,
      });
      setExamOpen(false);
      setExamForm(emptyExam);
      await reload();
    } catch (err) {
      setError(err.response?.data?.message || "Could not add exam entry.");
    } finally {
      setSaving(false);
    }
  }
  async function removeItem(type, id) {
    try {
      await api.delete(`/schedules/${type}/${id}`);
      await reload();
    } catch (err) {
      setError(
        err.response?.data?.message || "Could not delete schedule entry.",
      );
    }
  }
  const filteredCourses = courses.filter(
    (course) =>
      department === "all" || String(course.department_id) === department,
  );
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-main)]">
            Timetable & Exams
          </h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            View clash-free weekly classes and examination schedules.
          </p>
        </div>
        {isAdmin && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Dialog open={slotOpen} onOpenChange={setSlotOpen}>
              <DialogTrigger
                render={
                  <Button variant="outline" className="w-full sm:w-auto">
                    <Plus className="mr-2 h-4 w-4" />
                    Add Slot
                  </Button>
                }
              />
              <DialogContent className="w-[95vw] sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle>Add timetable slot</DialogTitle>
                  <DialogDescription>
                    Clashes are checked before the schedule is saved.
                  </DialogDescription>
                </DialogHeader>
                <form
                  id="slot-form"
                  onSubmit={saveSlot}
                  className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                >
                  <div className="space-y-1 sm:col-span-2">
                    <Label>Course</Label>
                    <select
                      required
                      className={selectClass}
                      value={slotForm.course_id}
                      onChange={(e) =>
                        setSlotForm({ ...slotForm, course_id: e.target.value })
                      }
                    >
                      <option value="">Choose course</option>
                      {filteredCourses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.course_code} · {c.title} (Sec {c.section || "A"})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Day</Label>
                    <select
                      className={selectClass}
                      value={slotForm.day_of_week}
                      onChange={(e) =>
                        setSlotForm({
                          ...slotForm,
                          day_of_week: e.target.value,
                        })
                      }
                    >
                      {days.map((day) => (
                        <option key={day}>{day}</option>
                      ))}
                    </select>
                  </div>
                  {[
                    ["start_time", "Start time"],
                    ["end_time", "End time"],
                  ].map(([key, label]) => (
                    <div key={key} className="space-y-1">
                      <Label>{label}</Label>
                      <Input
                        required
                        type="time"
                        value={slotForm[key]}
                        onChange={(e) =>
                          setSlotForm({ ...slotForm, [key]: e.target.value })
                        }
                      />
                    </div>
                  ))}
                  <div className="space-y-1">
                    <Label>Room</Label>
                    <Input
                      required
                      value={slotForm.room_no}
                      onChange={(e) =>
                        setSlotForm({ ...slotForm, room_no: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label>Semester label</Label>
                    <Input
                      value={slotForm.semester_label}
                      onChange={(e) =>
                        setSlotForm({
                          ...slotForm,
                          semester_label: e.target.value,
                        })
                      }
                    />
                  </div>
                </form>
                <DialogFooter>
                  <DialogClose
                    render={<Button variant="outline">Cancel</Button>}
                  />
                  <Button form="slot-form" type="submit" disabled={saving}>
                    Save Slot
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <Dialog open={autoOpen} onOpenChange={setAutoOpen}>
              <DialogTrigger
                render={
                  <Button className="w-full sm:w-auto">
                    <WandSparkles className="mr-2 h-4 w-4" />
                    Auto-Generate
                  </Button>
                }
              />
              <DialogContent className="w-[95vw] sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle>Auto-Generate Clash-Free Timetable</DialogTitle>
                  <DialogDescription>
                    Assign unscheduled courses across weekday slots and
                    available rooms.
                  </DialogDescription>
                </DialogHeader>
                <form
                  id="auto-form"
                  onSubmit={runAutoGenerate}
                  className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                >
                  <div className="space-y-1">
                    <Label>Department</Label>
                    <select
                      required
                      className={selectClass}
                      value={autoForm.department_id}
                      onChange={(e) => {
                        setError("");
                        setAutoForm({
                          ...autoForm,
                          department_id: e.target.value,
                        });
                      }}
                    >
                      <option value="">Select department</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.code}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Semester</Label>
                    <select
                      className={selectClass}
                      value={autoForm.semester}
                      onChange={(e) => {
                        setError("");
                        setAutoForm({ ...autoForm, semester: e.target.value });
                      }}
                    >
                      {Array.from({ length: 8 }, (_, i) => String(i + 1)).map(
                        (v) => (
                          <option key={v}>{v}</option>
                        ),
                      )}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Section</Label>
                    <select
                      className={selectClass}
                      value={autoForm.section}
                      onChange={(e) => {
                        setError("");
                        setAutoForm({ ...autoForm, section: e.target.value });
                      }}
                    >
                      {["A", "B", "C", "D"].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Semester label</Label>
                    <Input
                      value={autoForm.semester_label}
                      onChange={(e) => {
                        setError("");
                        setAutoForm({
                          ...autoForm,
                          semester_label: e.target.value,
                        });
                      }}
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label>Rooms (comma separated)</Label>
                    <Input
                      required
                      value={autoForm.rooms}
                      onChange={(e) => {
                        setError("");
                        setAutoForm({ ...autoForm, rooms: e.target.value });
                      }}
                    />
                  </div>
                  {error && (
                    <p
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 sm:col-span-2"
                    >
                      {error}
                    </p>
                  )}
                  {autoResult && (
                    <p className="rounded-lg bg-[var(--color-bg-main)] p-3 text-sm sm:col-span-2">
                      Generated {autoResult.created_count} timetable slots.
                    </p>
                  )}
                </form>
                <DialogFooter>
                  <DialogClose
                    render={<Button variant="outline">Close</Button>}
                  />
                  <Button form="auto-form" type="submit" disabled={saving}>
                    Generate Timetable
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <Dialog open={examOpen} onOpenChange={setExamOpen}>
              <DialogTrigger
                render={
                  <Button variant="outline" className="w-full sm:w-auto">
                    <Plus className="mr-2 h-4 w-4" />
                    Add Exam Entry
                  </Button>
                }
              />
              <DialogContent className="w-[95vw] sm:max-w-xl">
                <DialogHeader>
                  <DialogTitle>Add exam date sheet entry</DialogTitle>
                  <DialogDescription>
                    Room, invigilator, and section clashes are checked before
                    saving.
                  </DialogDescription>
                </DialogHeader>
                <form
                  id="exam-form"
                  onSubmit={saveExam}
                  className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                >
                  <div className="space-y-1 sm:col-span-2">
                    <Label>Course</Label>
                    <select
                      required
                      className={selectClass}
                      value={examForm.course_id}
                      onChange={(e) =>
                        setExamForm({ ...examForm, course_id: e.target.value })
                      }
                    >
                      <option value="">Choose course</option>
                      {filteredCourses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.course_code} · {c.title} (Sec {c.section || "A"})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Exam type</Label>
                    <select
                      className={selectClass}
                      value={examForm.exam_type}
                      onChange={(e) =>
                        setExamForm({ ...examForm, exam_type: e.target.value })
                      }
                    >
                      <option>Midterm</option>
                      <option>Final</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Date</Label>
                    <Input
                      required
                      type="date"
                      value={examForm.exam_date}
                      onChange={(e) =>
                        setExamForm({ ...examForm, exam_date: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Start time</Label>
                    <Input
                      required
                      type="time"
                      value={examForm.start_time}
                      onChange={(e) =>
                        setExamForm({ ...examForm, start_time: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>End time</Label>
                    <Input
                      required
                      type="time"
                      value={examForm.end_time}
                      onChange={(e) =>
                        setExamForm({ ...examForm, end_time: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Room</Label>
                    <Input
                      required
                      value={examForm.room_no}
                      onChange={(e) =>
                        setExamForm({ ...examForm, room_no: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Invigilator</Label>
                    <select
                      className={selectClass}
                      value={examForm.invigilator_id}
                      onChange={(e) =>
                        setExamForm({
                          ...examForm,
                          invigilator_id: e.target.value,
                        })
                      }
                    >
                      <option value="">Unassigned</option>
                      {faculty.map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.name} · {person.employee_id}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label>Semester label</Label>
                    <Input
                      value={examForm.semester_label}
                      onChange={(e) =>
                        setExamForm({
                          ...examForm,
                          semester_label: e.target.value,
                        })
                      }
                    />
                  </div>
                </form>
                <DialogFooter>
                  <DialogClose
                    render={<Button variant="outline">Cancel</Button>}
                  />
                  <Button form="exam-form" type="submit" disabled={saving}>
                    Save Exam
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        )}
      </div>
      <div
        role="tablist"
        className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "timetable"}
          onClick={() => setTab("timetable")}
          className={`rounded-lg px-3 py-2 text-sm font-semibold ${tab === "timetable" ? "bg-[var(--color-primary)] text-white" : "text-[var(--color-text-muted)]"}`}
        >
          Weekly Class Timetable
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "exams"}
          onClick={() => setTab("exams")}
          className={`rounded-lg px-3 py-2 text-sm font-semibold ${tab === "exams" ? "bg-[var(--color-primary)] text-white" : "text-[var(--color-text-muted)]"}`}
        >
          Exam Date Sheet
        </button>
      </div>
      <Card className="border-[var(--color-border)] shadow-none">
        <CardContent className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <select
            aria-label="Department filter"
            className={selectClass}
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
          >
            <option value="all">All departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code}
              </option>
            ))}
          </select>
          <select
            aria-label="Semester filter"
            className={selectClass}
            value={semester}
            onChange={(e) => setSemester(e.target.value)}
          >
            <option value="all">All semesters</option>
            {Array.from({ length: 8 }, (_, i) => String(i + 1)).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <select
            aria-label="Section filter"
            className={selectClass}
            value={section}
            onChange={(e) => setSection(e.target.value)}
          >
            <option value="all">All sections</option>
            {["A", "B", "C", "D"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          {tab === "timetable" ? (
            <select
              aria-label="Room filter"
              className={selectClass}
              value={room}
              onChange={(e) => setRoom(e.target.value)}
            >
              <option value="all">All rooms</option>
              {availableRooms.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          ) : (
            <>
              <select
                aria-label="Exam type filter"
                className={selectClass}
                value={examType}
                onChange={(e) => setExamType(e.target.value)}
              >
                <option value="all">All exam types</option>
                <option>Midterm</option>
                <option>Final</option>
              </select>
              <span className="hidden lg:block" />
            </>
          )}
        </CardContent>
      </Card>
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}
      <div className="flex justify-end">
        <Button variant="outline" onClick={() => window.print()}>
          <Printer className="mr-2 h-4 w-4" />
          Print {tab === "timetable" ? "Timetable" : "Date Sheet"}
        </Button>
      </div>
      <div
        id="schedule-print-area"
        className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-3 sm:p-5"
      >
        {tab === "timetable" ? (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Day</TableHead>
                  <TableHead>Time</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Section</TableHead>
                  <TableHead>Room</TableHead>
                  <TableHead>Faculty</TableHead>
                  {isAdmin && <TableHead>Action</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {timetable.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.day_of_week}</TableCell>
                    <TableCell>
                      {String(row.start_time).slice(0, 5)}–
                      {String(row.end_time).slice(0, 5)}
                    </TableCell>
                    <TableCell>
                      <b>{row.course_code}</b> · {row.course_title}
                      <div className="text-xs text-[var(--color-text-muted)]">
                        {row.department_code} · Semester {row.semester}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{row.section}</Badge>
                    </TableCell>
                    <TableCell>{row.room_no}</TableCell>
                    <TableCell>{row.faculty_name || "Unassigned"}</TableCell>
                    {isAdmin && (
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label="Delete timetable slot"
                          onClick={() => removeItem("timetable", row.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
                {!loading && !timetable.length && (
                  <TableRow>
                    <TableCell
                      colSpan={isAdmin ? 7 : 6}
                      className="h-20 text-center text-[var(--color-text-muted)]"
                    >
                      No timetable slots found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Time</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Section</TableHead>
                  <TableHead>Room</TableHead>
                  <TableHead>Invigilator</TableHead>
                  {isAdmin && <TableHead>Action</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {exams.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      {new Date(
                        `${String(row.exam_date).slice(0, 10)}T00:00:00`,
                      ).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      {String(row.start_time).slice(0, 5)}–
                      {String(row.end_time).slice(0, 5)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          row.exam_type === "Final"
                            ? "destructive"
                            : "secondary"
                        }
                      >
                        {row.exam_type}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <b>{row.course_code}</b> · {row.course_title}
                    </TableCell>
                    <TableCell>
                      {row.department_code} · {row.semester} · {row.section}
                    </TableCell>
                    <TableCell>{row.room_no}</TableCell>
                    <TableCell>
                      {row.invigilator_name || "Unassigned"}
                    </TableCell>
                    {isAdmin && (
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label="Delete exam entry"
                          onClick={() => removeItem("exams", row.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
                {!loading && !exams.length && (
                  <TableRow>
                    <TableCell
                      colSpan={isAdmin ? 8 : 7}
                      className="h-20 text-center text-[var(--color-text-muted)]"
                    >
                      No exam entries found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}
