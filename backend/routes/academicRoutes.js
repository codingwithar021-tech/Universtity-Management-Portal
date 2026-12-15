import express from "express";
import {
  addAttendance,
  fetchAttendance,
  upsertResult,
  fetchResults,
  editAttendance,
  editResult,
  evaluateSemesterStanding,
  verifyQrCard,
  scanQrAttendance,
  quickMark,
  markAbsent,
  fetchFacultyAttendance,
  fetchFacultyCoursesForResults,
  fetchCourseResultSheet,
  fetchAdminResults,
  publishResultsBulk,
} from "../controller/academicController.js";
import { verifyToken, allowRoles } from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/evaluate-semester", verifyToken, allowRoles("Admin"), evaluateSemesterStanding);
router.get("/verify-qr/:qrToken", verifyToken, allowRoles("Admin", "Faculty"), verifyQrCard);
router.post("/attendance/qr-scan", verifyToken, allowRoles("Admin", "Faculty"), scanQrAttendance);
router.post("/attendance/quick-mark", verifyToken, allowRoles("Admin", "Faculty"), quickMark);
router.post("/attendance/mark-absent", verifyToken, allowRoles("Admin", "Faculty"), markAbsent);
router.get("/attendance/faculty", verifyToken, allowRoles("Admin"), fetchFacultyAttendance);
router.post("/attendance", verifyToken, allowRoles("Admin", "Faculty"), addAttendance);
router.put("/attendance/:id", verifyToken, allowRoles("Admin", "Faculty"), editAttendance);
router.get("/attendance/:studentId", verifyToken, fetchAttendance);

router.get("/results/faculty/courses", verifyToken, allowRoles("Faculty"), fetchFacultyCoursesForResults);
router.get("/results/course/:courseId", verifyToken, allowRoles("Admin", "Faculty"), fetchCourseResultSheet);
router.get("/results/admin/list", verifyToken, allowRoles("Admin"), fetchAdminResults);
router.post("/results/publish", verifyToken, allowRoles("Admin"), publishResultsBulk);
router.post("/results", verifyToken, allowRoles("Admin", "Faculty"), upsertResult);
router.put("/results/:id", verifyToken, allowRoles("Admin", "Faculty"), editResult);
router.get("/results/:studentId", verifyToken, fetchResults);

export default router;