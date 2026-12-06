import bcrypt from "bcrypt";
import {
  getAllStudents,
  createStudentAccount,
  updateStudent,
  deleteStudent,
  getStudentProfile,
  canFacultyViewStudent,
  issueStudentCard,
} from "../models/studentModel.js";
import { uploadToCloudinary } from "../config/cloudinary.js";

export const fetchStudents = async (req, res) => {
  try {
    if (req.user.role === "Student" && !req.studentProfile)
      return res.status(403).json({ message: "Student profile not found." });
    if (req.user.role === "Faculty" && !req.facultyProfile)
      return res.status(403).json({ message: "Faculty profile not found." });
    const students = await getAllStudents({
      role: req.user.role,
      studentId: req.studentProfile?.id,
      facultyId: req.facultyProfile?.id,
    });
    res.json(students);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const createStudent = async (req, res) => {
  try {
    const body = req.body;
    const passwordHash = await bcrypt.hash(body.password || "123456", 10);
    const avatar_url = req.file
      ? await uploadToCloudinary(req.file.buffer, "um_system/students")
      : body.avatar_url;
    const created = await createStudentAccount({
      ...body,
      passwordHash,
      department_id: Number(body.department_id),
      semester: Number(body.semester || 1),
      admission_year: body.admission_year
        ? Number(body.admission_year)
        : new Date().getFullYear(),
      avatar_url,
    });
    res.status(201).json({ message: "Student created", ...created });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

const sendStudentCrudError = (res, err, action) => {
  if (
    err.code === "ER_ROW_IS_REFERENCED_2" ||
    err.code === "ER_ROW_IS_REFERENCED"
  ) {
    return res
      .status(400)
      .json({
        message: `Cannot ${action} student while enrollments, fee challans, attendance, or results are linked to the record.`,
      });
  }
  if (err.code === "ER_DUP_ENTRY")
    return res
      .status(400)
      .json({ message: "The roll number or email is already in use." });
  if (err.code === "ER_NO_REFERENCED_ROW_2")
    return res
      .status(400)
      .json({ message: "The selected department is invalid." });
  return res.status(500).json({ message: err.message });
};

export const editStudent = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1)
    return res.status(400).json({ message: "Invalid student id." });
  try {
    const avatar_url = req.file
      ? await uploadToCloudinary(req.file.buffer, "um_system/students")
      : req.body.avatar_url;
    const updated = await updateStudent(id, {
      ...req.body,
      department_id: Number(req.body.department_id),
      semester: Number(req.body.semester),
      admission_year: req.body.admission_year
        ? Number(req.body.admission_year)
        : null,
      avatar_url,
    });
    if (!updated)
      return res.status(404).json({ message: "Student not found." });
    return res.json({ message: "Student updated" });
  } catch (err) {
    return sendStudentCrudError(res, err, "update");
  }
};

export const fetchStudentProfile = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1)
    return res.status(400).json({ message: "Invalid student id." });
  try {
    if (
      req.user.role === "Student" &&
      (!req.studentProfile || String(req.studentProfile.id) !== String(id))
    )
      return res
        .status(403)
        .json({ message: "You may only view your own profile." });
    if (
      req.user.role === "Faculty" &&
      (!req.facultyProfile ||
        !(await canFacultyViewStudent(id, req.facultyProfile.id)))
    )
      return res
        .status(403)
        .json({
          message: "You may only view students enrolled in your courses.",
        });
    if (!["Admin", "Student", "Faculty"].includes(req.user.role))
      return res.status(403).json({ message: "Permission denied." });
    const profile = await getStudentProfile(id);
    if (!profile)
      return res.status(404).json({ message: "Student profile not found." });
    return res.json(profile);
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

export const issueStudentIdCard = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1)
    return res.status(400).json({ message: "Invalid student id." });
  try {
    const profile = await issueStudentCard(req.params.id, Boolean(req.body?.revoke));
    if (!profile)
      return res.status(404).json({ message: "Student profile not found." });
    return res.json(profile);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const removeStudent = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1)
    return res.status(400).json({ message: "Invalid student id." });
  try {
    const deleted = await deleteStudent(id);
    if (!deleted)
      return res.status(404).json({ message: "Student not found." });
    return res.json({ message: "Student deleted" });
  } catch (err) {
    return sendStudentCrudError(res, err, "delete");
  }
};
