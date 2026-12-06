import db from "../config/db.js";
import cloudinary from "../config/cloudinary.js";
import {
  getAllCourses,
  getAllEnrollments,
  addCourse,
  enrollStudentInCourse,
  enrollStudentsInCourse,
  updateCourse,
  deleteCourse,
  isCourseEnrolledByStudent,
  getRegistrationStatus,
  selfEnroll,
} from "../models/courseModel.js";

export const registrationStatus = async (req, res) => {
  try {
    if (!req.studentProfile)
      return res.status(403).json({ message: "Student profile not found." });
    const status = await getRegistrationStatus(req.studentProfile.id);
    return res.json(status);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const selfEnrollCourse = async (req, res) => {
  try {
    if (!req.studentProfile)
      return res.status(403).json({ message: "Student profile not found." });
    const courseId = Number(req.body.course_id);
    if (!Number.isInteger(courseId) || courseId < 1)
      return res
        .status(400)
        .json({ message: "A valid course_id is required." });

    // 1. Verify course belongs to student's own department and current semester
    const [courseRows] = await db.query(
      `SELECT id, department_id, semester, section FROM courses WHERE id = ? LIMIT 1`,
      [courseId]
    );
    if (!courseRows.length) {
      return res.status(404).json({ message: "Course not found." });
    }
    const targetCourse = courseRows[0];
    if (
      Number(targetCourse.department_id) !==
        Number(req.studentProfile.department_id) ||
      Number(targetCourse.semester) !== Number(req.studentProfile.semester)
    ) {
      return res.status(403).json({
        message: `You can only enroll in Semester ${req.studentProfile.semester} courses of your department.`,
      });
    }

    // 2. Check if latest voucher is Paid
    const [latestFees] = await db.query(
      `SELECT status FROM fees WHERE student_id = ? ORDER BY id DESC LIMIT 1`,
      [req.studentProfile.id]
    );
    const latestIsPaid =
      latestFees.length > 0 &&
      String(latestFees[0].status).trim().toLowerCase() === "paid";

    if (!latestIsPaid) {
      return res.status(403).json({
        message:
          "Semester fee voucher is unpaid. Please clear your fee voucher first.",
      });
    }

    const enrollmentId = await selfEnroll(req.studentProfile.id, courseId);
    return res
      .status(201)
      .json({ message: "Course registration completed.", enrollmentId });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const fetchCourses = async (req, res) => {
  try {
    if (req.user.role === "Faculty" && !req.facultyProfile)
      return res.status(403).json({ message: "Faculty profile not found." });
    if (req.user.role === "Student" && !req.studentProfile)
      return res.status(403).json({ message: "Student profile not found." });

    const courses = await getAllCourses({
      role: req.user.role,
      facultyId: req.facultyProfile?.id,
      studentId: req.studentProfile?.id,
    });

    if (req.user.role === "Student" && Array.isArray(courses)) {
      const [enrRows] = await db.query(
        "SELECT course_id, status FROM enrollments WHERE student_id = ?",
        [req.studentProfile.id]
      );
      const enrolledMap = new Map(
        enrRows.map((r) => [Number(r.course_id), r.status || "Enrolled"])
      );

const studentSem = Number(req.studentProfile.semester);
      const studentDept = Number(req.studentProfile.department_id);

      // Strict Current-Semester Scope: Student ONLY sees courses of their active semester & department
      const scopedCourses = courses
        .filter(
          (c) =>
            Number(c.department_id) === studentDept &&
            Number(c.semester) === studentSem
        )
        .map((c) => ({
          ...c,
          is_enrolled: enrolledMap.has(Number(c.id)) ? 1 : 0,
          enrollment_status: enrolledMap.get(Number(c.id)) || null,
        }));

      return res.json(scopedCourses);
    }

    return res.json(courses);
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

export const fetchEnrollments = async (req, res) => {
  try {
    if (req.user.role === "Faculty" && !req.facultyProfile)
      return res.status(403).json({ message: "Faculty profile not found." });
    if (req.user.role === "Student" && !req.studentProfile)
      return res.status(403).json({ message: "Student profile not found." });
    const courseId = req.query.course_id ? Number(req.query.course_id) : null;
    if (courseId !== null && (!Number.isInteger(courseId) || courseId < 1))
      return res.status(400).json({ message: "Invalid course id." });

    if (req.user.role === "Student" && courseId) {
      const enrolled = await isCourseEnrolledByStudent(
        req.studentProfile.id,
        courseId
      );
      if (!enrolled) {
        return res.status(403).json({
          message: "You are not enrolled in this course.",
        });
      }
    }

    return res.json(
      await getAllEnrollments({
        role: req.user.role,
        facultyId: req.facultyProfile?.id,
        studentId: req.studentProfile?.id,
        courseId,
      })
    );
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

export const createCourse = async (req, res) => {
  try {
    const id = await addCourse(req.body);
    return res.status(201).json({ message: "Course created", id });
  } catch (err) {
    return res
      .status(err.statusCode || (err.code === "ER_DUP_ENTRY" ? 409 : 500))
      .json({
        message:
          err.statusCode === 409 || err.code === "ER_DUP_ENTRY"
            ? "Course code already exists for this section and semester."
            : err.message,
      });
  }
};

export const enrollStudent = async (req, res) => {
  const { student_id: requestedStudentId, course_id } = req.body;
  if (Array.isArray(req.body.student_ids)) {
    if (req.user.role !== "Admin")
      return res.status(403).json({
        message: "Batch enrollment is only available to administrators.",
      });
    const studentIds = [...new Set(req.body.student_ids.map(Number))];
    const numericCourseId = Number(course_id);
    if (
      !studentIds.length ||
      studentIds.length > 10000 ||
      studentIds.some((id) => !Number.isInteger(id) || id < 1) ||
      !Number.isInteger(numericCourseId) ||
      numericCourseId < 1
    ) {
      return res.status(400).json({
        message:
          "Provide a valid course and between 1 and 10,000 student IDs.",
      });
    }
    try {
      const result = await enrollStudentsInCourse(
        studentIds,
        numericCourseId,
        req.body.section || null
      );
      return res.status(201).json({
        message: "Batch enrollment completed",
        ...result,
        enrolledCount: result.enrolledStudentIds.length,
        duplicateCount: result.duplicateStudentIds.length,
      });
    } catch (err) {
      return res.status(err.statusCode || 500).json({ message: err.message });
    }
  }

  const student_id =
    req.user.role === "Student" ? req.studentProfile?.id : requestedStudentId;
  if (!student_id)
    return res.status(403).json({ message: "Student profile not found." });
  if (!Number.isInteger(Number(course_id)) || Number(course_id) < 1)
    return res.status(400).json({ message: "A valid course_id is required." });
  if (
    req.user.role === "Student" &&
    String(requestedStudentId) !== String(student_id)
  )
    return res
      .status(403)
      .json({ message: "You may only enroll your own student profile." });

  try {
    if (req.user.role === "Student") {
      const enrollmentId = await selfEnroll(student_id, Number(course_id));
      return res
        .status(201)
        .json({ message: "Student enrolled", enrollmentId });
    }
    if (await isCourseEnrolledByStudent(student_id, course_id))
      return res
        .status(409)
        .json({ message: "Student is already enrolled in this course." });
    const id = await enrollStudentInCourse(
      student_id,
      course_id,
      req.body.section || null,
      "Admin"
    );
    return res.status(201).json({ message: "Student enrolled", enrollmentId: id });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message });
  }
};

// Admin: Drop a student from a course
export const dropStudentEnrollment = async (req, res) => {
  const courseId = Number(req.params.id);
  const studentId = Number(req.params.studentId);
  if (
    !Number.isInteger(courseId) ||
    courseId < 1 ||
    !Number.isInteger(studentId) ||
    studentId < 1
  ) {
    return res.status(400).json({ message: "Invalid course or student id." });
  }
  try {
    const [result] = await db.query(
      "DELETE FROM enrollments WHERE course_id = ? AND student_id = ?",
      [courseId, studentId]
    );
    if (!result.affectedRows) {
      return res.status(404).json({ message: "Enrollment record not found." });
    }
    return res.json({ message: "Student dropped from course." });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

const sendCourseCrudError = (res, err, action) => {
  if (
    err.code === "ER_ROW_IS_REFERENCED_2" ||
    err.code === "ER_ROW_IS_REFERENCED"
  ) {
    return res.status(400).json({
      message: `Cannot ${action} course while enrollments, attendance, or results are linked to it.`,
    });
  }
  if (err.code === "ER_DUP_ENTRY")
    return res.status(409).json({
      message: "Course code already exists for this section and semester.",
    });
  if (err.code === "ER_NO_REFERENCED_ROW_2")
    return res.status(400).json({
      message: "The selected department or faculty member is invalid.",
    });
  return res.status(err.statusCode || 500).json({ message: err.message });
};

export const editCourse = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1)
    return res.status(400).json({ message: "Invalid course id." });
  try {
    const updated = await updateCourse(id, req.body);
    if (!updated) return res.status(404).json({ message: "Course not found." });
    return res.json({ message: "Course updated" });
  } catch (err) {
    return sendCourseCrudError(res, err, "update");
  }
};

export const removeCourse = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1)
    return res.status(400).json({ message: "Invalid course id." });
  try {
    const deleted = await deleteCourse(id);
    if (!deleted) return res.status(404).json({ message: "Course not found." });
    return res.json({ message: "Course deleted" });
  } catch (err) {
    return sendCourseCrudError(res, err, "delete");
  }
};

// ========================================================
// COURSE SYLLABUS & TEACHING MATERIALS
// ========================================================
export const fetchCourseMaterials = async (req, res) => {
  const courseId = Number(req.params.id);
  if (!Number.isInteger(courseId) || courseId < 1) {
    return res.status(400).json({ message: "Invalid course id." });
  }
  try {
    if (req.user.role === "Student") {
      if (!req.studentProfile) {
        return res.status(403).json({ message: "Student profile not found." });
      }
      const enrolled = await isCourseEnrolledByStudent(
        req.studentProfile.id,
        courseId
      );
      if (!enrolled) {
        return res.status(403).json({
          message: "Enroll in this course to access its syllabus and materials.",
        });
      }
    }

    const [rows] = await db.query(
      `SELECT m.id, m.course_id, m.title, m.description, m.file_url, m.file_name, m.file_type, m.created_at,
              u.name AS uploader_name
       FROM course_materials m
       LEFT JOIN users u ON u.id = m.uploaded_by
       WHERE m.course_id = ?
       ORDER BY m.created_at DESC`,
      [courseId]
    );
    return res.json(rows);
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

export const uploadCourseMaterial = async (req, res) => {
  const courseId = Number(req.params.id);
  const { title, description } = req.body || {};

  if (!Number.isInteger(courseId) || courseId < 1) {
    return res.status(400).json({ message: "Invalid course id." });
  }
  if (!title || !String(title).trim()) {
    return res.status(400).json({ message: "Material title is required." });
  }
  if (!req.file) {
    return res
      .status(400)
      .json({ message: "Please attach a syllabus or lecture file." });
  }

  try {
    let fileUrl = req.file.path || req.file.secure_url || "";
    if (!fileUrl && req.file.buffer) {
      const uploaded = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          { folder: "smiu_course_materials", resource_type: "auto" },
          (error, result) => (error ? reject(error) : resolve(result))
        );
        stream.end(req.file.buffer);
      });
      fileUrl = uploaded.secure_url;
    }

    const [result] = await db.query(
      `INSERT INTO course_materials (course_id, title, description, file_url, file_name, file_type, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        courseId,
        String(title).trim(),
        description ? String(description).trim() : null,
        fileUrl,
        req.file.originalname || "course-material",
        req.file.mimetype || "application/octet-stream",
        req.user.id,
      ]
    );

    return res.status(201).json({
      message: "Course material uploaded.",
      id: result.insertId,
    });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

export const removeCourseMaterial = async (req, res) => {
  const materialId = Number(req.params.materialId);
  if (!Number.isInteger(materialId) || materialId < 1) {
    return res.status(400).json({ message: "Invalid material id." });
  }
  try {
    await db.query("DELETE FROM course_materials WHERE id = ?", [materialId]);
    return res.json({ message: "Material removed." });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};