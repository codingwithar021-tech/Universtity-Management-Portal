import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { findUserByEmail, createUser } from "../models/userModel.js";
import db from "../config/db.js";

// Register User
export const register = async (req, res) => {
  const { name, email, password, role } = req.body;
  try {
    const existing = await findUserByEmail(email);
    if (existing) return res.status(400).json({ message: "Email already exists" });

    const passwordHash = await bcrypt.hash(password, 10);
    const userId = await createUser(name, email, passwordHash, role);

    res.status(201).json({ message: "User registered", userId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Login User
export const login = async (req, res) => {
  const { email, password } = req.body;
  try {
    const user = await findUserByEmail(email);
    if (!user) return res.status(404).json({ message: "User not found" });

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) return res.status(401).json({ message: "Invalid credentials" });

    let avatarUrl = null;
    if (user.role === "Student") {
      const [[stu]] = await db.query(
        "SELECT avatar_url FROM students WHERE user_id = ? LIMIT 1",
        [user.id]
      );
      avatarUrl = stu?.avatar_url || null;
    } else if (user.role === "Faculty") {
      const [[fac]] = await db.query(
        "SELECT avatar_url FROM faculty WHERE user_id = ? LIMIT 1",
        [user.id]
      );
      avatarUrl = fac?.avatar_url || null;
    }

    const token = jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatar_url: avatarUrl,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: "Current password and new password are required." });
    }
    if (String(newPassword).trim().length < 6) {
      return res.status(400).json({ message: "New password must be at least 6 characters long." });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ message: "New password must be different from current password." });
    }

    const [[userRow]] = await db.query(
      "SELECT id, password_hash FROM users WHERE id = ?",
      [req.user.id]
    );
    if (!userRow) {
      return res.status(404).json({ message: "User account not found." });
    }

    const isMatch = await bcrypt.compare(currentPassword, userRow.password_hash);
    if (!isMatch) {
      return res.status(400).json({ message: "Current password is incorrect." });
    }

    const hashed = await bcrypt.hash(String(newPassword), 10);
    await db.query(
      "UPDATE users SET password_hash = ? WHERE id = ?",
      [hashed, req.user.id]
    );

    return res.json({ message: "Password updated successfully." });
  } catch (err) {
    console.error("Change password error:", err);
    return res.status(500).json({ message: "Could not update password." });
  }
};