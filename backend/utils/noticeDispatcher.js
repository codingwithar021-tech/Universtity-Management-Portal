import db from "../config/db.js";

/**
 * Central Scoped Auto-Notice Dispatcher
 * Sends targeted, zero-leak system notices when academic events occur.
 */
export async function dispatchSystemNotice({
  title,
  description,
  target_role = "Student",
  department_id = null,
  semester = null,
  course_id = null,
  target_user_id = null,
  is_important = 0,
  created_by = null,
}) {
  try {
    if (!title || !description) return null;
    const [res] = await db.query(
      `INSERT INTO notices
        (title, description, target_role, department_id, semester, course_id, target_user_id, is_important, is_system, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [
        String(title).trim(),
        String(description).trim(),
        target_role,
        department_id ? Number(department_id) : null,
        semester ? Number(semester) : null,
        course_id ? Number(course_id) : null,
        target_user_id ? Number(target_user_id) : null,
        is_important ? 1 : 0,
        created_by ? Number(created_by) : null,
      ],
    );
    return res.insertId;
  } catch (err) {
    // Never break the primary workflow if a background notice fails
    console.error("System notice dispatch error:", err.message);
    return null;
  }
}
