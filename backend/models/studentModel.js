import db from "../config/db.js";

export const getAllStudents = async ({ role, facultyId, studentId } = {}) => {
  const [rows] = await db.query(`
    SELECT s.*, u.name, u.email, d.code AS dept_code, d.name AS dept_name
    FROM students s
    JOIN users u ON s.user_id = u.id
    JOIN departments d ON s.department_id = d.id
    WHERE (? <> 'Student' OR s.id = ?)
      AND (? <> 'Faculty' OR EXISTS (
        SELECT 1
        FROM enrollments e
        JOIN courses c ON e.course_id = c.id
        WHERE e.student_id = s.id
          AND c.faculty_id = ?
      ))
    ORDER BY s.id DESC
  `, [role || "Admin", studentId || null, role || "Admin", facultyId || null]);
  return rows;
};

const profileFields = ["avatar_url", "father_name", "cnic", "gender", "date_of_birth", "address", "admission_year"];
const nullable = (value) => value === "" || value === undefined ? null : value;

export const createStudentAccount = async ({ name, email, passwordHash, department_id, semester, phone, avatar_url, father_name, cnic, gender, date_of_birth, address, admission_year, section = "A", batch = "Fall-2026", initial_fee_amount, initial_fee_due_date }) => {
  const connection = await db.getConnection();
  const year = new Date().getFullYear();
  const lockName = `smiu_student_${Number(department_id)}_${year}`;
  let lockAcquired = false; let feeLockAcquired = false;
  try {
    await connection.beginTransaction();
    const [[department]] = await connection.query("SELECT code FROM departments WHERE id = ? FOR UPDATE", [department_id]);
    if (!department) { const error = new Error("The selected department is invalid."); error.code = "ER_NO_REFERENCED_ROW_2"; throw error; }
    const [[lock]] = await connection.query("SELECT GET_LOCK(?, 10) AS acquired", [lockName]);
    if (Number(lock.acquired) !== 1) throw new Error("Could not reserve a unique student ID. Please retry.");
    lockAcquired = true;
    const departmentCode = String(department.code).toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "");
    const prefix = `SMIU-${departmentCode}-${year}-`;
    const userResult = await connection.query("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'Student')", [name, email, passwordHash]);
    const user_id = userResult[0].insertId;
    let studentId; let rollNumber;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const [existing] = await connection.query("SELECT roll_number FROM students WHERE roll_number LIKE ?", [`${prefix}%`]);
      const nextSequence = existing.reduce((max, row) => {
        const sequence = Number(String(row.roll_number).slice(prefix.length));
        return Number.isInteger(sequence) ? Math.max(max, sequence) : max;
      }, 0) + 1;
      rollNumber = `${prefix}${String(nextSequence).padStart(4, "0")}`;
      try {
        const [result] = await connection.query(
          `INSERT INTO students (user_id, roll_number, department_id, semester, phone, section, batch, ${profileFields.join(", ")}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)` ,
          [user_id, rollNumber, department_id, semester || 1, nullable(phone), section, batch, nullable(avatar_url), nullable(father_name), nullable(cnic), nullable(gender), nullable(date_of_birth), nullable(address), nullable(admission_year)]
        );
        studentId = result.insertId;
        break;
      } catch (error) { if (error.code !== "ER_DUP_ENTRY" || attempt === 19) throw error; }
    }
    if (Number(initial_fee_amount) > 0 && initial_fee_due_date) {
      const feeLockName = `smiu_bulk_fee_${year}`;
      const [[feeLock]] = await connection.query("SELECT GET_LOCK(?, 20) AS acquired", [feeLockName]);
      if (Number(feeLock.acquired) !== 1) throw new Error("Could not reserve a unique fee challan number. Please retry.");
      feeLockAcquired = true;
      const feeYear = new Date().getFullYear();
      const [challans] = await connection.query("SELECT challan_no FROM fees WHERE challan_no LIKE ?", [`CH-${feeYear}-${departmentCode}-%`]);
      const sequence = challans.reduce((max, row) => { const match = String(row.challan_no).match(/-(\d+)$/); return match ? Math.max(max, Number(match[1])) : max; }, 0) + 1;
      const challanNo = `CH-${feeYear}-${departmentCode}-${String(sequence).padStart(6, "0")}`;
      await connection.query("INSERT INTO fees (student_id, challan_no, semester, amount, due_date, semester_label, fee_type, backlog_courses_count) VALUES (?, ?, 1, ?, ?, ?, 'Regular', 0)", [studentId, challanNo, Number(initial_fee_amount), initial_fee_due_date, batch]);
    }
    await connection.commit();
    return { studentId, user_id, roll_number: rollNumber };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    if (feeLockAcquired) await connection.query("SELECT RELEASE_LOCK(?)", [`smiu_bulk_fee_${year}`]);
    if (lockAcquired) await connection.query("SELECT RELEASE_LOCK(?)", [lockName]);
    connection.release();
  }
};

