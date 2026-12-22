import db from "../config/db.js";
import { dispatchSystemNotice } from "../utils/noticeDispatcher.js";

const DAYS_ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function formatTime12h(timeStr) {
  if (!timeStr) return "";
  const [hStr, mStr] = String(timeStr).split(":");
  let hours = parseInt(hStr, 10);
  const minutes = mStr || "00";
  const period = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${String(hours).padStart(2, "0")}:${minutes} ${period}`;
}

function conflictError(message) {
  const err = new Error(message);
  err.statusCode = 409;
  return err;
}

// Automatically detects how faculty names are stored in your schema
let cachedFacultyNameMeta = null;
async function getFacultyNameMeta() {
  if (cachedFacultyNameMeta) return cachedFacultyNameMeta;

  const [facCols] = await db.query(
    "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'faculty'",
  );
  const fSet = new Set(facCols.map((c) => c.COLUMN_NAME));

  let joinSql = "";
  let nameExpr = "CONCAT('Faculty #', f.id)";

  if (fSet.has("name")) {
    nameExpr = "f.name";
  } else if (fSet.has("full_name")) {
    nameExpr = "f.full_name";
  } else if (fSet.has("first_name")) {
    nameExpr = fSet.has("last_name")
      ? "TRIM(CONCAT(COALESCE(f.first_name,''), ' ', COALESCE(f.last_name,'')))"
      : "f.first_name";
  } else if (fSet.has("user_id")) {
    const [userCols] = await db.query(
      "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users'",
    );
    const uSet = new Set(userCols.map((c) => c.COLUMN_NAME));
    joinSql = "LEFT JOIN users u ON u.id = f.user_id";
    if (uSet.has("name")) nameExpr = "COALESCE(u.name, u.email, CONCAT('Faculty #', f.id))";
    else if (uSet.has("full_name")) nameExpr = "COALESCE(u.full_name, u.email, CONCAT('Faculty #', f.id))";
    else if (uSet.has("email")) nameExpr = "COALESCE(u.email, CONCAT('Faculty #', f.id))";
  }

  cachedFacultyNameMeta = {
    joinSql,
    nameExpr,
    hasDeptId: fSet.has("department_id"),
  };
  return cachedFacultyNameMeta;
}

export async function getScheduleOptions({ department_id, semester }) {
  if (!department_id) {
    return { rooms: [], courses: [], faculty: [] };
  }
  const deptId = Number(department_id);

  // 1. Active Rooms for selected department
  let rooms = [];
  try {
    const [roomRows] = await db.query(
      `SELECT id, room_number, room_type, capacity
       FROM rooms
       WHERE department_id = ? AND is_active = 1
       ORDER BY room_number ASC`,
      [deptId],
    );
    rooms = roomRows;
  } catch (err) {
    console.error("Rooms query error:", err.message);
  }

  // 2. Courses for selected department
  let courses = [];
  try {
    const [courseCols] = await db.query(
      "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'courses'",
    );
    const cSet = new Set(courseCols.map((c) => c.COLUMN_NAME));
    const codeCol = cSet.has("course_code") ? "course_code" : "code";
    const params = [];
    const conditions = [];

    if (cSet.has("department_id")) {
      conditions.push("department_id = ?");
      params.push(deptId);
    }
    if (semester && cSet.has("semester")) {
      conditions.push("semester = ?");
      params.push(Number(semester));
    }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const [courseRows] = await db.query(
      `SELECT id, ${codeCol} AS course_code, title${cSet.has("faculty_id") ? ", faculty_id" : ""}
       FROM courses
       ${where}
       ORDER BY ${codeCol} ASC`,
      params,
    );
    courses = courseRows;
  } catch (err) {
    console.error("Courses query error:", err.message);
  }

  // 3. Faculty for selected department (with fallback to all faculty)
  let faculty = [];
  try {
    const { joinSql, nameExpr, hasDeptId } = await getFacultyNameMeta();
    if (hasDeptId) {
      const [deptFac] = await db.query(
        `SELECT f.id, ${nameExpr} AS name FROM faculty f ${joinSql} WHERE f.department_id = ? ORDER BY name ASC`,
        [deptId],
      );
      faculty = deptFac;
    }
    if (!faculty.length) {
      const [allFac] = await db.query(
        `SELECT f.id, ${nameExpr} AS name FROM faculty f ${joinSql} ORDER BY name ASC`,
      );
      faculty = allFac;
    }
  } catch (err) {
    console.error("Faculty query error:", err.message);
  }

  return { rooms, courses, faculty };
}

async function validateNoClashes({
  excludeId = null,
  department_id,
  semester,
  section,
  faculty_id,
  room_id,
  day_of_week,
  start_time,
  end_time,
}) {
  const { joinSql, nameExpr } = await getFacultyNameMeta();
  const baseParams = [day_of_week, end_time, start_time];
  const excludeClause = excludeId ? "AND cs.id != ?" : "";
  if (excludeId) baseParams.push(Number(excludeId));

  // 1. Room Busy Check
  const [roomClashes] = await db.query(
    `SELECT cs.start_time, cs.end_time, r.room_number, c.course_code, c.title AS course_title
     FROM class_schedules cs
     INNER JOIN rooms r ON r.id = cs.room_id
     INNER JOIN courses c ON c.id = cs.course_id
     WHERE cs.day_of_week = ?
       AND cs.start_time < ?
       AND cs.end_time > ?
       ${excludeClause}
       AND cs.room_id = ?
     LIMIT 1`,
    [...baseParams, Number(room_id)],
  );
  if (roomClashes.length) {
    const clash = roomClashes[0];
    throw conflictError(
      `Room ${clash.room_number} is already assigned to ${clash.course_code} - ${clash.course_title} (${formatTime12h(clash.start_time)} - ${formatTime12h(clash.end_time)}) on ${day_of_week}.`,
    );
  }

  // 2. Faculty Busy Check
  const [facultyClashes] = await db.query(
    `SELECT cs.start_time, cs.end_time, ${nameExpr} AS faculty_name, c.course_code
     FROM class_schedules cs
     INNER JOIN faculty f ON f.id = cs.faculty_id
     ${joinSql}
     INNER JOIN courses c ON c.id = cs.course_id
     WHERE cs.day_of_week = ?
       AND cs.start_time < ?
       AND cs.end_time > ?
       ${excludeClause}
       AND cs.faculty_id = ?
     LIMIT 1`,
    [...baseParams, Number(faculty_id)],
  );
  if (facultyClashes.length) {
    const clash = facultyClashes[0];
    throw conflictError(
      `${clash.faculty_name} is already scheduled to teach ${clash.course_code} (${formatTime12h(clash.start_time)} - ${formatTime12h(clash.end_time)}) on ${day_of_week}.`,
    );
  }

  // 3. Class / Section Busy Check
  const [sectionClashes] = await db.query(
    `SELECT cs.start_time, cs.end_time, c.course_code
     FROM class_schedules cs
     INNER JOIN courses c ON c.id = cs.course_id
     WHERE cs.day_of_week = ?
       AND cs.start_time < ?
       AND cs.end_time > ?
       ${excludeClause}
       AND cs.department_id = ?
       AND cs.semester = ?
       AND UPPER(cs.section) = UPPER(?)
     LIMIT 1`,
    [...baseParams, Number(department_id), Number(semester), String(section).trim()],
  );
  if (sectionClashes.length) {
    const clash = sectionClashes[0];
    throw conflictError(
      `Semester ${semester} Section ${String(section).trim()} already has ${clash.course_code} (${formatTime12h(clash.start_time)} - ${formatTime12h(clash.end_time)}) on ${day_of_week}.`,
    );
  }
}

export async function createTimetableSlot(payload) {
  const {
    department_id,
    semester,
    section,
    course_id,
    faculty_id,
    room_id,
    day_of_week,
    start_time,
    end_time,
  } = payload;

  const cleanSection = String(section || "A").trim().toUpperCase();

  const [roomCheck] = await db.query(
    "SELECT id, department_id, is_active FROM rooms WHERE id = ?",
    [Number(room_id)],
  );
  if (!roomCheck.length || Number(roomCheck[0].department_id) !== Number(department_id)) {
    const err = new Error("Selected room does not belong to the chosen department.");
    err.statusCode = 400;
    throw err;
  }

  await validateNoClashes({
    department_id,
    semester,
    section: cleanSection,
    faculty_id,
    room_id,
    day_of_week,
    start_time,
    end_time,
  });

  const [result] = await db.query(
    `INSERT INTO class_schedules
      (department_id, semester, section, course_id, faculty_id, room_id, day_of_week, start_time, end_time)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      Number(department_id),
      Number(semester),
      cleanSection,
      Number(course_id),
      Number(faculty_id),
      Number(room_id),
      day_of_week,
      start_time,
      end_time,
    ],
  );
  const [[cInfo]] = await db.query(
    "SELECT course_code, title FROM courses WHERE id = ? LIMIT 1",
    [Number(course_id)],
  );
  if (cInfo) {
    await dispatchSystemNotice({
      title: `Class Scheduled: ${cInfo.course_code} (${day_of_week})`,
      description: `${cInfo.course_code} — ${cInfo.title} (Section ${cleanSection}) has been scheduled on ${day_of_week} from ${formatTime12h(start_time)} to ${formatTime12h(end_time)}.`,
      target_role: "Student",
      department_id: Number(department_id),
      semester: Number(semester),
    });
  }
  return result.insertId;
}

