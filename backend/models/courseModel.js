import db from "../config/db.js";

export const getAllCourses = async ({ role, facultyId, studentId } = {}) => {
  const [rows] = await db.query(`
    SELECT c.*, d.code AS dept_code, d.name AS dept_name, u.name AS teacher_name, f.employee_id AS teacher_employee_id, f.avatar_url AS teacher_avatar_url,
      (SELECT COUNT(*) FROM enrollments ec WHERE ec.course_id = c.id AND ec.status = 'Enrolled') AS enrolled_count,
      CASE WHEN ? = 'Student' AND e.student_id IS NOT NULL THEN 1 ELSE 0 END AS is_enrolled
    FROM courses c
    JOIN departments d ON c.department_id = d.id
    LEFT JOIN faculty f ON c.faculty_id = f.id
    LEFT JOIN users u ON f.user_id = u.id
    LEFT JOIN enrollments e ON e.course_id = c.id AND e.student_id = ?
    WHERE (? <> 'Faculty' OR c.faculty_id = ?)
      AND (? <> 'Student' OR c.department_id = (SELECT department_id FROM students WHERE id = ?))
    ORDER BY is_enrolled DESC, c.id DESC
  `, [role || "Admin", studentId || null, role || "Admin", facultyId || null, role || "Admin", studentId || null]);
  return rows;
};

export const getAllEnrollments = async ({ role, facultyId, studentId, courseId } = {}) => {
  const [rows] = await db.query(`
    SELECT
      e.id,
      e.student_id,
      e.course_id,
      e.section,
      e.registration_type,
      e.status,
      s.roll_number,
      u.name AS student_name,
      c.course_code,
      c.title AS course_title,
      e.enrolled_at
    FROM enrollments e
    JOIN students s ON e.student_id = s.id
    JOIN users u ON s.user_id = u.id
    JOIN courses c ON e.course_id = c.id
    WHERE (? <> 'Faculty' OR c.faculty_id = ?)
      AND (? <> 'Student' OR e.student_id = ?)
      AND (? IS NULL OR e.course_id = ?)
    ORDER BY e.id DESC
  `, [role || "Admin", facultyId || null, role || "Admin", studentId || null, courseId || null, courseId || null]);
  return rows;
};

export const addCourse = async ({ course_code, title, credit_hours, department_id, semester, faculty_id, section = "A", schedule_slot = null, room_no = null, max_seats = 50, prerequisite_course_id = null }) => {
  const [[duplicate]] = await db.query("SELECT id FROM courses WHERE course_code=? AND section=? AND semester=?", [course_code, section, semester]);
  if (duplicate) throw Object.assign(new Error("Course code already exists for this section and semester."), { statusCode: 409 });
  const [result] = await db.query(
    "INSERT INTO courses (course_code, title, credit_hours, department_id, semester, faculty_id, section, schedule_slot, room_no, max_seats, prerequisite_course_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [course_code, title, credit_hours, department_id, semester, faculty_id || null, section, schedule_slot || null, room_no || null, Number(max_seats) || 50, prerequisite_course_id || null]
  );
  return result.insertId;
};

export const enrollStudentInCourse = async (student_id, course_id, section = null, registration_type = "Admin") => {
  const [result] = await db.query(
    "INSERT INTO enrollments (student_id, course_id, section, registration_type) SELECT ?, c.id, COALESCE(?, c.section), ? FROM courses c WHERE c.id = ?",
    [student_id, section || null, registration_type, course_id]
  );
  return result.insertId;
};

