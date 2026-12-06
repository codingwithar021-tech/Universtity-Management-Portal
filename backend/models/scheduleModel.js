import db from "../config/db.js";

const acquire = async (connection) => {
  const [[row]] = await connection.query(
    "SELECT GET_LOCK('smiu_schedule_write', 20) AS acquired",
  );
  if (Number(row.acquired) !== 1)
    throw Object.assign(new Error("Schedule changes are busy. Please retry."), {
      statusCode: 409,
    });
};
const release = async (connection) =>
  connection.query("SELECT RELEASE_LOCK('smiu_schedule_write')");

export async function getTimetable({
  role,
  facultyId,
  studentId,
  department_id,
  semester,
  section,
  room_no,
}) {
  const [rows] = await db.query(
    `SELECT t.*, c.course_code, c.title AS course_title, d.code AS department_code, d.name AS department_name,
    f.employee_id, fu.name AS faculty_name FROM timetable_slots t JOIN courses c ON c.id=t.course_id
    JOIN departments d ON d.id=t.department_id LEFT JOIN faculty f ON f.id=t.faculty_id LEFT JOIN users fu ON fu.id=f.user_id
    LEFT JOIN enrollments e ON e.course_id=t.course_id AND e.student_id=? AND e.section=t.section
    WHERE (? <> 'Faculty' OR t.faculty_id=?) AND (? <> 'Student' OR (e.id IS NOT NULL AND t.department_id=(SELECT department_id FROM students WHERE id=?) AND t.section=COALESCE(e.section,'A') AND (t.semester=(SELECT semester FROM students WHERE id=?) OR EXISTS(SELECT 1 FROM enrollments er JOIN courses cr ON cr.id=er.course_id WHERE er.student_id=? AND cr.course_code=c.course_code AND er.status='Enrolled'))))
      AND (?='all' OR t.department_id=?) AND (?='all' OR t.semester=?) AND (?='all' OR t.section=?) AND (?='all' OR t.room_no=?)
    ORDER BY FIELD(t.day_of_week,'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'),t.start_time,c.course_code`,
    [
      studentId || null,
      role,
      facultyId || null,
      role,
      studentId || null,
      studentId || null,
      studentId || null,
      String(department_id ?? "all"),
      department_id === "all" || !department_id ? null : Number(department_id),
      String(semester ?? "all"),
      semester === "all" || !semester ? null : Number(semester),
      String(section ?? "all"),
      section === "all" || !section ? null : section,
      String(room_no ?? "all"),
      room_no === "all" || !room_no ? null : room_no,
    ],
  );
  return rows;
}

async function timetableClash(connection, slot) {
  const [[room]] = await connection.query(
    `SELECT t.*,c.course_code FROM timetable_slots t JOIN courses c ON c.id=t.course_id
    WHERE t.day_of_week=? AND t.room_no=? AND t.start_time < ? AND t.end_time > ? LIMIT 1`,
    [slot.day_of_week, slot.room_no, slot.end_time, slot.start_time],
  );
  if (room)
    return `Room Clash: ${room.room_no} is already booked for ${room.course_code} (Sec ${room.section}) on ${room.day_of_week} ${String(room.start_time).slice(0, 5)}–${String(room.end_time).slice(0, 5)}`;
  if (slot.faculty_id) {
    const [[faculty]] = await connection.query(
      `SELECT t.*,c.course_code FROM timetable_slots t JOIN courses c ON c.id=t.course_id
      WHERE t.day_of_week=? AND t.faculty_id=? AND t.start_time < ? AND t.end_time > ? LIMIT 1`,
      [slot.day_of_week, slot.faculty_id, slot.end_time, slot.start_time],
    );
    if (faculty)
      return `Faculty Clash: Faculty is already assigned to ${faculty.course_code} (Sec ${faculty.section}) on ${faculty.day_of_week} ${String(faculty.start_time).slice(0, 5)}–${String(faculty.end_time).slice(0, 5)}`;
  }
  const [[section]] = await connection.query(
    `SELECT t.*,c.course_code FROM timetable_slots t JOIN courses c ON c.id=t.course_id
    WHERE t.day_of_week=? AND t.department_id=? AND t.semester=? AND t.section=? AND t.start_time < ? AND t.end_time > ? LIMIT 1`,
    [
      slot.day_of_week,
      slot.department_id,
      slot.semester,
      slot.section,
      slot.end_time,
      slot.start_time,
    ],
  );
  if (section)
    return `Section Clash: ${section.course_code} (Sec ${section.section}) is already scheduled on ${section.day_of_week} ${String(section.start_time).slice(0, 5)}–${String(section.end_time).slice(0, 5)}`;
  return null;
}

async function resolveCourse(connection, course_id) {
  const [[course]] = await connection.query(
    "SELECT id, department_id, semester, section, faculty_id, course_code FROM courses WHERE id=?",
    [course_id],
  );
  if (!course)
    throw Object.assign(new Error("Course not found."), { statusCode: 404 });
  return course;
}

