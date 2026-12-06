import db from "../config/db.js";

const gradePoints = {
  A: 4,
  "A+": 4,
  "A-": 3.7,
  "B+": 3.3,
  B: 3,
  "B-": 2.7,
  "C+": 2.3,
  C: 2,
  "C-": 1.7,
  D: 1,
  F: 0,
};
const gradePoint = (grade, marks) =>
  gradePoints[String(grade || "").toUpperCase()] ??
  (Number(marks) >= 50 ? 2 : 0);
const totalMarks = (row) =>
  Number(row.midterm_marks || 0) +
  Number(row.final_marks || 0) +
  Number(row.sessional_marks || 0);
const passed = (row) =>
  String(row.grade || "").toUpperCase() !== "F" && totalMarks(row) >= 50;

export async function verifyQrToken(qrToken) {
  const [[student]] = await db.query(
    `SELECT s.id, u.name, s.roll_number AS roll_no, NULL AS employee_id, d.code AS department_code, d.name AS department_name, s.semester, s.section, s.academic_status, s.avatar_url, 'Student' AS role
    FROM students s JOIN users u ON u.id=s.user_id JOIN departments d ON d.id=s.department_id WHERE s.qr_token=? LIMIT 1`,
    [qrToken],
  );
  if (student) return student;
  const [[faculty]] = await db.query(
    `SELECT f.id, u.name, NULL AS roll_no, f.employee_id, d.code AS department_code, d.name AS department_name, NULL AS semester, NULL AS section, NULL AS academic_status, f.avatar_url, 'Faculty' AS role
    FROM faculty f JOIN users u ON u.id=f.user_id JOIN departments d ON d.id=f.department_id WHERE f.qr_token=? LIMIT 1`,
    [qrToken],
  );
  return faculty || null;
}

export async function scanAttendanceQr({
  qr_token,
  course_id,
  date,
  status = "Present",
}) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [[student]] = await connection.query(
      `SELECT s.id, u.name, s.roll_number, s.section, s.avatar_url, s.department_id, d.code AS dept_code
      FROM students s JOIN users u ON u.id=s.user_id JOIN departments d ON d.id=s.department_id WHERE s.qr_token=? FOR UPDATE`,
      [qr_token],
    );
    if (!student)
      throw Object.assign(
        new Error("Invalid or unrecognized SMIU ID Card QR token"),
        { statusCode: 404 },
      );
    const [[enrollment]] = await connection.query(
      `SELECT e.id, c.course_code, c.title FROM enrollments e JOIN courses c ON c.id=e.course_id
      WHERE e.student_id=? AND e.course_id=? AND e.status='Enrolled' LIMIT 1`,
      [student.id, course_id],
    );
    if (!enrollment)
      throw Object.assign(
        new Error("Student is not enrolled in this course/section"),
        { statusCode: 403 },
      );
    const [[existing]] = await connection.query(
      `SELECT a.* FROM attendance a JOIN enrollments e ON e.id=a.enrollment_id
      WHERE e.student_id=? AND e.course_id=? AND a.attendance_date=? ORDER BY a.id DESC LIMIT 1 FOR UPDATE`,
      [student.id, course_id, date],
    );
    if (existing?.status === "Present") {
      await connection.commit();
      return { already_marked: true, student, record: existing };
    }
    let record;
    if (existing) {
      await connection.query(
        "UPDATE attendance SET status=?, scan_method='QR', marked_at=NOW() WHERE id=?",
        [status, existing.id],
      );
      [[record]] = await connection.query(
        "SELECT * FROM attendance WHERE id=?",
        [existing.id],
      );
    } else {
      const [inserted] = await connection.query(
        "INSERT INTO attendance (enrollment_id, attendance_date, status, scan_method, marked_at) VALUES (?, ?, ?, 'QR', NOW())",
        [enrollment.id, date, status],
      );
      [[record]] = await connection.query(
        "SELECT * FROM attendance WHERE id=?",
        [inserted.insertId],
      );
    }
    await connection.commit();
    return { already_marked: false, student, record };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

