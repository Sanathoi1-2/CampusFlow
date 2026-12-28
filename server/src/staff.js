import { invite } from "./recover.js";
// Custom staff accounts (deny by default), bulk registration and audit trail.
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { User, Record } from "./models.js";
import { auth, allow, requireCollege } from "./middleware.js";
import { billStudents } from "./fees.js";
export const PERMS = [
  "students.view",
  "students.create",
  "students.update",
  "students.import",
  "faculty.view",
  "faculty.create",
  "faculty.update",
  "faculty.import",
  "notices.view",
  "notices.manage",
];
export function staffMay(req) {
  const p = req.user.permissions || [],
    m = req.method,
    url = req.originalUrl.split("?")[0];
  if (/^\/api\/(auth\/(me|change-password)|profile)$/.test(url)) return true;
  if (m === "GET" && /^\/api\/resources\/(courses|departments)$/.test(url))
    return p.length > 0;
  const i = url.match(/^\/api\/import\/(students|faculty)$/);
  if (i) return m === "POST" && p.includes(i[1] + ".import");
  const r = url.match(
    /^\/api\/resources\/(students|faculty|notices)(\/[a-f0-9]{24})?$/,
  );
  if (!r) return false;
  const verb =
    m === "GET"
      ? "view"
      : m === "POST"
        ? r[1] === "notices"
          ? "manage"
          : "create"
        : m === "PATCH"
          ? r[1] === "notices"
            ? "manage"
            : "update"
          : null;
  return !!verb && p.includes(`${r[1]}.${verb}`);
}
export const audit = (req, action, detail) =>
  Record.create({
    type: "audit",
    college: req.user.college?._id,
    createdBy: req.user._id,
    data: { actor: req.user.email, action, detail, at: new Date() },
  }).catch((e) => console.error("Audit failed", e.message));
const temp = () => crypto.randomBytes(7).toString("base64url") + "A1!";
const email = (v) =>
  String(v || "")
    .trim()
    .toLowerCase();
