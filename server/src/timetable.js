// Weekly class timetable: the admin saves Monday to Saturday for one class in a single request.
import { Record } from "./models.js";
import { auth, allow, requireCollege } from "./middleware.js";

const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const key = (v) =>
  String(v || "")
    .trim()
    .toLowerCase();
const cls = (v) =>
  String(v || "")
    .trim()
    .toUpperCase();
const fail = (message, status = 400) => {
  throw Object.assign(new Error(message), { status });
};
const wrap = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    res.status(e.status || 400).json({ message: e.message });
  }
};
const minutes = (t) => {
  const m = String(t || "")
    .trim()
    .match(/^(\d{1,2}):(\d{2})\s*([AP]M)?$/i);
  if (!m) fail("Write times like 9:00 AM.");
  let h = +m[1];
  if (m[3]) h = (h % 12) + (/pm/i.test(m[3]) ? 12 : 0);
  return h * 60 + +m[2];
};

export default function timetable(app) {
  const find = (req, type, q = {}) =>
    Record.find({ type, college: req.user.college._id, ...q });

  app.get(
    "/api/timetable/week",
    auth,
    requireCollege,
    wrap(async (req, res) => {
      const role = req.user.role,
        all = await find(req, "timetable");
      let classes;
      if (role === "student") {
        const [me] = await find(req, "students", {
          "data.email": req.user.email,
        });
        classes = [cls(me?.data.className)];
      } else if (role === "faculty")
        classes = (
          await find(req, "subjects", { "data.facultyEmail": req.user.email })
        ).map((s) => cls(s.data.className));
      else if (role === "admin")
        classes = [
          ...all,
          ...(await find(req, "students")),
          ...(await find(req, "subjects")),
        ].map((r) => cls(r.data.className));
      else fail("You cannot view this.", 403);
      classes = [...new Set(classes.filter(Boolean))].sort();
      const asked = cls(req.query.className);
      if (asked && role !== "admin" && !classes.includes(asked))
        fail("That is not your class.", 403);
      const className = asked || classes[0] || "";
      const mine = all.filter(
        (r) =>
          className &&
          (cls(r.data.className) === className ||
            (role !== "admin" && !cls(r.data.className))),
      );
      const subjects = className
        ? (await find(req, "subjects"))
            .filter((s) => cls(s.data.className) === className)
            .map((s) => s.data.name)
        : [];
      res.json({
        classes,
        className,
        subjects,
        entries: mine.map((r) => r.data),
      });
    }),
  );

  app.put(
    "/api/timetable/week",
    auth,
    allow("admin"),
    requireCollege,
    wrap(async (req, res) => {
      const { periods, cells, department = "", semester = "" } = req.body,
        className = cls(req.body.className);
      if (!className) fail("Choose a class.");
      if (
        !Array.isArray(periods) ||
        !periods.length ||
        periods.length > 10 ||
        !Array.isArray(cells)
      )
        fail("Add 1 to 10 periods.");
      const times = periods.map((p, i) => {
        const a = minutes(p?.start),
          b = minutes(p?.end);
        if (b <= a) fail(`Period ${i + 1}: end time must be after start time.`);
        return { a, b };
      });
      times.forEach((t, i) => {
        if (times.some((o, j) => j < i && t.a < o.b && t.b > o.a))
          fail(`Period ${i + 1} overlaps an earlier period.`);
      });

      const all = await find(req, "timetable");
      const others = all.filter((r) => cls(r.data.className) !== className),
        used = new Set(),
        rows = [];
      for (const c of cells) {
        const subject = String(c?.subject || "").trim();
        if (!subject) continue;
        const i = Number(c.period),
          t = times[i],
          room = String(c.room || "").trim();
        if (!t || !DAYS.includes(c.day) || used.has(c.day + i))
          fail("Invalid timetable cell.");
        used.add(c.day + i);
        const clash =
          room &&
          others.find(
            ({ data: o }) =>
              key(o.day) === key(c.day) &&
              key(o.room) === key(room) &&
              t.a < minutes(o.end) &&
              t.b > minutes(o.start),
          );
        if (clash)
          fail(
            `${c.day}, period ${i + 1}: ${room} is already used by ${clash.data.className || "another class"} (${clash.data.subject}).`,
          );
        rows.push({
          type: "timetable",
          college: req.user.college._id,
          createdBy: req.user._id,
          data: {
            day: c.day,
            start: String(periods[i].start).trim(),
            end: String(periods[i].end).trim(),
            subject,
            className,
            room,
            department: String(department).trim(),
            semester: String(semester).trim(),
          },
        });
      }

      // Insert the new week before removing the old one, so a failed save never leaves the class empty.
      const old = all
        .filter(
          (r) =>
            cls(r.data.className) === className &&
            DAYS.some((d) => key(d) === key(r.data.day)),
        )
        .map((r) => r._id);
      await Record.insertMany(rows);
      await Record.deleteMany({
        _id: { $in: old },
        type: "timetable",
        college: req.user.college._id,
      });
      res.json({ count: rows.length });
    }),
  );
}