export async function createTimetableSlot(input) {
  const connection = await db.getConnection();
  let locked = false;
  try {
    await acquire(connection);
    locked = true;
    await connection.beginTransaction();
    const course = await resolveCourse(connection, input.course_id);
    const slot = {
      ...input,
      department_id: Number(input.department_id || course.department_id),
      semester: Number(input.semester || course.semester),
      section: input.section || course.section || "A",
      faculty_id: input.faculty_id ?? course.faculty_id,
    };
    const clash = await timetableClash(connection, slot);
    if (clash) throw Object.assign(new Error(clash), { statusCode: 409 });
    const [result] = await connection.query(
      `INSERT INTO timetable_slots (course_id,department_id,semester,section,faculty_id,day_of_week,start_time,end_time,room_no,semester_label)
      VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [
        course.id,
        slot.department_id,
        slot.semester,
        slot.section,
        slot.faculty_id || null,
        slot.day_of_week,
        slot.start_time,
        slot.end_time,
        slot.room_no,
        input.semester_label || "Fall-2026",
      ],
    );
    await connection.commit();
    return result.insertId;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    if (locked) await release(connection);
    connection.release();
  }
}

export async function autoGenerateTimetable({
  department_id,
  semester,
  section,
  rooms,
  semester_label = "Fall-2026",
}) {
  if (!Array.isArray(rooms) || !rooms.length) {
    throw Object.assign(new Error("At least one room is required."), {
      statusCode: 400,
    });
  }

  const cleanSection = String(section || "A").trim().toUpperCase();
  const connection = await db.getConnection();
  let locked = false;

  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
  const slots = [
    ["09:00:00", "10:30:00"],
    ["10:45:00", "12:15:00"],
    ["13:30:00", "15:00:00"],
    ["15:15:00", "16:45:00"],
  ];

  try {
    await acquire(connection);
    locked = true;
    await connection.beginTransaction();

    // 1. Pehle check karein ke is Dept + Semester + Section ke courses exist karte hain ya nahi
    const [allClassCourses] = await connection.query(
      `SELECT c.id, c.department_id, c.semester,
              COALESCE(NULLIF(TRIM(c.section), ''), 'A') AS section,
              c.faculty_id, c.course_code
       FROM courses c
       WHERE c.department_id = ?
         AND c.semester = ?
         AND UPPER(COALESCE(NULLIF(TRIM(c.section), ''), 'A')) = ?
       ORDER BY c.course_code`,
      [Number(department_id), Number(semester), cleanSection]
    );

    if (!allClassCourses.length) {
      throw Object.assign(
        new Error(
          `No courses found for Semester ${semester} (Section ${cleanSection}) in the selected department. Add courses first.`
        ),
        { statusCode: 404 }
      );
    }

    // 2. Sirf un courses ko filter karein jin ka abhi tak slot nahi bana
    const [existingSlots] = await connection.query(
      `SELECT DISTINCT course_id FROM timetable_slots
       WHERE department_id = ? AND semester = ?
         AND UPPER(COALESCE(NULLIF(TRIM(section), ''), 'A')) = ?
         AND semester_label = ?`,
      [Number(department_id), Number(semester), cleanSection, semester_label]
    );
    const scheduledIds = new Set(existingSlots.map((r) => Number(r.course_id)));
    const courses = allClassCourses.filter((c) => !scheduledIds.has(Number(c.id)));

    if (!courses.length) {
      throw Object.assign(
        new Error(
          `All ${allClassCourses.length} course(s) for Semester ${semester} (Section ${cleanSection}) already have timetable slots.`
        ),
        { statusCode: 409 }
      );
    }

    const generated = [];
    let cursor = 0;

    for (const course of courses) {
      let assigned = null;
      for (
        let attempt = 0;
        attempt < days.length * slots.length * rooms.length;
        attempt += 1
      ) {
        const dayIndex = Math.floor(cursor / slots.length) % days.length;
        const slotIndex = cursor % slots.length;
        const room =
          rooms[
            Math.floor(cursor / (days.length * slots.length)) % rooms.length
          ];
        cursor += 1;

        const candidate = {
          course_id: course.id,
          department_id: Number(department_id),
          semester: Number(semester),
          section: cleanSection,
          faculty_id: course.faculty_id,
          day_of_week: days[dayIndex],
          start_time: slots[slotIndex][0],
          end_time: slots[slotIndex][1],
          room_no: room,
        };

        if (!(await timetableClash(connection, candidate))) {
          assigned = candidate;
          break;
        }
      }

      if (!assigned) {
        throw Object.assign(
          new Error(
            `Could not find a clash-free slot for ${course.course_code}; add more rooms or available time slots.`
          ),
          { statusCode: 409 }
        );
      }

      const [result] = await connection.query(
        `INSERT INTO timetable_slots
         (course_id, department_id, semester, section, faculty_id, day_of_week, start_time, end_time, room_no, semester_label)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          assigned.course_id,
          assigned.department_id,
          assigned.semester,
          assigned.section,
          assigned.faculty_id || null,
          assigned.day_of_week,
          assigned.start_time,
          assigned.end_time,
          assigned.room_no,
          semester_label,
        ]
      );

      generated.push({
        ...assigned,
        id: result.insertId,
        course_code: course.course_code,
      });
    }

    await connection.commit();
    return { created_count: generated.length, generated };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    if (locked) await release(connection);
    connection.release();
  }
}

