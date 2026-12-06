import db from "../config/db.js";

const facultyFields = ["avatar_url", "qualification", "specialization", "gender", "joining_date", "address"];
const nullable = (value) => value === "" || value === undefined ? null : value;

export const getAllFaculty = async ({ role, facultyId } = {}) => {
  const [rows] = await db.query(`
    SELECT f.*, u.name, u.email, d.code AS dept_code
    FROM faculty f JOIN users u ON f.user_id = u.id JOIN departments d ON f.department_id = d.id
    WHERE (? <> 'Faculty' OR f.id = ?) AND (? <> 'Student') ORDER BY f.id DESC
  `, [role || "Admin", facultyId || null, role || "Admin"]);
  return rows;
};

export const createFacultyAccount = async ({ name, email, passwordHash, department_id, designation, phone, avatar_url, qualification, specialization, gender, joining_date, address }) => {
  const connection = await db.getConnection();
  const year = new Date().getFullYear(); const lockName = `smiu_faculty_${year}`; let lockAcquired = false;
  try {
    await connection.beginTransaction();
    const [[lock]] = await connection.query("SELECT GET_LOCK(?, 10) AS acquired", [lockName]);
    if (Number(lock.acquired) !== 1) throw new Error("Could not reserve a unique faculty ID. Please retry.");
    lockAcquired = true;
    const [userResult] = await connection.query("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'Faculty')", [name, email, passwordHash]);
    const prefix = `SMIU-FAC-${year}-`;
    let facultyId; let employeeId;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const [existing] = await connection.query("SELECT employee_id FROM faculty WHERE employee_id LIKE ?", [`${prefix}%`]);
      const nextSequence = existing.reduce((max, row) => {
        const sequence = Number(String(row.employee_id).slice(prefix.length));
        return Number.isInteger(sequence) ? Math.max(max, sequence) : max;
      }, 0) + 1;
      employeeId = `${prefix}${String(nextSequence).padStart(3, "0")}`;
      try {
        const [result] = await connection.query(
          `INSERT INTO faculty (user_id, employee_id, department_id, designation, phone, ${facultyFields.join(", ")}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [userResult.insertId, employeeId, department_id, nullable(designation), nullable(phone), nullable(avatar_url), nullable(qualification), nullable(specialization), nullable(gender), nullable(joining_date), nullable(address)]
        );
        facultyId = result.insertId;
        break;
      } catch (error) { if (error.code !== "ER_DUP_ENTRY" || attempt === 19) throw error; }
    }
    await connection.commit();
    return { facultyId, user_id: userResult.insertId, employee_id: employeeId };
  } catch (error) { await connection.rollback(); throw error; }
  finally { if (lockAcquired) await connection.query("SELECT RELEASE_LOCK(?)", [lockName]); connection.release(); }
};

export const updateFaculty = async (id, { name, email, department_id, designation, phone, avatar_url, qualification, specialization, gender, joining_date, address }) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query("SELECT user_id FROM faculty WHERE id = ?", [id]);
    if (!rows.length) { await connection.rollback(); return false; }
    await connection.query("UPDATE users SET name = ?, email = ? WHERE id = ?", [name, email, rows[0].user_id]);
    await connection.query("UPDATE faculty SET department_id = ?, designation = ?, phone = ?, avatar_url = ?, qualification = ?, specialization = ?, gender = ?, joining_date = ?, address = ? WHERE id = ?", [department_id, nullable(designation), nullable(phone), nullable(avatar_url), nullable(qualification), nullable(specialization), nullable(gender), nullable(joining_date), nullable(address), id]);
    await connection.commit();
    return true;
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
};

export const deleteFaculty = async (id) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query("SELECT user_id FROM faculty WHERE id = ?", [id]);
    if (!rows.length) { await connection.rollback(); return false; }
    await connection.query("DELETE FROM faculty WHERE id = ?", [id]);
    await connection.query("DELETE FROM users WHERE id = ?", [rows[0].user_id]);
    await connection.commit();
    return true;
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
};

export const getFacultyProfile = async (id) => {
  const [[person]] = await db.query("SELECT f.*, u.name, u.email, d.code AS dept_code, d.name AS dept_name FROM faculty f JOIN users u ON f.user_id = u.id JOIN departments d ON f.department_id = d.id WHERE f.id = ?", [id]);
  if (!person) return null;
  const [courses] = await db.query("SELECT id, course_code, title, credit_hours, semester FROM courses WHERE faculty_id = ? ORDER BY semester, course_code", [id]);
  const [attendance] = await db.query("SELECT a.status FROM attendance a JOIN enrollments e ON a.enrollment_id = e.id JOIN courses c ON e.course_id = c.id WHERE c.faculty_id = ?", [id]);
  const [results] = await db.query("SELECT r.*, c.course_code, c.title, s.roll_number, u.name AS student_name FROM results r JOIN enrollments e ON r.enrollment_id = e.id JOIN courses c ON e.course_id = c.id JOIN students s ON e.student_id = s.id JOIN users u ON s.user_id = u.id WHERE c.faculty_id = ? ORDER BY c.course_code", [id]);
  const [students] = await db.query("SELECT DISTINCT s.id, u.name, u.email, s.roll_number, s.avatar_url, s.department_id, s.semester FROM students s JOIN users u ON s.user_id = u.id JOIN enrollments e ON e.student_id = s.id JOIN courses c ON e.course_id = c.id WHERE c.faculty_id = ? ORDER BY u.name", [id]);
  const present = attendance.filter((row) => row.status === "Present").length;
  return { ...person, courses, results, students, attendance_summary: { total: attendance.length, present, percentage: attendance.length ? Math.round((present / attendance.length) * 100) : 0 } };
};

export async function issueFacultyCard(id, revoke = false) {
  await db.query(
    revoke
      ? "UPDATE faculty SET card_issued_at = NULL WHERE id = ?"
      : "UPDATE faculty SET card_issued_at = NOW() WHERE id = ?",
    [id]
  );
  return getFacultyProfile(id);
}