export const updateStudent = async (id, { name, email, department_id, semester, phone, avatar_url, father_name, cnic, gender, date_of_birth, address, admission_year, section = "A", batch = "Fall-2026" }) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query("SELECT user_id FROM students WHERE id = ?", [id]);
    if (!rows.length) { await connection.rollback(); return false; }
    await connection.query("UPDATE users SET name = ?, email = ? WHERE id = ?", [name, email, rows[0].user_id]);
    await connection.query(
      "UPDATE students SET department_id = ?, semester = ?, phone = ?, section = ?, batch = ?, avatar_url = ?, father_name = ?, cnic = ?, gender = ?, date_of_birth = ?, address = ?, admission_year = ? WHERE id = ?",
      [department_id, semester, nullable(phone), section, batch, nullable(avatar_url), nullable(father_name), nullable(cnic), nullable(gender), nullable(date_of_birth), nullable(address), nullable(admission_year), id]
    );
    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
};

export const canFacultyViewStudent = async (studentId, facultyId) => {
  const [rows] = await db.query(`SELECT s.id FROM students s JOIN enrollments e ON e.student_id = s.id JOIN courses c ON c.id = e.course_id WHERE s.id = ? AND c.faculty_id = ? LIMIT 1`, [studentId, facultyId]);
  return rows.length > 0;
};

export async function issueStudentCard(id, revoke = false) {
  await db.query(
    revoke
      ? "UPDATE students SET card_issued_at = NULL WHERE id = ?"
      : "UPDATE students SET card_issued_at = NOW() WHERE id = ?",
    [id]
  );
  return getStudentProfile(id);
}

export const getStudentProfile = async (id) => {
  const [[student]] = await db.query(`SELECT s.*, u.name, u.email, d.code AS dept_code, d.name AS dept_name FROM students s JOIN users u ON s.user_id = u.id JOIN departments d ON s.department_id = d.id WHERE s.id = ?`, [id]);
  if (!student) return null;
  const [courses] = await db.query(`SELECT c.id, c.course_code, c.title, c.credit_hours, c.semester, f.id AS faculty_id, fu.name AS faculty_name FROM enrollments e JOIN courses c ON e.course_id = c.id LEFT JOIN faculty f ON c.faculty_id = f.id LEFT JOIN users fu ON f.user_id = fu.id WHERE e.student_id = ? ORDER BY c.semester, c.course_code`, [id]);
  const [attendance] = await db.query(`SELECT a.*, c.course_code, c.title FROM attendance a JOIN enrollments e ON a.enrollment_id = e.id JOIN courses c ON e.course_id = c.id WHERE e.student_id = ? ORDER BY a.attendance_date DESC`, [id]);
  const [results] = await db.query(`SELECT r.*, c.course_code, c.title, c.credit_hours FROM results r JOIN enrollments e ON r.enrollment_id = e.id JOIN courses c ON e.course_id = c.id WHERE e.student_id = ? ORDER BY c.semester, c.course_code`, [id]);
  const [fees] = await db.query("SELECT * FROM fees WHERE student_id = ? ORDER BY id DESC", [id]);
  const present = attendance.filter((row) => row.status === "Present").length;
  return { ...student, courses, attendance, results, fees, attendance_summary: { total: attendance.length, present, percentage: attendance.length ? Math.round((present / attendance.length) * 100) : 0 } };
};

export const deleteStudent = async (id) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query("SELECT user_id FROM students WHERE id = ?", [id]);
    if (!rows.length) { await connection.rollback(); return false; }
    await connection.query("DELETE FROM students WHERE id = ?", [id]);
    await connection.query("DELETE FROM users WHERE id = ?", [rows[0].user_id]);
    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
};
