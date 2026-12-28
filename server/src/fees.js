// Department fees: one fee structure bills every matching student, so dues are never typed per student.
import { Record } from "./models.js";
const low = (v) =>
  String(v || "")
    .trim()
    .toLowerCase();
const name = (v) => low(v).replace(/[^a-z0-9]/g, "");
const sem = (v) => String(v || "").match(/\d+/)?.[0] || low(v);
export const sameFee = (a, b) =>
  name(a.course) === name(b.course) &&
  name(a.department) === name(b.department) &&
  (!a.semester || !b.semester || sem(a.semester) === sem(b.semester));
const covers = (p, s) =>
  !!(p.department || p.course) &&
  (!p.department || low(p.department) === low(s.department)) &&
  (!p.course || name(p.course) === name(s.course)) &&
  (!p.semester || sem(p.semester) === sem(s.semester));
export async function billStudents(
  college,
  createdBy,
  { plans, students } = {},
) {
  plans = plans || (await Record.find({ type: "feestructures", college }));
  students = students || (await Record.find({ type: "students", college }));
  const fees = await Record.find({ type: "fees", college }),
    billed = new Set(
      fees.map((f) => f.data.email + "|" + sem(f.data.semester)),
    );
  let count = 0;
  for (const { data: p } of plans)
    for (const { data: s } of students) {
      const key = s.email + "|" + sem(s.semester);
      if (!covers(p, s) || s.status === "Inactive" || billed.has(key)) continue;
      await Record.create({
        type: "fees",
        college,
        createdBy,
        data: {
          studentName: s.name,
          rollNo: s.rollNo,
          email: s.email,
          semester: s.semester,
          totalFee: Number(p.totalFee),
          paid: 0,
          balance: Number(p.totalFee),
          dueDate: p.dueDate,
          status: "Pending",
          payments: [],
        },
      });
      billed.add(key);
      count++;
    }
  return count;
}
// A changed course fee applies to dues with no payment, fine or scholarship yet.
export async function repriceUnpaid(college, plan) {
  const p = plan.data,
    students = (await Record.find({ type: "students", college })).filter((s) =>
      covers(p, s.data),
    );
  let count = 0;
  for (const { data: s } of students)
    for (const f of await Record.find({
      type: "fees",
      college,
      "data.email": s.email,
    })) {
      const d = f.data;
      if (
        (p.semester && sem(d.semester) !== sem(p.semester)) ||
        (!p.semester && sem(d.semester) !== sem(s.semester)) ||
        Number(d.paid) > 0 ||
        d.adjustments?.length
      )
        continue;
      const r = await Record.updateOne(
        { _id: f._id, college, "data.paid": d.paid },
        {
          $set: {
            data: {
              ...d,
              totalFee: Number(p.totalFee),
              balance: Number(p.totalFee),
              dueDate: p.dueDate,
              status: "Pending",
            },
          },
        },
      );
      count += r.modifiedCount;
    }
  return count;
}
