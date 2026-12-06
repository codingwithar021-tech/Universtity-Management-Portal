import express from "express";
import { verifyToken, allowRoles } from "../middleware/authMiddleware.js";
import { initiate, confirm, callback, history } from "../controller/paymentController.js";
const router = express.Router();
router.post("/initiate", verifyToken, allowRoles("Student"), initiate);
router.post("/confirm", verifyToken, allowRoles("Student"), confirm);
router.post("/jazzcash/callback", callback);
router.get("/history", verifyToken, allowRoles("Admin", "Student"), history);
export default router;