export async function updateTimetableSlot(id, payload) {
  const {
    department_id,
    semester,
    section,
    course_id,
    faculty_id,
    room_id,
    day_of_week,
    start_time,
    end_time,
  } = payload;

  const cleanSection = String(section || "A").trim().toUpperCase();

  const [roomCheck] = await db.query(
    "SELECT id, department_id FROM rooms WHERE id = ?",
    [Number(room_id)],
  );
  if (!roomCheck.length || Number(roomCheck[0].department_id) !== Number(department_id)) {
    const err = new Error("Selected room does not belong to the chosen department.");
    err.statusCode = 400;
    throw err;
  }

  await validateNoClashes({
    excludeId: Number(id),
    department_id,
    semester,
    section: cleanSection,
    faculty_id,
    room_id,
    day_of_week,
    start_time,
    end_time,
  });

  const [result] = await db.query(
    `UPDATE class_schedules
     SET department_id = ?, semester = ?, section = ?, course_id = ?, faculty_id = ?, room_id = ?,
         day_of_week = ?, start_time = ?, end_time = ?
     WHERE id = ?`,
    [
      Number(department_id),
      Number(semester),
      cleanSection,
      Number(course_id),
      Number(faculty_id),
      Number(room_id),
      day_of_week,
      start_time,
      end_time,
      Number(id),
    ],
  );
  return result.affectedRows > 0;
}

