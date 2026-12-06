import express from "express";
import { fetchFaculty, createFaculty, editFaculty, removeFaculty, fetchFacultyProfile, issueFacultyIdCard } from "../controller/facultyController.js";
import { verifyToken, allowRoles } from "../middleware/authMiddleware.js";
import { uploadAvatar } from "../config/cloudinary.js";

const router = express.Router();
router.get("/", verifyToken, fetchFaculty);
router.get("/:id/profile", verifyToken, fetchFacultyProfile);
router.put("/:id/issue-card", verifyToken, allowRoles("Admin"), issueFacultyIdCard);
router.post("/", verifyToken, allowRoles("Admin"), uploadAvatar, createFaculty);
router.put("/:id", verifyToken, allowRoles("Admin"), uploadAvatar, editFaculty);
router.delete("/:id", verifyToken, allowRoles("Admin"), removeFaculty);
export default router;
