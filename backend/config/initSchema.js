import db from "./db.js";
import { randomBytes } from "node:crypto";

const columns = {
  students: {
    section: "VARCHAR(10) DEFAULT 'A'",
    batch: "VARCHAR(30) DEFAULT 'Fall-2026'",
    qr_token: "VARCHAR(120) NULL UNIQUE",
    card_issued_at: "DATETIME NULL",
    meta_json: "JSON NULL",
    academic_status: "VARCHAR(30) DEFAULT 'Promoted'",
    cgpa: "DECIMAL(3,2) DEFAULT 0.00",
    probation_count: "INT DEFAULT 0",
  },
  faculty: {
    qr_token: "VARCHAR(120) NULL UNIQUE",
    card_issued_at: "DATETIME NULL",
    meta_json: "JSON NULL",
  },
  courses: {
    section: "VARCHAR(10) DEFAULT 'A'",
    schedule_slot: "VARCHAR(100) NULL",
    room_no: "VARCHAR(40) NULL",
    max_seats: "INT DEFAULT 50",
    meta_json: "JSON NULL",
    prerequisite_course_id: "INT NULL",
  },
  enrollments: {
    section: "VARCHAR(10) DEFAULT 'A'",
    registration_type: "VARCHAR(20) DEFAULT 'Self'",
    status: "VARCHAR(20) DEFAULT 'Enrolled'",
  },
  attendance: {
    scan_method: "VARCHAR(20) DEFAULT 'Manual'",
    marked_at: "DATETIME NULL",
  },
  fees: {
    semester_label: "VARCHAR(40) NULL",
    payment_gateway: "VARCHAR(40) NULL",
    transaction_ref: "VARCHAR(120) NULL",
    paid_at: "DATETIME NULL",
    meta_json: "JSON NULL",
    fee_type: "VARCHAR(30) DEFAULT 'Regular'",
    backlog_courses_count: "INT DEFAULT 0",
  },
};

export async function ensureFutureProofSchema() {
  for (const [table, definitions] of Object.entries(columns)) {
    const [rows] = await db.query(
      "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?",
      [table],
    );
    const existing = new Set(rows.map((row) => row.COLUMN_NAME));
    if (!rows.length)
      throw new Error(
        `Required table '${table}' does not exist; refusing to create an incomplete replacement.`,
      );
    for (const [column, definition] of Object.entries(definitions)) {
      if (!existing.has(column)) {
        try {
          await db.query(
            `ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`,
          );
        } catch (error) {
          if (error.code !== "ER_DUP_FIELDNAME") throw error;
        }
      }
    }
  }
  const [foreignKeys] = await db.query(
    `SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'courses' AND COLUMN_NAME = 'prerequisite_course_id' AND REFERENCED_TABLE_NAME = 'courses'`,
  );
  if (!foreignKeys.length)
    await db.query(
      "ALTER TABLE courses ADD CONSTRAINT fk_courses_prerequisite FOREIGN KEY (prerequisite_course_id) REFERENCES courses(id) ON DELETE SET NULL",
    );
  await db.query(`CREATE TABLE IF NOT EXISTS payment_transactions (
    id INT AUTO_INCREMENT PRIMARY KEY, fee_id INT NOT NULL, student_id INT NOT NULL, provider VARCHAR(40) NOT NULL,
    merchant_ref VARCHAR(120) NOT NULL UNIQUE, gateway_txn_id VARCHAR(150) NULL, amount DECIMAL(10,2) NOT NULL,
    currency VARCHAR(10) DEFAULT 'PKR', status ENUM('Initiated','Success','Failed','Refunded') DEFAULT 'Initiated',
    raw_response JSON NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (fee_id) REFERENCES fees(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS system_settings (
    setting_key VARCHAR(80) PRIMARY KEY, setting_value TEXT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS faculty_attendance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    faculty_id INT NOT NULL,
    date DATE NOT NULL,
    status ENUM('Present', 'Absent', 'Late') DEFAULT 'Present',
    scan_method VARCHAR(20) DEFAULT 'Manual',
    marked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_faculty_date (faculty_id, date),
    FOREIGN KEY (faculty_id) REFERENCES faculty(id) ON DELETE CASCADE
  )`);
  const [students] = await db.query(
    "SELECT id FROM students WHERE qr_token IS NULL OR qr_token = ''",
  );
  for (const student of students)
    await db.query(
      "UPDATE students SET qr_token = ? WHERE id = ? AND (qr_token IS NULL OR qr_token = '')",
      [randomBytes(24).toString("hex"), student.id],
    );
  const [faculty] = await db.query(
    "SELECT id FROM faculty WHERE qr_token IS NULL OR qr_token = ''",
  );
  for (const person of faculty)
    await db.query(
      "UPDATE faculty SET qr_token = ? WHERE id = ? AND (qr_token IS NULL OR qr_token = '')",
      [randomBytes(24).toString("hex"), person.id],
    );
await db.query(`CREATE TABLE IF NOT EXISTS exam_datesheet (
    id INT AUTO_INCREMENT PRIMARY KEY, course_id INT NOT NULL, department_id INT NOT NULL, semester INT NOT NULL,
    section VARCHAR(10) DEFAULT 'A', exam_type ENUM('Midterm','Final') DEFAULT 'Midterm', exam_date DATE NOT NULL,
    start_time TIME NOT NULL, end_time TIME NOT NULL, room_no VARCHAR(40) NOT NULL, invigilator_id INT NULL,
    semester_label VARCHAR(40) DEFAULT 'Fall-2026', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS course_materials (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT NULL,
    file_url VARCHAR(500) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_type VARCHAR(80) NULL,
    uploaded_by INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
  )`);
}

