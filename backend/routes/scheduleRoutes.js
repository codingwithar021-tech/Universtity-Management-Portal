import express from "express";
import { verifyToken, allowRoles } from "../middleware/authMiddleware.js";
import { fetchTimetable, addTimetableSlot, generateTimetable, removeTimetableSlot, fetchExams, addExamEntry, removeExamEntry } from "../controller/scheduleController.js";

const router = express.Router();
router.get("/timetable", verifyToken, fetchTimetable);
router.post("/timetable/auto-generate", verifyToken, allowRoles("Admin"), generateTimetable);
router.post("/timetable", verifyToken, allowRoles("Admin"), addTimetableSlot);
router.delete("/timetable/:id", verifyToken, allowRoles("Admin"), removeTimetableSlot);
router.get("/exams", verifyToken, fetchExams);
router.post("/exams", verifyToken, allowRoles("Admin"), addExamEntry);
router.delete("/exams/:id", verifyToken, allowRoles("Admin"), removeExamEntry);
export default router;
