import {
  getTimetable,
  createTimetableSlot,
  autoGenerateTimetable,
  deleteTimetableSlot,
  getExamDatesheet,
  createExamEntry,
  deleteExamEntry,
} from "../models/scheduleModel.js";

const validId = (value) => Number.isInteger(Number(value)) && Number(value) > 0;
const validPeriod = (body) =>
  body.start_time &&
  body.end_time &&
  String(body.start_time) < String(body.end_time);

export async function fetchTimetable(req, res) {
  try {
    if (req.user.role === "Student" && !req.studentProfile)
      return res.status(403).json({ message: "Student profile not found." });
    if (req.user.role === "Faculty" && !req.facultyProfile)
      return res.status(403).json({ message: "Faculty profile not found." });
    return res.json(
      await getTimetable({
        ...req.query,
        role: req.user.role,
        facultyId: req.facultyProfile?.id,
        studentId: req.studentProfile?.id,
      }),
    );
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

export async function addTimetableSlot(req, res) {
  const { course_id, day_of_week, start_time, end_time, room_no } = req.body;
  if (
    !validId(course_id) ||
    ![
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ].includes(day_of_week) ||
    !validPeriod(req.body) ||
    !room_no
  )
    return res
      .status(400)
      .json({
        message: "Valid course, day, time range, and room are required.",
      });
  try {
    const id = await createTimetableSlot(req.body);
    return res.status(201).json({ message: "Timetable slot created.", id });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message });
  }
}

export async function generateTimetable(req, res) {
  const { department_id, semester, section, rooms } = req.body;
  if (
    !validId(department_id) ||
    !validId(semester) ||
    !section ||
    !Array.isArray(rooms)
  )
    return res
      .status(400)
      .json({
        message: "Department, semester, section, and rooms are required.",
      });
  try {
    const result = await autoGenerateTimetable(req.body);
    return res
      .status(201)
      .json({
        message: `Generated ${result.created_count} clash-free class slots`,
        created_count: result.created_count,
        slots: result.slots || result.generated || [],
      });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message });
  }
}

export async function removeTimetableSlot(req, res) {
  if (!validId(req.params.id))
    return res.status(400).json({ message: "Invalid timetable slot id." });
  try {
    if (!(await deleteTimetableSlot(Number(req.params.id))))
      return res.status(404).json({ message: "Timetable slot not found." });
    return res.json({ message: "Timetable slot deleted." });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

export async function fetchExams(req, res) {
  try {
    if (req.user.role === "Student" && !req.studentProfile)
      return res.status(403).json({ message: "Student profile not found." });
    if (req.user.role === "Faculty" && !req.facultyProfile)
      return res.status(403).json({ message: "Faculty profile not found." });
    return res.json(
      await getExamDatesheet({
        ...req.query,
        role: req.user.role,
        facultyId: req.facultyProfile?.id,
        studentId: req.studentProfile?.id,
      }),
    );
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

export async function addExamEntry(req, res) {
  const { course_id, exam_date, start_time, end_time, room_no, exam_type } =
    req.body;
  if (
    !validId(course_id) ||
    !exam_date ||
    !validPeriod(req.body) ||
    !room_no ||
    !["Midterm", "Final"].includes(exam_type)
  )
    return res
      .status(400)
      .json({
        message:
          "Valid course, exam type, date, time range, and room are required.",
      });
  try {
    const id = await createExamEntry(req.body);
    return res.status(201).json({ message: "Exam entry created.", id });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message });
  }
}

export async function removeExamEntry(req, res) {
  if (!validId(req.params.id))
    return res.status(400).json({ message: "Invalid exam entry id." });
  try {
    if (!(await deleteExamEntry(Number(req.params.id))))
      return res.status(404).json({ message: "Exam entry not found." });
    return res.json({ message: "Exam entry deleted." });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}
