import { markAttendance, getStudentAttendance, saveResult, getStudentResults, updateAttendance, updateResult, enrollmentAssignedToFaculty, academicRecordAssignedToFaculty, evaluateSemester, verifyQrToken, scanAttendanceQr, facultyAssignedToCourse, quickMarkAttendance, markRemainingAbsent, getFacultyAttendanceHistory } from "../models/academicModel.js";

const validId = (value) => Number.isInteger(Number(value)) && Number(value) > 0;
const todayLocal = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };

export const evaluateSemesterStanding = async (req, res) => {
  const { department_id, semester, semester_label, repeat_fee_per_course = 5000, dry_run = false } = req.body;
  if ((department_id !== "all" && !validId(department_id)) || (semester !== "all" && (!validId(semester) || Number(semester) > 8)) || !semester_label || !Number.isFinite(Number(repeat_fee_per_course)) || Number(repeat_fee_per_course) < 0) return res.status(400).json({ message: "Valid department, semester, semester label, and repeat fee are required." });
  try { return res.json(await evaluateSemester({ department_id: department_id === "all" ? "all" : Number(department_id), semester: semester === "all" ? "all" : Number(semester), semester_label, repeat_fee_per_course: Number(repeat_fee_per_course), dry_run: Boolean(dry_run) })); }
  catch (error) { return res.status(500).json({ message: error.message }); }
};

export const verifyQrCard = async (req, res) => {
  try { const profile = await verifyQrToken(req.params.qrToken); if (!profile) return res.status(404).json({ message: "Invalid or unrecognized SMIU ID Card QR token" }); return res.json(profile); }
  catch (error) { return res.status(500).json({ message: error.message }); }
};

export const scanQrAttendance = async (req, res) => {
  const { qr_token, course_id, date = todayLocal(), status = "Auto" } = req.body;
  if (!qr_token || !validId(course_id) || !["Auto", "Present", "Absent", "Late"].includes(status)) return res.status(400).json({ message: "Valid QR token, course, date, and attendance status are required." });
  try {
    if (req.user.role === "Faculty" && (!req.facultyProfile || !(await facultyAssignedToCourse(Number(course_id), req.facultyProfile.id)))) return res.status(403).json({ message: "You may only scan attendance for your assigned courses." });
    const result = await quickMarkAttendance({ identifier: qr_token, course_id: Number(course_id), date, status, scan_method: "QR" });
    result.student = result.person;
    return res.status(200).json(result);
  } catch (error) { return res.status(error.statusCode || 500).json({ message: error.message }); }
};

