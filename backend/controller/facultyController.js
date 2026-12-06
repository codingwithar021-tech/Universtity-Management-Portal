import bcrypt from "bcrypt";
import {
  getAllFaculty,
  createFacultyAccount,
  updateFaculty,
  deleteFaculty,
  getFacultyProfile,
  issueFacultyCard,
} from "../models/facultyModel.js";
import { uploadToCloudinary } from "../config/cloudinary.js";

export const fetchFaculty = async (req, res) => {
  try {
    if (req.user.role === "Faculty" && !req.facultyProfile)
      return res.status(403).json({ message: "Faculty profile not found." });
    res.json(
      await getAllFaculty({
        role: req.user.role,
        facultyId: req.facultyProfile?.id,
      }),
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const createFaculty = async (req, res) => {
  try {
    const body = req.body;
    const passwordHash = await bcrypt.hash(body.password || "123456", 10);
    const avatar_url = req.file
      ? await uploadToCloudinary(req.file.buffer, "um_system/faculty")
      : body.avatar_url;
    const created = await createFacultyAccount({
      ...body,
      passwordHash,
      department_id: Number(body.department_id),
      avatar_url,
    });
    res.status(201).json({ message: "Faculty created", ...created });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

const sendFacultyCrudError = (res, err, action) => {
  if (
    err.code === "ER_ROW_IS_REFERENCED_2" ||
    err.code === "ER_ROW_IS_REFERENCED"
  ) {
    return res
      .status(400)
      .json({
        message: `Cannot ${action} faculty member while linked courses or records still reference the account.`,
      });
  }
  if (err.code === "ER_DUP_ENTRY")
    return res
      .status(400)
      .json({ message: "The employee ID or email is already in use." });
  if (err.code === "ER_NO_REFERENCED_ROW_2")
    return res
      .status(400)
      .json({ message: "The selected department is invalid." });
  return res.status(500).json({ message: err.message });
};

export const editFaculty = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1)
    return res.status(400).json({ message: "Invalid faculty id." });
  try {
    const avatar_url = req.file
      ? await uploadToCloudinary(req.file.buffer, "um_system/faculty")
      : req.body.avatar_url;
    const updated = await updateFaculty(id, {
      ...req.body,
      department_id: Number(req.body.department_id),
      avatar_url,
    });
    if (!updated)
      return res.status(404).json({ message: "Faculty member not found." });
    return res.json({ message: "Faculty member updated" });
  } catch (err) {
    return sendFacultyCrudError(res, err, "update");
  }
};

export const fetchFacultyProfile = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1)
    return res.status(400).json({ message: "Invalid faculty id." });
  try {
    if (
      req.user.role === "Faculty" &&
      (!req.facultyProfile || String(req.facultyProfile.id) !== String(id))
    )
      return res
        .status(403)
        .json({ message: "You may only view your own profile." });
    if (req.user.role !== "Admin" && req.user.role !== "Faculty")
      return res.status(403).json({ message: "Permission denied." });
    const profile = await getFacultyProfile(id);
    if (!profile)
      return res.status(404).json({ message: "Faculty profile not found." });
    return res.json(profile);
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

export const issueFacultyIdCard = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1)
    return res.status(400).json({ message: "Invalid faculty id." });
  try {
    const profile = await issueFacultyCard(req.params.id, Boolean(req.body?.revoke));
    if (!profile)
      return res.status(404).json({ message: "Faculty profile not found." });
    return res.json(profile);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const removeFaculty = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1)
    return res.status(400).json({ message: "Invalid faculty id." });
  try {
    const deleted = await deleteFaculty(id);
    if (!deleted)
      return res.status(404).json({ message: "Faculty member not found." });
    return res.json({ message: "Faculty member deleted" });
  } catch (err) {
    return sendFacultyCrudError(res, err, "delete");
  }
};
