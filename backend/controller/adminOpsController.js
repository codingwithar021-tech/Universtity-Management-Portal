import {
  createFeeChallan,
  markFeePaid,
  getFees,
  createNotice,
  getNotices,
  deleteFee,
  updateNotice,
  deleteNotice,
  updateAssignment,
  deleteAssignment,
  isFacultyCourse,
  isFacultyAssignment,
} from "../models/adminOpsModel.js";
import { createAssignment, getAssignments } from "../models/adminOpsModel.js";
import { generateBulkFeeChallans } from "../models/adminOpsModel.js";

export const addFee = async (req, res) => {
  try {
    const id = await createFeeChallan(req.body);
    res.status(201).json({ message: "Challan generated", id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const bulkGenerateFees = async (req, res) => {
  const {
    department_id = "all",
    semester = "all",
    semester_label,
    base_amount,
    repeat_fee_per_course = 5000,
    due_date,
  } = req.body;
  if (
    (department_id !== "all" &&
      (!Number.isInteger(Number(department_id)) ||
        Number(department_id) < 1)) ||
    (semester !== "all" &&
      (!Number.isInteger(Number(semester)) ||
        Number(semester) < 1 ||
        Number(semester) > 8)) ||
    !String(semester_label || "").trim() ||
    !Number.isFinite(Number(base_amount)) ||
    Number(base_amount) < 0 ||
    !Number.isFinite(Number(repeat_fee_per_course)) ||
    Number(repeat_fee_per_course) < 0 ||
    !due_date
  )
    return res
      .status(400)
      .json({
        message:
          "Valid department, semester, semester label, fee amounts, and due date are required.",
      });
  try {
    return res
      .status(201)
      .json(
        await generateBulkFeeChallans({
          department_id,
          semester,
          semester_label: String(semester_label).trim(),
          base_amount: Number(base_amount),
          repeat_fee_per_course: Number(repeat_fee_per_course),
          due_date,
        }),
      );
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const payFee = async (req, res) => {
  try {
    await markFeePaid(req.params.id);
    res.json({ message: "Fee marked as Paid" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const fetchFees = async (req, res) => {
  try {
    if (req.user.role === "Student" && !req.studentProfile)
      return res.status(403).json({ message: "Student profile not found." });
    res.json(
      await getFees(req.user.role === "Student" ? req.studentProfile.id : null),
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const addNotice = async (req, res) => {
  try {
    const id = await createNotice({ ...req.body, created_by: req.user.id });
    res.status(201).json({ message: "Notice posted", id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const fetchNotices = async (req, res) => {
  try {
    res.json(await getNotices(req.user.role));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const addAssignment = async (req, res) => {
  try {
    if (
      req.user.role === "Faculty" &&
      (!req.facultyProfile ||
        !(await isFacultyCourse(req.body.course_id, req.facultyProfile.id)))
    )
      return res
        .status(403)
        .json({
          message: "You may only create assignments for your assigned courses.",
        });
    const id = await createAssignment({ ...req.body, created_by: req.user.id });
    res.status(201).json({ message: "Assignment created", id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const fetchAssignments = async (req, res) => {
  try {
    if (req.user.role === "Faculty" && !req.facultyProfile)
      return res.status(403).json({ message: "Faculty profile not found." });
    if (req.user.role === "Student" && !req.studentProfile)
      return res.status(403).json({ message: "Student profile not found." });
    res.json(
      await getAssignments({
        role: req.user.role,
        facultyId: req.facultyProfile?.id,
        studentId: req.studentProfile?.id,
      }),
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

const sendOpsCrudError = (res, err, message) => {
  if (
    err.code === "ER_ROW_IS_REFERENCED_2" ||
    err.code === "ER_ROW_IS_REFERENCED"
  ) {
    return res.status(400).json({ message });
  }
  if (err.code === "ER_DUP_ENTRY")
    return res
      .status(400)
      .json({
        message: "A record with one of those unique values already exists.",
      });
  if (err.code === "ER_NO_REFERENCED_ROW_2")
    return res
      .status(400)
      .json({ message: "One of the selected related records is invalid." });
  return res.status(500).json({ message: err.message });
};

export const editAssignment = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1)
    return res.status(400).json({ message: "Invalid assignment id." });
  try {
    if (
      req.user.role === "Faculty" &&
      (!req.facultyProfile ||
        !(await isFacultyAssignment(id, req.facultyProfile.id)) ||
        !(await isFacultyCourse(req.body.course_id, req.facultyProfile.id)))
    )
      return res
        .status(403)
        .json({
          message: "You may only update assignments for your assigned courses.",
        });
    const updated = await updateAssignment(id, req.body);
    if (!updated)
      return res.status(404).json({ message: "Assignment not found." });
    return res.json({ message: "Assignment updated" });
  } catch (err) {
    return sendOpsCrudError(
      res,
      err,
      "Cannot update assignment because a linked record references it.",
    );
  }
};

export const removeAssignment = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1)
    return res.status(400).json({ message: "Invalid assignment id." });
  try {
    if (
      req.user.role === "Faculty" &&
      (!req.facultyProfile ||
        !(await isFacultyAssignment(id, req.facultyProfile.id)))
    )
      return res
        .status(403)
        .json({
          message: "You may only delete assignments for your assigned courses.",
        });
    const deleted = await deleteAssignment(id);
    if (!deleted)
      return res.status(404).json({ message: "Assignment not found." });
    return res.json({ message: "Assignment deleted" });
  } catch (err) {
    return sendOpsCrudError(
      res,
      err,
      "Cannot delete assignment because a linked record references it.",
    );
  }
};

export const editNotice = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1)
    return res.status(400).json({ message: "Invalid notice id." });
  try {
    const updated = await updateNotice(id, req.body);
    if (!updated) return res.status(404).json({ message: "Notice not found." });
    return res.json({ message: "Notice updated" });
  } catch (err) {
    return sendOpsCrudError(
      res,
      err,
      "Cannot update notice because a linked record references it.",
    );
  }
};

export const removeNotice = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1)
    return res.status(400).json({ message: "Invalid notice id." });
  try {
    const deleted = await deleteNotice(id);
    if (!deleted) return res.status(404).json({ message: "Notice not found." });
    return res.json({ message: "Notice deleted" });
  } catch (err) {
    return sendOpsCrudError(
      res,
      err,
      "Cannot delete notice because a linked record references it.",
    );
  }
};

export const removeFee = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1)
    return res.status(400).json({ message: "Invalid fee id." });
  try {
    const deleted = await deleteFee(id);
    if (!deleted)
      return res.status(404).json({ message: "Fee challan not found." });
    return res.json({ message: "Fee challan deleted" });
  } catch (err) {
    return sendOpsCrudError(
      res,
      err,
      "Cannot delete fee challan because linked records reference it.",
    );
  }
};
