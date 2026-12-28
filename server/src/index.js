import compression from "compression";
import { tries } from "./limiter.js";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import morgan from "morgan";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { College, User, Record } from "./models.js";
import { auth, allow, requireCollege } from "./middleware.js";
import extra from "./extra.js";
import recover, { sendCode, limit, invite } from "./recover.js";
import { billStudents, repriceUnpaid, sameFee } from "./fees.js";
import { seesAssignment } from "./audience.js";
import { saveFile, sendFile } from "./files.js";
import academic from "./academic.js";
import maintenance from "./maintenance.js";
import staff, { audit } from "./staff.js";
import marks from "./marks.js";
import timetable from "./timetable.js";
import { ensureSuperAdmin } from "./superAdmin.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config();
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
const app = express();
app.set("trust proxy", 1);
const prod = process.env.NODE_ENV === "production";
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without an Origin header (e.g. server-to-server)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error(`CORS blocked origin: ${origin}`));
    },
    credentials: true,
  })
);
app.use((_req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
  });
  if (prod) res.set("Strict-Transport-Security", "max-age=31536000");
  next();
});
app.use(express.json({ limit: "2mb" }));
// Reject MongoDB operators smuggled in through JSON or query strings.
const hasOperator = (v) =>
  v &&
  typeof v === "object" &&
  Object.entries(v).some(([k, x]) => k.startsWith("$") || hasOperator(x));
app.use((req, res, next) =>
  hasOperator(req.body) || hasOperator(req.query)
    ? res.status(400).json({ message: "Invalid input." })
    : next(),
);
const oops = (res, e) => {
  console.error(e);
  res.status(500).json({ message: "Something went wrong. Please try again." });
};
app.use(morgan(prod ? "tiny" : "dev"));
app.use(compression());
app.use((_req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
  });
  if (prod) res.set("Strict-Transport-Security", "max-age=31536000");
  next();
});
maintenance(app);
const uploads = path.resolve(__dirname, "../uploads");
fs.mkdirSync(uploads, { recursive: true });
const storage = multer.memoryStorage();
const pdfName = (req) => `${req.user.college._id}-${crypto.randomUUID()}.pdf`;
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (
      file.mimetype === "application/pdf" ||
      path.extname(file.originalname).toLowerCase() === ".pdf"
    )
      cb(null, true);
    else cb(new Error("Only PDF files are allowed."));
  },
});

const FIELDS = {
  students:
    "name rollNo department course semester className email phone status",
  faculty: "name employeeId department subjects email status",
  courses: "name code department semester credits",
  departments: "name code hod totalStudents",
  assignments:
    "title department course className dueDate status description fileUrl fileName",
  notices: "title audience priority date body",
  fees: "studentName rollNo email semester totalFee paid",
  timetable: "day start end subject className department semester room",
  attendance: "",
  subjects: "name className semester facultyEmail",
  feestructures: "department course semester totalFee dueDate",
  results: "exam subject rollNo marks maxMarks",
};
const pick = (type, body) =>
  Object.fromEntries(
    FIELDS[type]
      .split(" ")
      .filter((k) => body[k] !== undefined)
      .map((k) => [k, body[k]]),
  );