export const enrollStudentsInCourse = async (studentIds, courseId, requestedSection = null) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [[course]] = await connection.query("SELECT id, section, department_id, semester, course_code FROM courses WHERE id = ?", [courseId]);
    if (!course) throw new Error("Course not found.");
    const section = requestedSection || course.section || "A";
    const existingIds = new Set();
    for (let offset = 0; offset < studentIds.length; offset += 500) {
      const chunk = studentIds.slice(offset, offset + 500);
      const placeholders = chunk.map(() => "?").join(",");
      const [rows] = await connection.query(`SELECT student_id FROM enrollments WHERE course_id = ? AND student_id IN (${placeholders})`, [courseId, ...chunk]);
      rows.forEach((row) => existingIds.add(String(row.student_id)));
    }
    const duplicates = studentIds.filter((studentId) => existingIds.has(String(studentId)));
    const newIds = studentIds.filter((studentId) => !existingIds.has(String(studentId)));
    for (let offset = 0; offset < newIds.length; offset += 500) {
      const chunk = newIds.slice(offset, offset + 500); const marks = chunk.map(() => "?").join(",");
      const [students] = await connection.query(`SELECT id, department_id, academic_status FROM students WHERE id IN (${marks})`, chunk);
      if (students.length !== chunk.length) throw Object.assign(new Error("One or more selected students could not be found."), { statusCode: 400 });
      if (students.some((student) => Number(student.department_id) !== Number(course.department_id))) throw Object.assign(new Error("Department mismatch: Cannot enroll a student into a course from another department."), { statusCode: 400 });
      if (students.some((student) => student.academic_status === "Dropped")) throw Object.assign(new Error("Dropped students cannot be enrolled."), { statusCode: 400 });
      const [alreadyInCode] = await connection.query(`SELECT DISTINCT e.student_id FROM enrollments e JOIN courses c ON c.id=e.course_id WHERE e.status='Enrolled' AND c.course_code=? AND c.semester=? AND e.student_id IN (${marks})`, [course.course_code, course.semester, ...chunk]);
      if (alreadyInCode.length) throw Object.assign(new Error("A selected student is already enrolled in another section of this course."), { statusCode: 409 });
    }
    for (let offset = 0; offset < newIds.length; offset += 300) {
      const chunk = newIds.slice(offset, offset + 300);
      const values = chunk.map(() => "(?, ?, ?, 'Admin')").join(",");
      const params = chunk.flatMap((studentId) => [studentId, courseId, section]);
      await connection.query(`INSERT INTO enrollments (student_id, course_id, section, registration_type) VALUES ${values}`, params);
    }
    await connection.commit();
    return { enrolledStudentIds: newIds, duplicateStudentIds: duplicates };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
};

