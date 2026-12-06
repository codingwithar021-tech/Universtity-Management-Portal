import jwt from "jsonwebtoken";
import db from "../config/db.js";

export const verifyToken = async (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1]; // Bearer <token>
  if (!token) return res.status(403).json({ message: "Access denied, token missing" });

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
  try {
    if (req.user.role === "Student") {
      const [rows] = await db.query("SELECT * FROM students WHERE user_id = ?", [req.user.id]);
      req.studentProfile = rows[0] || null;
    } else if (req.user.role === "Faculty") {
      const [rows] = await db.query("SELECT * FROM faculty WHERE user_id = ?", [req.user.id]);
      req.facultyProfile = rows[0] || null;
    }
  } catch (error) { return next(error); }
  return next();
};

export const allowRoles = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ message: "Permission denied for your role" });
  }
  next();
};