const minutes = (t) => {
  const m = String(t || "")
    .trim()
    .match(/^(\d{1,2}):(\d{2})\s*([AP]M)?$/i);
  if (!m) throw new Error("Write times like 9:00 AM.");
  let h = +m[1];
  if (m[3]) h = (h % 12) + (/pm/i.test(m[3]) ? 12 : 0);
  return h * 60 + +m[2];
};
async function checkData(req, type, d, id) {
  if (type === "timetable") {
    const a = minutes(d.start),
      b = minutes(d.end),
      same = (x, y) =>
        x &&
        String(x).trim().toLowerCase() ===
          String(y || "")
            .trim()
            .toLowerCase();
    if (b <= a) throw new Error("End time must be after start time.");
    for (const { data: o } of await Record.find({
      type,
      college: collegeId(req),
      _id: { $ne: id },
    }))
      if (
        same(o.day, d.day) &&
        a < minutes(o.end) &&
        b > minutes(o.start) &&
        (same(o.room, d.room) || same(o.className, d.className))
      )
        throw new Error(
          `Clashes with ${o.subject} (${o.className}, ${o.room || "no room"}).`,
        );
  }
  if (type === "results") {
    const st = await Record.findOne({
      type: "students",
      college: collegeId(req),
      "data.rollNo": d.rollNo,
    });
    const subjects = await Record.find({
      type: "subjects",
      college: collegeId(req),
      "data.className": st?.data.className,
    });
    const sj = subjects.find(
      (x) =>
        x.data.name.toLowerCase() === String(d.subject).trim().toLowerCase() &&
        (req.user.role === "admin" || x.data.facultyEmail === req.user.email),
    );
    if (!st || !sj)
      throw new Error(
        "Check the roll number and use a subject assigned to you for that class.",
      );
    if (!(Number(d.marks) >= 0 && Number(d.marks) <= Number(d.maxMarks)))
      throw new Error("Marks must be between 0 and the maximum.");
    d.email = st.data.email;
    d.studentName = st.data.name;
    d.subject = sj.data.name;
  }
  if (
    type === "assignments" &&
    !String(d.className || "").trim() &&
    !String(d.department || "").trim()
  )
    throw new Error("Choose a class or a department for this assignment.");
  if (d.className) d.className = String(d.className).trim().toUpperCase();
  if (
    type === "students" &&
    d.rollNo &&
    (await Record.exists({
      type,
      college: collegeId(req),
      "data.rollNo": d.rollNo,
      _id: { $ne: id },
    }))
  )
    throw new Error("That roll number already exists.");
  if (type === "subjects") {
    d.facultyEmail = String(d.facultyEmail || "")
      .trim()
      .toLowerCase();
    if (
      !d.name ||
      !d.className ||
      !(await User.exists({
        email: d.facultyEmail,
        role: "faculty",
        college: collegeId(req),
      }))
    )
      throw new Error(
        "Enter a subject, a class and the email of a faculty member of this college.",
      );
    d.semester = String(d.semester || "").trim();
    if (!/^([1-9]|1[0-2])$/.test(d.semester))
      throw new Error("Enter the semester as a number from 1 to 12.");
  }
  if (
    type === "feestructures" &&
    !((d.department || d.course) && Number(d.totalFee) > 0)
  )
    throw new Error("A course and a fee amount are required.");
  if (
    type === "feestructures" &&
    (
      await Record.find({ type, college: collegeId(req), _id: { $ne: id } })
    ).some((o) => sameFee(o.data, d))
  )
    throw new Error(
      "A fee for this course already exists. Edit it under Fee Structure.",
    );
  if (
    ["students", "faculty"].includes(type) &&
    (!d.name || !/^\S+@\S+\.\S+$/.test(d.email || ""))
  )
    throw new Error("A name and a valid email are required.");
  if (type === "fees") {
    const t = Number(d.totalFee),
      p = Number(d.paid);
    if (!(t >= 0 && p >= 0 && p <= t))
      throw new Error("Amount paid must be between 0 and the total fee.");
  }
  if (
    d.fileUrl &&
    !String(d.fileUrl).startsWith(
      `/uploads/assignment-pdf/${collegeId(req)}-`,
    ) &&
    d.fileUrl !== d.oldFileUrl
  )
    throw new Error("Invalid attachment.");
}
const newPassword = (p) => {
  if (!p) return "Cf" + crypto.randomBytes(7).toString("base64url") + "A1!";
  if (String(p).length < 8)
    throw new Error("Password must be at least 8 characters.");
  return String(p);
};
const sign = (u) =>
  jwt.sign({ id: u._id, v: u.password.slice(-12) }, process.env.JWT_SECRET, {
    expiresIn: "7d",
  });
const publicUser = (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  role: u.role,
  college: u.college,
  mustChange: u.mustChange,
  permissions: u.permissions,
  photo: u.photo,
  phone: u.phone,
});
const collegeId = (req) => req.user.college?._id;
const isSuper = (req) => req.user.role === "superadmin";
const resourceTypes = new Set([
  "students",
  "faculty",
  "courses",
  "departments",
  "attendance",
  "assignments",
  "notices",
  "fees",
  "timetable",
  "subjects",
  "feestructures",
  "results",
]);
const adminOnly = new Set([
  "students",
  "faculty",
  "courses",
  "departments",
  "fees",
  "timetable",
]);
const facultyWrite = new Set(["assignments", "attendance", "notices"]);
const studentRead = new Set([
  "assignments",
  "notices",
  "timetable",
  "attendance",
  "fees",
  "students",
  "results",
]);
function canRead(req, type) {
  if (req.user.role === "staff") return true;
  if (isSuper(req)) return false;
  if (req.user.role === "admin") return true;
  if (req.user.role === "faculty")
    return [
      "results",
      "students",
      "courses",
      "departments",
      "subjects",
      "assignments",
      "notices",
      "timetable",
      "attendance",
    ].includes(type);
  if (req.user.role === "student") return studentRead.has(type);
  return false;
}
function canWrite(req, type) {
  if (req.user.role === "staff") return true;
  if (isSuper(req) || type === "attendance") return false;
  if (req.user.role === "admin") return true;
  if (req.user.role === "faculty") return facultyWrite.has(type);
  return false;
}
function tenantFilter(req) {
  return isSuper(req) ? {} : { college: collegeId(req) };
}
async function createAccountForRecord(req, type, data) {
  if (!["students", "faculty"].includes(type)) return null;
  if (!data.email)
    throw new Error("Email is required to create a login account.");
  const email = String(data.email).trim().toLowerCase();
  data.email = email;
  if (await User.findOne({ email }))
    throw new Error(`An account already exists for ${email}.`);
  const temporaryPassword = newPassword(req.body.password);
  const role = type === "students" ? "student" : "faculty";
  const user = await User.create({
    name: data.name,
    email,
    password: await bcrypt.hash(temporaryPassword, 12),
    role,
    college: collegeId(req),
    mustChange: true,
  });
  return {
    email,
    temporaryPassword,
    role,
    userId: user._id,
    emailSent: await invite(user),
  };
}
app.get("/api/health", (_req, res) => {
  const up = mongoose.connection.readyState === 1;
  res
    .status(up ? 200 : 503)
    .json({ status: up ? "ok" : "database unavailable", app: "CampusFlow" });
});
// A faculty member's reach is defined by the subjects assigned to them.
// Attendance saved without a semester keeps the subject's old one when the subject changes or is removed.
const keepSemester = async (req, id, old, next) => {
  if (old && String(old) !== String(next))
    await Record.updateMany(
      {
        type: "attendance",
        college: collegeId(req),
        "data.subjectId": String(id),
        "data.semester": { $in: [null, ""] },
      },
      { $set: { "data.semester": String(old) } },
    );
};
async function facultyScope(req) {
  const subjects = await Record.find({
    type: "subjects",
    college: collegeId(req),
    "data.facultyEmail": req.user.email,
  });
  return {
    subjects,
    ids: subjects.map((s) => String(s._id)),
    classes: [...new Set(subjects.map((s) => s.data.className))],
  };
}
const myStudent = async (req) =>
  (
    await Record.findOne({
      type: "students",
      college: collegeId(req),
      "data.email": req.user.email,
    })
  )?.data;
