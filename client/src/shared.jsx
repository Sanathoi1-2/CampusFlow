import React, { useEffect, useMemo, useState } from "react";
import { BrowserRouter, useNavigate, useLocation } from "react-router-dom";
import {
  GraduationCap,
  LayoutDashboard,
  Users,
  UserRound,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  Megaphone,
  Wallet,
  CalendarDays,
  Settings,
  LogOut,
  Bell,
  Search,
  Plus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Trash2,
  Building2,
  ChartNoAxesCombined,
  ShieldCheck,
  Menu,
  X,
  ArrowUpRight,
  Download,
  Printer,
  Filter,
  Clock,
  CheckCircle2,
  IndianRupee,
  MoreVertical,
  Mail,
  Lock,
  ArrowRight,
  PanelLeftClose,
  IdCard,
  FileText,
  MapPin,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  AreaChart,
  Area,
  BarChart,
  Bar,
} from "recharts";
import { Submissions, Profile, printReceipt } from "./extra.jsx";
import { Attendance, MyAttendance } from "./academic.jsx";
export const API =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? "/api" : "http://localhost:5000/api");
export const configs = {
  results: {
    title: "Exam Results",
    sub: "Marks for each exam and subject.",
    type: "results",
    fields: [
      ["exam", "Exam name"],
      ["subject", "Subject"],
      ["rollNo", "Roll number"],
      ["marks", "Marks"],
      ["maxMarks", "Maximum marks"],
    ],
    columns: ["exam", "subject", "rollNo", "studentName", "marks", "maxMarks"],
    labels: {
      exam: "Exam",
      subject: "Subject",
      rollNo: "Roll No",
      studentName: "Student",
      marks: "Marks",
      maxMarks: "Out of",
      grade: "Grade",
      status: "Result",
    },
    search: "Search results...",
    add: "Add Marks",
  },
  departments: {
    title: "Departments",
    sub: "Departments of your college.",
    type: "departments",
    fields: [
      ["name", "Department name"],
      ["code", "Code"],
      ["hod", "Head of department"],
    ],
    columns: ["name", "code", "hod"],
    labels: { name: "Department", code: "Code", hod: "HOD" },
    search: "Search...",
    add: "Add Department",
  },
  subjects: {
    title: "Class Subjects",
    sub: "Assign a subject and teacher to each class.",
    type: "subjects",
    fields: [
      ["name", "Subject"],
      ["className", "Class (e.g. CSE-5A)"],
      ["semester", "Semester (e.g. 1)"],
      ["facultyEmail", "Faculty email"],
    ],
    columns: ["name", "className", "semester", "facultyEmail"],
    labels: {
      name: "Subject",
      className: "Class",
      semester: "Semester",
      facultyEmail: "Faculty",
    },
    search: "Search...",
    add: "Assign Subject",
  },
  feestructures: {
    title: "Fee Structure",
    sub: "One fee for each course. Every student of the course gets it automatically.",
    type: "feestructures",
    fields: [
      ["course", "Course"],
      ["semester", "Semester (blank = every semester)"],
      ["totalFee", "Fee per student"],
      ["dueDate", "Due date"],
    ],
    columns: ["course", "semester", "totalFee", "dueDate"],
    labels: {
      course: "Course",
      semester: "Semester",
      totalFee: "Fee",
      dueDate: "Due date",
    },
    search: "Search...",
    add: "Add Course Fee",
  },
  students: {
    title: "Student Management",
    sub: "Add, view and manage all students of your college.",
    type: "students",
    fields: [
      ["name", "Full name"],
      ["rollNo", "Roll number"],
      ["department", "Department"],
      ["course", "Course"],
      ["semester", "Semester"],
      ["className", "Class (e.g. CSE-5A)"],
      ["email", "Email"],
      ["phone", "Phone"],
      ["status", "Status"],
    ],
    columns: ["name", "rollNo", "department", "course", "semester", "status"],
    labels: {
      name: "Name",
      rollNo: "Roll No",
      department: "Department",
      course: "Course",
      semester: "Semester",
      status: "Status",
    },
    search: "Search students by name, roll no...",
    add: "Add Student",
  },
  faculty: {
    title: "Faculty Management",
    sub: "Manage faculty members and assign subjects.",
    type: "faculty",
    fields: [
      ["name", "Faculty name"],
      ["employeeId", "Employee ID"],
      ["department", "Department"],
      ["email", "Email"],
      ["status", "Status"],
    ],
    columns: ["name", "department", "subjects", "status"],
    labels: {
      name: "Name",
      department: "Department",
      subjects: "Classes and subjects",
      status: "Status",
    },
    search: "Search faculty by name...",
    add: "Add Faculty",
  },
  courses: {
    title: "Courses & Departments",
    sub: "Manage academic structure of your college.",
    type: "courses",
    fields: [
      ["name", "Course name"],
      ["code", "Course code"],
      ["department", "Department"],
      ["semester", "Semester"],
      ["credits", "Credits"],
    ],
    columns: ["name", "code", "department", "semester", "credits"],
    labels: {
      name: "Course",
      code: "Code",
      department: "Department",
      semester: "Semester",
      credits: "Credits",
    },
    search: "Search courses...",
    add: "Add Course",
  },
  assignments: {
    title: "Assignment Management",
    sub: "Create and manage assignments.",
    type: "assignments",
    fields: [
      ["title", "Assignment title"],
      ["department", "Department"],
      ["course", "Course"],
      ["className", "Class (blank = whole department)"],
      ["dueDate", "Due date"],
      ["status", "Status"],
      ["description", "Description"],
      ["file", "PDF attachment"],
    ],
    columns: [
      "title",
      "department",
      "className",
      "course",
      "dueDate",
      "status",
      "fileUrl",
    ],
    labels: {
      title: "Title",
      department: "Department",
      className: "Class",
      course: "Course",
      dueDate: "Due Date",
      status: "Status",
      fileUrl: "PDF",
    },
    search: "Search assignments...",
    add: "Create Assignment",
  },
  notices: {
    title: "Notices & Announcements",
    sub: "Share important updates with students and faculty.",
    type: "notices",
    fields: [
      ["title", "Notice title"],
      ["audience", "Audience"],
      ["priority", "Priority"],
      ["date", "Publish date"],
      ["body", "Message"],
    ],
    columns: ["title", "audience", "priority", "date"],
    labels: {
      title: "Notice",
      audience: "Audience",
      priority: "Priority",
      date: "Date",
    },
    search: "Search notices...",
    add: "Post Notice",
  },
  fees: {
    title: "Fee Records",
    sub: "Manage and track fee payments.",
    type: "fees",
    fields: [
      ["studentName", "Student name"],
      ["rollNo", "Roll number"],
      ["email", "Student email"],
      ["semester", "Semester"],
      ["totalFee", "Total fee"],
      ["paid", "Amount paid"],
      ["status", "Payment status"],
    ],
    columns: [
      "studentName",
      "rollNo",
      "semester",
      "totalFee",
      "paid",
      "balance",
      "dueDate",
      "status",
    ],
    labels: {
      studentName: "Student Name",
      rollNo: "Roll No",
      semester: "Semester",
      totalFee: "Total Fee",
      paid: "Paid",
      balance: "Balance",
      dueDate: "Due date",
      status: "Status",
    },
    search: "Search student...",
    add: "Add Fee Record",
  },
  timetable: {
    title: "Timetable Management",
    sub: "Manage class schedules and view timetable.",
    type: "timetable",
    fields: [
      ["day", "Day"],
      ["start", "Start time"],
      ["end", "End time"],
      ["subject", "Subject"],
      ["className", "Class"],
      ["department", "Department"],
      ["semester", "Semester"],
      ["room", "Room"],
    ],
    columns: ["day", "start", "end", "subject", "className", "room"],
    labels: {
      day: "Day",
      start: "Start",
      end: "End",
      subject: "Subject",
      className: "Class",
      room: "Room",
    },
    search: "Search timetable...",
    add: "Add Schedule",
  },
};
export function showCredentials(a) {
  const box = document.createElement("div");
  box.className = "modal-backdrop cred";
  const card = document.createElement("div");
  card.className = "modal";
  const text = document.createElement("textarea");
  text.readOnly = true;
  text.rows = 3;
  text.value = `Email: ${a.email}\nPassword: ${a.temporaryPassword}`;
  const h = document.createElement("h3");
  h.textContent = "Login details (shown only once)";
  card.append(h, text);
  const add = (label, fn) => {
    const b = document.createElement("button");
    b.className = "btn btn-primary";
    b.textContent = label;
    b.onclick = () => fn(b);
    card.append(b);
  };
  const copy = (v, b) => {
    const done = () => (b.textContent = "Copied ✓");
    navigator.clipboard
      ?.writeText(v)
      .then(done)
      .catch(() => {
        text.select();
        document.execCommand("copy");
        done();
      });
  };
  add("Copy password", (b) => copy(a.temporaryPassword, b));
  add("Copy email + password", (b) => copy(text.value, b));
  add("Close", () => box.remove());
  box.append(card);
  document.body.append(box);
}
export function useApi(auth) {
  const request = async (path, options = {}) => {
    const r = await fetch(API + path, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth.token}`,
        ...options.headers,
      },
    });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) {
      localStorage.removeItem("cf-auth");
      location.assign("/login");
    }
    if (!r.ok) throw Error(d.message || "Request failed");
    return d;
  };
  return request;
}
export function PageHeading({ eyebrow, title, sub, action }) {
  return (
    <div className="page-heading">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      {action}
    </div>
  );
}
export function StatCard({
  icon: Icon,
  label,
  value,
  trend,
  color = "purple",
}) {
  return (
    <div className="stat-card">
      <div className={"stat-icon " + color}>
        <Icon size={21} />
      </div>
      <div>
        <small>{label}</small>
        <strong>{value ?? "—"}</strong>
        {trend && <span className="trend">↗ {trend}</span>}
      </div>
    </div>
  );
}
export function Status({ value }) {
  const v = String(value || "Active");
  return (
    <span
      className={
        "status " +
        (v.toLowerCase() === "active" ||
        v.toLowerCase() === "paid" ||
        v.toLowerCase() === "update"
          ? "good"
          : v.toLowerCase() === "inactive" || v.toLowerCase() === "pending"
            ? "warn"
            : v.toLowerCase() === "important"
              ? "pink"
              : "blue-status")
      }
    >
      {v}
    </span>
  );
}
export function Empty({ text }) {
  return (
    <div className="empty">
      <div>
        <FileText />
      </div>
      <b>Nothing here yet</b>
      <p>{text}</p>
    </div>
  );
}

// In-app dialog. Resolves to the field values, or null when cancelled.
export function ask(title, fields = [], okText = "Confirm") {
  return new Promise((done) => {
    const el = (tag, props, ...kids) => {
      const n = Object.assign(document.createElement(tag), props);
      n.append(...kids);
      return n;
    };
    const inputs = fields.map((f) => {
      const i = f.options
        ? el(
            "select",
            {},
            ...f.options.map((o) => el("option", { textContent: o })),
          )
        : el("input", { type: f.type || "text", required: !f.optional });
      i.value = f.value ?? (f.options ? f.options[0] : "");
      return i;
    });
    const close = (v) => {
      box.remove();
      done(v);
    };
    const form = el(
      "form",
      {
        className: "modal dialog",
        onsubmit: (e) => {
          e.preventDefault();
          close(inputs.map((i) => i.value));
        },
      },
      el("h3", { textContent: title }),
      ...fields.map((f, i) => el("label", {}, f.label, inputs[i])),
      el(
        "div",
        { className: "modal-actions" },
        el("button", {
          type: "button",
          className: "btn btn-light",
          textContent: "Cancel",
          onclick: () => close(null),
        }),
        el("button", { className: "btn btn-primary", textContent: okText }),
      ),
    );
    const box = el("div", { className: "modal-backdrop" }, form);
    document.body.append(box);
    (inputs[0] || form.querySelector(".btn-primary")).focus();
  });
}
