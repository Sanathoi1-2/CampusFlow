import crypto from "crypto";
// Period-wise attendance and course-wise fees. Every query is scoped to the signed-in user's college.
import { Record } from "./models.js";
import { billStudents } from "./fees.js";
import { auth, allow, requireCollege } from "./middleware.js";
const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: process.env.TZ_NAME || "Asia/Kolkata",
  }).format(new Date());
const same = (a, b) =>
  String(a || "")
    .trim()
    .toLowerCase() ===
  String(b || "")
    .trim()
    .toLowerCase();
const wrap = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    res.status(e.status || 400).json({ message: e.message });
  }
};
const fail = (message, status = 400) => {
  throw Object.assign(new Error(message), { status });
};
const START = Number(process.env.ACADEMIC_YEAR_START_MONTH || 6);
export const yearOf = (date) => {
  const [y, m] = date.split("-").map(Number),
    a = m >= START ? y : y - 1;
  return `${a}-${String(a + 1).slice(2)}`;
};
const sum = (l) => {
  const present = l.filter((x) => x.status === "Present").length;
  return {
    present,
    total: l.length,
    percent: l.length ? Math.round((present * 1000) / l.length) / 10 : 0,
  };
};
export default function academic(app) {
  const find = (req, type, q = {}) =>
    Record.find({ type, college: req.user.college._id, ...q });
  const subjectFor = async (req, id) => {
    const [s] = await find(req, "subjects", { _id: id });
    if (!s) fail("Subject not found.", 404);
    if (
      req.user.role === "faculty" &&
      !same(s.data.facultyEmail, req.user.email)
    )
      fail("This subject is not assigned to you.", 403);
    return s;
  };
  const sheet = async (
    req,
    { subjectId, date, period, academicYear, semester },
  ) => {
    const subject = await subjectFor(req, subjectId);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date || "") ||
      new Date(date + "T00:00:00Z").toJSON()?.slice(0, 10) !== date ||
      date > today()
    )
      fail("Choose today or an earlier date.");
    if (!(Number(period) >= 1 && Number(period) <= 8))
      fail("Period must be 1 to 8.");
    if (academicYear && academicYear !== yearOf(date))
      fail(`${date} belongs to academic year ${yearOf(date)}.`);
    const sem = String(subject.data.semester || semester || "");
    if (semester && String(semester) !== sem)
      fail("This subject belongs to another semester.");
    const saved = await find(req, "attendance", {
      "data.className": subject.data.className,
      "data.date": date,
      "data.period": Number(period),
    });
    const marked = new Set(saved.map((a) => a.data.email));
    const students = (await find(req, "students")).filter(
      (s) =>
        marked.has(s.data.email) ||
        (same(s.data.className, subject.data.className) &&
          s.data.status !== "Inactive" &&
          (!sem || !s.data.semester || String(s.data.semester) === sem)),
    );
    return { subject, students, saved };
  };
  app.get(
    "/api/attendance/subjects",
    auth,
    allow("admin", "faculty"),
    requireCollege,
    wrap(async (req, res) => {
      const all = await find(req, "subjects");
      const students = await find(req, "students");
      // Subjects saved without a semester take it from the students of that class.
      res.json(
        all
          .filter(
            (s) =>
              req.user.role === "admin" ||
              same(s.data.facultyEmail, req.user.email),
          )
          .map((s) => ({
            _id: s._id,
            ...s.data,
            semester: String(
              s.data.semester ||
                students.find(
                  (x) =>
                    same(x.data.className, s.data.className) && x.data.semester,
                )?.data.semester ||
                "",
            ),
          })),
      );
    }),
  );
  app.get(
    "/api/attendance/sheet",
    auth,
    allow("admin", "faculty"),
    requireCollege,
    wrap(async (req, res) => {
      const { students, saved } = await sheet(req, req.query);
      res.json(
        students.map((s) => ({
          _id: s._id,
          name: s.data.name,
          rollNo: s.data.rollNo,
          status:
            saved.find((a) => a.data.email === s.data.email)?.data.status ||
            null,
        })),
      );
    }),
  );
  app.post(
    "/api/attendance/sheet",
    auth,
    allow("admin", "faculty"),
    requireCollege,
    wrap(async (req, res) => {
      const { date, period, entries = [] } = req.body,
        { subject, students, saved } = await sheet(req, req.body);
      if (saved.some((a) => String(a.data.subjectId) !== String(subject._id)))
        fail(
          "This class already has another subject marked in that period.",
          409,
        );
      const days = Number(process.env.ATTENDANCE_EDIT_DAYS ?? 3);
      if (
        req.user.role === "faculty" &&
        (Date.parse(today()) - Date.parse(date)) / 864e5 > days
      )
        fail(
          `Attendance older than ${days} days is locked. Ask your college admin to correct it.`,
          403,
        );
      let count = 0;
      for (const e of entries) {
        const s = students.find((x) => String(x._id) === e.studentId);
        if (!s || !["Present", "Absent"].includes(e.status)) continue;
        const old = saved.find((a) => a.data.email === s.data.email)?.data;
        const history = [...(old?.history || [])];
        if (old && old.status !== e.status)
          history.push({
            from: old.status,
            to: e.status,
            by: String(req.user._id),
            at: new Date().toISOString(),
          });
        await Record.findOneAndUpdate(
          {
            type: "attendance",
            college: req.user.college._id,
            "data.email": s.data.email,
            "data.date": date,
            "data.period": Number(period),
          },
          {
            $set: {
              data: {
                email: s.data.email,
                subjectId: String(subject._id),
                subject: subject.data.name,
                className: subject.data.className,
                semester:
                  old?.semester ||
                  String(subject.data.semester || s.data.semester || ""),
                academicYear: yearOf(date),
                date,
                period: Number(period),
                status: e.status,
                history,
              },
              createdBy: req.user._id,
            },
          },
          { upsert: true },
        );
        count++;
      }
      res.json({ count });
    }),
  );
  // Older records have no semester or year: take them from the subject and the date.
  const tagged = async (req, q = {}) => {
    const sem = new Map(
      (await find(req, "subjects")).map((s) => [
        String(s._id),
        s.data.semester,
      ]),
    );
    return (
      await find(req, "attendance", { "data.period": { $exists: true }, ...q })
    ).map(({ data: { history, ...d } }) => ({
      ...d,
      semester: String(d.semester || sem.get(d.subjectId) || ""),
      academicYear: d.academicYear || yearOf(d.date),
    }));
  };
  app.get(
    "/api/attendance/me",
    auth,
    allow("student"),
    requireCollege,
    wrap(async (req, res) => {
      const all = await tagged(req, { "data.email": req.user.email }),
        key = (r) => `${r.academicYear}|${r.semester}`;
      res.json({
        terms: [...new Set(all.map(key))]
          .sort()
          .reverse()
          .map((k) => {
            const rows = all
                .filter((r) => key(r) === k)
                .sort(
                  (a, b) => b.date.localeCompare(a.date) || a.period - b.period,
                ),
              [academicYear, semester] = k.split("|");
            return {
              academicYear,
              semester,
              overall: sum(rows),
              subjects: [...new Set(rows.map((r) => r.subject))].map((n) => ({
                subject: n,
                ...sum(rows.filter((r) => r.subject === n)),
              })),
              days: [...new Set(rows.map((r) => r.date))].map((d) => ({
                date: d,
                ...sum(rows.filter((r) => r.date === d)),
                classes: rows.filter((r) => r.date === d),
              })),
            };
          }),
      });
    }),
  );
  app.get(
    "/api/attendance/report",
    auth,
    allow("admin", "faculty"),
    requireCollege,
    wrap(async (req, res) => {
      const { academicYear, semester, subjectId } = req.query,
        subject = await subjectFor(req, subjectId);
      const rows = (
        await tagged(req, { "data.subjectId": String(subject._id) })
      ).filter(
        (r) =>
          r.academicYear === academicYear &&
          (!semester || r.semester === String(semester)),
      );
      const students = await find(req, "students");
      res.json(
        [...new Set(rows.map((r) => r.email))]
          .map((e) => {
            const s = students.find((x) => x.data.email === e)?.data;
            return {
              email: e,
              name: s?.name || e,
              rollNo: s?.rollNo || "",
              ...sum(rows.filter((r) => r.email === e)),
            };
          })
          .sort((a, b) => a.rollNo.localeCompare(b.rollNo)),
      );
    }),
  );
  // Built from the saved records, so past semesters stay visible after subjects or students change.
  app.get(
    "/api/attendance/summary",
    auth,
    allow("admin", "faculty"),
    requireCollege,
    wrap(async (req, res) => {
      const own =
        req.user.role === "faculty"
          ? {
              "data.subjectId": {
                $in: (await find(req, "subjects"))
                  .filter((s) => same(s.data.facultyEmail, req.user.email))
                  .map((s) => String(s._id)),
              },
            }
          : {};
      const all = await tagged(req, own),
        FIELDS = ["academicYear", "semester", "className", "subject"];
      const rows = all.filter((r) =>
        FIELDS.every(
          (f) => !req.query[f] || String(r[f]) === String(req.query[f]),
        ),
      );
      const info = new Map(
        (await find(req, "students")).map((s) => [s.data.email, s.data]),
      );
      const group = (keys) => {
        const m = new Map();
        for (const r of rows) {
          const k = keys.map((f) => r[f]).join("|");
          (m.get(k) || m.set(k, []).get(k)).push(r);
        }
        return [...m.values()];
      };
      const head = (r) => ({
        academicYear: r.academicYear,
        semester: r.semester,
        className: r.className,
      });
      res.json({
        options: Object.fromEntries(
          FIELDS.map((f) => [
            f,
            [...new Set(all.map((r) => String(r[f])).filter(Boolean))].sort(),
          ]),
        ),
        students: group(["email", "academicYear", "semester", "className"])
          .map((l) => ({
            ...head(l[0]),
            rollNo: info.get(l[0].email)?.rollNo || "",
            name: info.get(l[0].email)?.name || l[0].email,
            ...sum(l),
          }))
          .sort((a, b) => a.rollNo.localeCompare(b.rollNo)),
        classes: group(["academicYear", "semester", "className"]).map((l) => ({
          ...head(l[0]),
          students: new Set(l.map((r) => r.email)).size,
          ...sum(l),
        })),
      });
    }),
  );
  app.post(
    "/api/fees/generate/:id",
    auth,
    allow("admin"),
    requireCollege,
    wrap(async (req, res) => {
      const [plan] = await find(req, "feestructures", { _id: req.params.id });
      if (!plan) fail("Fee structure not found.", 404);
      res.json({
        count: await billStudents(req.user.college._id, req.user._id, {
          plans: [plan],
        }),
      });
    }),
  );
  app.post(
    "/api/fees/:id/pay",
    auth,
    allow("admin"),
    requireCollege,
    wrap(async (req, res) => {
      const [fee] = await find(req, "fees", { _id: req.params.id });
      if (!fee) fail("Fee record not found.", 404);
      const d = fee.data,
        requestId = String(req.body.requestId || "").slice(0, 64),
        done = requestId && d.payments?.find((p) => p.requestId === requestId);
      if (done) return res.json({ receipt: done.receipt, duplicate: true });
      const amount = Number(req.body.amount),
        balance = d.totalFee - d.paid;
      if (!(amount > 0 && amount <= balance))
        fail(`Enter an amount from 1 to ${balance}.`);
      const receipt = "R-" + crypto.randomUUID().slice(0, 13).toUpperCase();
      const payments = [
        ...(d.payments || []),
        {
          receipt,
          requestId,
          amount,
          method: String(req.body.method || "Cash").slice(0, 20),
          date: today(),
        },
      ];
      const r = await Record.updateOne(
        {
          _id: fee._id,
          college: fee.college,
          "data.paid": d.paid,
          "data.totalFee": d.totalFee,
        },
        {
          $set: {
            data: {
              ...d,
              payments,
              paid: Number(d.paid) + amount,
              balance: balance - amount,
              status: balance === amount ? "Paid" : "Pending",
            },
          },
        },
      );
      if (!r.matchedCount)
        fail("This fee was just updated. Reload and try again.", 409);
      res.json({ receipt });
    }),
  );
}
