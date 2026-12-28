// Demo payments, fee adjustments and assignment submissions.
import crypto from "crypto";
import { seesAssignment } from "./audience.js";
import { saveFile, sendFile } from "./files.js";
import { Record } from "./models.js";
import { auth, allow, requireCollege } from "./middleware.js";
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
export default function extra(app, upload, uploads, pdfName) {
  const one = async (req, type, q) =>
    (await Record.findOne({ type, college: req.user.college._id, ...q })) ||
    fail("Not found.", 404);
  const mine = (req) =>
    req.user.role === "student" ? { "data.email": req.user.email } : {};
  // Writes only if nobody else changed the amounts since we read them.
  const money = async (fee, change) => {
    const d = { ...fee.data, ...change };
    d.balance = d.totalFee - d.paid;
    d.status = d.balance === 0 ? "Paid" : "Pending";
    const r = await Record.updateOne(
      {
        _id: fee._id,
        college: fee.college,
        "data.paid": fee.data.paid,
        "data.totalFee": fee.data.totalFee,
      },
      { $set: { data: d } },
    );
    if (!r.matchedCount)
      fail("This fee was just updated. Reload and try again.", 409);
  };
  // Simulated gateway: nothing is charged and no card or bank details are collected.
  if (
    process.env.DEMO_PAYMENTS === "true" &&
    process.env.NODE_ENV !== "production"
  )
    app.post(
      "/api/fees/:id/pay-demo",
      auth,
      allow("student"),
      requireCollege,
      wrap(async (req, res) => {
        // Demo payments mark real fee records as paid: off in production unless switched on.
        if (
          process.env.NODE_ENV === "production" &&
          process.env.ALLOW_DEMO_PAYMENTS !== "true"
        )
          return res
            .status(403)
            .json({
              message:
                "Online payment is not available. Please pay at the college office.",
            });
        const fee = await one(req, "fees", {
            _id: req.params.id,
            ...mine(req),
          }),
          d = fee.data,
          amount = Number(req.body.amount);
        if (!(amount > 0 && amount <= d.totalFee - d.paid))
          fail("Enter an amount up to your balance.");
        const p = {
          receipt: "DEMO-" + crypto.randomUUID(),
          amount,
          method: "Demo online",
          date: new Date().toISOString().slice(0, 10),
        };
        await money(fee, {
          paid: Number(d.paid) + amount,
          payments: [...(d.payments || []), p],
        });
        res.json({ receipt: p.receipt });
      }),
    );
  app.post(
    "/api/fees/:id/adjust",
    auth,
    allow("admin"),
    requireCollege,
    wrap(async (req, res) => {
      const fee = await one(req, "fees", { _id: req.params.id }),
        d = fee.data,
        amount = Number(req.body.amount);
      if (!amount) fail("Enter an amount.");
      const totalFee = Number(d.totalFee) + amount;
      if (totalFee < d.paid) fail("Scholarship is larger than the balance.");
      await money(fee, {
        totalFee,
        adjustments: [
          ...(d.adjustments || []),
          { type: amount > 0 ? "Fine" : "Scholarship", amount },
        ],
      });
      res.json({ ok: true });
    }),
  );
  const forStudent = async (req, id) => {
    const a = await one(req, "assignments", { _id: id });
    const me = await one(req, "students", mine(req));
    if (!seesAssignment(a.data, me.data)) fail("Not your class.", 403);
    return { a, me };
  };
  const forStaff = async (req, id) => {
    const a = await one(req, "assignments", { _id: id });
    if (
      req.user.role === "faculty" &&
      String(a.data.createdByFaculty) !== String(req.user._id)
    )
      fail("Only your own assignments.", 403);
    return a;
  };
  app.post(
    "/api/assignments/:id/submit",
    auth,
    allow("student"),
    requireCollege,
    upload.single("file"),
    wrap(async (req, res) => {
      if (!req.file) fail("Choose a PDF file.");
      if (req.file.buffer.subarray(0, 5).toString() !== "%PDF-")
        fail("That file is not a real PDF.");

      const { a, me } = await forStudent(req, req.params.id);
      const old = await Record.findOne({
        type: "submissions",
        college: req.user.college._id,
        "data.assignmentId": String(a._id),
        ...mine(req),
      });
      if (old?.data.marks !== undefined) fail("Already graded.");
      const data = {
        assignmentId: String(a._id),
        email: req.user.email,
        name: me.data.name,
        rollNo: me.data.rollNo,
        file: pdfName(req),
        date: new Date().toISOString().slice(0, 10),
      };
      await saveFile(data.file, req.file.buffer);
      if (old) {
        old.data = data;
        await old.save();
      } else
        await Record.create({
          type: "submissions",
          college: req.user.college._id,
          data,
          createdBy: req.user._id,
        });
      res.json({ ok: true });
    }),
  );
  app.get(
    "/api/assignments/:id/submissions",
    auth,
    requireCollege,
    wrap(async (req, res) => {
      if (req.user.role === "student") await forStudent(req, req.params.id);
      else await forStaff(req, req.params.id);
      const list = await Record.find({
        type: "submissions",
        college: req.user.college._id,
        "data.assignmentId": req.params.id,
        ...mine(req),
      });
      res.json(list.map((x) => ({ _id: x._id, ...x.data })));
    }),
  );
  const submission = async (req) => {
    const s = await one(req, "submissions", {
      _id: req.params.id,
      ...mine(req),
    });
    if (req.user.role !== "student") await forStaff(req, s.data.assignmentId);
    return s;
  };
  app.get(
    "/api/submissions/:id/file",
    auth,
    requireCollege,
    wrap(async (req, res) => {
      const s = await submission(req);
      await sendFile(res, s.data.file, uploads);
    }),
  );
  app.post(
    "/api/submissions/:id/grade",
    auth,
    allow("admin", "faculty"),
    requireCollege,
    wrap(async (req, res) => {
      const s = await submission(req),
        marks = Number(req.body.marks);
      if (!(marks >= 0 && marks <= 100)) fail("Marks must be 0 to 100.");
      s.data = {
        ...s.data,
        marks,
        feedback: String(req.body.feedback || "").slice(0, 300),
      };
      await s.save();
      res.json({ ok: true });
    }),
  );
}
