import db from "../config/db.js";

export const getAllDepartments = async () => {
  const [rows] = await db.query("SELECT * FROM departments ORDER BY id DESC");
  return rows;
};

export const addDepartment = async (code, name, hod_name) => {
  const [result] = await db.query(
    "INSERT INTO departments (code, name, hod_name) VALUES (?, ?, ?)",
    [code, name, hod_name]
  );
  return result.insertId;
};

export const updateDepartment = async (id, { code, name, hod_name }) => {
  const [result] = await db.query(
    "UPDATE departments SET code = ?, name = ?, hod_name = ? WHERE id = ?",
    [code, name, hod_name, id]
  );
  if (result.affectedRows > 0) return true;
  const [rows] = await db.query("SELECT id FROM departments WHERE id = ?", [id]);
  return rows.length > 0;
};

export const deleteDepartment = async (id) => {
  const [result] = await db.query("DELETE FROM departments WHERE id = ?", [id]);
  return result.affectedRows > 0;
};
