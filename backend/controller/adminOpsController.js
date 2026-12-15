import {
  createFeeChallan,
  markFeePaid,
  getFees,
  createNotice,
  getNotices,
  deleteFee,
  updateNotice,
  deleteNotice,
  isNoticeOwnedByUser,
  createAssignment,
  getAssignments,
  updateAssignment,
  deleteAssignment,
  isFacultyCourse,
  isFacultyAssignment,
  getFacultyAssignmentCourses,
  submitStudentAssignment,
  getAssignmentSubmissions,
  reviewAssignmentSubmission,
  getSubmissionAssignmentId,
  generateBulkFeeChallans,
} from "../models/adminOpsModel.js";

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
    return res.status(400).json({
      message:
        "Valid department, semester, semester label, fee amounts, and due date are required.",
    });
  try {
    return res.status(201).json(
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

// ==================== SCOPED NOTICES CONTROLLERS ====================

export const addNotice = async (req, res) => {
  try {
    if (req.user.role === "Faculty") {
      if (!req.facultyProfile) {
        return res.status(403).json({ message: "Faculty profile not found." });
      }
      // Faculty can only post notices to Students in their own department or assigned courses
      if (req.body.course_id && req.body.course_id !== "all") {
        if (!(await isFacultyCourse(req.body.course_id, req.facultyProfile.id))) {
          return res.status(403).json({
            message: "You may only post notices to your assigned courses.",
          });
        }
      }
      const id = await createNotice({
        ...req.body,
        target_role: "Student",
        department_id: req.facultyProfile.department_id,
        target_faculty_id: null,
        created_by: req.user.id,
      });
      return res.status(201).json({ message: "Notice published to students.", id });
    }

    const id = await createNotice({ ...req.body, created_by: req.user.id });
    return res.status(201).json({ message: "Notice published", id });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message });
  }
};

export const fetchNotices = async (req, res) => {
  try {
    if (req.user.role === "Student" && !req.studentProfile) {
      return res.status(403).json({ message: "Student profile not found." });
    }
    if (req.user.role === "Faculty" && !req.facultyProfile) {
      return res.status(403).json({ message: "Faculty profile not found." });
    }
    return res.json(
      await getNotices({
        role: req.user.role,
        studentProfile: req.studentProfile || null,
        facultyProfile: req.facultyProfile
          ? { ...req.facultyProfile, user_id: req.user.id }
          : null,
      }),
    );
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

export const editNotice = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1)
    return res.status(400).json({ message: "Invalid notice id." });
  try {
    if (
      req.user.role === "Faculty" &&
      !(await isNoticeOwnedByUser(id, req.user.id))
    ) {
      return res
        .status(403)
        .json({ message: "You may only edit notices that you created." });
    }
    const payload =
      req.user.role === "Faculty"
        ? {
            ...req.body,
            target_role: "Student",
            department_id: req.facultyProfile?.department_id,
            target_faculty_id: null,
          }
        : req.body;
    const updated = await updateNotice(id, payload);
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
    if (
      req.user.role === "Faculty" &&
      !(await isNoticeOwnedByUser(id, req.user.id))
    ) {
      return res
        .status(403)
        .json({ message: "You may only delete notices that you created." });
    }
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

// ==================== ASSIGNMENTS CONTROLLERS ====================

export const fetchFacultyCoursesForAssignments = async (req, res) => {
  try {
    if (!req.facultyProfile) {
      return res.status(403).json({ message: "Faculty profile not found." });
    }
    return res.json(await getFacultyAssignmentCourses(req.facultyProfile.id));
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

export const addAssignment = async (req, res) => {
  try {
    if (
      req.user.role === "Faculty" &&
      (!req.facultyProfile ||
        !(await isFacultyCourse(req.body.course_id, req.facultyProfile.id)))
    ) {
      return res.status(403).json({
        message: "You may only create assignments for your assigned courses.",
      });
    }
    const id = await createAssignment({ ...req.body, created_by: req.user.id });
    return res.status(201).json({ message: "Assignment created", id });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message });
  }
};

export const fetchAssignments = async (req, res) => {
  try {
    if (req.user.role === "Faculty" && !req.facultyProfile)
      return res.status(403).json({ message: "Faculty profile not found." });
    if (req.user.role === "Student" && !req.studentProfile)
      return res.status(403).json({ message: "Student profile not found." });
    return res.json(
      await getAssignments({
        role: req.user.role,
        facultyId: req.facultyProfile?.id,
        studentId: req.studentProfile?.id,
      }),
    );
  } catch (err) {
    return res.status(500).json({ message: err.message });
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
    return res.status(400).json({
      message: "A record with one of those unique values already exists.",
    });
  if (err.code === "ER_NO_REFERENCED_ROW_2")
    return res
      .status(400)
      .json({ message: "One of the selected related records is invalid." });
  return res.status(err.statusCode || 500).json({ message: err.message });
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
    ) {
      return res.status(403).json({
        message: "You may only update assignments for your assigned courses.",
      });
    }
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
    ) {
      return res.status(403).json({
        message: "You may only delete assignments for your assigned courses.",
      });
    }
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

export const submitAssignmentWork = async (req, res) => {
  const assignmentId = Number(req.params.id);
  if (!Number.isInteger(assignmentId) || assignmentId < 1) {
    return res.status(400).json({ message: "Invalid assignment id." });
  }
  if (!req.studentProfile) {
    return res.status(403).json({ message: "Student profile not found." });
  }
  try {
    const result = await submitStudentAssignment({
      assignment_id: assignmentId,
      student_id: req.studentProfile.id,
      submission_url: req.body.submission_url,
      student_note: req.body.student_note,
    });
    return res.status(201).json({
      message: result.is_late
        ? "Assignment submitted (marked as Late after due date) and locked."
        : "Assignment submitted and locked for teacher review.",
      ...result,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message });
  }
};

export const fetchAssignmentSubmissions = async (req, res) => {
  const assignmentId = Number(req.params.id);
  if (!Number.isInteger(assignmentId) || assignmentId < 1) {
    return res.status(400).json({ message: "Invalid assignment id." });
  }
  try {
    if (
      req.user.role === "Faculty" &&
      (!req.facultyProfile ||
        !(await isFacultyAssignment(assignmentId, req.facultyProfile.id)))
    ) {
      return res.status(403).json({
        message: "You may only view submissions for your assigned courses.",
      });
    }
    return res.json(await getAssignmentSubmissions(assignmentId));
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message });
  }
};

export const reviewSubmission = async (req, res) => {
  const submissionId = Number(req.params.submissionId);
  if (!Number.isInteger(submissionId) || submissionId < 1) {
    return res.status(400).json({ message: "Invalid submission id." });
  }
  try {
    if (req.user.role === "Faculty") {
      const assignmentId = await getSubmissionAssignmentId(submissionId);
      if (
        !req.facultyProfile ||
        !assignmentId ||
        !(await isFacultyAssignment(assignmentId, req.facultyProfile.id))
      ) {
        return res.status(403).json({
          message: "You may only review submissions for your assigned courses.",
        });
      }
    }
    const result = await reviewAssignmentSubmission(submissionId, {
      action: req.body.action,
      teacher_remarks: req.body.teacher_remarks,
      reviewer_id: req.user.id,
    });
    return res.json({
      message:
        req.body.action === "Approve"
          ? "Submission approved."
          : req.body.action === "Reject"
            ? "Submission rejected and unlocked for student resubmission."
            : "Submission unlocked — student can now edit and resubmit.",
      ...result,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message });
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