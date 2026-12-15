import express from "express";
import { verifyToken, allowRoles } from "../middleware/authMiddleware.js";
import {
  fetchScheduleOptions,
  fetchTimetable,
  addTimetableSlot,
  editTimetableSlot,
  removeTimetableSlot,
} from "../controller/scheduleController.js";

const router = express.Router();

router.get("/options", verifyToken, allowRoles("Admin"), fetchScheduleOptions);
router.get("/timetable", verifyToken, fetchTimetable);
router.get("/my", verifyToken, fetchTimetable);
router.post("/timetable", verifyToken, allowRoles("Admin"), addTimetableSlot);
router.put("/timetable/:id", verifyToken, allowRoles("Admin"), editTimetableSlot);
router.delete("/timetable/:id", verifyToken, allowRoles("Admin"), removeTimetableSlot);

export default router;
