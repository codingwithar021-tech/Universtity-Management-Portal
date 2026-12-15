import db from "../config/db.js";

export async function getAllRooms({ department_id, activeOnly = false } = {}) {
  const conditions = [];
  const params = [];

  if (department_id) {
    conditions.push("r.department_id = ?");
    params.push(Number(department_id));
  }
  if (activeOnly) {
    conditions.push("r.is_active = 1");
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const [rows] = await db.query(
    `SELECT
      r.id,
      r.department_id,
      r.room_number,
      r.room_type,
      r.capacity,
      r.is_active,
      r.created_at,
      d.name AS department_name,
      d.code AS department_code
    FROM rooms r
    INNER JOIN departments d ON d.id = r.department_id
    ${whereClause}
    ORDER BY d.name ASC, r.room_number ASC`,
    params,
  );
  return rows;
}

export async function createRoom({ department_id, room_number, room_type, capacity, is_active = 1 }) {
  try {
    const [result] = await db.query(
      `INSERT INTO rooms (department_id, room_number, room_type, capacity, is_active)
       VALUES (?, ?, ?, ?, ?)`,
      [
        Number(department_id),
        String(room_number).trim(),
        room_type || "Lecture Hall",
        Number(capacity) || 40,
        is_active ? 1 : 0,
      ],
    );
    return result.insertId;
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      const err = new Error(`Room '${String(room_number).trim()}' already exists in this department.`);
      err.statusCode = 409;
      throw err;
    }
    throw error;
  }
}

export async function updateRoom(id, { department_id, room_number, room_type, capacity, is_active }) {
  try {
    const [result] = await db.query(
      `UPDATE rooms
       SET department_id = ?, room_number = ?, room_type = ?, capacity = ?, is_active = ?
       WHERE id = ?`,
      [
        Number(department_id),
        String(room_number).trim(),
        room_type || "Lecture Hall",
        Number(capacity) || 40,
        is_active ? 1 : 0,
        Number(id),
      ],
    );
    return result.affectedRows > 0;
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      const err = new Error(`Room '${String(room_number).trim()}' already exists in this department.`);
      err.statusCode = 409;
      throw err;
    }
    throw error;
  }
}

export async function deleteRoom(id) {
  const [assigned] = await db.query(
    "SELECT COUNT(*) AS count FROM class_schedules WHERE room_id = ?",
    [Number(id)],
  );
  if (assigned[0]?.count > 0) {
    const err = new Error(
      "Cannot delete room because it is currently assigned to active timetable classes.",
    );
    err.statusCode = 409;
    throw err;
  }
  const [result] = await db.query("DELETE FROM rooms WHERE id = ?", [Number(id)]);
  return result.affectedRows > 0;
}