export async function getRegistrationStatus(studentId) {
  const [[student]] = await db.query("SELECT id, department_id, semester, section, academic_status, cgpa, probation_count FROM students WHERE id = ?", [studentId]);
  if (!student) return null;
  const [attempts] = await db.query(`SELECT r.id, r.grade, r.midterm_marks, r.final_marks, r.sessional_marks, c.id AS course_id, c.course_code, c.title, c.semester
    FROM enrollments e JOIN results r ON r.enrollment_id=e.id JOIN courses c ON c.id=e.course_id WHERE e.student_id=? ORDER BY r.id`, [studentId]);
  const latest = new Map(); for (const attempt of attempts) latest.set(attempt.course_code, attempt);
  const failed_courses = [...latest.values()].filter((row) => String(row.grade || "").toUpperCase() === "F" || Number(row.midterm_marks || 0) + Number(row.final_marks || 0) + Number(row.sessional_marks || 0) < 50);
  const failedCodes = new Set(failed_courses.map((row) => row.course_code));
  const [[feeState]] = await db.query("SELECT SUM(status = 'Unpaid') AS unpaid_count, SUM(status = 'Paid') AS paid_count FROM fees WHERE student_id = ? AND semester = ?", [studentId, student.semester]);
  const [unpaidRows] = await db.query("SELECT id, challan_no, semester, amount, due_date, status FROM fees WHERE student_id = ? AND semester = ? AND status = 'Unpaid' ORDER BY id DESC LIMIT 1", [studentId, student.semester]);
  const [courses] = await db.query(`SELECT c.id, c.course_code, c.title, c.credit_hours, c.department_id, c.semester, c.section, c.schedule_slot, c.room_no, c.max_seats, c.prerequisite_course_id, prereq.course_code AS prerequisite_course_code,
    (SELECT COUNT(*) FROM enrollments ec WHERE ec.course_id = c.id AND ec.status = 'Enrolled') AS enrolled_count,
    CASE WHEN e.id IS NULL THEN 0 ELSE 1 END AS is_enrolled, u.name AS teacher_name, prereq.title AS prerequisite_title
    FROM courses c LEFT JOIN enrollments e ON e.course_id=c.id AND e.student_id=?
    LEFT JOIN courses prereq ON prereq.id=c.prerequisite_course_id
    LEFT JOIN faculty f ON f.id=c.faculty_id LEFT JOIN users u ON u.id=f.user_id
    WHERE c.department_id=? AND (c.semester=?${failedCodes.size ? ` OR c.course_code IN (${[...failedCodes].map(() => "?").join(",")})` : ""}) ORDER BY c.section, c.course_code`, [studentId, student.department_id, student.semester, ...failedCodes]);
  const coursesWithFlags = courses.map((course) => ({ ...course, is_repeat: failedCodes.has(course.course_code) || student.academic_status === "Repeat Semester", section_locked: String(course.section || "A").toUpperCase() !== String(student.section || "A").toUpperCase(), section_label: String(course.section || "A").toUpperCase() !== String(student.section || "A").toUpperCase() ? `Assigned to Section ${student.section || "A"}` : null, prerequisite_blocked: Boolean(course.prerequisite_course_id && failedCodes.has(course.prerequisite_course_code)) }));
  const unpaid = Number(feeState?.unpaid_count || 0) > 0;
  const paid = Number(feeState?.paid_count || 0) > 0;
  if (student.academic_status === "Dropped") return { is_unlocked: false, lock_reason: "ACADEMIC_HOLD", academic_status: student.academic_status, cgpa: Number(student.cgpa || 0), probation_count: Number(student.probation_count || 0), failed_courses, unpaid_fee: unpaidRows[0] || null, student_section: student.section, eligible_courses: coursesWithFlags };
  return { is_unlocked: !unpaid && paid, lock_reason: unpaid || !paid ? "UNPAID_VOUCHER" : null, academic_status: student.academic_status, cgpa: Number(student.cgpa || 0), probation_count: Number(student.probation_count || 0), failed_courses, unpaid_fee: unpaidRows[0] || null, student_section: student.section, eligible_courses: coursesWithFlags };
}

