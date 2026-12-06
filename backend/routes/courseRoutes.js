import express from "express";
import multer from "multer";
import {
  fetchCourses,
  fetchEnrollments,
  createCourse,
  enrollStudent,
  dropStudentEnrollment,
  editCourse,
  removeCourse,
  registrationStatus,
  selfEnrollCourse,
  fetchCourseMaterials,
  uploadCourseMaterial,
  removeCourseMaterial,
} from "../controller/courseController.js";
import { verifyToken, allowRoles } from "../middleware/authMiddleware.js";

const router = express.Router();

const uploadMaterial = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

router.get("/", verifyToken, fetchCourses);
router.get("/registration-status", verifyToken, allowRoles("Student"), registrationStatus);
router.post("/self-enroll", verifyToken, allowRoles("Student"), selfEnrollCourse);
router.get("/enrollments", verifyToken, fetchEnrollments);
router.post("/", verifyToken, allowRoles("Admin"), createCourse);
router.post("/enroll", verifyToken, allowRoles("Admin", "Student"), enrollStudent);
router.delete("/:id/enrollments/:studentId", verifyToken, allowRoles("Admin"), dropStudentEnrollment);
router.put("/:id", verifyToken, allowRoles("Admin"), editCourse);
router.delete("/:id", verifyToken, allowRoles("Admin"), removeCourse);

// Course Syllabus & Teaching Materials
router.get("/:id/materials", verifyToken, fetchCourseMaterials);
router.post(
  "/:id/materials",
  verifyToken,
  allowRoles("Admin", "Faculty"),
  uploadMaterial.single("file"),
  uploadCourseMaterial
);
router.delete(
  "/:id/materials/:materialId",
  verifyToken,
  allowRoles("Admin", "Faculty"),
  removeCourseMaterial
);

export default router;