import db from "../config/db.js";
import { dispatchSystemNotice } from "../utils/noticeDispatcher.js";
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

function computeGradeFromMarks(total) {
  const score = Number(total || 0);
  if (score >= 90) return "A+";
  if (score >= 85) return "A";
  if (score >= 80) return "A-";
  if (score >= 75) return "B+";
  if (score >= 70) return "B";
  if (score >= 65) return "B-";
  if (score >= 60) return "C+";
  if (score >= 55) return "C";
  if (score >= 50) return "D";
  return "F";
}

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
    "SELECT start_time FROM class_schedules WHERE course_id=? ORDER BY id LIMIT 1",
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
        [cleanId, cleanId],
      );
      if (fRow) facultyPerson = fRow;
      else if (targetRole === "Faculty")
        throw Object.assign(new Error("Faculty member not found."), {
          statusCode: 404,
        });
    }

    if (!facultyPerson) {
      const [[sRow]] = await connection.query(
        `SELECT s.id, u.name, s.roll_number, s.avatar_url
         FROM students s JOIN users u ON u.id = s.user_id
         WHERE s.qr_token = ? OR LOWER(s.roll_number) = LOWER(?) LIMIT 1 FOR UPDATE`,
        [cleanId, cleanId],
      );
      if (sRow) studentPerson = sRow;
    }

    if (!facultyPerson && !studentPerson) {
      throw Object.assign(new Error("Record not found. Check ID or QR card."), {
        statusCode: 404,
      });
    }

    if (facultyPerson) {
      if (faculty_id) {
        throw Object.assign(
          new Error("Teachers can only mark student attendance."),
          { statusCode: 403 },
        );
      }
      const [[dupFac]] = await connection.query(
        "SELECT id, status FROM faculty_attendance WHERE faculty_id = ? AND date = ? LIMIT 1 FOR UPDATE",
        [facultyPerson.id, date],
      );
      if (dupFac) {
        throw Object.assign(
          new Error(
            `${facultyPerson.name} is already marked ${dupFac.status} for ${date}.`,
          ),
          { statusCode: 409 },
        );
      }
      const facStatus =
        status === "Auto"
          ? date === localDate() &&
            new Date().getHours() * 60 + new Date().getMinutes() > 555
            ? "Late"
            : "Present"
          : status;

      await connection.query(
        "INSERT INTO faculty_attendance (faculty_id, date, status, scan_method, marked_at) VALUES (?, ?, ?, ?, NOW())",
        [facultyPerson.id, date, facStatus, scan_method],
      );
      const [[record]] = await connection.query(
        "SELECT * FROM faculty_attendance WHERE faculty_id = ? AND date = ?",
        [facultyPerson.id, date],
      );
      await connection.commit();
      return { personRole: "Faculty", person: facultyPerson, record };
    }

    let sql = `SELECT e.id, e.course_id, c.course_code, c.section
               FROM enrollments e JOIN courses c ON c.id = e.course_id
               WHERE e.student_id = ? AND e.status = 'Enrolled'`;
    const params = [studentPerson.id];
    if (course_id) {
      sql += " AND e.course_id = ?";
      params.push(Number(course_id));
    }
    if (faculty_id) {
      sql += " AND c.faculty_id = ?";
      params.push(Number(faculty_id));
    }

    const [enrollments] = await connection.query(sql, params);
    if (!enrollments.length) {
      throw Object.assign(
        new Error(`${studentPerson.name} is not enrolled in this course.`),
        { statusCode: 403 },
      );
    }

    const enrollment = enrollments[0];
    const [[dupStu]] = await connection.query(
      "SELECT id, status FROM attendance WHERE enrollment_id = ? AND attendance_date = ? LIMIT 1 FOR UPDATE",
      [enrollment.id, date],
    );
    if (dupStu) {
      throw Object.assign(
        new Error(
          `${studentPerson.name} is already marked ${dupStu.status} for ${date}.`,
        ),
        { statusCode: 409 },
      );
    }

    const resolved = await determineStudentStatus(
      connection,
      enrollment.course_id,
      date,
      status,
    );
    const [ins] = await connection.query(
      "INSERT INTO attendance (enrollment_id, attendance_date, status, scan_method, marked_at) VALUES (?, ?, ?, ?, NOW())",
      [enrollment.id, date, resolved, scan_method],
    );
    const [[record]] = await connection.query(
      "SELECT * FROM attendance WHERE id = ?",
      [ins.insertId],
    );
    await connection.commit();
    return {
      personRole: "Student",
      person: studentPerson,
      course: enrollment,
      record,
    };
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
      FROM enrollments e JOIN results r ON r.enrollment_id=e.id JOIN courses c ON c.id=e.course_id WHERE e.student_id=? AND r.status='Published' ORDER BY c.semester, r.id`,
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
    `SELECT e.id FROM enrollments e
     JOIN courses c ON e.course_id = c.id
     LEFT JOIN class_schedules cs ON cs.course_id = c.id
     WHERE e.id = ? AND (c.faculty_id = ? OR cs.faculty_id = ?) LIMIT 1`,
    [enrollment_id, facultyId, facultyId],
  );
  return rows.length > 0;
};

export const academicRecordAssignedToFaculty = async (table, id, facultyId) => {
  if (!["attendance", "results"].includes(table)) return false;
  const [rows] = await db.query(
    `SELECT r.id FROM ${table} r
     JOIN enrollments e ON r.enrollment_id = e.id
     JOIN courses c ON e.course_id = c.id
     LEFT JOIN class_schedules cs ON cs.course_id = c.id
     WHERE r.id = ? AND (c.faculty_id = ? OR cs.faculty_id = ?) LIMIT 1`,
    [id, facultyId, facultyId],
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

// ==================== RESULTS MODULE ====================

export async function recalculateStudentCgpa(studentId, connection = db) {
  const [rows] = await connection.query(
    `SELECT r.grade, r.midterm_marks, r.final_marks, r.sessional_marks, c.course_code, c.credit_hours
     FROM enrollments e
     JOIN results r ON r.enrollment_id = e.id
     JOIN courses c ON c.id = e.course_id
     WHERE e.student_id = ? AND r.status = 'Published'
     ORDER BY r.id ASC`,
    [Number(studentId)],
  );

  const latestByCourse = new Map();
  for (const row of rows) {
    latestByCourse.set(row.course_code, row);
  }
  const published = [...latestByCourse.values()];
  const totalCredits = published.reduce(
    (sum, r) => sum + Number(r.credit_hours || 3),
    0,
  );
  const cgpa = totalCredits
    ? published.reduce(
        (sum, r) =>
          sum +
          gradePoint(r.grade, totalMarks(r)) * Number(r.credit_hours || 3),
        0,
      ) / totalCredits
    : 0;

  await connection.query("UPDATE students SET cgpa = ? WHERE id = ?", [
    Number(cgpa.toFixed(2)),
    Number(studentId),
  ]);
  return Number(cgpa.toFixed(2));
}


export async function getFacultyResultCourses(facultyId) {
  const [rows] = await db.query(
    `SELECT DISTINCT c.id, c.course_code, c.title, c.semester, c.section, c.credit_hours,
            d.id AS department_id, d.code AS department_code, d.name AS department_name
     FROM courses c
     JOIN departments d ON d.id = c.department_id
     LEFT JOIN class_schedules cs ON cs.course_id = c.id
     WHERE c.faculty_id = ? OR cs.faculty_id = ?
     ORDER BY c.semester ASC, c.course_code ASC`,
    [Number(facultyId), Number(facultyId)],
  );
  return rows;
}

export async function getCourseResultSheet(courseId, facultyId = null) {
  if (facultyId) {
    const [allowed] = await db.query(
      `SELECT c.id FROM courses c
       LEFT JOIN class_schedules cs ON cs.course_id = c.id
       WHERE c.id = ? AND (c.faculty_id = ? OR cs.faculty_id = ?)
       LIMIT 1`,
      [Number(courseId), Number(facultyId), Number(facultyId)],
    );
    if (!allowed.length) {
      throw Object.assign(
        new Error("You are not assigned to this course."),
        { statusCode: 403 },
      );
    }
  }

  const [rows] = await db.query(
    `SELECT
       e.id AS enrollment_id,
       e.student_id,
       s.roll_number,
       s.section,
       s.semester,
       u.name AS student_name,
       s.avatar_url,
       r.id AS result_id,
       r.midterm_marks,
       r.final_marks,
       r.sessional_marks,
       r.grade,
       r.status AS result_status,
       r.published_at
     FROM enrollments e
     JOIN students s ON s.id = e.student_id
     JOIN users u ON u.id = s.user_id
     LEFT JOIN results r ON r.enrollment_id = e.id
     WHERE e.course_id = ? AND e.status = 'Enrolled'
     ORDER BY s.roll_number ASC`,
    [Number(courseId)],
  );
  return rows;
}

export async function getAdminFilteredResults({
  department_id,
  semester,
  course_id,
  status,
} = {}) {
  const conditions = [];
  const params = [];

  if (department_id && department_id !== "all") {
    conditions.push("c.department_id = ?");
    params.push(Number(department_id));
  }
  if (semester && semester !== "all") {
    conditions.push("c.semester = ?");
    params.push(Number(semester));
  }
  if (course_id && course_id !== "all") {
    conditions.push("c.id = ?");
    params.push(Number(course_id));
  }
  if (status && status !== "all") {
    conditions.push("r.status = ?");
    params.push(status);
  }

  const whereClause = conditions.length
    ? `WHERE ${conditions.join(" AND ")}`
    : "";

  const [rows] = await db.query(
    `SELECT
       r.id,
       r.enrollment_id,
       r.midterm_marks,
       r.final_marks,
       r.sessional_marks,
       r.grade,
       r.status,
       r.published_at,
       s.id AS student_id,
       s.roll_number,
       s.section,
       s.cgpa AS current_cgpa,
       u.name AS student_name,
       c.id AS course_id,
       c.course_code,
       c.title AS course_title,
       c.semester,
       c.credit_hours,
       d.id AS department_id,
       d.code AS department_code,
       fu.name AS faculty_name
     FROM results r
     JOIN enrollments e ON e.id = r.enrollment_id
     JOIN students s ON s.id = e.student_id
     JOIN users u ON u.id = s.user_id
     JOIN courses c ON c.id = e.course_id
     JOIN departments d ON d.id = c.department_id
     LEFT JOIN faculty f ON f.id = c.faculty_id
     LEFT JOIN users fu ON fu.id = f.user_id
     ${whereClause}
     ORDER BY FIELD(r.status, 'Pending', 'Published'), d.code ASC, c.semester ASC, c.course_code ASC, s.roll_number ASC`,
    params,
  );
  return rows;
}

export const saveResult = async ({
  enrollment_id,
  midterm_marks,
  final_marks,
  sessional_marks,
  grade,
  submitted_by = null,
  autoPublish = false,
}) => {
  const mid = Number(midterm_marks || 0);
  const fin = Number(final_marks || 0);
  const ses = Number(sessional_marks || 0);
  const total = mid + fin + ses;
  const resolvedGrade = String(grade || "").trim()
    ? String(grade).trim().toUpperCase()
    : computeGradeFromMarks(total);
  const nextStatus = autoPublish ? "Published" : "Pending";

  const [existing] = await db.query(
    "SELECT id, status FROM results WHERE enrollment_id = ? LIMIT 1",
    [Number(enrollment_id)],
  );

  if (existing.length) {
    if (existing[0].status === "Published" && !autoPublish) {
      throw Object.assign(
        new Error("This result has already been published by Admin and is locked."),
        { statusCode: 403 },
      );
    }
    await db.query(
      `UPDATE results
       SET midterm_marks = ?, final_marks = ?, sessional_marks = ?, grade = ?, status = ?,
           published_at = IF(? = 'Published', NOW(), published_at)
       WHERE id = ?`,
      [mid, fin, ses, resolvedGrade, nextStatus, nextStatus, existing[0].id],
    );
    if (autoPublish) {
      const [[enr]] = await db.query(
        "SELECT student_id FROM enrollments WHERE id = ?",
        [Number(enrollment_id)],
      );
      if (enr) await recalculateStudentCgpa(enr.student_id);
    }
    return existing[0].id;
  }

  const [res] = await db.query(
    `INSERT INTO results (enrollment_id, midterm_marks, final_marks, sessional_marks, grade, status, submitted_by, published_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, IF(? = 'Published', NOW(), NULL))`,
    [
      Number(enrollment_id),
      mid,
      fin,
      ses,
      resolvedGrade,
      nextStatus,
      submitted_by,
      nextStatus,
    ],
  );
  if (autoPublish) {
    const [[enr]] = await db.query(
      "SELECT student_id FROM enrollments WHERE id = ?",
      [Number(enrollment_id)],
    );
    if (enr) await recalculateStudentCgpa(enr.student_id);
  }
  return res.insertId;
};


export async function bulkPublishResults(resultIds) {
  const ids = [
    ...new Set(
      resultIds.map(Number).filter((n) => Number.isInteger(n) && n > 0),
    ),
  ];
  if (!ids.length) return { published_count: 0 };

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const placeholders = ids.map(() => "?").join(",");

    const [rows] = await connection.query(
      `SELECT r.id, e.student_id, c.course_code
       FROM results r
       JOIN enrollments e ON e.id = r.enrollment_id
       JOIN courses c ON c.id = e.course_id
       WHERE r.id IN (${placeholders})`,
      ids,
    );

    if (!rows.length) {
      await connection.commit();
      return { published_count: 0 };
    }

    const [upd] = await connection.query(
      `UPDATE results
       SET status = 'Published', published_at = COALESCE(published_at, NOW())
       WHERE id IN (${placeholders})`,
      ids,
    );

    const uniqueStudents = [...new Set(rows.map((r) => r.student_id))];
    for (const studentId of uniqueStudents) {
      await recalculateStudentCgpa(studentId, connection);
    }

    for (const r of rows) {
      await dispatchSystemNotice(
        {
          title: `Result Published: ${r.course_code}`,
          description: `Your official result for ${r.course_code} has been approved and published. Check the Results page for your grade and updated CGPA.`,
          target_role: "Student",
          target_student_id: r.student_id,
        },
        connection,
      );
    }

    await connection.commit();

    return {
      published_count: upd.affectedRows,
      students_updated: uniqueStudents.length,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export const getStudentResults = async (
  studentId,
  facultyId,
  onlyPublished = false,
) => {
  const [rows] = await db.query(
    `SELECT r.*, c.course_code, c.title, c.credit_hours, c.semester
     FROM results r
     JOIN enrollments e ON r.enrollment_id = e.id
     JOIN courses c ON e.course_id = c.id
     WHERE e.student_id = ?
       AND (? IS NULL OR c.faculty_id = ?)
       ${onlyPublished ? "AND r.status = 'Published'" : ""}
     ORDER BY c.semester ASC, c.course_code ASC`,
    [Number(studentId), facultyId || null, facultyId || null],
  );
  return rows;
};

export const updateResult = async (
  id,
  { midterm_marks, final_marks, sessional_marks, grade },
) => {
  const mid = Number(midterm_marks || 0);
  const fin = Number(final_marks || 0);
  const ses = Number(sessional_marks || 0);
  const resolvedGrade = String(grade || "").trim()
    ? String(grade).trim().toUpperCase()
    : computeGradeFromMarks(mid + fin + ses);

  const [result] = await db.query(
    "UPDATE results SET midterm_marks = ?, final_marks = ?, sessional_marks = ?, grade = ? WHERE id = ?",
    [mid, fin, ses, resolvedGrade, Number(id)],
  );

  const [[row]] = await db.query(
    `SELECT r.status, e.student_id
     FROM results r JOIN enrollments e ON e.id = r.enrollment_id
     WHERE r.id = ? LIMIT 1`,
    [Number(id)],
  );
  if (row?.status === "Published") {
    await recalculateStudentCgpa(row.student_id);
  }
  return result.affectedRows > 0;
};