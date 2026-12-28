// Bulk marks: CSV template -> preview -> submit -> approve/reject -> publish.
import { Record, User, College } from "./models.js";
import { auth, allow, requireCollege } from "./middleware.js";
const low = (v) =>
  String(v ?? "")
    .trim()
    .toLowerCase();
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
// Assumed 10-point scale, pass mark 40%. Replace with the institution's rules.
const grade = (p) =>
  [
    [90, "O"],
    [80, "A+"],
    [70, "A"],
    [60, "B+"],
    [50, "B"],
    [40, "P"],
  ].find(([m]) => p >= m)?.[1] || "F";
const parse = (text) => {
  const rows = [[]];
  let cell = "",
    q = false;
  const s = String(text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      rows.at(-1).push(cell);
      cell = "";
    } else if (c === "\n") {
      rows.at(-1).push(cell.replace(/\r$/, ""));
      cell = "";
      rows.push([]);
    } else cell += c;
  }
  rows.at(-1).push(cell.replace(/\r$/, ""));
  return rows.filter((r) => r.some((x) => x.trim()));
};
const csv = (v) => {
  let s = String(v ?? "");
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
};
export default function marks(app) {
  const find = (req, type, q = {}) =>
    Record.find({ type, college: req.user.college._id, ...q });
  const staff = [auth, allow("admin", "faculty"), requireCollege],
    admin = [auth, allow("admin"), requireCollege];
  const config = (req) => ({
    mode: "approval",
    passInternal: 0,
    passExternal: 0,
    passTotal: 40,
    ...req.user.college.examConfig,
  });
  const reach = (req, dept) => {
    if (
      req.user.role !== "admin" &&
      !(req.user.hodDepartment && low(req.user.hodDepartment) === low(dept))
    )
      fail(
        "Only the HOD of this department or the College Admin can do this.",
        403,
      );
  };
  const load = async (req) => {
    const { department, className } = { ...req.query, ...req.body };
    reach(req, department);
    const students = (await find(req, "students")).filter(
      (s) =>
        low(s.data.department) === low(department) &&
        low(s.data.className) === low(className) &&
        s.data.status !== "Inactive",
    );
    const subjects = (await find(req, "subjects"))
      .filter((s) => low(s.data.className) === low(className))
      .map((s) => s.data.name);
    if (!students.length || !subjects.length)
      fail("This department and class needs both students and subjects.");
    return { department, className, students, subjects };
  };
  app.get(
    "/api/exam/context",
    ...staff,
    wrap(async (req, res) => {
      const isAdmin = req.user.role === "admin",
        hod = req.user.hodDepartment || "";
      const classes = [
        ...new Map(
          (await find(req, "students"))
            .filter(
              (s) =>
                s.data.department &&
                (isAdmin || low(s.data.department) === low(hod)),
            )
            .map((s) => [
              low(s.data.department) + "|" + low(s.data.className),
              { department: s.data.department, className: s.data.className },
            ]),
        ).values(),
      ];
      res.json({ isAdmin, hod, classes, config: config(req) });
    }),
  );
  app.post(
    "/api/exam/config",
    ...admin,
    wrap(async (req, res) => {
      const b = req.body,
        examConfig = { mode: b.mode === "direct" ? "direct" : "approval" };
      for (const k of ["passInternal", "passExternal", "passTotal"]) {
        const n = Number(b[k]);
        if (!(n >= 0 && n <= 100)) fail("Pass percentages must be 0 to 100.");
        examConfig[k] = n;
      }
      await College.updateOne({ _id: req.user.college._id }, { examConfig });
      res.json(examConfig);
    }),
  );
  app.post(
    "/api/exam/hod",
    ...admin,
    wrap(async (req, res) => {
      const department = String(req.body.department || "").trim(),
        q = { college: req.user.college._id, role: "faculty" };
      const u = await User.findOne({
        ...q,
        email: low(req.body.email),
        active: true,
      });
      if (!u || !department)
        fail("Enter a department and the email of an active faculty member.");
      await User.updateMany(
        { ...q, hodDepartment: department },
        { $unset: { hodDepartment: 1 } },
      );
      await User.updateOne({ _id: u._id }, { hodDepartment: department });
      res.json({ ok: true });
    }),
  );
  app.get(
    "/api/exam/template",
    ...staff,
    wrap(async (req, res) => {
      const { students, subjects } = await load(req);
      res
        .type("text/csv")
        .send(
          [
            [
              "rollNo",
              "name",
              "subject",
              "maxInternal",
              "internal",
              "maxExternal",
              "external",
            ],
            ...students.flatMap((s) =>
              subjects.map((n) => [
                s.data.rollNo,
                s.data.name,
                n,
                30,
                "",
                70,
                "",
              ]),
            ),
          ]
            .map((r) => r.map(csv).join(","))
            .join("\r\n"),
        );
    }),
  );
  const publish = async (req, sheet) => {
    const d = sheet.data,
      c = config(req),
      students = await find(req, "students");
    const save = (st, subject, extra) =>
      Record.findOneAndUpdate(
        {
          type: "results",
          college: sheet.college,
          "data.email": st.data.email,
          "data.exam": d.exam,
          "data.subject": subject,
        },
        {
          $set: {
            data: {
              email: st.data.email,
              studentName: st.data.name,
              rollNo: st.data.rollNo,
              exam: d.exam,
              subject,
              ...extra,
            },
          },
          $setOnInsert: { createdBy: req.user._id },
        },
        { upsert: true },
      );
    for (const st of students) {
      const rows = d.rows.filter((r) => r.studentId === String(st._id));
      if (!rows.length) continue;
      let total = 0,
        max = 0,
        failed = [];
      for (const r of rows) {
        const i = r.internal === "AB" ? 0 : r.internal,
          e = r.external === "AB" ? 0 : r.external,
          m = r.maxInternal + r.maxExternal,
          p = ((i + e) * 100) / m,
          ab = r.external === "AB";
        const pass =
          !ab &&
          i * 100 >= c.passInternal * r.maxInternal &&
          e * 100 >= c.passExternal * r.maxExternal &&
          p >= c.passTotal;
        if (!pass) failed.push(r.subject);
        total += i + e;
        max += m;
        await save(st, r.subject, {
          internal: r.internal,
          external: r.external,
          marks: i + e,
          maxMarks: m,
          grade: pass ? grade(p) : "F",
          status: ab ? "ABSENT" : pass ? "PASS" : "FAIL",
        });
      }
      await save(st, "OVERALL", {
        marks: total,
        maxMarks: max,
        grade: ((total * 100) / max).toFixed(2) + "%",
        status: failed.length ? "FAIL: " + failed.join(", ") : "PASS",
      });
    }
    await Record.updateOne(
      { _id: sheet._id },
      { $set: { "data.status": "Published" } },
    );
  };
  app.post(
    "/api/exam/upload",
    ...staff,
    wrap(async (req, res) => {
      const { department, className, students, subjects } = await load(req),
        exam = String(req.body.exam || "")
          .trim()
          .slice(0, 80);
      if (!exam)
        fail("Enter the examination name, including semester and session.");
      const [head = [], ...lines] = parse(req.body.csv),
        col = Object.fromEntries(head.map((h, i) => [low(h), i]));
      if (
        [
          "rollno",
          "subject",
          "maxinternal",
          "internal",
          "maxexternal",
          "external",
        ].some((k) => col[k] === undefined)
      )
        fail("Use the downloaded template. A required column is missing.");
      const errors = [],
        rows = [],
        seen = new Set(),
        maxima = {};
      lines.forEach((l, n) => {
        const get = (k) =>
            String(l[col[k]] ?? "")
              .trim()
              .replace(/^'/, ""),
          roll = get("rollno"),
          bad = (x) => errors.push(`Row ${n + 2} (${roll}): ${x}`);
        const st = students.find((s) => low(s.data.rollNo) === low(roll)),
          subject = subjects.find((x) => low(x) === low(get("subject")));
        if (!st) return bad("not an active student of this class.");
        if (!subject) return bad("unknown subject for this class.");
        const key = st._id + "|" + subject;
        if (seen.has(key)) return bad("duplicate entry.");
        seen.add(key);
        const row = {
          studentId: String(st._id),
          rollNo: roll,
          name: st.data.name,
          subject,
        };
        for (const [k, mk] of [
          ["internal", "maxInternal"],
          ["external", "maxExternal"],
        ]) {
          const max = Number(get(mk.toLowerCase())),
            v = get(k).toUpperCase();
          if (!(max > 0)) return bad(`${mk} must be above 0.`);
          if (v !== "AB" && !(v !== "" && Number(v) >= 0 && Number(v) <= max))
            return bad(`${k} must be 0 to ${max}, or AB.`);
          row[mk] = max;
          row[k] = v === "AB" ? "AB" : Number(v);
        }
        const m = row.maxInternal + "/" + row.maxExternal;
        if ((maxima[subject] ??= m) !== m)
          return bad("maximum marks differ within this subject.");
        rows.push(row);
      });
      for (const s of students)
        for (const n of subjects)
          if (!seen.has(s._id + "|" + n))
            errors.push(`${s.data.rollNo}: ${n} is missing.`);
      const done = { rows, errors, submitted: false };
      if (!req.body.submit || errors.length) return res.json(done);
      const key = [department, className, exam].map(low).join("|"),
        direct = config(req).mode === "direct";
      let sheet;
      try {
        sheet = await Record.findOneAndUpdate(
          {
            type: "marksheets",
            college: req.user.college._id,
            "data.key": key,
            "data.status": "Rejected",
          },
          {
            $set: {
              data: {
                kind: "consolidated",
                key,
                department,
                className,
                exam,
                rows,
                status: direct ? "Publishing" : "Submitted",
                history: [
                  { action: "Submitted", by: req.user.name, at: new Date() },
                ],
              },
            },
            $setOnInsert: { createdBy: req.user._id },
          },
          { upsert: true, new: true },
        );
      } catch (e) {
        if (e.code === 11000)
          fail("This examination is already submitted for this class.", 409);
        throw e;
      }
      if (direct) await publish(req, sheet);
      res.json({ ...done, submitted: true, published: direct });
    }),
  );
  app.get(
    "/api/marks",
    ...staff,
    wrap(async (req, res) => {
      const q =
        req.user.role === "admin"
          ? {}
          : {
              "data.department": req.user.hodDepartment || null,
              "data.kind": "consolidated",
            };
      res.json(
        (await find(req, "marksheets", q).sort({ updatedAt: -1 })).map((x) => ({
          _id: x._id,
          ...x.data,
        })),
      );
    }),
  );
  app.post(
    "/api/marks/:id/:action",
    auth,
    requireCollege,
    wrap(async (req, res) => {
      const { action, id } = req.params,
        rule = {
          approve: [["Submitted"], "Approved"],
          reject: [["Submitted", "Approved"], "Rejected"],
          publish: [["Approved", "Publishing"], "Publishing"],
        }[action];
      if (!rule) fail("Unknown action.", 404);
      const [old] = await find(req, "marksheets", { _id: id });
      if (!old) fail("Not found.", 404);
      const retry = action === "publish" && old.data.status === "Publishing";
      if (retry) reach(req, old.data.department);
      else if (req.user.role !== "admin")
        fail("Only the College Admin can do this.", 403);
      const note = String(req.body.note || "")
        .trim()
        .slice(0, 200);
      if (action === "reject" && !note) fail("Give a reason for rejecting.");
      if (action !== "reject" && old.data.kind !== "consolidated")
        fail(
          "This is an old single-subject sheet. Reject it and upload a consolidated file.",
        );
      const sheet = await Record.findOneAndUpdate(
        {
          _id: id,
          college: req.user.college._id,
          "data.status": { $in: rule[0] },
        },
        {
          $set: { "data.status": rule[1] },
          $push: {
            "data.history": {
              action: rule[1],
              by: req.user.name,
              at: new Date(),
              note,
            },
          },
        },
        { new: true },
      );
      if (!sheet) fail("The status has changed. Reload.", 409);
      if (action === "publish") await publish(req, sheet);
      res.json({ ok: true });
    }),
  );
}
