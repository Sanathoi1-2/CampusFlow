import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { College, User, Record } from "./models.js";
import { ensureSuperAdmin } from "./superAdmin.js";
dotenv.config();
await mongoose.connect(
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/campusflow",
);
if (process.env.NODE_ENV === "production") {
  console.error("Seeding is disabled in production.");
  process.exit(1);
}
if ((await College.countDocuments()) && !process.argv.includes("--force")) {
  console.error(
    "Database is not empty. To erase it run: npm run seed -- --force",
  );
  process.exit(1);
}
await Promise.all([
  College.deleteMany({}),
  User.deleteMany({}),
  Record.deleteMany({}),
]);
const colleges = await College.insertMany([
  {
    name: "ABC College",
    code: "ABC001",
    location: "Vadodara, Gujarat",
    status: "Active",
    email: "office@abccollege.edu",
  },
  {
    name: "Parul University",
    code: "PAR001",
    location: "Vadodara, Gujarat",
    status: "Active",
    email: "admin@paruluniversity.ac.in",
  },
  {
    name: "XYZ Institute",
    code: "XYZ001",
    location: "Thoubal, Manipur",
    status: "Active",
    email: "office@xyzinstitute.edu",
  },
]);
const pass = await bcrypt.hash("Campus@123", 10);
const users = await User.insertMany([
  {
    name: "College Admin",
    email: "admin@campusflow.app",
    password: pass,
    role: "admin",
    college: colleges[0]._id,
  },
  {
    name: "Dr. Priya Sharma",
    email: "faculty1@example.com",
    password: pass,
    role: "faculty",
    college: colleges[0]._id,
  },
  {
    name: "Sanathoi Nongthombam",
    email: "student1@example.com",
    password: pass,
    role: "student",
    college: colleges[0]._id,
  },
]);
const c = colleges[0]._id;
const rows = [];
const add = (type, data) =>
  rows.push({ type, college: c, data, createdBy: users[0]._id });
