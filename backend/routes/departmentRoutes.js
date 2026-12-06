import express from "express";
import { fetchDepartments, createDepartment, editDepartment, removeDepartment } from "../controller/departmentController.js";
import { verifyToken, allowRoles } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", verifyToken, fetchDepartments);
router.post("/", verifyToken, allowRoles("Admin"), createDepartment);
router.put("/:id", verifyToken, allowRoles("Admin"), editDepartment);
router.delete("/:id", verifyToken, allowRoles("Admin"), removeDepartment);

export default router;
