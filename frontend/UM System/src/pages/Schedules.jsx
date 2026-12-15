import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Clock,
  DoorOpen,
  GraduationCap,
  MapPin,
  Pencil,
  Plus,
  Printer,
  Trash2,
  UserCheck,
  AlertCircle,
  CheckCircle2,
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
  "h-9 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 text-sm text-[var(--color-text-main)] disabled:cursor-not-allowed disabled:opacity-50";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SECTIONS = ["A", "B", "C", "D"];
const ROOM_TYPES = ["Lecture Hall", "Lab", "Seminar Room"];

function formatTime12h(timeStr) {
  if (!timeStr) return "";
  const [hStr, mStr] = String(timeStr).split(":");
  let hours = parseInt(hStr, 10);
  const minutes = mStr || "00";
  const period = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${String(hours).padStart(2, "0")}:${minutes} ${period}`;
}

function getTodayName() {
  const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  return names[new Date().getDay()];
}

const emptySlotForm = {
  department_id: "",
  semester: "1",
  section: "A",
  course_id: "",
  faculty_id: "",
  room_id: "",
  day_of_week: "Monday",
  start_time: "09:00",
  end_time: "10:30",
};

const emptyRoomForm = {
  department_id: "",
  room_number: "",
  room_type: "Lecture Hall",
  capacity: 40,
  is_active: 1,
};

export default function Schedules() {
  const { user } = useAuth();
  const role = user?.role;
  const isAdmin = role === "Admin";
  const isFaculty = role === "Faculty";
  const isStudent = role === "Student";

  const dispatch = useDispatch();
  const { departments } = useSelector((state) => state.university);

  const [adminTab, setAdminTab] = useState("timetable");
  const [timetable, setTimetable] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pageError, setPageError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Admin Timetable Cascading Filters (No search bars)
  const [filterDept, setFilterDept] = useState("");
  const [filterSem, setFilterSem] = useState("");
  const [filterSection, setFilterSection] = useState("");
  const [filterDay, setFilterDay] = useState("");

  // Admin Rooms Filter
  const [roomFilterDept, setRoomFilterDept] = useState("");

  // Faculty / Student Day Filter Pill
  const [selectedDayPill, setSelectedDayPill] = useState("ALL");

  // Timetable Modal State
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState(null);
  const [slotForm, setSlotForm] = useState(emptySlotForm);
  const [slotOptions, setSlotOptions] = useState({ rooms: [], courses: [], faculty: [] });
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [modalError, setModalError] = useState("");
  const [saving, setSaving] = useState(false);
  // Room Modal State
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [editingRoomId, setEditingRoomId] = useState(null);
  const [roomForm, setRoomForm] = useState(emptyRoomForm);
  const [roomModalError, setRoomModalError] = useState("");

  useEffect(() => {
    if (isAdmin) {
      dispatch(fetchDashboardData());
    }
  }, [dispatch, isAdmin]);

  async function loadTimetable() {
    setLoading(true);
    setPageError("");
    try {
      if (isAdmin) {
        const params = {};
        if (filterDept) params.department_id = filterDept;
        if (filterSem) params.semester = filterSem;
        if (filterSection) params.section = filterSection;
        if (filterDay) params.day_of_week = filterDay;
        const { data } = await api.get("/schedules/timetable", { params });
        setTimetable(Array.isArray(data) ? data : []);
      } else {
        const { data } = await api.get("/schedules/my");
        setTimetable(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      setPageError(err.response?.data?.message || "Failed to load timetable.");
    } finally {
      setLoading(false);
    }
  }

  async function loadRooms() {
    if (!isAdmin) return;
    setLoading(true);
    setPageError("");
    try {
      const params = {};
      if (roomFilterDept) params.department_id = roomFilterDept;
      const { data } = await api.get("/rooms", { params });
      setRooms(Array.isArray(data) ? data : []);
    } catch (err) {
      setPageError(err.response?.data?.message || "Failed to load rooms.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTimetable();
  }, [isAdmin, filterDept, filterSem, filterSection, filterDay]);

  useEffect(() => {
    if (isAdmin && adminTab === "rooms") {
      loadRooms();
    }
  }, [isAdmin, adminTab, roomFilterDept]);

  // Fetch department-specific rooms, courses & faculty whenever department/semester changes in modal
  useEffect(() => {
    if (!isAdmin || !slotModalOpen) return;
    if (!slotForm.department_id) {
      setSlotOptions({ rooms: [], courses: [], faculty: [] });
      return;
    }
    let active = true;
    setOptionsLoading(true);
    api
      .get("/schedules/options", {
        params: {
          department_id: slotForm.department_id,
          semester: slotForm.semester || undefined,
        },
      })
      .then(({ data }) => {
        if (active) {
          setSlotOptions({
            rooms: data.rooms || [],
            courses: data.courses || [],
            faculty: data.faculty || [],
          });
        }
      })
      .catch(() => {
        if (active) setSlotOptions({ rooms: [], courses: [], faculty: [] });
      })
      .finally(() => {
        if (active) setOptionsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAdmin, slotModalOpen, slotForm.department_id, slotForm.semester]);

  function openCreateSlot() {
    setEditingSlotId(null);
    setModalError("");
    setSlotForm({
      ...emptySlotForm,
      department_id: filterDept || "",
      semester: filterSem || "1",
      section: filterSection || "A",
      day_of_week: filterDay || "Monday",
    });
    setSlotModalOpen(true);
  }

  function openEditSlot(row) {
    setEditingSlotId(row.id);
    setModalError("");
    setSlotForm({
      department_id: String(row.department_id),
      semester: String(row.semester),
      section: row.section,
      course_id: String(row.course_id),
      faculty_id: String(row.faculty_id),
      room_id: String(row.room_id),
      day_of_week: row.day_of_week,
      start_time: String(row.start_time).slice(0, 5),
      end_time: String(row.end_time).slice(0, 5),
    });
    setSlotModalOpen(true);
  }

  async function handleSaveSlot(e) {
    e.preventDefault();
    setSaving(true);
    setModalError("");
    try {
      const payload = {
        ...slotForm,
        department_id: Number(slotForm.department_id),
        semester: Number(slotForm.semester),
        course_id: Number(slotForm.course_id),
        faculty_id: Number(slotForm.faculty_id),
        room_id: Number(slotForm.room_id),
      };
      if (editingSlotId) {
        await api.put(`/schedules/timetable/${editingSlotId}`, payload);
        setSuccessMsg("Class schedule updated successfully.");
      } else {
        await api.post("/schedules/timetable", payload);
        setSuccessMsg("Class assigned to timetable successfully.");
      }
      setSlotModalOpen(false);
      await loadTimetable();
    } catch (err) {
      setModalError(
        err.response?.data?.message || "Could not assign class. Please check for clashes.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteSlot(id) {
    setPageError("");
    setSuccessMsg("");
    try {
      await api.delete(`/schedules/timetable/${id}`);
      setSuccessMsg("Class slot removed from timetable.");
      await loadTimetable();
    } catch (err) {
      setPageError(err.response?.data?.message || "Could not delete timetable slot.");
    }
  }

  function openCreateRoom() {
    setEditingRoomId(null);
    setRoomModalError("");
    setRoomForm({
      ...emptyRoomForm,
      department_id: roomFilterDept || "",
    });
    setRoomModalOpen(true);
  }

  function openEditRoom(room) {
    setEditingRoomId(room.id);
    setRoomModalError("");
    setRoomForm({
      department_id: String(room.department_id),
      room_number: room.room_number,
      room_type: room.room_type,
      capacity: room.capacity,
      is_active: room.is_active ? 1 : 0,
    });
    setRoomModalOpen(true);
  }

  async function handleSaveRoom(e) {
    e.preventDefault();
    setSaving(true);
    setRoomModalError("");
    try {
      const payload = {
        ...roomForm,
        department_id: Number(roomForm.department_id),
        capacity: Number(roomForm.capacity) || 40,
      };
      if (editingRoomId) {
        await api.put(`/rooms/${editingRoomId}`, payload);
        setSuccessMsg("Room updated successfully.");
      } else {
        await api.post("/rooms", payload);
        setSuccessMsg("Room added successfully.");
      }
      setRoomModalOpen(false);
      await loadRooms();
    } catch (err) {
      setRoomModalError(err.response?.data?.message || "Could not save room.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRoom(id) {
    setPageError("");
    setSuccessMsg("");
    try {
      await api.delete(`/rooms/${id}`);
      setSuccessMsg("Room deleted successfully.");
      await loadRooms();
    } catch (err) {
      setPageError(err.response?.data?.message || "Could not delete room.");
    }
  }

  // Computed helpers for Faculty & Student views
  const todayName = getTodayName();
  const todayClasses = useMemo(
    () => timetable.filter((row) => row.day_of_week === todayName),
    [timetable, todayName],
  );

  const dayCounts = useMemo(() => {
    const map = {};
    DAYS.forEach((d) => {
      map[d] = 0;
    });
    timetable.forEach((row) => {
      if (map[row.day_of_week] !== undefined) map[row.day_of_week] += 1;
    });
    return map;
  }, [timetable]);

  const visibleRoleTimetable = useMemo(() => {
    if (selectedDayPill === "ALL") return timetable;
    return timetable.filter((row) => row.day_of_week === selectedDayPill);
  }, [timetable, selectedDayPill]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-main)]">
            {isAdmin
              ? "Timetable & Room Management"
              : isFaculty
                ? "My Teaching Schedule"
                : "My Class Timetable"}
          </h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            {isAdmin
              ? "Manage department rooms and assign clash-free weekly class schedules."
              : isFaculty
                ? "Your assigned courses, lecture days, rooms, and class sections."
                : "Your weekly subject schedule, room locations, and campus attendance days."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="mr-2 h-4 w-4" />
            Print
          </Button>
          {isAdmin && adminTab === "timetable" && (
            <Button onClick={openCreateSlot}>
              <Plus className="mr-2 h-4 w-4" />
              Assign Class
            </Button>
          )}
          {isAdmin && adminTab === "rooms" && (
            <Button onClick={openCreateRoom}>
              <Plus className="mr-2 h-4 w-4" />
              Add Room
            </Button>
          )}
        </div>
      </div>

      {/* Feedback Banners */}
      {successMsg && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {successMsg}
          </span>
          <button
            type="button"
            onClick={() => setSuccessMsg("")}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {pageError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{pageError}</span>
        </div>
      )}

      {/* ==================== ADMIN VIEW ==================== */}
      {isAdmin && (
        <>
          {/* Segmented Switcher: Class Timetable vs Manage Rooms */}
          <div
            role="tablist"
            className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-1 sm:max-w-md"
          >
            <button
              type="button"
              role="tab"
              aria-selected={adminTab === "timetable"}
              onClick={() => {
                setPageError("");
                setAdminTab("timetable");
              }}
              className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                adminTab === "timetable"
                  ? "bg-[var(--color-primary)] text-white"
                  : "text-[var(--color-text-muted)] hover:text-[var(--color-text-main)]"
              }`}
            >
              <CalendarDays className="h-4 w-4" />
              Class Timetable
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={adminTab === "rooms"}
              onClick={() => {
                setPageError("");
                setAdminTab("rooms");
              }}
              className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                adminTab === "rooms"
                  ? "bg-[var(--color-primary)] text-white"
                  : "text-[var(--color-text-muted)] hover:text-[var(--color-text-main)]"
              }`}
            >
              <DoorOpen className="h-4 w-4" />
              Manage Rooms
            </button>
          </div>

          {adminTab === "timetable" ? (
            <>
              {/* Cascading Dropdown Filters Only (No Search Bar) */}
              <Card className="border-[var(--color-border)] shadow-none">
                <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-1">
                    <Label className="text-xs text-[var(--color-text-muted)]">Department</Label>
                    <select
                      aria-label="Filter by department"
                      className={selectClass}
                      value={filterDept}
                      onChange={(e) => {
                        setFilterDept(e.target.value);
                        setFilterSem("");
                        setFilterSection("");
                      }}
                    >
                      <option value="">All Departments</option>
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
                      value={filterSem}
                      onChange={(e) => setFilterSem(e.target.value)}
                    >
                      <option value="">All Semesters</option>
                      {Array.from({ length: 8 }, (_, i) => String(i + 1)).map((sem) => (
                        <option key={sem} value={sem}>
                          Semester {sem}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs text-[var(--color-text-muted)]">Section</Label>
                    <select
                      aria-label="Filter by section"
                      className={selectClass}
                      value={filterSection}
                      onChange={(e) => setFilterSection(e.target.value)}
                    >
                      <option value="">All Sections</option>
                      {SECTIONS.map((sec) => (
                        <option key={sec} value={sec}>
                          Section {sec}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs text-[var(--color-text-muted)]">Day</Label>
                    <select
                      aria-label="Filter by day"
                      className={selectClass}
                      value={filterDay}
                      onChange={(e) => setFilterDay(e.target.value)}
                    >
                      <option value="">All Days</option>
                      {DAYS.map((day) => (
                        <option key={day} value={day}>
                          {day}
                        </option>
                      ))}
                    </select>
                  </div>
                </CardContent>
              </Card>

              {/* Timetable Table */}
              <div
                id="schedule-print-area"
                className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-3 sm:p-5"
              >
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Day</TableHead>
                        <TableHead>Time</TableHead>
                        <TableHead>Course</TableHead>
                        <TableHead>Class / Section</TableHead>
                        <TableHead>Room</TableHead>
                        <TableHead>Faculty</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {timetable.map((row) => (
                        <TableRow key={row.id}>
                          <TableCell className="font-medium">{row.day_of_week}</TableCell>
                          <TableCell className="whitespace-nowrap text-xs font-medium">
                            {formatTime12h(row.start_time)} – {formatTime12h(row.end_time)}
                          </TableCell>
                          <TableCell>
                            <div className="font-semibold text-[var(--color-text-main)]">
                              {row.course_code} · {row.course_title}
                            </div>
                          </TableCell>
                          <TableCell>
                            <span className="text-xs text-[var(--color-text-muted)]">
                              {row.department_code} · Sem {row.semester} ·{" "}
                            </span>
                            <Badge variant="secondary">Sec {row.section}</Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="font-semibold">
                              {row.room_number}
                            </Badge>
                            <span className="ml-1.5 text-xs text-[var(--color-text-muted)]">
                              ({row.room_type})
                            </span>
                          </TableCell>
                          <TableCell>{row.faculty_name}</TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label="Edit slot"
                                onClick={() => openEditSlot(row)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label="Delete slot"
                                onClick={() => handleDeleteSlot(row.id)}
                              >
                                <Trash2 className="h-4 w-4 text-red-600" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                      {!loading && !timetable.length && (
                        <TableRow>
                          <TableCell
                            colSpan={7}
                            className="h-24 text-center text-[var(--color-text-muted)]"
                          >
                            No timetable slots scheduled for the selected filters.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </>
          ) : (
            /* ==================== MANAGE ROOMS TAB ==================== */
            <>
              <Card className="border-[var(--color-border)] shadow-none">
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:justify-between">
                  <div className="w-full space-y-1 sm:max-w-xs">
                    <Label className="text-xs text-[var(--color-text-muted)]">
                      Filter Rooms by Department
                    </Label>
                    <select
                      aria-label="Filter rooms by department"
                      className={selectClass}
                      value={roomFilterDept}
                      onChange={(e) => setRoomFilterDept(e.target.value)}
                    >
                      <option value="">All Departments</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.code} — {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Total Rooms: <b>{rooms.length}</b>
                  </p>
                </CardContent>
              </Card>

              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-3 sm:p-5">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Room Number</TableHead>
                        <TableHead>Department</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Capacity</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rooms.map((room) => (
                        <TableRow key={room.id}>
                          <TableCell className="font-semibold">{room.room_number}</TableCell>
                          <TableCell>
                            {room.department_code} — {room.department_name}
                          </TableCell>
                          <TableCell>{room.room_type}</TableCell>
                          <TableCell>{room.capacity} seats</TableCell>
                          <TableCell>
                            <Badge variant={room.is_active ? "default" : "secondary"}>
                              {room.is_active ? "Active" : "Inactive"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label="Edit room"
                                onClick={() => openEditRoom(room)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label="Delete room"
                                onClick={() => handleDeleteRoom(room.id)}
                              >
                                <Trash2 className="h-4 w-4 text-red-600" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                      {!loading && !rooms.length && (
                        <TableRow>
                          <TableCell
                            colSpan={6}
                            className="h-24 text-center text-[var(--color-text-muted)]"
                          >
                            No rooms found. Click "Add Room" to define rooms for a department.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </>
          )}
        </>
      )}

      {/* ==================== FACULTY VIEW ==================== */}
      {isFaculty && (
        <div id="schedule-print-area" className="space-y-5">
          {/* Compact Summary Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card className="border-[var(--color-border)] shadow-none">
              <CardContent className="flex items-center gap-3 p-4">
                <div className="rounded-lg bg-emerald-100 p-2.5 text-emerald-800">
                  <CalendarDays className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-[var(--color-text-muted)]">Weekly Lectures</p>
                  <p className="text-xl font-bold text-[var(--color-text-main)]">
                    {timetable.length}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="border-[var(--color-border)] shadow-none">
              <CardContent className="flex items-center gap-3 p-4">
                <div className="rounded-lg bg-slate-100 p-2.5 text-slate-800">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-[var(--color-text-muted)]">Teaching Days</p>
                  <p className="text-xl font-bold text-[var(--color-text-main)]">
                    {DAYS.filter((d) => dayCounts[d] > 0).length} Days / Week
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="border-[var(--color-border)] shadow-none">
              <CardContent className="flex items-center gap-3 p-4">
                <div className="rounded-lg bg-emerald-100 p-2.5 text-emerald-800">
                  <UserCheck className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-[var(--color-text-muted)]">Today's Classes ({todayName})</p>
                  <p className="text-xl font-bold text-[var(--color-text-main)]">
                    {todayClasses.length}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Day Filter Pills */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedDayPill("ALL")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                selectedDayPill === "ALL"
                  ? "bg-[var(--color-primary)] text-white"
                  : "border border-[var(--color-border)] bg-[var(--color-bg-card)] text-[var(--color-text-muted)]"
              }`}
            >
              All Week ({timetable.length})
            </button>
            {DAYS.map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => setSelectedDayPill(day)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  selectedDayPill === day
                    ? "bg-[var(--color-primary)] text-white"
                    : "border border-[var(--color-border)] bg-[var(--color-bg-card)] text-[var(--color-text-muted)]"
                }`}
              >
                {day} ({dayCounts[day]})
              </button>
            ))}
          </div>

          {/* Faculty Classes Table */}
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-3 sm:p-5">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Day</TableHead>
                    <TableHead>Time</TableHead>
                    <TableHead>Course</TableHead>
                    <TableHead>Department & Section</TableHead>
                    <TableHead>Room</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleRoleTimetable.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-semibold">{row.day_of_week}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs font-medium">
                        {formatTime12h(row.start_time)} – {formatTime12h(row.end_time)}
                      </TableCell>
                      <TableCell>
                        <b>{row.course_code}</b> · {row.course_title}
                      </TableCell>
                      <TableCell>
                        {row.department_code} · Semester {row.semester} ·{" "}
                        <Badge variant="secondary">Sec {row.section}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{row.room_number}</Badge>
                        <span className="ml-1.5 text-xs text-[var(--color-text-muted)]">
                          ({row.room_type})
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                  {!loading && !visibleRoleTimetable.length && (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="h-24 text-center text-[var(--color-text-muted)]"
                      >
                        No teaching classes scheduled for this selection.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== STUDENT VIEW ==================== */}
      {isStudent && (
        <div id="schedule-print-area" className="space-y-5">
          {/* 1. University Attendance Days vs Off Days Overview */}
          <Card className="border-[var(--color-border)] shadow-none">
            <CardContent className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--color-text-main)]">
                  Weekly University Attendance Overview
                </h2>
                <span className="text-xs text-[var(--color-text-muted)]">
                  Click any day to filter
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {DAYS.map((day) => {
                  const count = dayCounts[day];
                  const hasClasses = count > 0;
                  const active = selectedDayPill === day;
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setSelectedDayPill(active ? "ALL" : day)}
                      className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                        active
                          ? "border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600"
                          : hasClasses
                            ? "border-emerald-200 bg-emerald-50/50 hover:border-emerald-400"
                            : "border-slate-200 bg-slate-50/70 opacity-75 hover:opacity-100"
                      }`}
                    >
                      <span className="text-xs font-bold text-[var(--color-text-main)]">
                        {day}
                      </span>
                      <span
                        className={`mt-1 inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          hasClasses
                            ? "bg-emerald-700 text-white"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {hasClasses
                          ? `On Campus (${count} ${count === 1 ? "Class" : "Classes"})`
                          : "Off Day"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* 2. Today's Classes Highlight */}
          <Card className="border-emerald-200 bg-emerald-50/40 shadow-none">
            <CardContent className="p-4">
              <div className="mb-2 flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-emerald-700" />
                <h2 className="text-sm font-bold text-emerald-950">
                  Today's Classes ({todayName})
                </h2>
              </div>
              {todayClasses.length ? (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {todayClasses.map((cls) => (
                    <div
                      key={cls.id}
                      className="rounded-lg border border-emerald-200 bg-white p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge className="bg-emerald-700 text-white">
                          {formatTime12h(cls.start_time)} – {formatTime12h(cls.end_time)}
                        </Badge>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-800">
                          <MapPin className="h-3.5 w-3.5 text-emerald-700" />
                          {cls.room_number}
                        </span>
                      </div>
                      <p className="mt-2 text-sm font-bold text-slate-900">
                        {cls.course_code} · {cls.course_title}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        Instructor: {cls.faculty_name} · {cls.room_type}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-600">
                  No classes scheduled for today ({todayName}). Enjoy your off day!
                </p>
              )}
            </CardContent>
          </Card>

          {/* 3. Full Weekly Schedule Table */}
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-3 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[var(--color-text-main)]">
                {selectedDayPill === "ALL"
                  ? "Complete Weekly Class Schedule"
                  : `${selectedDayPill} Classes`}
              </h2>
              {selectedDayPill !== "ALL" && (
                <Button variant="ghost" size="sm" onClick={() => setSelectedDayPill("ALL")}>
                  Show Full Week
                </Button>
              )}
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Day</TableHead>
                    <TableHead>Timing</TableHead>
                    <TableHead>Subject</TableHead>
                    <TableHead>Room</TableHead>
                    <TableHead>Teacher</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleRoleTimetable.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-semibold">{row.day_of_week}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs font-medium">
                        {formatTime12h(row.start_time)} – {formatTime12h(row.end_time)}
                      </TableCell>
                      <TableCell>
                        <b>{row.course_code}</b> · {row.course_title}
                        <span className="ml-2 text-xs text-[var(--color-text-muted)]">
                          ({row.credit_hours} Cr. Hrs)
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-semibold">
                          {row.room_number}
                        </Badge>
                        <span className="ml-1.5 text-xs text-[var(--color-text-muted)]">
                          {row.room_type}
                        </span>
                      </TableCell>
                      <TableCell>{row.faculty_name}</TableCell>
                    </TableRow>
                  ))}
                  {!loading && !visibleRoleTimetable.length && (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="h-24 text-center text-[var(--color-text-muted)]"
                      >
                        No classes scheduled for this day.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== ADMIN ASSIGN / EDIT CLASS MODAL ==================== */}
      <Dialog open={slotModalOpen} onOpenChange={setSlotModalOpen}>
        <DialogContent className="w-[95vw] sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingSlotId ? "Edit Class Schedule" : "Assign Class to Timetable"}
            </DialogTitle>
            <DialogDescription>
              Select department first to load its predefined rooms, courses, and faculty. Room,
              faculty, and section clashes are blocked automatically.
            </DialogDescription>
          </DialogHeader>

          <form
            id="slot-form"
            onSubmit={handleSaveSlot}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            <div className="space-y-1 sm:col-span-2">
              <Label>Department</Label>
              <select
                required
                className={selectClass}
                value={slotForm.department_id}
                onChange={(e) => {
                  setModalError("");
                  setSlotForm({
                    ...slotForm,
                    department_id: e.target.value,
                    course_id: "",
                    faculty_id: "",
                    room_id: "",
                  });
                }}
              >
                <option value="">Select Department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label>Semester</Label>
              <select
                required
                className={selectClass}
                value={slotForm.semester}
                onChange={(e) => {
                  setModalError("");
                  setSlotForm({
                    ...slotForm,
                    semester: e.target.value,
                    course_id: "",
                  });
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
              <Label>Section</Label>
              <select
                required
                className={selectClass}
                value={slotForm.section}
                onChange={(e) => {
                  setModalError("");
                  setSlotForm({ ...slotForm, section: e.target.value });
                }}
              >
                {SECTIONS.map((sec) => (
                  <option key={sec} value={sec}>
                    Section {sec}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1 sm:col-span-2">
              <Label>Course</Label>
              <select
                required
                disabled={!slotForm.department_id || optionsLoading}
                className={selectClass}
                value={slotForm.course_id}
                onChange={(e) => {
                  setModalError("");
                  const chosen = slotOptions.courses.find(
                    (c) => String(c.id) === e.target.value,
                  );
                  setSlotForm({
                    ...slotForm,
                    course_id: e.target.value,
                    faculty_id: chosen?.faculty_id
                      ? String(chosen.faculty_id)
                      : slotForm.faculty_id,
                  });
                }}
              >
                <option value="">
                  {!slotForm.department_id
                    ? "Select department first"
                    : optionsLoading
                      ? "Loading courses..."
                      : slotOptions.courses.length
                        ? "Choose Course"
                        : "No courses found for this department/semester"}
                </option>
                {slotOptions.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.course_code} · {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label>Faculty / Instructor</Label>
              <select
                required
                disabled={!slotForm.department_id || optionsLoading}
                className={selectClass}
                value={slotForm.faculty_id}
                onChange={(e) => {
                  setModalError("");
                  setSlotForm({ ...slotForm, faculty_id: e.target.value });
                }}
              >
                <option value="">
                  {!slotForm.department_id
                    ? "Select department first"
                    : slotOptions.faculty.length
                      ? "Choose Faculty"
                      : "No faculty in this department"}
                </option>
                {slotOptions.faculty.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label>Room (Department Rooms Only)</Label>
              <select
                required
                disabled={!slotForm.department_id || optionsLoading}
                className={selectClass}
                value={slotForm.room_id}
                onChange={(e) => {
                  setModalError("");
                  setSlotForm({ ...slotForm, room_id: e.target.value });
                }}
              >
                <option value="">
                  {!slotForm.department_id
                    ? "Select department first"
                    : slotOptions.rooms.length
                      ? "Choose Room"
                      : "No rooms defined — add in Manage Rooms"}
                </option>
                {slotOptions.rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.room_number} ({r.room_type} · Cap {r.capacity})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label>Day of Week</Label>
              <select
                required
                className={selectClass}
                value={slotForm.day_of_week}
                onChange={(e) => {
                  setModalError("");
                  setSlotForm({ ...slotForm, day_of_week: e.target.value });
                }}
              >
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Start Time</Label>
                <Input
                  required
                  type="time"
                  value={slotForm.start_time}
                  onChange={(e) => {
                    setModalError("");
                    setSlotForm({ ...slotForm, start_time: e.target.value });
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label>End Time</Label>
                <Input
                  required
                  type="time"
                  value={slotForm.end_time}
                  onChange={(e) => {
                    setModalError("");
                    setSlotForm({ ...slotForm, end_time: e.target.value });
                  }}
                />
              </div>
            </div>

            {modalError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-800 sm:col-span-2"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{modalError}</span>
              </div>
            )}
          </form>

          <DialogFooter>
            <DialogClose render={<Button variant="outline">Cancel</Button>} />
            <Button form="slot-form" type="submit" disabled={saving}>
              {saving ? "Checking & Saving..." : editingSlotId ? "Update Class" : "Assign Class"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ==================== ADMIN ADD / EDIT ROOM MODAL ==================== */}
      <Dialog open={roomModalOpen} onOpenChange={setRoomModalOpen}>
        <DialogContent className="w-[95vw] sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingRoomId ? "Edit Room" : "Add Department Room"}</DialogTitle>
            <DialogDescription>
              Predefined rooms appear automatically in the timetable dropdown for their department.
            </DialogDescription>
          </DialogHeader>

          <form id="room-form" onSubmit={handleSaveRoom} className="space-y-3">
            <div className="space-y-1">
              <Label>Department</Label>
              <select
                required
                className={selectClass}
                value={roomForm.department_id}
                onChange={(e) => {
                  setRoomModalError("");
                  setRoomForm({ ...roomForm, department_id: e.target.value });
                }}
              >
                <option value="">Select Department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label>Room Number / Name</Label>
              <Input
                required
                placeholder="e.g. CS-101, Lab-2"
                value={roomForm.room_number}
                onChange={(e) => {
                  setRoomModalError("");
                  setRoomForm({ ...roomForm, room_number: e.target.value });
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Room Type</Label>
                <select
                  className={selectClass}
                  value={roomForm.room_type}
                  onChange={(e) => setRoomForm({ ...roomForm, room_type: e.target.value })}
                >
                  {ROOM_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label>Capacity</Label>
                <Input
                  required
                  type="number"
                  min={5}
                  max={500}
                  value={roomForm.capacity}
                  onChange={(e) => setRoomForm({ ...roomForm, capacity: e.target.value })}
                />
              </div>
            </div>

            {editingRoomId && (
              <div className="space-y-1">
                <Label>Status</Label>
                <select
                  className={selectClass}
                  value={roomForm.is_active}
                  onChange={(e) =>
                    setRoomForm({ ...roomForm, is_active: Number(e.target.value) })
                  }
                >
                  <option value={1}>Active (Available for Timetable)</option>
                  <option value={0}>Inactive (Hidden from Dropdown)</option>
                </select>
              </div>
            )}

            {roomModalError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{roomModalError}</span>
              </div>
            )}
          </form>

          <DialogFooter>
            <DialogClose render={<Button variant="outline">Cancel</Button>} />
            <Button form="room-form" type="submit" disabled={saving}>
              {saving ? "Saving..." : editingRoomId ? "Update Room" : "Save Room"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}