[
  ["Sanathoi Nongthombam", "STU001", "CSE", "B.Tech", "5th Semester", "Active"],
  ["Rohit Sharma", "STU002", "CSE", "B.Tech", "5th Semester", "Active"],
  ["Priya Singh", "STU003", "ECE", "B.Tech", "5th Semester", "Active"],
  ["Aman Gupta", "STU004", "ME", "B.Tech", "5th Semester", "Active"],
  ["Sneha Patel", "STU005", "CSE", "B.Tech", "5th Semester", "Inactive"],
].forEach(([name, rollNo, department, course, semester, status], i) =>
  add("students", {
    name,
    rollNo,
    department,
    course,
    semester,
    status,
    className: "CSE-5A",
    email: `student${i + 1}@example.com`,
    phone: "9876543210",
  }),
);
[
  ["Dr. Priya Sharma", "CSE", "DSA, Web Tech", "Active"],
  ["Dr. Rahul Mehta", "ECE", "Signals, Communication", "Active"],
  ["Dr. Neha Gupta", "ME", "Thermodynamics", "Active"],
  ["Dr. Vikram Singh", "CSE", "Network Security", "Active"],
  ["Dr. Anjali Devi", "ECE", "Digital Electronics", "Active"],
].forEach(([name, department, subjects, status], i) =>
  add("faculty", {
    name,
    employeeId: `FAC00${i + 1}`,
    department,
    subjects,
    status,
    email: `faculty${i + 1}@example.com`,
  }),
);
[
  "Computer Science",
  "Electronics & Communication",
  "Mechanical Engineering",
  "Civil Engineering",
  "Information Technology",
].forEach((name, i) =>
  add("departments", {
    name,
    code: ["CSE", "ECE", "ME", "CE", "IT"][i],
    hod: i === 0 ? "Dr. Priya Sharma" : "Not assigned",
    totalStudents: [420, 280, 190, 160, 200][i],
  }),
);
["Data Structures", "Web Technology", "DBMS", "Networks", "OOPs"].forEach(
  (name, i) =>
    add("courses", {
      name,
      code: ["DSA", "WEB", "DBMS", "NET", "OOP"][i],
      department: "Computer Science",
      semester: "5th Semester",
      credits: 4,
    }),
);
[
  ["Data Structures Practice", "DSA", "2026-12-25", "Active"],
  ["Web Project Report", "Web Tech", "2026-12-29", "Active"],
  ["Database ER Diagram", "DBMS", "2026-12-30", "Active"],
  ["Network Security Notes", "Networks", "2027-01-02", "Active"],
  ["Final Year Project Plan", "OOPs", "2027-01-05", "Upcoming"],
].forEach(([title, course, dueDate, status]) =>
  add("assignments", {
    title,
    course,
    dueDate,
    status,
    description: "Complete and submit the assigned academic work.",
  }),
);
[
  [
    "Winter Semester Exam Schedule Released",
    "Students",
    "Important",
    "2026-12-20",
  ],
  ["College Cultural Fest 2027", "Everyone", "General", "2026-12-18"],
  ["Library Timing Extended", "Everyone", "Update", "2026-12-15"],
  ["Holiday Notice", "Everyone", "General", "2026-12-14"],
].forEach(([title, audience, priority, date]) =>
  add("notices", {
    title,
    audience,
    priority,
    date,
    body: "Please check the college portal for further details.",
  }),
);
[
  ["Monday", "9:00 AM", "10:00 AM", "DSA", "CSE-5A"],
  ["Tuesday", "9:00 AM", "10:00 AM", "Web Tech", "CSE-5A"],
  ["Wednesday", "10:00 AM", "11:00 AM", "DBMS", "CSE-5A"],
  ["Thursday", "11:00 AM", "12:00 PM", "Networks", "CSE-5A"],
  ["Friday", "1:00 PM", "2:00 PM", "OOPs", "CSE-5A"],
].forEach(([day, start, end, subject, className]) =>
  add("timetable", {
    day,
    start,
    end,
    subject,
    className,
    department: "Computer Science",
    semester: "5th Semester",
    room: "Room 204",
  }),
);
[
  [
    "Sanathoi Nongthombam",
    "STU001",
    "5th Semester",
    32000,
    32000,
    "Paid",
    "student1@example.com",
  ],
  [
    "Rohit Sharma",
    "STU002",
    "5th Semester",
    32000,
    20000,
    "Pending",
    "student2@example.com",
  ],
  [
    "Priya Singh",
    "STU003",
    "5th Semester",
    32000,
    32000,
    "Paid",
    "student3@example.com",
  ],
].forEach(([studentName, rollNo, semester, totalFee, paid, status, email]) =>
  add("fees", {
    studentName,
    rollNo,
    semester,
    totalFee,
    paid,
    balance: totalFee - paid,
    status,
    email,
  }),
);
add("subjects", {
  name: "Data Structures",
  className: "CSE-5A",
  facultyEmail: "faculty1@example.com",
});
add("subjects", {
  name: "Web Technology",
  className: "CSE-5A",
  facultyEmail: "faculty2@example.com",
});
add("feestructures", {
  course: "B.Tech",
  semester: "5th Semester",
  totalFee: 32000,
  dueDate: "2027-01-15",
});
await Record.insertMany(rows);
for (const r of rows.filter((r) => ["students", "faculty"].includes(r.type)))
  if (!(await User.exists({ email: r.data.email })))
    await User.create({
      name: r.data.name,
      email: r.data.email,
      password: pass,
      college: r.college,
      role: r.type === "students" ? "student" : "faculty",
      active: r.data.status !== "Inactive",
    });
for (const [college, k] of [
  [colleges[1], "parul"],
  [colleges[2], "xyz"],
]) {
  await User.create({
    name: `${college.name} Admin`,
    email: `admin@${k}.example.com`,
    password: pass,
    role: "admin",
    college: college._id,
  });
  for (const [type, role, name] of [
    ["students", "student", "Student"],
    ["faculty", "faculty", "Faculty"],
  ]) {
    const data = {
      name: `${college.name} ${name}`,
      email: `${role}@${k}.example.com`,
      status: "Active",
      department: "CSE",
      ...(role === "student"
        ? { rollNo: "STU001", course: "B.Tech", semester: "1st Semester" }
        : { employeeId: "FAC001", subjects: "DBMS" }),
    };
    await Record.create({ type, college: college._id, data });
    await User.create({
      name: data.name,
      email: data.email,
      password: pass,
      role,
      college: college._id,
    });
  }
}
await ensureSuperAdmin();
console.log("Seed complete. Demo accounts use password Campus@123");
await mongoose.disconnect();
