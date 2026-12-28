// Who may see an assignment. A post with no class and no department is shown to no student.
const same = (a, b) =>
  String(a || "")
    .trim()
    .toLowerCase() ===
  String(b || "")
    .trim()
    .toLowerCase();
export const seesAssignment = (a, me) =>
  !!me &&
  (a.className
    ? same(a.className, me.className) &&
      (!a.department || same(a.department, me.department))
    : !!a.department && same(a.department, me.department));