export async function deleteTimetableSlot(id) {
  const [result] = await db.query("DELETE FROM class_schedules WHERE id = ?", [Number(id)]);
  return result.affectedRows > 0;
}

export async function getAdminTimetable({ department_id, semester, section, day_of_week } = {}) {
  const { joinSql, nameExpr } = await getFacultyNameMeta();
  const conditions = [];
  const params = [];

  if (department_id) {
    conditions.push("cs.department_id = ?");
    params.push(Number(department_id));
  }
  if (semester) {
    conditions.push("cs.semester = ?");
    params.push(Number(semester));
  }
  if (section) {
    conditions.push("UPPER(cs.section) = UPPER(?)");
    params.push(String(section).trim());
  }
  if (day_of_week && DAYS_ORDER.includes(day_of_week)) {
    conditions.push("cs.day_of_week = ?");
    params.push(day_of_week);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const [rows] = await db.query(
    `SELECT
      cs.id,
      cs.department_id,
      d.name AS department_name,
      d.code AS department_code,
      cs.semester,
      cs.section,
      cs.course_id,
      c.course_code,
      c.title AS course_title,
      c.credit_hours,
      cs.faculty_id,
      ${nameExpr} AS faculty_name,
      cs.room_id,
      r.room_number,
      r.room_type,
      cs.day_of_week,
      cs.start_time,
      cs.end_time
    FROM class_schedules cs
    INNER JOIN departments d ON d.id = cs.department_id
    INNER JOIN courses c ON c.id = cs.course_id
    INNER JOIN faculty f ON f.id = cs.faculty_id
    ${joinSql}
    INNER JOIN rooms r ON r.id = cs.room_id
    ${whereClause}
    ORDER BY FIELD(cs.day_of_week, 'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'), cs.start_time ASC`,
    params,
  );
  return rows;
}

export async function getFacultyTimetable(facultyId) {
  const [rows] = await db.query(
    `SELECT
      cs.id,
      cs.department_id,
      d.name AS department_name,
      d.code AS department_code,
      cs.semester,
      cs.section,
      cs.course_id,
      c.course_code,
      c.title AS course_title,
      c.credit_hours,
      r.room_number,
      r.room_type,
      cs.day_of_week,
      cs.start_time,
      cs.end_time
    FROM class_schedules cs
    INNER JOIN departments d ON d.id = cs.department_id
    INNER JOIN courses c ON c.id = cs.course_id
    INNER JOIN rooms r ON r.id = cs.room_id
    WHERE cs.faculty_id = ?
    ORDER BY FIELD(cs.day_of_week, 'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'), cs.start_time ASC`,
    [Number(facultyId)],
  );
  return rows;
}

export async function getStudentTimetable(studentProfile) {
  const { joinSql, nameExpr } = await getFacultyNameMeta();
  const deptId = Number(studentProfile.department_id);
  const semester = Number(studentProfile.semester);
  const section = String(studentProfile.section || "A").trim();

  const [rows] = await db.query(
    `SELECT
      cs.id,
      cs.semester,
      cs.section,
      c.course_code,
      c.title AS course_title,
      c.credit_hours,
      ${nameExpr} AS faculty_name,
      r.room_number,
      r.room_type,
      cs.day_of_week,
      cs.start_time,
      cs.end_time
    FROM class_schedules cs
    INNER JOIN courses c ON c.id = cs.course_id
    INNER JOIN faculty f ON f.id = cs.faculty_id
    ${joinSql}
    INNER JOIN rooms r ON r.id = cs.room_id
    WHERE cs.department_id = ?
      AND cs.semester = ?
      AND UPPER(cs.section) = UPPER(?)
    ORDER BY FIELD(cs.day_of_week, 'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'), cs.start_time ASC`,
    [deptId, semester, section],
  );
  return rows;
}