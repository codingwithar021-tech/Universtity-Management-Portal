import { getAllDepartments, addDepartment, updateDepartment, deleteDepartment } from "../models/departmentModel.js";

export const fetchDepartments = async (req, res) => {
  try {
    const data = await getAllDepartments();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const createDepartment = async (req, res) => {
  const { code, name, hod_name } = req.body;
  try {
    const id = await addDepartment(code, name, hod_name);
    res.status(201).json({ message: "Department added", id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

const sendCrudError = (res, err, action) => {
  if (err.code === "ER_ROW_IS_REFERENCED_2" || err.code === "ER_ROW_IS_REFERENCED") {
    return res.status(400).json({ message: `Cannot ${action} department while students or courses are linked to it.` });
  }
  if (err.code === "ER_DUP_ENTRY") return res.status(400).json({ message: "A department with that code already exists." });
  if (err.code === "ER_NO_REFERENCED_ROW_2") return res.status(400).json({ message: "The selected department is invalid." });
  return res.status(500).json({ message: err.message });
};

export const editDepartment = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: "Invalid department id." });
  const { code, name, hod_name } = req.body;
  try {
    const updated = await updateDepartment(id, { code: code ?? req.body.dept_code, name: name ?? req.body.dept_name, hod_name });
    if (!updated) return res.status(404).json({ message: "Department not found." });
    return res.json({ message: "Department updated" });
  } catch (err) { return sendCrudError(res, err, "update"); }
};

export const removeDepartment = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: "Invalid department id." });
  try {
    const deleted = await deleteDepartment(id);
    if (!deleted) return res.status(404).json({ message: "Department not found." });
    return res.json({ message: "Department deleted" });
  } catch (err) { return sendCrudError(res, err, "delete"); }
};