export async function selfEnroll(studentId, courseId) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [[student]] = await connection.query("SELECT department_id, semester, section, academic_status FROM students WHERE id = ? FOR UPDATE", [studentId]);
    const [[course]] = await connection.query("SELECT * FROM courses WHERE id = ? FOR UPDATE", [courseId]);
    if (student?.academic_status === "Dropped") throw Object.assign(new Error("Academic Hold: Please contact SMIU Administration / HOD."), { statusCode: 403 });
    if (!student || !course || Number(course.department_id) !== Number(student.department_id)) throw Object.assign(new Error("Course is not available for your department and semester."), { statusCode: 400 });
    if (String(course.section || "A").toUpperCase() !== String(student.section || "A").toUpperCase()) throw Object.assign(new Error(`This course is assigned to Section ${student.section || "A"}.`), { statusCode: 403 });
    const [[prerequisite]] = course.prerequisite_course_id ? await connection.query(`SELECT c.course_code FROM courses c WHERE c.id=?`, [course.prerequisite_course_id]) : [[null]];
    if (prerequisite) {
      const [[latestPrerequisite]] = await connection.query(`SELECT r.grade, r.midterm_marks, r.final_marks, r.sessional_marks FROM results r JOIN enrollments e ON e.id=r.enrollment_id JOIN courses c ON c.id=e.course_id WHERE e.student_id=? AND c.course_code=? ORDER BY r.id DESC LIMIT 1`, [studentId, prerequisite.course_code]);
      const marks = latestPrerequisite ? Number(latestPrerequisite.midterm_marks || 0) + Number(latestPrerequisite.final_marks || 0) + Number(latestPrerequisite.sessional_marks || 0) : 0;
      if (!latestPrerequisite || String(latestPrerequisite.grade || "").toUpperCase() === "F" || marks < 50) throw Object.assign(new Error("Prerequisite course not passed yet."), { statusCode: 403 });
    }
    const [[isCurrentTerm]] = await connection.query("SELECT COUNT(*) AS total FROM courses WHERE id=? AND semester=?", [courseId, student.semester]);
    if (!Number(isCurrentTerm.total)) {
      const [priorAttempts] = await connection.query(`SELECT r.id, r.grade, r.midterm_marks, r.final_marks, r.sessional_marks, c.course_code FROM results r JOIN enrollments e ON e.id=r.enrollment_id JOIN courses c ON c.id=e.course_id WHERE e.student_id=? AND c.course_code=? ORDER BY r.id`, [studentId, course.course_code]);
      const latestAttempt = priorAttempts.at(-1); const marks = latestAttempt ? Number(latestAttempt.midterm_marks || 0) + Number(latestAttempt.final_marks || 0) + Number(latestAttempt.sessional_marks || 0) : 0;
      if (!latestAttempt || (String(latestAttempt.grade || "").toUpperCase() !== "F" && marks >= 50)) throw Object.assign(new Error("Course is not available for your department and semester."), { statusCode: 400 });
    }
    const [[fee]] = await connection.query("SELECT SUM(status='Unpaid') AS unpaid_count, SUM(status='Paid') AS paid_count FROM fees WHERE student_id=? AND semester=? FOR UPDATE", [studentId, student.semester]);
    if (Number(fee.unpaid_count || 0) || !Number(fee.paid_count || 0)) throw Object.assign(new Error("Semester fee voucher must be paid before course registration."), { statusCode: 403 });
    const [[existing]] = await connection.query("SELECT e.id FROM enrollments e JOIN courses ec ON ec.id=e.course_id WHERE e.student_id=? AND ec.course_code=? AND ec.semester=? AND e.status='Enrolled'", [studentId, course.course_code, course.semester]);
    if (existing) throw Object.assign(new Error("You are already registered in another section of this course."), { statusCode: 409 });
    const [[count]] = await connection.query("SELECT COUNT(*) AS total FROM enrollments WHERE course_id=? AND status='Enrolled' FOR UPDATE", [courseId]);
    if (Number(count.total) >= Number(course.max_seats || 50)) throw Object.assign(new Error("No seats are available in this section."), { statusCode: 409 });
    const [result] = await connection.query("INSERT INTO enrollments (student_id, course_id, section, registration_type) VALUES (?, ?, ?, 'Self')", [studentId, courseId, course.section]);
    await connection.commit(); return result.insertId;
  } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
}

export const isCourseEnrolledByStudent = async (studentId, courseId) => {
  const [rows] = await db.query("SELECT id FROM enrollments WHERE student_id = ? AND course_id = ?", [studentId, courseId]);
  return rows.length > 0;
};

export const updateCourse = async (id, { course_code, title, credit_hours, department_id, semester, faculty_id, section = "A", schedule_slot = null, room_no = null, max_seats = 50, prerequisite_course_id = null }) => {
  const [[duplicate]] = await db.query("SELECT id FROM courses WHERE course_code=? AND section=? AND semester=? AND id<>?", [course_code, section, semester, id]);
  if (duplicate) throw Object.assign(new Error("Course code already exists for this section and semester."), { statusCode: 409 });
  const [result] = await db.query(
    "UPDATE courses SET course_code = ?, title = ?, credit_hours = ?, department_id = ?, semester = ?, faculty_id = ?, section = ?, schedule_slot = ?, room_no = ?, max_seats = ?, prerequisite_course_id = ? WHERE id = ?",
    [course_code, title, credit_hours, department_id, semester, faculty_id || null, section, schedule_slot || null, room_no || null, Number(max_seats) || 50, prerequisite_course_id || null, id]
  );
  if (result.affectedRows > 0) return true;
  const [rows] = await db.query("SELECT id FROM courses WHERE id = ?", [id]);
  return rows.length > 0;
};

export const deleteCourse = async (id) => {
  const [result] = await db.query("DELETE FROM courses WHERE id = ?", [id]);
  return result.affectedRows > 0;
};
