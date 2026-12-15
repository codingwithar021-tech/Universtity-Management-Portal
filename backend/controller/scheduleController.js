import {
  getScheduleOptions,
  createTimetableSlot,
  updateTimetableSlot,
  deleteTimetableSlot,
  getAdminTimetable,
  getFacultyTimetable,
  getStudentTimetable,
} from "../models/scheduleModel.js";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const validId = (value) => Number.isInteger(Number(value)) && Number(value) > 0;
const validPeriod = (body) =>
  body.start_time &&
  body.end_time &&
  String(body.start_time) < String(body.end_time);

export async function fetchScheduleOptions(req, res) {
  try {
    const data = await getScheduleOptions({
      department_id: req.query.department_id,
      semester: req.query.semester,
    });
    return res.json(data);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

export async function fetchTimetable(req, res) {
  try {
    if (req.user.role === "Admin") {
      return res.json(await getAdminTimetable(req.query));
    }
    if (req.user.role === "Faculty") {
      if (!req.facultyProfile) {
        return res.status(403).json({ message: "Faculty profile not found." });
      }
      return res.json(await getFacultyTimetable(req.facultyProfile.id));
    }
    if (req.user.role === "Student") {
      if (!req.studentProfile) {
        return res.status(403).json({ message: "Student profile not found." });
      }
      return res.json(await getStudentTimetable(req.studentProfile));
    }
    return res.status(403).json({ message: "Unauthorized role." });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

export async function addTimetableSlot(req, res) {
  const {
    department_id,
    semester,
    section,
    course_id,
    faculty_id,
    room_id,
    day_of_week,
  } = req.body;

  if (
    !validId(department_id) ||
    !validId(semester) ||
    !String(section || "").trim() ||
    !validId(course_id) ||
    !validId(faculty_id) ||
    !validId(room_id) ||
    !DAYS.includes(day_of_week) ||
    !validPeriod(req.body)
  ) {
    return res.status(400).json({
      message: "Valid department, semester, section, course, faculty, room, day, and time range are required.",
    });
  }

  try {
    const id = await createTimetableSlot(req.body);
    return res.status(201).json({ message: "Class assigned to timetable successfully.", id });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message });
  }
}

export async function editTimetableSlot(req, res) {
  if (!validId(req.params.id)) {
    return res.status(400).json({ message: "Invalid timetable slot ID." });
  }
  const {
    department_id,
    semester,
    section,
    course_id,
    faculty_id,
    room_id,
    day_of_week,
  } = req.body;

  if (
    !validId(department_id) ||
    !validId(semester) ||
    !String(section || "").trim() ||
    !validId(course_id) ||
    !validId(faculty_id) ||
    !validId(room_id) ||
    !DAYS.includes(day_of_week) ||
    !validPeriod(req.body)
  ) {
    return res.status(400).json({
      message: "Valid department, semester, section, course, faculty, room, day, and time range are required.",
    });
  }

  try {
    const updated = await updateTimetableSlot(req.params.id, req.body);
    if (!updated) return res.status(404).json({ message: "Timetable slot not found." });
    return res.json({ message: "Timetable slot updated successfully." });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message });
  }
}

export async function removeTimetableSlot(req, res) {
  if (!validId(req.params.id)) {
    return res.status(400).json({ message: "Invalid timetable slot ID." });
  }
  try {
    const deleted = await deleteTimetableSlot(Number(req.params.id));
    if (!deleted) return res.status(404).json({ message: "Timetable slot not found." });
    return res.json({ message: "Timetable slot deleted." });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}