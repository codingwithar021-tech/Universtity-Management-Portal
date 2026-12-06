import db from "../config/db.js";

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

    // Fixed: Removed non-existent r.total_marks column; compute total from midterm + final + sessional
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

export const createNotice = async ({
  title,
  description,
  target_role,
  created_by,
}) => {
  const [res] = await db.query(
    "INSERT INTO notices (title, description, target_role, created_by) VALUES (?, ?, ?, ?)",
    [title, description, target_role || "All", created_by],
  );
  return res.insertId;
};

export const getNotices = async (role) => {
  const [rows] = await db.query(
    "SELECT * FROM notices WHERE (? = 'Admin' OR target_role = 'All' OR target_role = ?) ORDER BY id DESC",
    [role || "Admin", role || "Admin"],
  );
  return rows;
};

export const createAssignment = async ({
  course_id,
  title,
  description,
  due_date,
  created_by,
}) => {
  const [res] = await db.query(
    "INSERT INTO assignments (course_id, title, description, due_date, created_by) VALUES (?, ?, ?, ?, ?)",
    [course_id, title, description, due_date, created_by],
  );
  return res.insertId;
};

export const getAssignments = async ({ role, facultyId, studentId } = {}) => {
  const [rows] = await db.query(
    `
    SELECT a.*, c.course_code, c.title AS course_title, u.name AS teacher_name
    FROM assignments a
    JOIN courses c ON a.course_id = c.id
    LEFT JOIN users u ON a.created_by = u.id
    LEFT JOIN enrollments e ON e.course_id = c.id AND e.student_id = ?
    WHERE (? <> 'Faculty' OR c.faculty_id = ?)
      AND (? <> 'Student' OR (e.id IS NOT NULL AND c.department_id = (SELECT department_id FROM students WHERE id = ?) AND e.status='Enrolled'))
    ORDER BY a.id DESC
  `,
    [
      studentId || null,
      role || "Admin",
      facultyId || null,
      role || "Admin",
      studentId || null,
    ],
  );
  return rows;
};

export const isFacultyCourse = async (courseId, facultyId) => {
  const [rows] = await db.query(
    "SELECT id FROM courses WHERE id = ? AND faculty_id = ?",
    [courseId, facultyId],
  );
  return rows.length > 0;
};

export const isFacultyAssignment = async (assignmentId, facultyId) => {
  const [rows] = await db.query(
    "SELECT a.id FROM assignments a JOIN courses c ON a.course_id = c.id WHERE a.id = ? AND c.faculty_id = ?",
    [assignmentId, facultyId],
  );
  return rows.length > 0;
};

export const updateAssignment = async (
  id,
  { course_id, title, description, due_date },
) => {
  const [result] = await db.query(
    "UPDATE assignments SET course_id = ?, title = ?, description = ?, due_date = ? WHERE id = ?",
    [course_id, title, description, due_date, id],
  );
  if (result.affectedRows > 0) return true;
  const [rows] = await db.query("SELECT id FROM assignments WHERE id = ?", [
    id,
  ]);
  return rows.length > 0;
};

export const deleteAssignment = async (id) => {
  const [result] = await db.query("DELETE FROM assignments WHERE id = ?", [id]);
  if (result.affectedRows > 0) return true;
  const [rows] = await db.query("SELECT id FROM assignments WHERE id = ?", [
    id,
  ]);
  return rows.length > 0;
};

export const updateNotice = async (id, { title, description, target_role }) => {
  const [result] = await db.query(
    "UPDATE notices SET title = ?, description = ?, target_role = ? WHERE id = ?",
    [title, description, target_role, id],
  );
  if (result.affectedRows > 0) return true;
  const [rows] = await db.query("SELECT id FROM notices WHERE id = ?", [id]);
  return rows.length > 0;
};

export const deleteNotice = async (id) => {
  const [result] = await db.query("DELETE FROM notices WHERE id = ?", [id]);
  return result.affectedRows > 0;
};

export const deleteFee = async (id) => {
  const [result] = await db.query("DELETE FROM fees WHERE id = ?", [id]);
  return result.affectedRows > 0;
};