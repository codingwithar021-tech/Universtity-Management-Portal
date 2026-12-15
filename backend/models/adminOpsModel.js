import db from "../config/db.js";
import { dispatchSystemNotice } from "../utils/noticeDispatcher.js";

function validateStrictHttpUrl(rawUrl, fieldLabel = "Link") {
  const clean = String(rawUrl || "").trim();
  if (!clean) return null;
  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    throw Object.assign(
      new Error(`${fieldLabel} must be a valid URL starting with http:// or https://`),
      { statusCode: 400 },
    );
  }
  if (
    !["http:", "https:"].includes(parsed.protocol) ||
    !parsed.hostname ||
    !parsed.hostname.includes(".")
  ) {
    throw Object.assign(
      new Error(
        `${fieldLabel} must be a valid web link (e.g., Google Drive, GitHub, or hosted URL).`,
      ),
      { statusCode: 400 },
    );
  }
  return parsed.toString();
}

export async function generateBulkFeeChallans({
  department_id = "all",
  semester = "all",
  semester_label,
  base_amount,
  repeat_fee_per_course = 5000,
  due_date,
}) {
  const year = new Date().getFullYear();
  const connection = await db.getConnection();
  const lockName = `smiu_bulk_fee_${year}`;
  let locked = false;
  try {
    const [[lock]] = await connection.query(
      "SELECT GET_LOCK(?, 20) AS acquired",
      [lockName],
    );
    if (Number(lock.acquired) !== 1)
      throw new Error("Fee generation is busy. Please retry shortly.");
    locked = true;
    await connection.beginTransaction();

    const [students] = await connection.query(
      `SELECT s.id, s.roll_number, s.department_id, s.semester, s.academic_status, d.code AS dept_code
      FROM students s JOIN departments d ON d.id=s.department_id WHERE (?='all' OR s.department_id=?) AND (?='all' OR s.semester=?) ORDER BY d.code,s.id`,
      [
        String(department_id),
        department_id === "all" ? null : Number(department_id),
        String(semester),
        semester === "all" ? null : Number(semester),
      ],
    );

    const [duplicates] = await connection.query(
      "SELECT f.student_id FROM fees f JOIN students s ON s.id=f.student_id WHERE f.semester_label=? AND (?='all' OR s.department_id=?) AND (?='all' OR s.semester=?)",
      [
        semester_label,
        String(department_id),
        department_id === "all" ? null : Number(department_id),
        String(semester),
        semester === "all" ? null : Number(semester),
      ],
    );

    const duplicateIds = new Set(
      duplicates.map((row) => String(row.student_id)),
    );
    const dropped = students.filter(
      (student) => student.academic_status === "Dropped",
    );
    const eligible = students.filter(
      (student) =>
        student.academic_status !== "Dropped" &&
        !duplicateIds.has(String(student.id)),
    );

    const [resultRows] = eligible.length
      ? await connection.query(
          `SELECT r.id, r.grade, r.midterm_marks, r.final_marks, r.sessional_marks, c.course_code, c.semester AS course_semester, s.id AS student_id
      FROM results r JOIN enrollments e ON e.id=r.enrollment_id JOIN courses c ON c.id=e.course_id JOIN students s ON s.id=e.student_id
      WHERE s.id IN (${eligible.map(() => "?").join(",")}) ORDER BY r.id`,
          eligible.map((student) => student.id),
        )
      : [[]];

    const latestByStudentCourse = new Map();
    for (const row of resultRows) {
      const key = `${row.student_id}:${row.course_code}`;
      if (!latestByStudentCourse.has(key)) latestByStudentCourse.set(key, []);
      latestByStudentCourse.get(key).push(row);
    }

    const backlogCounts = new Map();
    for (const attempts of latestByStudentCourse.values()) {
      const calcMarks = (row) =>
        Number(row.midterm_marks || 0) +
        Number(row.final_marks || 0) +
        Number(row.sessional_marks || 0);

      const failed = attempts.some(
        (row) =>
          String(row.grade || "").toUpperCase() === "F" || calcMarks(row) < 50,
      );
      const passedLater = attempts.some(
        (row) =>
          String(row.grade || "").toUpperCase() !== "F" &&
          calcMarks(row) >= 50,
      );

      if (failed && !passedLater) {
        const studentId = attempts[0].student_id;
        backlogCounts.set(
          String(studentId),
          (backlogCounts.get(String(studentId)) || 0) + 1,
        );
      }
    }

    const [existingNumbers] = await connection.query(
      "SELECT challan_no FROM fees WHERE challan_no LIKE ?",
      [`CH-${year}-%`],
    );
    const sequenceByDept = new Map();
    for (const row of existingNumbers) {
      const match = String(row.challan_no).match(
        new RegExp(`^CH-${year}-(.+)-(\\d+)$`),
      );
      if (match)
        sequenceByDept.set(
          match[1],
          Math.max(sequenceByDept.get(match[1]) || 0, Number(match[2])),
        );
    }

    const generated = eligible.map((student) => {
      const backlogCount = backlogCounts.get(String(student.id)) || 0;
      const feeType = backlogCount
        ? "Combined"
        : student.academic_status === "Repeat Semester"
          ? "Repeat"
          : "Regular";
      const seq = (sequenceByDept.get(student.dept_code) || 0) + 1;
      sequenceByDept.set(student.dept_code, seq);
      return {
        student_id: student.id,
        challan_no: `CH-${year}-${student.dept_code}-${String(seq).padStart(6, "0")}`,
        semester: semester === "all" ? student.semester : Number(semester),
        amount:
          Number(base_amount) + backlogCount * Number(repeat_fee_per_course),
        due_date,
        semester_label,
        fee_type: feeType,
        backlog_count: backlogCount,
      };
    });

    for (let offset = 0; offset < generated.length; offset += 250) {
      const chunk = generated.slice(offset, offset + 250);
      const values = chunk.map(() => "(?, ?, ?, ?, ?, ?, ?, ?)").join(",");
      await connection.query(
        `INSERT INTO fees (student_id, challan_no, semester, amount, due_date, semester_label, fee_type, backlog_courses_count) VALUES ${values}`,
        chunk.flatMap((fee) => [
          fee.student_id,
          fee.challan_no,
          fee.semester,
          fee.amount,
          fee.due_date,
          fee.semester_label,
          fee.fee_type,
          fee.backlog_count,
        ]),
      );
    }

    if (generated.length > 0) {
      await dispatchSystemNotice(
        {
          title: `Fee Challan Issued (${semester_label})`,
          description: `Semester fee challans for ${semester_label} have been generated. Please clear your dues before ${String(due_date).slice(0, 10)} via the Fee Status page.`,
          target_role: "Student",
          department_id: department_id === "all" ? null : Number(department_id),
          semester: semester === "all" ? null : Number(semester),
          is_urgent: 1,
        },
        connection,
      );
    }

    await connection.commit();
    return {
      created_count: generated.length,
      skipped_duplicate_count: students.filter(
        (student) =>
          student.academic_status !== "Dropped" &&
          duplicateIds.has(String(student.id)),
      ).length,
      skipped_dropped_count: dropped.length,
      repeat_billed_students: generated.filter((fee) => fee.backlog_count > 0)
        .length,
      generated,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    if (locked) await connection.query("SELECT RELEASE_LOCK(?)", [lockName]);
    connection.release();
  }
}

export const createFeeChallan = async ({
  student_id,
  challan_no,
  semester,
  amount,
  due_date,
  semester_label,
  fee_type = "Regular",
}) => {
  const year = new Date().getFullYear();
  const label = semester_label || `Sem-${semester}-${year}`;
  const [res] = await db.query(
    "INSERT INTO fees (student_id, challan_no, semester, amount, due_date, semester_label, fee_type, backlog_courses_count) VALUES (?, ?, ?, ?, ?, ?, ?, 0)",
    [student_id, challan_no, semester, amount, due_date, label, fee_type],
  );

  // Scoped personal notice only for this student
  await dispatchSystemNotice({
    title: `New Fee Challan (${challan_no})`,
    description: `A fee challan of PKR ${Number(amount).toLocaleString()} for ${label} has been issued. Due Date: ${String(due_date).slice(0, 10)}.`,
    target_role: "Student",
    target_student_id: Number(student_id),
    is_urgent: 1,
  });

  return res.insertId;
};

export const markFeePaid = async (id) => {
  await db.query(
    "UPDATE fees SET status = 'Paid', paid_at = NOW() WHERE id = ?",
    [id],
  );
};

export const getFees = async (studentId) => {
  const [rows] = await db.query(
    `
    SELECT f.*, u.name AS student_name, s.roll_number
    FROM fees f
    JOIN students s ON f.student_id = s.id
    JOIN users u ON s.user_id = u.id
    WHERE (? IS NULL OR f.student_id = ?)
    ORDER BY f.id DESC
  `,
    [studentId || null, studentId || null],
  );
  return rows;
};

// ==================== SCOPED NOTICES MODULE ====================

export const createNotice = async ({
  title,
  description,
  target_role = "All",
  department_id = null,
  semester = null,
  course_id = null,
  target_student_id = null,
  target_faculty_id = null,
  is_urgent = 0,
  created_by = null,
}) => {
  const cleanTitle = String(title || "").trim();
  const cleanDesc = String(description || "").trim();
  if (!cleanTitle || !cleanDesc) {
    throw Object.assign(
      new Error("Notice title and description are required."),
      { statusCode: 400 },
    );
  }

  let resolvedRole = target_role || "All";
  let resolvedDept = department_id && department_id !== "all" ? Number(department_id) : null;
  let resolvedSem = semester && semester !== "all" ? Number(semester) : null;
  let resolvedCourse = course_id && course_id !== "all" ? Number(course_id) : null;
  let resolvedStudent = target_student_id ? Number(target_student_id) : null;
  let resolvedFaculty = target_faculty_id ? Number(target_faculty_id) : null;

  // Individual targeting overrides broad filters so there is zero data leak
  if (resolvedStudent) {
    resolvedRole = "Student";
    resolvedDept = null;
    resolvedSem = null;
    resolvedCourse = null;
    resolvedFaculty = null;
  } else if (resolvedFaculty) {
    resolvedRole = "Faculty";
    resolvedDept = null;
    resolvedSem = null;
    resolvedCourse = null;
    resolvedStudent = null;
  } else if (resolvedCourse) {
    resolvedRole = "Student";
  }

  const [res] = await db.query(
    `INSERT INTO notices
      (title, description, target_role, department_id, semester, course_id, target_student_id, target_faculty_id, is_urgent, is_auto, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    [
      cleanTitle,
      cleanDesc,
      resolvedRole,
      resolvedDept,
      resolvedSem,
      resolvedCourse,
      resolvedStudent,
      resolvedFaculty,
      is_urgent ? 1 : 0,
      created_by,
    ],
  );
  return res.insertId;
};

export const getNotices = async ({ role, studentProfile = null, facultyProfile = null } = {}) => {
  const baseSelect = `
    SELECT
      n.*,
      u.name AS author_name,
      d.code AS department_code,
      d.name AS department_name,
      c.course_code,
      c.title AS course_title,
      su.name AS target_student_name,
      s.roll_number AS target_student_roll,
      fu.name AS target_faculty_name,
      f.employee_id AS target_faculty_emp_id
    FROM notices n
    LEFT JOIN users u ON u.id = n.created_by
    LEFT JOIN departments d ON d.id = n.department_id
    LEFT JOIN courses c ON c.id = n.course_id
    LEFT JOIN students s ON s.id = n.target_student_id
    LEFT JOIN users su ON su.id = s.user_id
    LEFT JOIN faculty f ON f.id = n.target_faculty_id
    LEFT JOIN users fu ON fu.id = f.user_id
  `;

  // 1. ADMIN: Sees all notices across the university
  if (role === "Admin") {
    const [rows] = await db.query(
      `${baseSelect}
       ORDER BY n.is_urgent DESC, n.id DESC`,
    );
    return rows;
  }

  // 2. STUDENT: Strictly scoped to notices intended for this student's role, dept, semester, enrolled courses, or personal ID
  if (role === "Student" && studentProfile) {
    const [enrolledRows] = await db.query(
      "SELECT course_id FROM enrollments WHERE student_id = ? AND status = 'Enrolled'",
      [Number(studentProfile.id)],
    );
    const courseIds = enrolledRows.map((r) => Number(r.course_id));
    const courseCheck = courseIds.length
      ? `n.course_id IN (${courseIds.map(() => "?").join(",")})`
      : "1=0";

    const [rows] = await db.query(
      `${baseSelect}
       WHERE
         n.target_faculty_id IS NULL
         AND (
           (n.target_student_id IS NOT NULL AND n.target_student_id = ?)
           OR (
             n.target_student_id IS NULL
             AND n.target_role IN ('All', 'Student')
             AND (n.department_id IS NULL OR n.department_id = ?)
             AND (n.semester IS NULL OR n.semester = ?)
             AND (n.course_id IS NULL OR ${courseCheck})
           )
         )
       ORDER BY n.is_urgent DESC, n.id DESC`,
      [
        Number(studentProfile.id),
        Number(studentProfile.department_id),
        Number(studentProfile.semester),
        ...courseIds,
      ],
    );
    return rows;
  }

  // 3. FACULTY: Strictly scoped to All/Faculty notices, their department, personal notices, or notices they created
  if (role === "Faculty" && facultyProfile) {
    const [rows] = await db.query(
      `${baseSelect}
       WHERE
         n.created_by = ?
         OR (
           n.target_student_id IS NULL
           AND n.course_id IS NULL
           AND (
             (n.target_faculty_id IS NOT NULL AND n.target_faculty_id = ?)
             OR (
               n.target_faculty_id IS NULL
               AND n.target_role IN ('All', 'Faculty')
               AND (n.department_id IS NULL OR n.department_id = ?)
             )
           )
         )
       ORDER BY n.is_urgent DESC, n.id DESC`,
      [
        Number(facultyProfile.user_id || 0),
        Number(facultyProfile.id),
        Number(facultyProfile.department_id),
      ],
    );
    return rows;
  }

  return [];
};

export const updateNotice = async (
  id,
  {
    title,
    description,
    target_role,
    department_id = null,
    semester = null,
    course_id = null,
    target_student_id = null,
    target_faculty_id = null,
    is_urgent = 0,
  },
) => {
  let resolvedRole = target_role || "All";
  let resolvedDept = department_id && department_id !== "all" ? Number(department_id) : null;
  let resolvedSem = semester && semester !== "all" ? Number(semester) : null;
  let resolvedCourse = course_id && course_id !== "all" ? Number(course_id) : null;
  let resolvedStudent = target_student_id ? Number(target_student_id) : null;
  let resolvedFaculty = target_faculty_id ? Number(target_faculty_id) : null;

  if (resolvedStudent) {
    resolvedRole = "Student";
    resolvedDept = null;
    resolvedSem = null;
    resolvedCourse = null;
    resolvedFaculty = null;
  } else if (resolvedFaculty) {
    resolvedRole = "Faculty";
    resolvedDept = null;
    resolvedSem = null;
    resolvedCourse = null;
    resolvedStudent = null;
  } else if (resolvedCourse) {
    resolvedRole = "Student";
  }

  const [result] = await db.query(
    `UPDATE notices
     SET title = ?, description = ?, target_role = ?, department_id = ?, semester = ?, course_id = ?,
         target_student_id = ?, target_faculty_id = ?, is_urgent = ?
     WHERE id = ?`,
    [
      String(title || "").trim(),
      String(description || "").trim(),
      resolvedRole,
      resolvedDept,
      resolvedSem,
      resolvedCourse,
      resolvedStudent,
      resolvedFaculty,
      is_urgent ? 1 : 0,
      Number(id),
    ],
  );
  if (result.affectedRows > 0) return true;
  const [rows] = await db.query("SELECT id FROM notices WHERE id = ?", [Number(id)]);
  return rows.length > 0;
};

export const deleteNotice = async (id) => {
  const [result] = await db.query("DELETE FROM notices WHERE id = ?", [Number(id)]);
  return result.affectedRows > 0;
};

export const isNoticeOwnedByUser = async (noticeId, userId) => {
  const [rows] = await db.query(
    "SELECT id FROM notices WHERE id = ? AND created_by = ? LIMIT 1",
    [Number(noticeId), Number(userId)],
  );
  return rows.length > 0;
};

// ==================== ASSIGNMENTS & SUBMISSIONS ====================

export const getFacultyAssignmentCourses = async (facultyId) => {
  const [rows] = await db.query(
    `SELECT DISTINCT c.id, c.course_code, c.title, c.semester, c.section,
            d.id AS department_id, d.code AS department_code, d.name AS department_name
     FROM courses c
     JOIN departments d ON d.id = c.department_id
     LEFT JOIN class_schedules cs ON cs.course_id = c.id
     WHERE c.faculty_id = ? OR cs.faculty_id = ?
     ORDER BY c.semester ASC, c.course_code ASC`,
    [Number(facultyId), Number(facultyId)],
  );
  return rows;
};

export const isFacultyCourse = async (courseId, facultyId) => {
  const [rows] = await db.query(
    `SELECT c.id FROM courses c
     LEFT JOIN class_schedules cs ON cs.course_id = c.id
     WHERE c.id = ? AND (c.faculty_id = ? OR cs.faculty_id = ?)
     LIMIT 1`,
    [Number(courseId), Number(facultyId), Number(facultyId)],
  );
  return rows.length > 0;
};

export const isFacultyAssignment = async (assignmentId, facultyId) => {
  const [rows] = await db.query(
    `SELECT a.id FROM assignments a
     JOIN courses c ON a.course_id = c.id
     LEFT JOIN class_schedules cs ON cs.course_id = c.id
     WHERE a.id = ? AND (c.faculty_id = ? OR cs.faculty_id = ?)
     LIMIT 1`,
    [Number(assignmentId), Number(facultyId), Number(facultyId)],
  );
  return rows.length > 0;
};

export const createAssignment = async ({
  course_id,
  title,
  description,
  due_date,
  resource_url,
  link_label,
  created_by,
}) => {
  const cleanTitle = String(title || "").trim();
  if (!Number.isInteger(Number(course_id)) || Number(course_id) < 1 || !cleanTitle || !due_date) {
    throw Object.assign(
      new Error("Course, assignment title, and due date are required."),
      { statusCode: 400 },
    );
  }
  const validatedUrl = validateStrictHttpUrl(resource_url, "Reference link");
  const cleanLabel = String(link_label || "").trim() || null;

  const [res] = await db.query(
    `INSERT INTO assignments (course_id, title, description, due_date, resource_url, link_label, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      Number(course_id),
      cleanTitle,
      String(description || "").trim(),
      due_date,
      validatedUrl,
      cleanLabel,
      created_by,
    ],
  );

  // Scoped Auto-Notice: Only students enrolled in this exact course see it (zero leak to other departments)
  const [[courseInfo]] = await db.query(
    "SELECT course_code, title, department_id FROM courses WHERE id = ? LIMIT 1",
    [Number(course_id)],
  );
  if (courseInfo) {
    await dispatchSystemNotice({
      title: `New Assignment (${courseInfo.course_code}): ${cleanTitle}`,
      description: `A new assignment "${cleanTitle}" has been posted for ${courseInfo.course_code} — ${courseInfo.title}. Due Date: ${String(due_date).slice(0, 10)}.`,
      target_role: "Student",
      department_id: courseInfo.department_id,
      course_id: Number(course_id),
      created_by,
    });
  }

  return res.insertId;
};

export const getAssignments = async ({ role, facultyId, studentId } = {}) => {
  if (role === "Student") {
    const [rows] = await db.query(
      `SELECT
         a.*,
         c.course_code,
         c.title AS course_title,
         c.semester,
         c.section,
         d.code AS department_code,
         u.name AS teacher_name,
         sub.id AS submission_id,
         sub.submission_url,
         sub.student_note,
         sub.status AS submission_status,
         sub.teacher_remarks,
         sub.is_late,
         sub.is_locked,
         sub.submitted_at,
         sub.reviewed_at
       FROM assignments a
       JOIN courses c ON a.course_id = c.id
       JOIN departments d ON d.id = c.department_id
       JOIN enrollments e ON e.course_id = c.id AND e.student_id = ? AND e.status = 'Enrolled'
       LEFT JOIN users u ON a.created_by = u.id
       LEFT JOIN assignment_submissions sub ON sub.assignment_id = a.id AND sub.student_id = ?
       ORDER BY a.due_date ASC, a.id DESC`,
      [Number(studentId), Number(studentId)],
    );
    return rows;
  }

  const conditions = [];
  const params = [];

  if (role === "Faculty") {
    conditions.push(
      "(c.faculty_id = ? OR EXISTS (SELECT 1 FROM class_schedules cs WHERE cs.course_id = c.id AND cs.faculty_id = ?))",
    );
    params.push(Number(facultyId), Number(facultyId));
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const [rows] = await db.query(
    `SELECT
       a.*,
       c.course_code,
       c.title AS course_title,
       c.semester,
       c.section,
       d.id AS department_id,
       d.code AS department_code,
       u.name AS teacher_name,
       (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status = 'Enrolled') AS total_students,
       (SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id = a.id) AS submitted_count,
       (SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id = a.id AND s.status = 'Pending') AS pending_review_count,
       (SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id = a.id AND s.status = 'Approved') AS approved_count
     FROM assignments a
     JOIN courses c ON a.course_id = c.id
     JOIN departments d ON d.id = c.department_id
     LEFT JOIN users u ON a.created_by = u.id
     ${whereClause}
     ORDER BY a.id DESC`,
    params,
  );
  return rows;
};

export const updateAssignment = async (
  id,
  { course_id, title, description, due_date, resource_url, link_label },
) => {
  const cleanTitle = String(title || "").trim();
  if (!Number.isInteger(Number(course_id)) || Number(course_id) < 1 || !cleanTitle || !due_date) {
    throw Object.assign(
      new Error("Course, assignment title, and due date are required."),
      { statusCode: 400 },
    );
  }
  const validatedUrl = validateStrictHttpUrl(resource_url, "Reference link");
  const cleanLabel = String(link_label || "").trim() || null;

  const [result] = await db.query(
    `UPDATE assignments
     SET course_id = ?, title = ?, description = ?, due_date = ?, resource_url = ?, link_label = ?
     WHERE id = ?`,
    [
      Number(course_id),
      cleanTitle,
      String(description || "").trim(),
      due_date,
      validatedUrl,
      cleanLabel,
      Number(id),
    ],
  );
  if (result.affectedRows > 0) return true;
  const [rows] = await db.query("SELECT id FROM assignments WHERE id = ?", [Number(id)]);
  return rows.length > 0;
};

export const deleteAssignment = async (id) => {
  const [result] = await db.query("DELETE FROM assignments WHERE id = ?", [Number(id)]);
  return result.affectedRows > 0;
};

export const submitStudentAssignment = async ({
  assignment_id,
  student_id,
  submission_url,
  student_note,
}) => {
  const validatedUrl = validateStrictHttpUrl(submission_url, "Submission link");
  if (!validatedUrl) {
    throw Object.assign(
      new Error("Please provide a valid Google Drive, GitHub, or live project URL."),
      { statusCode: 400 },
    );
  }

  const [[assignment]] = await db.query(
    `SELECT a.id, a.due_date, a.course_id
     FROM assignments a
     JOIN enrollments e ON e.course_id = a.course_id AND e.student_id = ? AND e.status = 'Enrolled'
     WHERE a.id = ? LIMIT 1`,
    [Number(student_id), Number(assignment_id)],
  );

  if (!assignment) {
    throw Object.assign(
      new Error("You are not enrolled in the course for this assignment."),
      { statusCode: 403 },
    );
  }

  const dueEnd = new Date(`${String(assignment.due_date).slice(0, 10)}T23:59:59`);
  const isLate = Date.now() > dueEnd.getTime() ? 1 : 0;

  const [[existing]] = await db.query(
    "SELECT id, is_locked, status FROM assignment_submissions WHERE assignment_id = ? AND student_id = ? LIMIT 1",
    [Number(assignment_id), Number(student_id)],
  );

  if (existing) {
    if (Number(existing.is_locked) === 1 && existing.status !== "Rejected") {
      throw Object.assign(
        new Error(
          "This assignment is locked after submission. Ask your teacher or Admin to unlock it before editing.",
        ),
        { statusCode: 403 },
      );
    }

    await db.query(
      `UPDATE assignment_submissions
       SET submission_url = ?, student_note = ?, status = 'Pending', teacher_remarks = NULL,
           is_late = ?, is_locked = 1, submitted_at = NOW(), reviewed_at = NULL, reviewed_by = NULL
       WHERE id = ?`,
      [
        validatedUrl,
        String(student_note || "").trim() || null,
        isLate,
        existing.id,
      ],
    );
    return { id: existing.id, is_late: Boolean(isLate) };
  }

  const [ins] = await db.query(
    `INSERT INTO assignment_submissions
      (assignment_id, student_id, submission_url, student_note, status, is_late, is_locked, submitted_at)
     VALUES (?, ?, ?, ?, 'Pending', ?, 1, NOW())`,
    [
      Number(assignment_id),
      Number(student_id),
      validatedUrl,
      String(student_note || "").trim() || null,
      isLate,
    ],
  );
  return { id: ins.insertId, is_late: Boolean(isLate) };
};

export const getAssignmentSubmissions = async (assignmentId) => {
  const [rows] = await db.query(
    `SELECT
       e.student_id,
       s.roll_number,
       s.section,
       u.name AS student_name,
       sub.id AS submission_id,
       sub.submission_url,
       sub.student_note,
       sub.status,
       sub.teacher_remarks,
       sub.is_late,
       sub.is_locked,
       sub.submitted_at,
       sub.reviewed_at
     FROM assignments a
     JOIN enrollments e ON e.course_id = a.course_id AND e.status = 'Enrolled'
     JOIN students s ON s.id = e.student_id
     JOIN users u ON u.id = s.user_id
     LEFT JOIN assignment_submissions sub ON sub.assignment_id = a.id AND sub.student_id = s.id
     WHERE a.id = ?
     ORDER BY FIELD(COALESCE(sub.status, 'Not Submitted'), 'Pending', 'Rejected', 'Approved', 'Not Submitted'), s.roll_number ASC`,
    [Number(assignmentId)],
  );
  return rows;
};

export const reviewAssignmentSubmission = async (
  submissionId,
  { action, teacher_remarks, reviewer_id },
) => {
  const [[sub]] = await db.query(
    `SELECT sub.id, sub.assignment_id, sub.student_id, a.title AS assignment_title, c.course_code
     FROM assignment_submissions sub
     JOIN assignments a ON a.id = sub.assignment_id
     JOIN courses c ON c.id = a.course_id
     WHERE sub.id = ? LIMIT 1`,
    [Number(submissionId)],
  );
  if (!sub) {
    throw Object.assign(new Error("Submission not found."), { statusCode: 404 });
  }

  const remarks = String(teacher_remarks || "").trim() || null;

  if (action === "Approve") {
    await db.query(
      `UPDATE assignment_submissions
       SET status = 'Approved', teacher_remarks = ?, is_locked = 1, reviewed_at = NOW(), reviewed_by = ?
       WHERE id = ?`,
      [remarks, reviewer_id, Number(submissionId)],
    );
    await dispatchSystemNotice({
      title: `Assignment Approved (${sub.course_code})`,
      description: `Your submission for "${sub.assignment_title}" (${sub.course_code}) has been approved.${remarks ? ` Remarks: ${remarks}` : ""}`,
      target_role: "Student",
      target_student_id: sub.student_id,
    });
    return { assignment_id: sub.assignment_id, status: "Approved" };
  }

  if (action === "Reject") {
    await db.query(
      `UPDATE assignment_submissions
       SET status = 'Rejected', teacher_remarks = ?, is_locked = 0, reviewed_at = NOW(), reviewed_by = ?
       WHERE id = ?`,
      [remarks, reviewer_id, Number(submissionId)],
    );
    await dispatchSystemNotice({
      title: `Assignment Rejected — Resubmit Required (${sub.course_code})`,
      description: `Your submission for "${sub.assignment_title}" (${sub.course_code}) was rejected and unlocked for resubmission.${remarks ? ` Teacher Remarks: ${remarks}` : ""}`,
      target_role: "Student",
      target_student_id: sub.student_id,
      is_urgent: 1,
    });
    return { assignment_id: sub.assignment_id, status: "Rejected" };
  }

  if (action === "Unlock") {
    await db.query(
      `UPDATE assignment_submissions
       SET is_locked = 0, teacher_remarks = COALESCE(?, teacher_remarks)
       WHERE id = ?`,
      [remarks, Number(submissionId)],
    );
    await dispatchSystemNotice({
      title: `Assignment Unlocked for Editing (${sub.course_code})`,
      description: `Your submission for "${sub.assignment_title}" (${sub.course_code}) has been unlocked. You may now update your link.`,
      target_role: "Student",
      target_student_id: sub.student_id,
    });
    return { assignment_id: sub.assignment_id, status: "Unlocked" };
  }

  throw Object.assign(
    new Error("Action must be Approve, Reject, or Unlock."),
    { statusCode: 400 },
  );
};

export const getSubmissionAssignmentId = async (submissionId) => {
  const [[row]] = await db.query(
    "SELECT assignment_id FROM assignment_submissions WHERE id = ? LIMIT 1",
    [Number(submissionId)],
  );
  return row?.assignment_id || null;
};

export const deleteFee = async (id) => {
  const [result] = await db.query("DELETE FROM fees WHERE id = ?", [id]);
  return result.affectedRows > 0;
};