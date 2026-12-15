import express from "express";
import cors from "cors";
import db from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import departmentRoutes from "./routes/departmentRoutes.js";
import studentRoutes from "./routes/studentRoutes.js";
import facultyRoutes from "./routes/facultyRoutes.js";
import courseRoutes from "./routes/courseRoutes.js";
import academicRoutes from "./routes/academicRoutes.js";
import adminOpsRoutes from "./routes/adminOpsRoutes.js";
import { ensureProfileColumns } from "./models/profileSchema.js";
import { ensureFutureProofSchema } from "./config/initSchema.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import scheduleRoutes from "./routes/scheduleRoutes.js";
import roomRoutes from "./routes/roomRoutes.js";

const app = express();
app.use(express.json());
app.use(cors());

let schemaReady = false;
const initDatabase = async () => {
  if (schemaReady) return;
  await db.query("SELECT 1");
  await ensureProfileColumns();
  await ensureFutureProofSchema();
  schemaReady = true;
};

app.get("/", (req, res) => {
  res.status(200).json({ message: "welcome to my  backend", status: 200, res: true });
});

app.use(async (req, res, next) => {
  try {
    await initDatabase();
    next();
  } catch (error) {
    console.error("Database initialization error:", error.message);
    res.status(500).json({ message: "Database connection failed", error: error.message });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/departments", departmentRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/faculty", facultyRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/academics", academicRoutes);
app.use("/api/ops", adminOpsRoutes);
app.use("/api/payments", express.urlencoded({ extended: false }), paymentRoutes);
app.use("/api/schedules", scheduleRoutes);
app.use("/api/rooms", roomRoutes);

if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 3000;
  initDatabase()
    .then(() => {
      console.log("db connected; profile schema ready");
      app.listen(PORT, () => console.log(`server run port ${PORT}`));
    })
    .catch((error) => {
      console.error("Could not initialize the database schema:", error.message);
      process.exitCode = 1;
    });
}

export default app;