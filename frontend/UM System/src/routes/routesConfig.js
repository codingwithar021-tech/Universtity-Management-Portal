import { createElement } from "react";
import {
  LayoutDashboard,
  Building2,
  Users,
  GraduationCap,
  BookOpen,
  CalendarCheck,
  Award,
  FileText,
  Receipt,
  Bell,
  IdCard,
  CalendarDays,
} from "lucide-react";
import Dashboard from "../pages/Dashboard";
import Departments from "../pages/Departments";
import DepartmentDetail from "../pages/DepartmentDetail";
import Faculty from "../pages/Faculty";
import Students from "../pages/Students";
import StudentProfile from "../pages/StudentProfile";
import FacultyProfile from "../pages/FacultyProfile";
import Courses from "../pages/Courses";
import Attendance from "../pages/Attendance";
import Results from "../pages/Results";
import Assignments from "../pages/Assignments";
import Fees from "../pages/Fees";
import Notices from "../pages/Notices";
import IdCards from "../pages/IdCards";
import Schedules from "../pages/Schedules";
import MyProfile from "../pages/MyProfile";

const allRoles = ["Admin", "Faculty", "Student"];

export const appRoutes = [
  {
    path: "/profile",
    label: "My Profile & Password",
    icon: Users,
    element: createElement(MyProfile),
    roles: allRoles,
    group: null,
  },
  {
    path: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    element: createElement(Dashboard),
    roles: allRoles,
    group: "main",
  },
  {
    path: "/departments",
    label: "Departments",
    icon: Building2,
    element: createElement(Departments),
    roles: ["Admin"],
    group: "Academic Structure",
  },
  {
    path: "/departments/:id",
    label: "Department workspace",
    icon: Building2,
    element: createElement(DepartmentDetail),
    roles: ["Admin"],
    group: null,
  },
  {
    path: "/courses",
    label: "Courses",
    icon: BookOpen,
    element: createElement(Courses),
    roles: allRoles,
    group: "Academic Structure",
  },
  {
    path: "/schedules",
    label: "Timetable & Exams",
    icon: CalendarDays,
    element: createElement(Schedules),
    roles: allRoles,
    group: "Academic Structure",
  },
  {
    path: "/id-cards",
    label: "ID Cards",
    icon: IdCard,
    element: createElement(IdCards),
    roles: allRoles,
    group: "Campus Services",
  },
  {
    path: "/faculty",
    label: "Faculty",
    icon: Users,
    element: createElement(Faculty),
    roles: ["Admin"],
    group: "People & Staff",
  },
  {
    path: "/students",
    label: "Students",
    icon: GraduationCap,
    element: createElement(Students),
    roles: ["Admin", "Faculty"],
    group: "People & Staff",
  },
  {
    path: "/students/:id",
    label: "Student profile",
    icon: GraduationCap,
    element: createElement(StudentProfile),
    roles: ["Admin", "Faculty", "Student"],
    group: null,
  },
  {
    path: "/faculty/:id",
    label: "Faculty profile",
    icon: Users,
    element: createElement(FacultyProfile),
    roles: ["Admin", "Faculty"],
    group: null,
  },
  {
    path: "/attendance",
    label: "Attendance",
    icon: CalendarCheck,
    element: createElement(Attendance),
    roles: allRoles,
    group: "Academic Records",
  },
  {
    path: "/results",
    label: "Results",
    icon: Award,
    element: createElement(Results),
    roles: allRoles,
    group: "Academic Records",
  },
  {
    path: "/assignments",
    label: "Assignments",
    icon: FileText,
    element: createElement(Assignments),
    roles: allRoles,
    group: "Academic Records",
  },
  {
    path: "/fees",
    label: "Fees",
    icon: Receipt,
    element: createElement(Fees),
    roles: ["Admin", "Student"],
    group: "Administration",
  },
  {
    path: "/notices",
    label: "Notices",
    icon: Bell,
    element: createElement(Notices),
    roles: allRoles,
    group: "Administration",
  },
];
