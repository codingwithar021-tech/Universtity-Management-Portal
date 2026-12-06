import express from "express";
import { fetchStudents, createStudent, editStudent, removeStudent, fetchStudentProfile, issueStudentIdCard } from "../controller/studentController.js";
import { verifyToken, allowRoles } from "../middleware/authMiddleware.js";
import { uploadAvatar } from "../config/cloudinary.js";

const router = express.Router();

router.get("/", verifyToken, fetchStudents);
router.get("/:id/profile", verifyToken, fetchStudentProfile);
router.put("/:id/issue-card", verifyToken, allowRoles("Admin"), issueStudentIdCard);
router.post("/", verifyToken, allowRoles("Admin"), uploadAvatar, createStudent);
router.put("/:id", verifyToken, allowRoles("Admin"), uploadAvatar, editStudent);
router.delete("/:id", verifyToken, allowRoles("Admin"), removeStudent);

export default router;