const localDate = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
async function determineStudentStatus(connection, courseId, date, requested) {
  if (requested !== "Auto" || date !== localDate())
    return requested === "Auto" ? "Present" : requested;
  const [[slot]] = await connection.query(
    "SELECT start_time FROM timetable_slots WHERE course_id=? ORDER BY id LIMIT 1",
    [courseId],
  );
  let start = slot?.start_time;
  if (!start) {
    const [[course]] = await connection.query(
      "SELECT schedule_slot FROM courses WHERE id=?",
      [courseId],
    );
    const match = String(course?.schedule_slot || "").match(
      /(?:^|\s)(\d{1,2}:\d{2})(?:\s*(?:-|–|to)\s*\d{1,2}:\d{2})?/i,
    );
    start = match?.[1];
  }
  if (!start) return "Present";
  const [hour, minute] = String(start).slice(0, 5).split(":").map(Number);
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes() > hour * 60 + minute + 15
    ? "Late"
    : "Present";
}

export async function quickMarkAttendance({
  targetRole = "Auto",
  identifier,
  course_id = null,
  date = localDate(),
  status = "Auto",
  scan_method = "Manual",
  faculty_id = null,
}) {
  const cleanId = String(identifier || "").trim();
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    let facultyPerson = null;
    let studentPerson = null;

    if (targetRole === "Auto" || targetRole === "Faculty") {
      const [[fRow]] = await connection.query(
        `SELECT f.id, u.name, f.employee_id, f.avatar_url
         FROM faculty f JOIN users u ON u.id = f.user_id
         WHERE f.qr_token = ? OR LOWER(f.employee_id) = LOWER(?) LIMIT 1 FOR UPDATE`,
        [cleanId, cleanId]
      );
      if (fRow) facultyPerson = fRow;
      else if (targetRole === "Faculty") throw Object.assign(new Error("Faculty member not found."), { statusCode: 404 });
    }

    if (!facultyPerson) {
      const [[sRow]] = await connection.query(
        `SELECT s.id, u.name, s.roll_number, s.avatar_url
         FROM students s JOIN users u ON u.id = s.user_id
         WHERE s.qr_token = ? OR LOWER(s.roll_number) = LOWER(?) LIMIT 1 FOR UPDATE`,
        [cleanId, cleanId]
      );
      if (sRow) studentPerson = sRow;
    }

    if (!facultyPerson && !studentPerson) {
      throw Object.assign(new Error("Record not found. Check ID or QR card."), { statusCode: 404 });
    }

    // 1. FACULTY ATTENDANCE (Admin Only + Strict 1-Per-Day Duplicate Block)
    if (facultyPerson) {
      if (faculty_id) {
        throw Object.assign(new Error("Teachers can only mark student attendance."), { statusCode: 403 });
      }
      const [[dupFac]] = await connection.query(
        "SELECT id, status FROM faculty_attendance WHERE faculty_id = ? AND date = ? LIMIT 1 FOR UPDATE",
        [facultyPerson.id, date]
      );
      if (dupFac) {
        throw Object.assign(new Error(`${facultyPerson.name} is already marked ${dupFac.status} for ${date}.`), { statusCode: 409 });
      }
      const facStatus =
        status === "Auto"
          ? date === localDate() && new Date().getHours() * 60 + new Date().getMinutes() > 555 ? "Late" : "Present"
          : status;

      await connection.query(
        "INSERT INTO faculty_attendance (faculty_id, date, status, scan_method, marked_at) VALUES (?, ?, ?, ?, NOW())",
        [facultyPerson.id, date, facStatus, scan_method]
      );
      const [[record]] = await connection.query("SELECT * FROM faculty_attendance WHERE faculty_id = ? AND date = ?", [facultyPerson.id, date]);
      await connection.commit();
      return { personRole: "Faculty", person: facultyPerson, record };
    }

    // 2. STUDENT ATTENDANCE (Strict Enrollment + 1-Per-Day Duplicate Block)
    let sql = `SELECT e.id, e.course_id, c.course_code, c.section
               FROM enrollments e JOIN courses c ON c.id = e.course_id
               WHERE e.student_id = ? AND e.status = 'Enrolled'`;
    const params = [studentPerson.id];
    if (course_id) { sql += " AND e.course_id = ?"; params.push(Number(course_id)); }
    if (faculty_id) { sql += " AND c.faculty_id = ?"; params.push(Number(faculty_id)); }

    const [enrollments] = await connection.query(sql, params);
    if (!enrollments.length) {
      throw Object.assign(new Error(`${studentPerson.name} is not enrolled in this course.`), { statusCode: 403 });
    }

    const enrollment = enrollments[0];
    const [[dupStu]] = await connection.query(
      "SELECT id, status FROM attendance WHERE enrollment_id = ? AND attendance_date = ? LIMIT 1 FOR UPDATE",
      [enrollment.id, date]
    );
    if (dupStu) {
      throw Object.assign(new Error(`${studentPerson.name} is already marked ${dupStu.status} for ${date}.`), { statusCode: 409 });
    }

    const resolved = await determineStudentStatus(connection, enrollment.course_id, date, status);
    const [ins] = await connection.query(
      "INSERT INTO attendance (enrollment_id, attendance_date, status, scan_method, marked_at) VALUES (?, ?, ?, ?, NOW())",
      [enrollment.id, date, resolved, scan_method]
    );
    const [[record]] = await connection.query("SELECT * FROM attendance WHERE id = ?", [ins.insertId]);
    await connection.commit();
    return { personRole: "Student", person: studentPerson, course: enrollment, record };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function markRemainingAbsent(courseId, date = localDate()) {
  const [result] = await db.query(
    `INSERT INTO attendance (enrollment_id,attendance_date,status,scan_method,marked_at) SELECT e.id,?,'Absent','Auto-Absent',NOW() FROM enrollments e WHERE e.course_id=? AND e.status='Enrolled' AND NOT EXISTS (SELECT 1 FROM attendance a WHERE a.enrollment_id=e.id AND a.attendance_date=?)`,
    [date, courseId, date],
  );
  return result.affectedRows;
}

export async function getFacultyAttendanceHistory() {
  const [rows] = await db.query(
    `SELECT a.*,f.employee_id,u.name,d.code AS department_code FROM faculty_attendance a JOIN faculty f ON f.id=a.faculty_id JOIN users u ON u.id=f.user_id JOIN departments d ON d.id=f.department_id ORDER BY a.date DESC,u.name`,
  );
  return rows;
}

export async function facultyAssignedToCourse(courseId, facultyId) {
  const [rows] = await db.query(
    "SELECT c.id FROM courses c JOIN faculty f ON f.id=c.faculty_id WHERE c.id=? AND c.faculty_id=? AND c.department_id=f.department_id LIMIT 1",
    [courseId, facultyId],
  );
  return rows.length > 0;
}

export async function evaluateSemester({
  department_id,
  semester,
  semester_label,
  repeat_fee_per_course = 5000,
  dry_run = false,
}) {
  const [students] = await db.query(
    "SELECT s.id, s.roll_number, s.semester, s.cgpa, s.academic_status, s.probation_count, u.name AS student_name FROM students s JOIN users u ON u.id=s.user_id WHERE (? = 'all' OR s.department_id=?) AND (? = 'all' OR s.semester=?) AND s.academic_status <> 'Dropped' ORDER BY s.roll_number",
    [
      String(department_id),
      department_id === "all" ? null : Number(department_id),
      String(semester),
      semester === "all" ? null : Number(semester),
    ],
  );
  const preview = [];
  const summaries = {
    promoted_count: 0,
    probation_count: 0,
    repeat_semester_count: 0,
    dropped_count: 0,
  };
  for (const student of students) {
    const [rows] = await db.query(
      `SELECT r.id AS result_id, r.grade, r.midterm_marks, r.final_marks, r.sessional_marks, c.course_code, c.title, c.credit_hours, c.semester AS course_semester
      FROM enrollments e JOIN results r ON r.enrollment_id=e.id JOIN courses c ON c.id=e.course_id WHERE e.student_id=? ORDER BY c.semester, r.id`,
      [student.id],
    );
    const current = rows.filter(
      (r) => Number(r.course_semester) === Number(student.semester),
    );
    const currentWeight = current.reduce(
      (sum, row) => sum + Number(row.credit_hours || 0),
      0,
    );
    const semesterGpa = currentWeight
      ? current.reduce(
          (sum, row) =>
            sum +
            gradePoint(row.grade, totalMarks(row)) *
              Number(row.credit_hours || 0),
          0,
        ) / currentWeight
      : 0;
    const latestByCourse = new Map();
    for (const row of rows) latestByCourse.set(row.course_code, row);
    const allResults = [...latestByCourse.values()];
    const cumulativeWeight = allResults.reduce(
      (sum, row) => sum + Number(row.credit_hours || 0),
      0,
    );
    const cgpa = cumulativeWeight
      ? allResults.reduce(
          (sum, row) =>
            sum +
            gradePoint(row.grade, totalMarks(row)) *
              Number(row.credit_hours || 0),
          0,
        ) / cumulativeWeight
      : 0;
    const failedCurrent = current.filter((row) => !passed(row));
    const priorBacklogs = [...latestByCourse.values()].filter(
      (row) =>
        !passed(row) && Number(row.course_semester) < Number(student.semester),
    );
    let nextStatus;
    let nextSemester = Number(student.semester);
    let probationCount = Number(student.probation_count || 0);
    if (failedCurrent.length <= 2 && cgpa >= 2) {
      nextStatus = "Promoted";
      nextSemester = Math.min(8, nextSemester + 1);
      probationCount = 0;
    } else if (
      failedCurrent.length >= 1 &&
      failedCurrent.length <= 2 &&
      cgpa >= 1.5 &&
      cgpa < 2
    ) {
      probationCount += 1;
      if (probationCount >= 2) nextStatus = "Dropped";
      else {
        nextStatus = "Probation";
        nextSemester = Math.min(8, nextSemester + 1);
      }
    } else if (student.academic_status === "Repeat Semester")
      nextStatus = "Dropped";
    else nextStatus = "Repeat Semester";
    summaries[`${nextStatus.toLowerCase().replaceAll(" ", "_")}_count`] += 1;
    preview.push({
      student_id: student.id,
      roll_number: student.roll_number,
      student_name: student.student_name,
      current_semester: Number(student.semester),
      semester_gpa: Number(semesterGpa.toFixed(2)),
      cgpa: Number(cgpa.toFixed(2)),
      failed_subjects: failedCurrent.map((r) => ({
        course_code: r.course_code,
        title: r.title,
      })),
      failed_courses_count: failedCurrent.length,
      backlog_courses_count: priorBacklogs.length,
      next_semester: nextSemester,
      current_status: student.academic_status,
      next_status: nextStatus,
      probation_count: probationCount,
      semester_label,
      repeat_fee_per_course: Number(repeat_fee_per_course),
    });
  }
  if (!dry_run) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      for (const row of preview)
        await connection.query(
          "UPDATE students SET semester=?, academic_status=?, cgpa=?, probation_count=? WHERE id=? AND academic_status <> 'Dropped'",
          [
            row.next_semester,
            row.next_status,
            row.cgpa,
            row.probation_count,
            row.student_id,
          ],
        );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
  return {
    ...summaries,
    student_count: preview.length,
    dry_run: Boolean(dry_run),
    preview,
  };
}

export const enrollmentAssignedToFaculty = async (enrollment_id, facultyId) => {
  const [rows] = await db.query(
    "SELECT e.id FROM enrollments e JOIN courses c ON e.course_id = c.id WHERE e.id = ? AND c.faculty_id = ?",
    [enrollment_id, facultyId],
  );
  return rows.length > 0;
};

export const academicRecordAssignedToFaculty = async (table, id, facultyId) => {
  if (!["attendance", "results"].includes(table)) return false;
  const [rows] = await db.query(
    `SELECT r.id FROM ${table} r JOIN enrollments e ON r.enrollment_id = e.id JOIN courses c ON e.course_id = c.id WHERE r.id = ? AND c.faculty_id = ?`,
    [id, facultyId],
  );
  return rows.length > 0;
};

export const markAttendance = async (
  enrollment_id,
  attendance_date = localDate(),
  status = "Auto",
) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [[enrollment]] = await connection.query(
      "SELECT e.id,c.id AS course_id FROM enrollments e JOIN courses c ON c.id=e.course_id WHERE e.id=? AND e.status='Enrolled' FOR UPDATE",
      [enrollment_id],
    );
    if (!enrollment)
      throw Object.assign(
        new Error("Student is not actively enrolled in this course."),
        { statusCode: 403 },
      );
    const date = attendance_date || localDate();
    const resolved = await determineStudentStatus(
      connection,
      enrollment.course_id,
      date,
      status || "Auto",
    );
    const [res] = await connection.query(
      "INSERT INTO attendance (enrollment_id,attendance_date,status,scan_method,marked_at) VALUES (?, ?, ?, 'Manual', NOW())",
      [enrollment_id, date, resolved],
    );
    await connection.commit();
    return res.insertId;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

export const getStudentAttendance = async (studentId, facultyId) => {
  const [rows] = await db.query(
    `
    SELECT a.*, c.course_code, c.title
    FROM attendance a
    JOIN enrollments e ON a.enrollment_id = e.id
    JOIN courses c ON e.course_id = c.id
    WHERE e.student_id = ? AND (? IS NULL OR c.faculty_id = ?)
  `,
    [studentId, facultyId || null, facultyId || null],
  );
  return rows;
};

export const updateAttendance = async (id, { attendance_date, status }) => {
  const [result] = await db.query(
    "UPDATE attendance SET attendance_date = ?, status = ? WHERE id = ?",
    [attendance_date, status, id],
  );
  if (result.affectedRows > 0) return true;
  const [rows] = await db.query("SELECT id FROM attendance WHERE id = ?", [id]);
  return rows.length > 0;
};

export const saveResult = async ({
  enrollment_id,
  midterm_marks,
  final_marks,
  sessional_marks,
  grade,
}) => {
  const [res] = await db.query(
    `
    INSERT INTO results (enrollment_id, midterm_marks, final_marks, sessional_marks, grade)
    VALUES (?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE midterm_marks=?, final_marks=?, sessional_marks=?, grade=?
  `,
    [
      enrollment_id,
      midterm_marks,
      final_marks,
      sessional_marks,
      grade,
      midterm_marks,
      final_marks,
      sessional_marks,
      grade,
    ],
  );
  return res.insertId;
};

export const getStudentResults = async (studentId, facultyId) => {
  const [rows] = await db.query(
    `
    SELECT r.*, c.course_code, c.title, c.credit_hours
    FROM results r
    JOIN enrollments e ON r.enrollment_id = e.id
    JOIN courses c ON e.course_id = c.id
    WHERE e.student_id = ? AND (? IS NULL OR c.faculty_id = ?)
  `,
    [studentId, facultyId || null, facultyId || null],
  );
  return rows;
};

export const updateResult = async (
  id,
  { midterm_marks, final_marks, sessional_marks, grade },
) => {
  const [result] = await db.query(
    "UPDATE results SET midterm_marks = ?, final_marks = ?, sessional_marks = ?, grade = ? WHERE id = ?",
    [midterm_marks, final_marks, sessional_marks, grade, id],
  );
  if (result.affectedRows > 0) return true;
  const [rows] = await db.query("SELECT id FROM results WHERE id = ?", [id]);
  return rows.length > 0;
};