export const quickMark = async (req, res) => {
  const {
    targetRole = "Student",
    identifier,
    course_id = null,
    date = todayLocal(),
    status = "Auto",
    scan_method = "Manual",
  } = req.body;

if (
  !identifier ||
  !["Auto", "Student", "Faculty"].includes(targetRole) ||
  !["Auto", "Present", "Late", "Absent"].includes(status) ||
  !["Manual", "QR", "USB"].includes(scan_method) ||
  (course_id !== null && course_id !== "" && !validId(course_id))
) {
  return res.status(400).json({ message: "Enter a valid identifier and attendance status." });
}
  if (targetRole === "Faculty" && req.user.role !== "Admin") {
    return res
      .status(403)
      .json({ message: "Only administrators can mark faculty attendance." });
  }

  try {
    if (req.user.role === "Faculty") {
      if (!req.facultyProfile) {
        return res.status(403).json({ message: "Faculty profile not found." });
      }
      if (
        course_id &&
        !(await facultyAssignedToCourse(Number(course_id), req.facultyProfile.id))
      ) {
        return res
          .status(403)
          .json({ message: "You may only mark attendance for your assigned courses." });
      }
    }

    const result = await quickMarkAttendance({
      targetRole,
      identifier,
      course_id: course_id ? Number(course_id) : null,
      date,
      status,
      scan_method,
      faculty_id: req.user.role === "Faculty" ? req.facultyProfile.id : null,
    });

    return res.json(result);
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const markAbsent = async (req, res) => {
  const { course_id, date = todayLocal() } = req.body;
  if (!validId(course_id)) return res.status(400).json({ message: "A valid course is required." });
  try {
    if (req.user.role === "Faculty" && (!req.facultyProfile || !(await facultyAssignedToCourse(Number(course_id), req.facultyProfile.id)))) return res.status(403).json({ message: "You may only manage attendance for your assigned courses." });
    const created_count = await markRemainingAbsent(Number(course_id), date);
    return res.json({ message: `Marked ${created_count} unmarked students absent.`, created_count });
  } catch (error) { return res.status(error.statusCode || 500).json({ message: error.message }); }
};
export const fetchFacultyAttendance=async(req,res)=>{try{return res.json(await getFacultyAttendanceHistory());}catch(error){return res.status(500).json({message:error.message});}};

export const addAttendance = async (req, res) => {
  const { enrollment_id, attendance_date, status } = req.body;
  try {
    if (req.user.role === "Faculty" && (!req.facultyProfile || !(await enrollmentAssignedToFaculty(enrollment_id, req.facultyProfile.id)))) return res.status(403).json({ message: "You may only manage attendance for your assigned courses." });
    const id = await markAttendance(enrollment_id, attendance_date, status);
    res.status(201).json({ message: "Attendance marked", id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const fetchAttendance = async (req, res) => {
  try {
    if (req.user.role === "Student" && (!req.studentProfile || String(req.params.studentId) !== String(req.studentProfile.id))) return res.status(403).json({ message: "You may only view your own attendance." });
    if (req.user.role === "Faculty" && !req.facultyProfile) return res.status(403).json({ message: "Faculty profile not found." });
    res.json(await getStudentAttendance(req.params.studentId, req.user.role === "Faculty" ? req.facultyProfile.id : null));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const editAttendance = async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid attendance id." });
  const { attendance_date, status } = req.body;
  if (!attendance_date || !["Present", "Absent", "Late"].includes(status)) {
    return res.status(400).json({ message: "A valid attendance date and status are required." });
  }
  try {
    if (req.user.role === "Faculty" && (!req.facultyProfile || !(await academicRecordAssignedToFaculty("attendance", req.params.id, req.facultyProfile.id)))) return res.status(403).json({ message: "You may only manage attendance for your assigned courses." });
    const updated = await updateAttendance(Number(req.params.id), { attendance_date, status });
    if (!updated) return res.status(404).json({ message: "Attendance record not found." });
    return res.json({ message: "Attendance updated" });
  } catch (err) { return res.status(400).json({ message: err.message }); }
};

export const upsertResult = async (req, res) => {
  try {
    if (req.user.role === "Faculty" && (!req.facultyProfile || !(await enrollmentAssignedToFaculty(req.body.enrollment_id, req.facultyProfile.id)))) return res.status(403).json({ message: "You may only manage results for your assigned courses." });
    await saveResult(req.body);
    res.status(201).json({ message: "Result saved" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const fetchResults = async (req, res) => {
  try {
    if (req.user.role === "Student" && (!req.studentProfile || String(req.params.studentId) !== String(req.studentProfile.id))) return res.status(403).json({ message: "You may only view your own results." });
    if (req.user.role === "Faculty" && !req.facultyProfile) return res.status(403).json({ message: "Faculty profile not found." });
    res.json(await getStudentResults(req.params.studentId, req.user.role === "Faculty" ? req.facultyProfile.id : null));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const editResult = async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid result id." });
  const { midterm_marks, final_marks, sessional_marks, grade } = req.body;
  const marks = [midterm_marks, final_marks, sessional_marks];
  if (marks.some((value) => value === undefined || value === null || value === "" || !Number.isFinite(Number(value)) || Number(value) < 0) || !String(grade || "").trim()) {
    return res.status(400).json({ message: "Valid non-negative marks and a grade are required." });
  }
  try {
    if (req.user.role === "Faculty" && (!req.facultyProfile || !(await academicRecordAssignedToFaculty("results", req.params.id, req.facultyProfile.id)))) return res.status(403).json({ message: "You may only manage results for your assigned courses." });
    const updated = await updateResult(Number(req.params.id), { midterm_marks, final_marks, sessional_marks, grade });
    if (!updated) return res.status(404).json({ message: "Result not found." });
    return res.json({ message: "Result updated" });
  } catch (err) { return res.status(400).json({ message: err.message }); }
};