export async function deleteTimetableSlot(id) {
  const [result] = await db.query("DELETE FROM timetable_slots WHERE id=?", [
    id,
  ]);
  return result.affectedRows > 0;
}

export async function getExamDatesheet({
  role,
  facultyId,
  studentId,
  exam_type,
  department_id,
  semester,
  section,
}) {
  const [rows] = await db.query(
    `SELECT x.*,c.course_code,c.title AS course_title,d.code AS department_code,d.name AS department_name,
    fu.name AS invigilator_name, f.employee_id, tfu.name AS faculty_name FROM exam_datesheet x JOIN courses c ON c.id=x.course_id
    JOIN departments d ON d.id=x.department_id LEFT JOIN faculty f ON f.id=c.faculty_id LEFT JOIN users tfu ON tfu.id=f.user_id
    LEFT JOIN faculty inv ON inv.id=x.invigilator_id LEFT JOIN users fu ON fu.id=inv.user_id
    LEFT JOIN enrollments e ON e.course_id=x.course_id AND e.student_id=? AND e.section=x.section
    WHERE (? <> 'Faculty' OR c.faculty_id=?) AND (? <> 'Student' OR e.id IS NOT NULL)
      AND (?='all' OR x.exam_type=?) AND (?='all' OR x.department_id=?) AND (?='all' OR x.semester=?) AND (?='all' OR x.section=?)
    ORDER BY x.exam_date,x.start_time,c.course_code`,
    [
      studentId || null,
      role,
      facultyId || null,
      role,
      exam_type || "all",
      exam_type || "all",
      String(department_id ?? "all"),
      department_id === "all" || !department_id ? null : Number(department_id),
      String(semester ?? "all"),
      semester === "all" || !semester ? null : Number(semester),
      String(section ?? "all"),
      section === "all" || !section ? null : section,
    ],
  );
  return rows;
}

export async function createExamEntry(input) {
  const connection = await db.getConnection();
  let locked = false;
  try {
    await acquire(connection);
    locked = true;
    await connection.beginTransaction();
    const course = await resolveCourse(connection, input.course_id);
    const item = {
      ...input,
      department_id: Number(input.department_id || course.department_id),
      semester: Number(input.semester || course.semester),
      section: input.section || course.section || "A",
    };
    const [[room]] = await connection.query(
      `SELECT x.*,c.course_code FROM exam_datesheet x JOIN courses c ON c.id=x.course_id WHERE x.exam_date=? AND x.room_no=? AND x.start_time < ? AND x.end_time > ? LIMIT 1`,
      [item.exam_date, item.room_no, item.end_time, item.start_time],
    );
    if (room)
      throw Object.assign(
        new Error(
          `Room Clash: ${room.room_no} is already booked for ${room.course_code} on ${item.exam_date} ${String(room.start_time).slice(0, 5)}–${String(room.end_time).slice(0, 5)}`,
        ),
        { statusCode: 409 },
      );
    if (item.invigilator_id) {
      const [[invigilator]] = await connection.query(
        `SELECT x.*,c.course_code FROM exam_datesheet x JOIN courses c ON c.id=x.course_id WHERE x.exam_date=? AND x.invigilator_id=? AND x.start_time < ? AND x.end_time > ? LIMIT 1`,
        [item.exam_date, item.invigilator_id, item.end_time, item.start_time],
      );
      if (invigilator)
        throw Object.assign(
          new Error(
            `Invigilator Clash: assigned to ${invigilator.course_code} on ${item.exam_date} ${String(invigilator.start_time).slice(0, 5)}–${String(invigilator.end_time).slice(0, 5)}`,
          ),
          { statusCode: 409 },
        );
    }
    const [[section]] = await connection.query(
      `SELECT x.*,c.course_code FROM exam_datesheet x JOIN courses c ON c.id=x.course_id WHERE x.exam_date=? AND x.department_id=? AND x.semester=? AND x.section=? LIMIT 1`,
      [item.exam_date, item.department_id, item.semester, item.section],
    );
    if (section)
      throw Object.assign(
        new Error(
          `Section Exam Clash: ${section.course_code} already has an exam on ${item.exam_date} for Section ${item.section}.`,
        ),
        { statusCode: 409 },
      );
    const [result] = await connection.query(
      `INSERT INTO exam_datesheet (course_id,department_id,semester,section,exam_type,exam_date,start_time,end_time,room_no,invigilator_id,semester_label) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [
        course.id,
        item.department_id,
        item.semester,
        item.section,
        item.exam_type || "Midterm",
        item.exam_date,
        item.start_time,
        item.end_time,
        item.room_no,
        item.invigilator_id || null,
        item.semester_label || "Fall-2026",
      ],
    );
    await connection.commit();
    return result.insertId;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    if (locked) await release(connection);
    connection.release();
  }
}

export async function deleteExamEntry(id) {
  const [result] = await db.query("DELETE FROM exam_datesheet WHERE id=?", [
    id,
  ]);
  return result.affectedRows > 0;
}
