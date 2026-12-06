import db from "../config/db.js";

const profileColumns = {
  students: {
    avatar_url: "VARCHAR(500) NULL",
    father_name: "VARCHAR(120) NULL",
    cnic: "VARCHAR(25) NULL",
    gender: "VARCHAR(20) NULL",
    date_of_birth: "DATE NULL",
    address: "TEXT NULL",
    admission_year: "INT NULL",
  },
  faculty: {
    avatar_url: "VARCHAR(500) NULL",
    qualification: "VARCHAR(150) NULL",
    specialization: "VARCHAR(150) NULL",
    gender: "VARCHAR(20) NULL",
    joining_date: "DATE NULL",
    address: "TEXT NULL",
  },
};

export async function ensureProfileColumns() {
  for (const [table, columns] of Object.entries(profileColumns)) {
    const [existingRows] = await db.query(
      "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?",
      [table]
    );
    const existing = new Set(existingRows.map((row) => row.COLUMN_NAME));
    for (const [column, definition] of Object.entries(columns)) {
      if (existing.has(column)) continue;
      try { await db.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`); }
      catch (error) { if (error.code !== "ER_DUP_FIELDNAME") throw error; }
    }
  }
}