export default function staff(app) {
  const admin = [auth, allow("admin"), requireCollege],
    wrap = (fn) => async (req, res) => {
      try {
        await fn(req, res);
      } catch (e) {
        res.status(400).json({ message: e.message });
      }
    };
  const clean = (l) => PERMS.filter((p) => Array.isArray(l) && l.includes(p));
  app.get(
    "/api/staff",
    ...admin,
    wrap(async (req, res) =>
      res.json({
        perms: PERMS,
        staff: await User.find({
          college: req.user.college._id,
          role: "staff",
        }).select("name email jobTitle permissions active"),
        log: (
          await Record.find({ type: "audit", college: req.user.college._id })
            .sort({ createdAt: -1 })
            .limit(50)
        ).map((x) => x.data),
      }),
    ),
  );
  app.post(
    "/api/staff",
    ...admin,
    wrap(async (req, res) => {
      const b = req.body,
        e = email(b.email);
      if (!b.name || !/^\S+@\S+\.\S+$/.test(e))
        throw new Error("Enter a name and a valid email.");
      if (await User.exists({ email: e }))
        throw new Error("That email already has an account.");
      const password = temp(),
        permissions = clean(b.permissions);
      const user = await User.create({
        name: b.name,
        email: e,
        jobTitle: String(b.jobTitle || "").slice(0, 60),
        permissions,
        role: "staff",
        college: req.user.college._id,
        password: await bcrypt.hash(password, 12),
        mustChange: true,
      });
      await audit(req, "staff.create", { email: e, permissions });
      res.json({ email: e, password, emailSent: await invite(user) });
    }),
  );
  app.delete(
    "/api/staff/:id",
    ...admin,
    wrap(async (req, res) => {
      const u = await User.findOneAndDelete({
        _id: req.params.id,
        college: req.user.college._id,
        role: "staff",
      });
      if (!u) throw new Error("Staff account not found.");
      await audit(req, "staff.delete", { email: u.email });
      res.json({ ok: true });
    }),
  );
  app.patch(
    "/api/staff/:id",
    ...admin,
    wrap(async (req, res) => {
      const u = await User.findOne({
        _id: req.params.id,
        college: req.user.college._id,
        role: "staff",
      });
      if (!u) throw new Error("Staff account not found.");
      const before = { permissions: [...u.permissions], active: u.active };
      if (req.body.permissions) u.permissions = clean(req.body.permissions);
      if (typeof req.body.active === "boolean") u.active = req.body.active;
      await u.save();
      await audit(req, "staff.update", {
        email: u.email,
        before,
        after: { permissions: [...u.permissions], active: u.active },
      });
      res.json({ ok: true });
    }),
  );
  // All rows are validated first; nothing is saved if any row is wrong.
  app.post(
    "/api/import/:type",
    auth,
    allow("admin", "staff"),
    requireCollege,
    wrap(async (req, res) => {
      const type = req.params.type,
        college = req.user.college._id,
        list = req.body.rows;
      if (!["students", "faculty"].includes(type))
        throw new Error("Unknown import.");
      if (!Array.isArray(list) || !list.length || list.length > 300)
        throw new Error("Upload 1 to 300 rows per file.");
      const idKey = type === "students" ? "rollNo" : "employeeId",
        keys = [
          "name",
          "email",
          idKey,
          "department",
          ...(type === "students"
            ? ["course", "semester", "className", "phone"]
            : ["phone"]),
          "password",
        ];
      const rows = list.map((r) =>
        Object.fromEntries(keys.map((k) => [k, String(r?.[k] ?? "").trim()])),
      );
      const takenMail = new Set(
        (
          await User.find({
            email: { $in: rows.map((r) => email(r.email)) },
          }).select("email")
        ).map((u) => u.email),
      );
      const takenId = new Set(
          (await Record.find({ type, college })).map((x) =>
            String(x.data[idKey] || "").toLowerCase(),
          ),
        ),
        errors = [];
      // Never generate addresses on the admin's mail provider: they could belong to strangers.
      const domain =
          process.env.INSTITUTION_EMAIL_DOMAIN ||
          `${String(req.user.college.code || "college")
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "")}.campus.local`,
        generated = new Set(),
        failed = [];
      for (const r of rows) {
        if (r.email) continue;
        const base =
          r.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, ".")
            .replace(/^\.|\.$/g, "") || "user";
        let e = `${base}@${domain}`;
        for (
          let i = 2;
          takenMail.has(e) ||
          generated.has(e) ||
          rows.some((x) => email(x.email) === e) ||
          (await User.exists({ email: e }));
          i++
        )
          e = `${base}${i}@${domain}`;
        r.email = e;
        generated.add(e);
      }
      const valid = [];
      rows.forEach((r, n) => {
        const before = errors.length;
        r.email = email(r.email);
        if (r.className) r.className = r.className.toUpperCase();
        const bad = (x) => errors.push(`Row ${n + 2}: ${x}`),
          id = r[idKey].toLowerCase();
        if (
          !r.name ||
          !id ||
          !r.department ||
          (type === "students" && !r.className)
        )
          bad(
            `name, ${idKey}, department${type === "students" ? " and className" : ""} are required.`,
          );
        if (!/^\S+@\S+\.\S+$/.test(r.email)) bad("invalid email.");
        else if (takenMail.has(r.email))
          bad("email is duplicated or already registered.");
        // Downloads prefix =+-@ for spreadsheet safety, which would change such a password.
        if (
          r.password &&
          (r.password.length < 8 ||
            r.password.length > 72 ||
            /^[=+\-@]/.test(r.password))
        )
          bad(
            "password must be 8 to 72 characters and not start with = + - or @.",
          );
        if (takenId.has(id)) bad(`${idKey} is duplicated or already exists.`);
        if (errors.length === before) {
          valid.push(r);
          takenMail.add(r.email);
          takenId.add(id);
        } else
          failed.push({
            name: r.name,
            email: r.email,
            department: r.department,
            course: r.course || "",
            status: errors.slice(before).join(" "),
          });
      });
      if (!valid.length || !req.body.commit)
        return res.json({ count: rows.length, valid: valid.length, errors });
      const role = type === "students" ? "student" : "faculty";
      const accounts = valid.map((r) => ({
        name: r.name,
        email: r.email,
        password: r.password || "Cf" + temp(),
        role,
        department: r.department,
        course: r.course || "",
        status: "Registered",
      }));
      const users = await Promise.all(
        accounts.map(
          async (a) =>
            new User({
              name: a.name,
              email: a.email,
              password: await bcrypt.hash(a.password, 10),
              role,
              college,
              mustChange: true,
            }),
        ),
      );
      const records = valid.map(
        ({ password, ...data }) =>
          new Record({
            type,
            college,
            createdBy: req.user._id,
            data: { ...data, status: "Active" },
          }),
      );
      try {
        await User.insertMany(users);
        await Record.insertMany(records);
      } catch (e) {
        await User.deleteMany({ _id: { $in: users.map((u) => u._id) } });
        await Record.deleteMany({ _id: { $in: records.map((r) => r._id) } });
        throw new Error(
          "Import failed and was undone. Check for duplicates and retry.",
        );
      }
      await audit(req, type + ".import", { count: valid.length });
      if (type === "students")
        await billStudents(college, req.user._id, { students: records }).catch(
          (e) => console.error("Billing failed", e.message),
        );
      // Send invites one at a time without holding up the response.
      (async () => {
        for (const u of users) if (!generated.has(u.email)) await invite(u);
      })();
      res.json({ count: valid.length, errors, accounts, failed });
    }),
  );
}