app.post("/api/auth/login", async (req, res) => {
  try {
    const email = String(req.body.email || "")
      .trim()
      .toLowerCase();
    const password = String(req.body.password || "");
    const expectedRole = String(req.body.expectedRole || "").toLowerCase();
    const key = req.ip + email,
      now = Date.now(),
      t = await tries.get(key);
    if (t && t.n >= 8 && now < t.until)
      return res
        .status(429)
        .json({ message: "Too many attempts. Try again in 15 minutes." });
    const u = await User.findOne({ email }).populate("college");
    if (
      !u ||
      !u.active ||
      !(
        (await bcrypt.compare(password, u.password)) ||
        (await bcrypt.compare(password.trim(), u.password))
      )
    ) {
      await tries.set(key, {
        n: t && now < t.until ? t.n + 1 : 1,
        until: now + 9e5,
      });
      return res.status(401).json({ message: "Invalid email or password." });
    }
    await tries.delete(key);
    if (
      ["student", "faculty", "admin"].includes(expectedRole) &&
      u.role !== "superadmin" &&
      (u.role === "staff" ? "admin" : u.role) !== expectedRole
    )
      return res
        .status(403)
        .json({
          message: `This is a ${u.role === "admin" ? "college admin" : u.role} account. Choose the ${u.role} tab to sign in.`,
        });
    if (
      u.role !== "superadmin" &&
      (!u.college || u.college.status !== "Active")
    )
      return res
        .status(403)
        .json({
          message:
            "Your college account is not active. Contact your college administrator.",
        });
    res.json({ token: sign(u), user: publicUser(u) });
  } catch (e) {
    oops(res, e);
  }
});
app.post("/api/auth/change-password", auth, async (req, res) => {
  try {
    const { current, next } = req.body;
    if (req.user.role === "superadmin")
      return res
        .status(400)
        .json({
          message: "Change SUPER_ADMIN_PASSWORD in server/.env and restart.",
        });
    if (
      !next ||
      !(await bcrypt.compare(String(current || ""), req.user.password))
    )
      return res
        .status(400)
        .json({ message: "Current password is incorrect." });
    if (next === current) throw new Error("Choose a different password.");
    req.user.password = await bcrypt.hash(newPassword(next), 12);
    req.user.mustChange = false;
    await req.user.save();
    res.json({
      message: "Password changed.",
      token: sign(req.user),
      user: publicUser(req.user),
    });
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});
app.get("/api/auth/me", auth, (req, res) =>
  res.json({ user: publicUser(req.user) }),
);
app.post("/api/auth/register-college", limit, async (req, res) => {
  try {
    const { collegeName, location, name, email, password } = req.body;
    if (!collegeName || !name || !email)
      return res.status(400).json({ message: "Complete all required fields." });
    if (String(password || "").length < 8)
      return res
        .status(400)
        .json({ message: "Password must be at least 8 characters." });
    if (await User.findOne({ email: email.toLowerCase() }))
      return res.status(409).json({ message: "Email already registered." });
    const code =
      (collegeName
        .replace(/[^a-z]/gi, "")
        .slice(0, 5)
        .toUpperCase() || "COLL") + String(Date.now()).slice(-4);
    const college = await College.create({
      name: collegeName,
      location,
      code,
      email,
      status: "Pending",
      contactName: name,
      emailVerified: false,
    });
    try {
      const admin = await User.create({
        name,
        email: email.trim().toLowerCase(),
        password: await bcrypt.hash(String(password), 12),
        role: "admin",
        college: college._id,
      });
      await sendCode(admin);
    } catch (e) {
      await User.deleteOne({ college: college._id });
      await college.deleteOne();
      throw e;
    }
    res
      .status(201)
      .json({
        message:
          "College registration submitted. The CampusFlow platform team will review it and you can sign in with your email and password after approval.",
        college: college.name,
      });
  } catch (e) {
    oops(res, e);
  }
});
// Everyone may change their own photo and phone number, nothing else.
app.post("/api/profile", auth, async (req, res) => {
  try {
    const { photo, phone } = req.body,
      set = {};
    if (photo !== undefined) {
      if (
        photo &&
        !(
          /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo) &&
          photo.length < 200000
        )
      )
        return res
          .status(400)
          .json({ message: "Choose a smaller JPG or PNG photo." });
      set.photo = photo;
    }
    if (phone !== undefined) {
      if (!/^[0-9+ -]{0,15}$/.test(phone))
        return res.status(400).json({ message: "Enter a valid phone number." });
      set.phone = phone;
    }
    Object.assign(req.user, set);
    await req.user.save();
    if (req.user.role === "student")
      await Record.updateOne(
        {
          type: "students",
          college: collegeId(req),
          "data.email": req.user.email,
        },
        {
          $set: Object.fromEntries(
            Object.entries(set).map(([k, v]) => ["data." + k, v]),
          ),
        },
      );
    res.json({ message: "Profile saved.", user: publicUser(req.user) });
  } catch (e) {
    oops(res, e);
  }
});
app.get("/api/dashboard", auth, async (req, res) => {
  try {
    if (isSuper(req)) {
      const [colleges, active, students, faculty, users] = await Promise.all([
        College.countDocuments(),
        College.countDocuments({ status: "Active" }),
        Record.countDocuments({ type: "students" }),
        Record.countDocuments({ type: "faculty" }),
        User.countDocuments(),
      ]);
      return res.json({
        scope: "platform",
        stats: { colleges, active, students, faculty, users },
        recent: await College.find().sort({ createdAt: -1 }).limit(5),
      });
    }
    const filter = { ...tenantFilter(req) };
    if (req.user.role === "student") {
      const own = await Record.findOne({
        type: "students",
        ...filter,
        "data.email": req.user.email,
      });
      return res.json({
        scope: "student",
        stats: {
          assignments: (
            await Record.find({ type: "assignments", ...filter })
          ).filter((a) => seesAssignment(a.data, own?.data)).length,
          notices: await Record.countDocuments({
            type: "notices",
            ...filter,
            "data.audience": { $ne: "Faculty" },
          }),
        },
        profile: own ? { _id: own._id, ...own.data } : null,
      });
    }
    const [students, faculty, courses, assignments, fees] = await Promise.all(
      ["students", "faculty", "courses", "assignments", "fees"].map((type) =>
        Record.countDocuments({ ...filter, type }),
      ),
    );
    const recent = await Record.find(
      req.user.role === "faculty"
        ? {
            ...filter,
            type: { $in: ["assignments", "notices"] },
            "data.createdByFaculty": req.user._id,
          }
        : {
            ...filter,
            type: { $in: ["students", "assignments", "notices", "attendance"] },
          },
    )
      .sort({ createdAt: -1 })
      .limit(6);
    if (req.user.role === "faculty") {
      const { classes } = await facultyScope(req);
      const [mine, posts] = await Promise.all([
        Record.countDocuments({
          ...filter,
          type: "students",
          "data.className": { $in: classes },
        }),
        Record.countDocuments({
          ...filter,
          type: "assignments",
          $or: [
            { "data.className": { $in: classes } },
            { "data.createdByFaculty": req.user._id },
          ],
        }),
      ]);
      return res.json({
        scope: "faculty",
        classes,
        stats: { students: mine, assignments: posts },
        recent,
      });
    }
    res.json({
      scope: req.user.role,
      stats: { students, faculty, courses, assignments, fees },
      recent,
    });
  } catch (e) {
    oops(res, e);
  }
});
app.get("/api/colleges", auth, allow("superadmin"), async (_req, res) =>
  res.json(await College.find().sort({ createdAt: -1 })),
);
app.post("/api/colleges", auth, allow("superadmin"), async (req, res) => {
  try {
    const { adminName, adminEmail, adminPassword, ...collegeData } = req.body;
    if (!!String(adminName || "").trim() !== !!String(adminEmail || "").trim())
      return res
        .status(400)
        .json({
          message:
            "Enter both the admin name and admin email, or leave both blank.",
        });
    newPassword(adminPassword);
    const c = await College.create({
      ...collegeData,
      status: collegeData.status || "Active",
    });
    let account = null;
    if (adminName && adminEmail) {
      const email = adminEmail.trim().toLowerCase();
      if (await User.findOne({ email })) {
        await College.findByIdAndDelete(c._id);
        return res
          .status(409)
          .json({ message: "Initial admin email is already in use." });
      }
      const temporaryPassword = newPassword(adminPassword);
      await User.create({
        name: adminName,
        email,
        password: await bcrypt.hash(temporaryPassword, 12),
        role: "admin",
        college: c._id,
        mustChange: true,
      });
      account = { email, temporaryPassword, role: "admin" };
    }
    res.status(201).json({ college: c, account });
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});
app.patch("/api/colleges/:id", auth, allow("superadmin"), async (req, res) => {
  try {
    const { adminName, adminEmail, adminPassword, ...changes } = req.body;
    if (!!String(adminName || "").trim() !== !!String(adminEmail || "").trim())
      return res
        .status(400)
        .json({
          message:
            "Enter both the admin name and admin email, or leave both blank.",
        });
    newPassword(adminPassword);
    delete changes.emailVerified;
    if (
      changes.status === "Active" &&
      (await College.findById(req.params.id))?.emailVerified === false
    )
      return res
        .status(400)
        .json({ message: "This college has not verified its email yet." });
    const c = await College.findByIdAndUpdate(req.params.id, changes, {
      new: true,
      runValidators: true,
    });
    if (!c) return res.status(404).json({ message: "College not found." });
    let account = null;
    if (adminName && adminEmail) {
      const email = adminEmail.trim().toLowerCase();
      if (await User.findOne({ email }))
        return res
          .status(409)
          .json({ message: "Admin email is already in use." });
      const temporaryPassword = newPassword(adminPassword);
      await User.create({
        name: adminName,
        email,
        password: await bcrypt.hash(temporaryPassword, 12),
        role: "admin",
        college: c._id,
        mustChange: true,
      });
      account = { email, temporaryPassword, role: "admin" };
    }
    res.json({ college: c, account });
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});
app.delete("/api/colleges/:id", auth, allow("superadmin"), async (req, res) => {
  try {
    const c = await College.findByIdAndUpdate(
      req.params.id,
      { status: "Inactive" },
      { new: true },
    );
    if (!c) return res.status(404).json({ message: "College not found." });
    res.json({ message: "College deactivated. Its records are kept." });
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});
app.post(
  "/api/users/:id/reset-password",
  auth,
  allow("superadmin"),
  async (req, res) => {
    try {
      const u = await User.findOne({ _id: req.params.id, role: "admin" });
      if (!u)
        return res.status(404).json({ message: "College admin not found." });
      const temporaryPassword = newPassword();
      u.password = await bcrypt.hash(temporaryPassword, 12);
      u.mustChange = true;
      await u.save();
      res.json({ account: { email: u.email, temporaryPassword } });
    } catch (e) {
      res.status(400).json({ message: e.message });
    }
  },
);
app.get("/api/users", auth, allow("superadmin"), async (_req, res) =>
  res.json(
    await User.find({ role: { $in: ["admin", "superadmin"] } })
      .select("-password -codeHash")
      .populate("college", "name"),
  ),
);
academic(app);
marks(app);
staff(app);
timetable(app);
extra(app, upload, uploads, pdfName);
recover(app);
const dist = path.resolve(__dirname, "../../client/dist");
if (process.env.NODE_ENV === "production") {
  app.use(
    express.static(dist, {
      setHeaders: (res, file) =>
        res.set(
          "Cache-Control",
          /[\\/]assets[\\/]/.test(file)
            ? "public, max-age=31536000, immutable"
            : "no-cache",
        ),
    }),
  );
  app.get(/^(?!\/api).*/, (_req, res) =>
    res.sendFile(path.join(dist, "index.html")),
  );
}
app.post(
  "/api/uploads/assignment-pdf",
  auth,
  allow("admin", "faculty"),
  requireCollege,
  upload.single("file"),
  (req, res) => {
    if (!req.file)
      return res.status(400).json({ message: "Choose a PDF file." });
    if (req.file.buffer.subarray(0, 5).toString() !== "%PDF-")
      return res.status(400).json({ message: "That file is not a real PDF." });
    const filename = pdfName(req);
    saveFile(filename, req.file.buffer)
      .then(() =>
        res
          .status(201)
          .json({
            fileName: req.file.originalname,
            fileUrl: `/uploads/assignment-pdf/${filename}`,
            size: req.file.size,
          }),
      )
      .catch((e) => oops(res, e));
  },
);
app.get("/api/uploads/assignment-pdf/:filename", auth, async (req, res) => {
  try {
    const filename = path.basename(req.params.filename);
    const item = await Record.findOne({
      type: "assignments",
      ...tenantFilter(req),
      "data.fileUrl": `/uploads/assignment-pdf/${filename}`,
    });
    if (
      !item ||
      (req.user.role === "student" &&
        !seesAssignment(item.data, await myStudent(req)))
    )
      return res.status(404).json({ message: "Assignment file not found." });
    await sendFile(res, filename, uploads);
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});
app.get("/api/resources/:type", auth, async (req, res) => {
  try {
    const type = req.params.type;
    if (!resourceTypes.has(type))
      return res.status(404).json({ message: "Unknown resource." });
    if (!canRead(req, type))
      return res
        .status(403)
        .json({ message: "You cannot view this resource." });
    const filter = { ...tenantFilter(req), type };
    if (req.user.role === "student") {
      if (["fees", "students", "results"].includes(type))
        filter["data.email"] = req.user.email;
      if (type === "students") filter["data.email"] = req.user.email;
    }
    if (req.user.role === "student" && type === "notices")
      filter["data.audience"] = { $ne: "Faculty" };
    if (req.user.role === "student" && type === "timetable") {
      const me = await Record.findOne({
        type: "students",
        college: collegeId(req),
        "data.email": req.user.email,
      });
      filter["data.className"] = me?.data.className || null;
    }
    const scope = req.user.role === "faculty" ? await facultyScope(req) : null;
    if (scope) {
      if (["students", "timetable"].includes(type))
        filter["data.className"] = { $in: scope.classes };
      if (type === "assignments")
        filter.$or = [
          { "data.className": { $in: scope.classes } },
          { "data.createdByFaculty": req.user._id },
        ];
      if (type === "attendance") filter["data.subjectId"] = { $in: scope.ids };
      if (type === "subjects") filter["data.facultyEmail"] = req.user.email;
      if (type === "notices")
        filter.$or = [
          { "data.audience": { $ne: "Students" } },
          { "data.createdByFaculty": req.user._id },
        ];
    }
    const items = await Record.find(filter).sort({ createdAt: -1 }).limit(500);
    let output = items.map((x) => ({
      _id: x._id,
      ...x.data,
      createdAt: x.createdAt,
    }));
    if (req.user.role !== "admin")
      output = output.map(({ history, ...x }) => x);
    if (req.user.role === "student" && type === "assignments") {
      const me = await myStudent(req);
      output = output.filter((a) => seesAssignment(a, me));
    }
    if (type === "faculty") {
      const all = await Record.find({
        type: "subjects",
        college: collegeId(req),
      });
      output = output.map((f) => ({
        ...f,
        subjects:
          all
            .filter((s) => s.data.facultyEmail === f.email)
            .map((s) => `${s.data.name} (${s.data.className})`)
            .join(", ") || "No class assigned",
      }));
    }
    if (scope && type === "results") {
      const st = await Record.find({
        type: "students",
        college: collegeId(req),
        "data.className": { $in: scope.classes },
      });
      const cls = new Map(st.map((s) => [s.data.email, s.data.className]));
      output = output.filter((r) =>
        scope.subjects.some(
          (s) =>
            s.data.name === r.subject && s.data.className === cls.get(r.email),
        ),
      );
    }
    if (req.user.role === "student" && type === "fees") {
      output = output.filter(
        (x) => x.email === req.user.email || x.studentEmail === req.user.email,
      );
    }
    if (req.user.role === "student" && type === "attendance") {
      output = output.filter(
        (x) => x.studentEmail === req.user.email || x.email === req.user.email,
      );
    }
    res.json(output);
  } catch (e) {
    oops(res, e);
  }
});
app.post("/api/resources/:type", auth, async (req, res) => {
  try {
    const type = req.params.type;
    if (!resourceTypes.has(type))
      return res.status(404).json({ message: "Unknown resource." });
    if (!canWrite(req, type))
      return res
        .status(403)
        .json({ message: "You cannot create this resource." });
    if (!isSuper(req) && !collegeId(req))
      return res.status(403).json({ message: "College access is missing." });
    const data = pick(type, req.body);
    let account = null;
    const teaching =
      type === "faculty" && Array.isArray(req.body.teaching)
        ? req.body.teaching
            .map((t) => ({
              name: String(t?.name || "").trim(),
              className: String(t?.className || "")
                .trim()
                .toUpperCase(),
              semester: String(t?.semester || "").trim(),
            }))
            .filter((t) => t.name || t.className)
        : [];
    if (
      teaching.some(
        (t) => !t.name || !t.className || !/^([1-9]|1[0-2])$/.test(t.semester),
      )
    )
      throw new Error("Enter both the class and the subject in each row.");
    if (req.user.role === "staff" && teaching.length)
      throw new Error("Only the College Admin can assign classes.");
    await checkData(req, type, data);
    if (
      req.user.role === "faculty" &&
      type === "assignments" &&
      !(await facultyScope(req)).classes.includes(data.className)
    )
      return res
        .status(403)
        .json({ message: "Choose one of your assigned classes." });
    if (data.email) data.email = String(data.email).trim().toLowerCase();
    if (
      ["admin", "staff"].includes(req.user.role) &&
      ["students", "faculty"].includes(type)
    )
      account = await createAccountForRecord(req, type, data);
    if (
      ["assignments", "notices", "results"].includes(type) &&
      req.user.role === "faculty"
    ) {
      data.createdByFaculty = req.user._id;
      data.facultyName = req.user.name;
    }
    if (type === "fees") {
      data.email = String(data.email || "")
        .trim()
        .toLowerCase();
      const student = await Record.findOne({
        type: "students",
        college: collegeId(req),
        "data.email": data.email,
      });
      if (!student)
        return res
          .status(400)
          .json({
            message: "Choose a student email that belongs to this college.",
          });
      data.totalFee = Number(data.totalFee);
      data.paid = Number(data.paid);
      data.balance = data.totalFee - data.paid;
      data.status = data.balance === 0 ? "Paid" : "Pending";
    }
    const item = await Record.create({
      type,
      college: isSuper(req) ? req.body.college || null : collegeId(req),
      data,
      createdBy: req.user._id,
    });
    if (account && data.status === "Inactive")
      await User.updateOne({ _id: account.userId }, { active: false });
    if (teaching.length)
      await Record.insertMany(
        teaching.map((t) => ({
          type: "subjects",
          college: collegeId(req),
          createdBy: req.user._id,
          data: { ...t, facultyEmail: data.email },
        })),
      );
    const billed =
      type === "feestructures"
        ? await billStudents(collegeId(req), req.user._id, { plans: [item] })
        : type === "students" && data.status !== "Inactive"
          ? await billStudents(collegeId(req), req.user._id, {
              students: [item],
            })
          : 0;
    res
      .status(201)
      .json({
        billed,
        item: { _id: item._id, ...item.data, createdAt: item.createdAt },
        account,
      });
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});
app.patch("/api/resources/:type/:id", auth, async (req, res) => {
  try {
    const type = req.params.type;
    if (!canWrite(req, type))
      return res
        .status(403)
        .json({ message: "You cannot edit this resource." });
    const item = await Record.findOne({
      _id: req.params.id,
      type,
      ...tenantFilter(req),
    });
    if (!item) return res.status(404).json({ message: "Record not found." });
    if (
      req.user.role === "faculty" &&
      String(item.data.createdByFaculty) !== String(req.user._id)
    )
      return res
        .status(403)
        .json({ message: "Faculty can edit only their own posts." });
    const previousEmail = item.data.email,
      previousFile = item.data.fileUrl;
    const changes = pick(type, req.body),
      previousPaid = item.data.paid,
      before = { ...item.data };
    if (req.user.role === "staff") delete changes.email;
    if (type === "fees") {
      if (
        changes.paid !== undefined &&
        Number(changes.paid) !== Number(previousPaid || 0)
      )
        return res
          .status(400)
          .json({ message: "Use Record payment to change the amount paid." });
      delete changes.paid;
      if (changes.totalFee !== undefined)
        changes.totalFee = Number(changes.totalFee);
    }
    if (
      req.user.role === "faculty" &&
      type === "assignments" &&
      changes.className !== undefined &&
      !(await facultyScope(req)).classes.includes(
        String(changes.className).trim().toUpperCase(),
      )
    )
      return res
        .status(403)
        .json({ message: "Choose one of your assigned classes." });
    item.data = { ...item.data, ...changes };
    const checked = {
      ...item.data,
      fileUrl: changes.fileUrl,
      oldFileUrl: previousFile,
    };
    await checkData(req, type, checked, item._id);
    if (checked.className) item.data.className = checked.className;
    if (type === "results")
      Object.assign(item.data, {
        email: checked.email,
        studentName: checked.studentName,
        subject: checked.subject,
      });
    if (type === "subjects") {
      item.data.facultyEmail = checked.facultyEmail;
      item.data.semester = checked.semester;
      await keepSemester(req, item._id, before.semester, checked.semester);
    }
    if (item.data.email)
      item.data.email = String(item.data.email).trim().toLowerCase();
    if (type === "fees") {
      if (item.data.email)
        item.data.email = String(item.data.email).trim().toLowerCase();
      item.data.balance = Math.max(
        0,
        Number(item.data.totalFee || 0) - Number(item.data.paid || 0),
      );
      item.data.status = item.data.balance === 0 ? "Paid" : "Pending";
    }
    if (
      ["admin", "staff"].includes(req.user.role) &&
      ["students", "faculty"].includes(type) &&
      previousEmail
    ) {
      const account = await User.findOne({
        email: previousEmail.toLowerCase(),
        college: collegeId(req),
        role: type === "students" ? "student" : "faculty",
      });
      if (account) {
        const nextEmail = String(
          item.data.email || previousEmail,
        ).toLowerCase();
        if (
          nextEmail !== previousEmail.toLowerCase() &&
          (await User.findOne({ email: nextEmail }))
        )
          return res
            .status(409)
            .json({
              message: "That email is already used by another account.",
            });
        account.name = item.data.name || account.name;
        account.email = nextEmail;
        account.active = item.data.status !== "Inactive";
        await account.save();
        if (type === "faculty" && nextEmail !== previousEmail.toLowerCase())
          await Record.updateMany(
            {
              college: collegeId(req),
              type: "subjects",
              "data.facultyEmail": previousEmail.toLowerCase(),
            },
            { "data.facultyEmail": nextEmail },
          );
        if (type === "students") {
          const scope = { college: collegeId(req) };
          await Record.updateMany(
            {
              ...scope,
              type: { $in: ["fees", "results", "submissions"] },
              "data.email": previousEmail,
            },
            { "data.email": nextEmail },
          );
          await Record.updateMany(
            { ...scope, type: "attendance", "data.email": previousEmail },
            { "data.email": nextEmail },
          );
        }
      }
    }
    if (type === "fees") {
      const r = await Record.updateOne(
        { _id: item._id, college: item.college, "data.paid": previousPaid },
        { $set: { data: item.data } },
      );
      if (!r.matchedCount)
        return res
          .status(409)
          .json({
            message:
              "This fee changed while you were editing. Reload and try again.",
          });
    } else await item.save();
    if (["students", "faculty"].includes(type) && changes.status)
      await User.updateOne(
        {
          email: String(item.data.email).toLowerCase(),
          college: collegeId(req),
          role: type === "students" ? "student" : "faculty",
        },
        { active: item.data.status !== "Inactive" },
      );
    if (type === "students")
      await billStudents(collegeId(req), req.user._id, { students: [item] });
    if (type === "results")
      await audit(req, "result.edit", {
        id: item._id,
        before,
        after: item.data,
      });
    let updated = 0;
    if (type === "feestructures") {
      updated = await repriceUnpaid(collegeId(req), item);
      await billStudents(collegeId(req), req.user._id, { plans: [item] });
    }
    res.json({
      updated,
      _id: item._id,
      ...item.data,
      createdAt: item.createdAt,
    });
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});
app.post(
  "/api/resources/:type/:id/reset-password",
  auth,
  allow("admin"),
  requireCollege,
  async (req, res) => {
    try {
      const type = req.params.type;
      if (!["students", "faculty"].includes(type))
        return res.status(404).json({ message: "Not found." });
      const r = await Record.findOne({
        _id: req.params.id,
        type,
        college: collegeId(req),
      });
      if (!r) return res.status(404).json({ message: "Record not found." });
      const role = type === "students" ? "student" : "faculty";
      let u = await User.findOne({ email: r.data.email });
      if (
        u &&
        (u.role !== role || String(u.college) !== String(collegeId(req)))
      )
        return res
          .status(409)
          .json({ message: "That email belongs to another account." });
      const temporaryPassword =
        crypto.randomBytes(7).toString("base64url") + "A1!";
      u =
        u ||
        new User({
          name: r.data.name,
          email: r.data.email,
          role,
          college: collegeId(req),
        });
      u.password = await bcrypt.hash(temporaryPassword, 12);
      u.mustChange = true;
      u.active = r.data.status !== "Inactive";
      await u.save();
      res.json({
        account: { name: u.name, email: u.email, temporaryPassword },
      });
    } catch (e) {
      res.status(400).json({ message: e.message });
    }
  },
);
// Deactivate blocks sign-in and keeps everything; reactivate restores it.
app.post(
  "/api/resources/:type/:id/active",
  auth,
  allow("admin"),
  requireCollege,
  async (req, res, next) => {
    try {
      const { type } = req.params,
        { active } = req.body;
      if (
        !["students", "faculty"].includes(type) ||
        typeof active !== "boolean"
      )
        return res.status(400).json({ message: "Invalid request." });
      const record = await Record.findOne({
        _id: req.params.id,
        type,
        college: collegeId(req),
      });
      if (!record)
        return res.status(404).json({ message: "Record not found." });
      await User.updateOne(
        {
          email: String(record.data.email).toLowerCase(),
          college: collegeId(req),
          role: type === "students" ? "student" : "faculty",
        },
        { active },
      );
      await Record.updateOne(
        { _id: record._id },
        { $set: { "data.status": active ? "Active" : "Inactive" } },
      );
      res.json({
        message: active
          ? "Account reactivated. They can sign in again."
          : "Account deactivated. They can no longer sign in.",
      });
    } catch (e) {
      next(e);
    }
  },
);
app.delete("/api/resources/:type/:id", auth, async (req, res) => {
  try {
    const type = req.params.type;
    if (!resourceTypes.has(type) || !canWrite(req, type))
      return res
        .status(403)
        .json({ message: "You cannot delete this resource." });
    const filter = { _id: req.params.id, type, ...tenantFilter(req) };
    if (req.user.role === "faculty")
      filter["data.createdByFaculty"] = req.user._id;
    const record = await Record.findOne(filter);
    if (!record) return res.status(404).json({ message: "Record not found." });
    if (type === "subjects")
      await keepSemester(req, record._id, record.data.semester, "");
    if (["students", "faculty"].includes(type)) {
      if (req.user.role !== "admin")
        return res
          .status(403)
          .json({ message: "Only the College Admin can delete accounts." });
      const mail = String(record.data.email || "").toLowerCase(),
        college = collegeId(req);
      if (mail) {
        await User.deleteOne({
          email: mail,
          college,
          role: type === "students" ? "student" : "faculty",
        });
        // History is kept under a placeholder, so a new account with this email never inherits it.
        if (type === "students")
          await Record.updateMany(
            {
              college,
              type: { $nin: ["students", "faculty"] },
              "data.email": mail,
            },
            { $set: { "data.email": `deleted-${record._id}@removed.invalid` } },
          );
        else
          await Record.updateMany(
            { college, type: "subjects", "data.facultyEmail": mail },
            { $set: { "data.facultyEmail": "" } },
          );
      }
      await Record.deleteOne({ _id: record._id, college });
      return res.json({
        message: "Account permanently deleted. Past academic records are kept.",
      });
    }
    if (
      type === "fees" &&
      (Number(record.data.paid) > 0 || record.data.payments?.length)
    )
      return res
        .status(409)
        .json({ message: "A fee record with payments cannot be deleted." });
    if (
      type === "assignments" &&
      (await Record.exists({
        type: "submissions",
        college: record.college,
        "data.assignmentId": String(record._id),
      }))
    )
      return res
        .status(409)
        .json({
          message: "This assignment has submissions and cannot be deleted.",
        });
    await record.deleteOne();
    if (type === "results")
      await audit(req, "result.delete", { before: record.data });
    res.json({ message: "Record deleted." });
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});
app.use((err, _req, res, _next) => {
  console.error(err);
  const bad = err instanceof multer.MulterError || /PDF|JSON/.test(err.message);
  res
    .status(bad ? 400 : 500)
    .json({ message: bad ? err.message : "Unexpected server error." });
});
const port = process.env.PORT || 5000;
const secret = process.env.JWT_SECRET || "";
if (
  !secret ||
  (prod && (secret.length < 32 || secret.startsWith("replace_")))
) {
  console.error(
    "Startup failed: set a random JWT_SECRET (32+ characters in production).",
  );
  process.exit(1);
}
mongoose
  .connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/campusflow")
  .then(ensureSuperAdmin)
  .then(() => {
    if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is missing.");
    app.listen(port, () =>
      console.log(`CampusFlow API running on http://localhost:${port}`),
    );
  })
  .catch((e) => {
    console.error("Startup failed:", e.message);
    process.exit(1);
  });
