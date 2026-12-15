import express from "express";
import { verifyToken, allowRoles } from "../middleware/authMiddleware.js";
import { fetchRooms, addRoom, editRoom, removeRoom } from "../controller/roomController.js";

const router = express.Router();

router.get("/", verifyToken, allowRoles("Admin"), fetchRooms);
router.post("/", verifyToken, allowRoles("Admin"), addRoom);
router.put("/:id", verifyToken, allowRoles("Admin"), editRoom);
router.delete("/:id", verifyToken, allowRoles("Admin"), removeRoom);

export default router;