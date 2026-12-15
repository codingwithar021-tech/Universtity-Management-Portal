import express from "express";
import {
  addFee,
  bulkGenerateFees,
  payFee,
  fetchFees,
  addNotice,
  fetchNotices,
  removeFee,
  editNotice,
  removeNotice,
  addAssignment,
  fetchAssignments,
  editAssignment,
  removeAssignment,
  fetchFacultyCoursesForAssignments,
  submitAssignmentWork,
  fetchAssignmentSubmissions,
  reviewSubmission,
} from "../controller/adminOpsController.js";
import { verifyToken, allowRoles } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/fees", verifyToken, allowRoles("Admin", "Student"), fetchFees);
router.post("/fees", verifyToken, allowRoles("Admin"), addFee);
router.post("/fees/bulk-generate", verifyToken, allowRoles("Admin"), bulkGenerateFees);
router.put("/fees/:id/pay", verifyToken, allowRoles("Admin"), payFee);
router.delete("/fees/:id", verifyToken, allowRoles("Admin"), removeFee);

router.get("/notices", verifyToken, fetchNotices);
router.post("/notices", verifyToken, allowRoles("Admin", "Faculty"), addNotice);
router.put("/notices/:id", verifyToken, allowRoles("Admin", "Faculty"), editNotice);
router.delete("/notices/:id", verifyToken, allowRoles("Admin", "Faculty"), removeNotice);

router.get("/assignments/faculty/courses", verifyToken, allowRoles("Faculty"), fetchFacultyCoursesForAssignments);
router.get("/assignments", verifyToken, fetchAssignments);
router.post("/assignments", verifyToken, allowRoles("Admin", "Faculty"), addAssignment);
router.put("/assignments/:id", verifyToken, allowRoles("Admin", "Faculty"), editAssignment);
router.delete("/assignments/:id", verifyToken, allowRoles("Admin", "Faculty"), removeAssignment);

router.post("/assignments/:id/submit", verifyToken, allowRoles("Student"), submitAssignmentWork);
router.get("/assignments/:id/submissions", verifyToken, allowRoles("Admin", "Faculty"), fetchAssignmentSubmissions);
router.put("/assignments/submissions/:submissionId/review", verifyToken, allowRoles("Admin", "Faculty"), reviewSubmission);

export default router;