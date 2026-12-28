// Integration tests. Needs a disposable MongoDB: MONGODB_TEST_URI=mongodb://127.0.0.1:27017/campusflow_test npm test
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";

const uri =
  process.env.MONGODB_TEST_URI || "mongodb://127.0.0.1:27017/campusflow_test";
const base = "http://127.0.0.1:5099/api";
let server, root, A, B;

async function call(method, path, token, body) {
  const form = body instanceof FormData;
  const res = await fetch(base + path, {
    method,
    headers: {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(body && !form ? { "Content-Type": "application/json" } : {}),
    },
    body: form ? body : body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}
const ok = async (...args) => {
  const r = await call(...args);
  assert.ok(
    r.status < 300,
    `${args[0]} ${args[1]} -> ${r.status} ${JSON.stringify(r.data)}`,
  );
  return r.data;
};
const login = async (email, password) =>
  (await ok("POST", "/auth/login", null, { email, password })).token;
async function activate(account) {
  const t = await login(account.email, account.temporaryPassword);
  await ok("POST", "/auth/change-password", t, {
    current: account.temporaryPassword,
    next: "NewPassw0rd!",
  });
  return login(account.email, "NewPassw0rd!");
}
const pdf = () => {
  const f = new FormData();
  f.append(
    "file",
    new Blob(["%PDF-1.4 test"], { type: "application/pdf" }),
    "a.pdf",
  );
  return f;
};

async function college(k) {
  const { college, account } = await ok("POST", "/colleges", root, {
    name: k + " College",
    code: k,
    adminName: k + " Admin",
    adminEmail: `admin@${k}.test`,
  });
  const c = { id: college._id, admin: await activate(account) };
  const add = (type, data) => ok("POST", "/resources/" + type, c.admin, data);
  const fac = await add("faculty", { name: "Fac", email: `fac@${k}.test` });
  c.faculty = await activate(fac.account);
  for (const [n, cls] of [
    [1, "CSE-A"],
    [2, "CSE-A"],
    [3, "CSE-B"],
  ]) {
    const s = await add("students", {
      name: "S" + n,
      rollNo: "R" + n,
      email: `s${n}@${k}.test`,
      className: cls,
      course: "BTech",
      semester: "1",
    });
    c["s" + n] = { ...s.item, token: await activate(s.account) };
  }
  c.subject = (
    await add("subjects", {
      name: "DSA",
      semester: "1",
      className: "CSE-A",
      facultyEmail: `fac@${k}.test`,
    })
  ).item;
  c.fee = (
    await add("fees", { email: `s1@${k}.test`, totalFee: 1000, paid: 0 })
  ).item;
  c.assignment = (
    await ok("POST", "/resources/assignments", c.faculty, {
      title: "T",
      className: "CSE-A",
    })
  ).item;
  return c;
}

let start;
const ready = async () => {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(base + "/health")).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
};
before(async () => {
  assert.match(
    new URL(uri).pathname,
    /test/,
    'Refusing to wipe a database without "test" in its name',
  );
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  start = () =>
    spawn(
      "node",
      [fileURLToPath(new URL("../src/index.js", import.meta.url))],
      {
        env: {
          ...process.env,
          PORT: "5099",
          MONGODB_URI: uri,
          JWT_SECRET: "t".repeat(40),
          SUPER_ADMIN_EMAIL: "root@x.test",
          SUPER_ADMIN_PASSWORD: "RootPassw0rd!",
          NODE_ENV: "test",
          DEMO_PAYMENTS: "false",
          SMTP_URL: "",
        },
        stdio: "ignore",
      },
    );
  server = start();
  await ready();
  root = await login("root@x.test", "RootPassw0rd!");
  A = await college("AAA");
  B = await college("BBB");
});
after(async () => {
  server?.kill();
  await mongoose.disconnect();
});

test("1+9: college A admin cannot read or change college B records", async () => {
  const list = await ok("GET", "/resources/students", A.admin);
  assert.ok(list.every((s) => s.email.endsWith("@AAA.test".toLowerCase())));
  assert.equal(
    (
      await call("PATCH", "/resources/students/" + B.s1._id, A.admin, {
        name: "x",
      })
    ).status,
    404,
  );
  assert.equal(
    (await call("DELETE", "/resources/students/" + B.s1._id, A.admin)).status,
    404,
  );
  assert.equal(
    (await call("POST", `/fees/${B.fee._id}/pay`, A.admin, { amount: 1 }))
      .status,
    404,
  );
});
test("2: college A faculty cannot reach college B assignments", async () => {
  assert.ok(
    (
      await call(
        "GET",
        `/assignments/${B.assignment._id}/submissions`,
        A.faculty,
      )
    ).status >= 400,
  );
  assert.equal(
    (
      await call(
        "PATCH",
        "/resources/assignments/" + B.assignment._id,
        A.faculty,
        { title: "x" },
      )
    ).status,
    404,
  );
});
test("3+4: a student sees only their own attendance and fees", async () => {
  const date = new Date().toISOString().slice(0, 10);
  await ok("POST", "/attendance/sheet", A.faculty, {
    subjectId: A.subject._id,
    date: "2026-01-05",
    period: 1,
    entries: [],
  }).catch(() => {});
  await ok("POST", "/attendance/sheet", A.admin, {
    subjectId: A.subject._id,
    date: "2026-01-05",
    period: 1,
    entries: [
      { studentId: A.s1._id, status: "Present" },
      { studentId: A.s2._id, status: "Absent" },
    ],
  });
  assert.equal(
    (await ok("GET", "/attendance/me", A.s2.token)).terms[0].overall.present,
    0,
  );
  assert.equal(
    (await ok("GET", "/resources/attendance", A.s2.token)).length,
    1,
  );
  assert.equal((await ok("GET", "/resources/fees", A.s2.token)).length, 0);
  assert.ok(date);
});
test("5+6: faculty and students cannot use administrative APIs", async () => {
  assert.equal(
    (await call("PATCH", "/colleges/" + A.id, A.faculty, { name: "x" })).status,
    403,
  );
  for (const [m, p] of [
    ["GET", "/colleges"],
    ["GET", "/users"],
    ["POST", "/resources/students"],
    ["POST", `/fees/${A.fee._id}/pay`],
  ])
    assert.equal(
      (await call(m, p, A.s1.token, m === "POST" ? {} : undefined)).status,
      403,
      p,
    );
  assert.equal((await call("GET", "/resources/fees", A.faculty)).status, 403);
});
test("7: unauthenticated requests are rejected", async () => {
  for (const p of ["/dashboard", "/resources/students", "/attendance/me"])
    assert.equal((await call("GET", p)).status, 401, p);
});
test("10: duplicate and concurrent payments are not double counted", async () => {
  const path = `/fees/${A.fee._id}/pay`;
  await ok("POST", path, A.admin, { amount: 100, requestId: "same" });
  assert.equal(
    (await ok("POST", path, A.admin, { amount: 100, requestId: "same" }))
      .duplicate,
    true,
  );
  const results = await Promise.all(
    [1, 2, 3, 4, 5].map((i) =>
      call("POST", path, A.admin, { amount: 900, requestId: "c" + i }),
    ),
  );
  assert.equal(results.filter((r) => r.status === 200).length, 1);
  const [fee] = await ok("GET", "/resources/fees", A.s1.token);
  assert.equal(fee.paid, 1000);
  assert.equal(fee.payments.length, 2);
});
test("students cannot fake a payment; paid amount and paid records are protected", async () => {
  assert.equal(
    (
      await call("POST", `/fees/${A.fee._id}/pay-demo`, A.s1.token, {
        amount: 1,
      })
    ).status,
    404,
  );
  assert.equal(
    (await call("PATCH", "/resources/fees/" + A.fee._id, A.admin, { paid: 0 }))
      .status,
    400,
  );
  assert.equal(
    (await call("DELETE", "/resources/fees/" + A.fee._id, A.admin)).status,
    409,
  );
});
test("faculty are limited to assigned classes", async () => {
  const students = await ok("GET", "/resources/students", A.faculty);
  assert.deepEqual(students.map((s) => s.rollNo).sort(), ["R1", "R2"]);
  assert.equal(
    (
      await call("POST", "/resources/assignments", A.faculty, {
        title: "x",
        className: "CSE-B",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        "PATCH",
        "/resources/assignments/" + A.assignment._id,
        A.faculty,
        { className: "CSE-B" },
      )
    ).status,
    403,
  );
});
test("assignment files are limited to the class; submissions work", async () => {
  const up = await ok("POST", "/uploads/assignment-pdf", A.faculty, pdf());
  await ok("PATCH", "/resources/assignments/" + A.assignment._id, A.faculty, {
    fileUrl: up.fileUrl,
  });
  assert.equal(
    (
      await fetch(base + up.fileUrl, {
        headers: { Authorization: "Bearer " + A.s1.token },
      })
    ).status,
    200,
  );
  assert.equal((await call("GET", up.fileUrl, A.s3.token)).status, 404);
  assert.equal((await call("GET", up.fileUrl, B.s1.token)).status, 404);
  await ok(
    "POST",
    `/assignments/${A.assignment._id}/submit`,
    A.s1.token,
    pdf(),
  );
  const [sub] = await ok(
    "GET",
    `/assignments/${A.assignment._id}/submissions`,
    A.faculty,
  );
  assert.equal(
    (await call("GET", `/submissions/${sub._id}/file`, A.s2.token)).status,
    404,
  );
});
test("attendance: old dates are locked for faculty, corrections are recorded", async () => {
  const body = {
    subjectId: A.subject._id,
    date: "2026-01-05",
    period: 1,
    entries: [{ studentId: A.s2._id, status: "Present" }],
  };
  assert.equal(
    (await call("POST", "/attendance/sheet", A.faculty, body)).status,
    403,
  );
  await ok("POST", "/attendance/sheet", A.admin, body);
  const row = await mongoose.connection.db
    .collection("records")
    .findOne({ type: "attendance", "data.email": "s2@aaa.test" });
  assert.equal(row.data.history[0].to, "Present");
  assert.equal(
    (
      await call("POST", "/attendance/sheet", A.admin, {
        ...body,
        date: "2026-02-31",
      })
    ).status,
    400,
  );
});
test("operator injection is rejected", async () => {
  assert.equal(
    (
      await call("POST", "/auth/login", null, {
        email: { $ne: null },
        password: "x",
      })
    ).status,
    400,
  );
});
test("removing a student deletes the account and keeps anonymised history", async () => {
  await ok("DELETE", "/resources/students/" + A.s2._id, A.admin);
  assert.equal((await call("GET", "/dashboard", A.s2.token)).status, 401);
  assert.equal(
    await mongoose.connection.db
      .collection("records")
      .countDocuments({
        type: "attendance",
        "data.email": /^deleted-.*@removed.invalid$/,
      }),
    1,
  );
});
test("8: suspension blocks existing sessions and removal keeps records", async () => {
  await ok("PATCH", "/colleges/" + B.id, root, { status: "Suspended" });
  assert.equal((await call("GET", "/dashboard", B.admin)).status, 401);
  await ok("DELETE", "/colleges/" + B.id, root);
  assert.ok(
    (await mongoose.connection.db
      .collection("records")
      .countDocuments({ college: new mongoose.Types.ObjectId(B.id) })) > 0,
  );
});
test("sign-in tab must match the account role", async () => {
  const body = { email: "s1@aaa.test", password: "NewPassw0rd!" };
  assert.equal(
    (
      await call("POST", "/auth/login", null, {
        ...body,
        expectedRole: "admin",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await call("POST", "/auth/login", null, {
        ...body,
        expectedRole: "student",
      })
    ).status,
    200,
  );
});
test("a new faculty member gets the classes chosen while being added, and keeps them after an email change", async () => {
  const r = await ok("POST", "/resources/faculty", A.admin, {
    name: "New",
    email: "new@aaa.test",
    teaching: [{ name: "Maths", className: "cse-b", semester: "1" }],
  });
  const changed = await ok(
    "POST",
    "/auth/change-password",
    await login("new@aaa.test", r.account.temporaryPassword),
    { current: r.account.temporaryPassword, next: "NewPassw0rd!" },
  );
  assert.deepEqual(
    (await ok("GET", "/resources/students", changed.token)).map(
      (s) => s.rollNo,
    ),
    ["R3"],
  );
  assert.equal(
    (await ok("GET", "/dashboard", changed.token)).stats.students,
    1,
  );
  await ok("PATCH", "/resources/faculty/" + r.item._id, A.admin, {
    email: "renamed@aaa.test",
  });
  assert.equal(
    (await ok("GET", "/resources/students", changed.token)).length,
    1,
  );
  assert.equal(
    (
      await call("POST", "/resources/faculty", A.admin, {
        name: "Bad",
        email: "bad@aaa.test",
        teaching: [{ name: "Maths" }],
      })
    ).status,
    400,
  );
});
test("assignments stay inside their department; students edit only photo and phone", async () => {
  const add = (d, n) =>
    ok("POST", "/resources/students", A.admin, {
      name: n,
      rollNo: n,
      email: n + "@aaa.test",
      className: "X1",
      department: d,
    });
  const cy = await activate((await add("Cyber", "cy")).account),
    ba = await activate((await add("BA", "ba")).account);
  await ok("POST", "/resources/assignments", A.admin, {
    title: "cyber only",
    className: "X1",
    department: "Cyber",
  });
  await ok("POST", "/resources/assignments", A.admin, {
    title: "ba wide",
    department: "BA",
  });
  const titles = async (t) =>
    (await ok("GET", "/resources/assignments", t)).map((a) => a.title);
  assert.deepEqual(await titles(cy), ["cyber only"]);
  assert.deepEqual(await titles(ba), ["ba wide"]);
  assert.equal(
    (await call("POST", "/resources/assignments", A.admin, { title: "nobody" }))
      .status,
    400,
  );
  await ok("POST", "/profile", cy, {
    photo: "data:image/jpeg;base64,AAAA",
    phone: "999",
    department: "BA",
  });
  const [me] = await ok("GET", "/resources/students", cy);
  assert.equal(me.department, "Cyber");
  assert.equal(me.phone, "999");
});
test("one department fee bills every student there; staff have profiles", async () => {
  const add = (n, d) =>
    ok("POST", "/resources/students", A.admin, {
      name: n,
      rollNo: n,
      email: n + "@aaa.test",
      className: "Z1",
      department: d,
      semester: "2nd Semester",
    });
  await add("d1", "Physics");
  await add("d2", "Physics");
  await add("d3", "Arts");
  assert.equal(
    (
      await ok("POST", "/resources/feestructures", A.admin, {
        department: "physics",
        semester: "2",
        totalFee: 500,
      })
    ).billed,
    2,
  );
  assert.equal((await add("d4", "Physics")).billed, 1);
  assert.equal(
    (await ok("POST", "/profile", A.faculty, { phone: "123", role: "admin" }))
      .user.role,
    "faculty",
  );
  assert.equal(
    (
      await ok("POST", "/profile", A.admin, {
        photo: "data:image/jpeg;base64,AAAA",
      })
    ).user.photo,
    "data:image/jpeg;base64,AAAA",
  );
});
test("a course fee is the same for every student of the course and edits reach unpaid dues", async () => {
  const add = (n, d) =>
    ok("POST", "/resources/students", A.admin, {
      name: n,
      rollNo: n,
      email: n + "@aaa.test",
      className: "M1",
      department: d,
      course: "B.Com",
      semester: "1",
    });
  await add("c1", "East");
  await add("c2", "West");
  const plan = await ok("POST", "/resources/feestructures", A.admin, {
    course: "BCom",
    totalFee: 700,
  });
  assert.equal(plan.billed, 2);
  assert.equal(
    (
      await call("POST", "/resources/feestructures", A.admin, {
        course: "b.com",
        semester: "1",
        totalFee: 900,
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await ok("PATCH", "/resources/feestructures/" + plan.item._id, A.admin, {
        totalFee: 800,
      })
    ).updated,
    2,
  );
});

test("maintenance mode blocks everyone but Super Admin and survives a restart", async () => {
  assert.equal(
    (await call("PUT", "/maintenance", A.admin, { on: true })).status,
    403,
  );
  await ok("PUT", "/maintenance", root, {
    on: true,
    message: "Upgrading",
    until: "2020-01-01T00:00:00Z",
  });
  for (const [m, p, t] of [
    ["GET", "/dashboard", A.admin],
    ["GET", "/Dashboard/", A.faculty],
    ["GET", "/resources/students", A.s2.token],
    ["POST", "/auth/forgot"],
    ["POST", "/auth/register-college"],
  ])
    assert.equal(
      (await call(m, p, t, m === "POST" ? {} : undefined)).status,
      503,
      p,
    );
  assert.equal(
    (
      await call("POST", "/auth/login", null, {
        email: "admin@aaa.test",
        password: "NewPassw0rd!",
      })
    ).status,
    503,
  );
  assert.equal((await call("GET", "/health")).status, 200);
  assert.equal((await ok("GET", "/maintenance")).message, "Upgrading");
  server.kill();
  await new Promise((r) => server.once("exit", r));
  server = start();
  await ready();
  assert.equal((await call("GET", "/dashboard", A.admin)).status, 503);
  const again = await login("root@x.test", "RootPassw0rd!");
  await ok("GET", "/dashboard", again);
  await ok("PUT", "/maintenance", again, { on: false });
  await ok("GET", "/dashboard", A.admin);
});

test("semesters are required, co-teaching works and old summaries stay", async () => {
  assert.equal(
    (
      await call("POST", "/resources/subjects", A.admin, {
        name: "NoSem",
        className: "CSE-A",
        facultyEmail: "fac@aaa.test",
      })
    ).status,
    400,
  );
  const other = await ok("POST", "/resources/faculty", A.admin, {
    name: "Two",
    email: "two@aaa.test",
  });
  const second = (
    await ok("POST", "/resources/subjects", A.admin, {
      name: "OS",
      semester: "1",
      className: "CSE-A",
      facultyEmail: "two@aaa.test",
    })
  ).item;
  const t2 = await activate(other.account);
  assert.equal((await ok("GET", "/attendance/subjects", t2)).length, 1);
  const before = await ok(
    "GET",
    "/attendance/summary?semester=1&className=CSE-A",
    A.admin,
  );
  assert.ok(before.students.length && before.classes.length);
  assert.equal((await ok("GET", "/attendance/summary", t2)).students.length, 0);
  await ok("PATCH", "/resources/subjects/" + A.subject._id, A.admin, {
    semester: "2",
  });
  await ok("DELETE", "/resources/subjects/" + second._id, A.admin);
  assert.deepEqual(
    (await ok("GET", "/attendance/summary?semester=1&className=CSE-A", A.admin))
      .students,
    before.students,
  );
  const s = await ok("POST", "/resources/students", A.admin, {
    name: "S9",
    rollNo: "R9",
    email: "s9@aaa.test",
    className: "CSE-A",
    semester: "1",
  });
  assert.equal(
    (await call("GET", "/attendance/summary", await activate(s.account)))
      .status,
    403,
  );
});

test("a password change ends older sessions", async () => {
  const r = await ok("POST", "/resources/faculty", A.admin, {
    name: "Sess",
    email: "sess@aaa.test",
  });
  const first =
    (await login("sess@aaa.test", r.account.temporaryPassword)).token ||
    (await login("sess@aaa.test", r.account.temporaryPassword));
  const next = await ok("POST", "/auth/change-password", first, {
    current: r.account.temporaryPassword,
    next: "NewPassw0rd!",
  });
  assert.equal(
    (await call("GET", "/dashboard", first.token || first)).status,
    401,
  );
  await ok("GET", "/dashboard", next.token);
});

test("deactivate, reactivate, permanent delete and bulk credentials", async () => {
  const r = await ok("POST", "/import/faculty", A.admin, {
    commit: true,
    rows: [
      { name: "Bulk Person", employeeId: "B1", department: "CSE" },
      { name: "", employeeId: "B2", department: "CSE" },
    ],
  });
  assert.equal(r.accounts.length, 1);
  assert.equal(r.failed.length, 1);
  const a = r.accounts[0],
    t = await login(a.email, a.password);
  const id = (await ok("GET", "/resources/faculty", A.admin)).find(
      (x) => x.email === a.email,
    )._id,
    url = "/resources/faculty/" + id;
  assert.equal((await call("DELETE", url, A.faculty)).status, 403);
  await ok("POST", url + "/active", A.admin, { active: false });
  assert.equal((await call("GET", "/auth/me", t)).status, 401);
  assert.equal(
    (
      await call("POST", "/auth/login", null, {
        email: a.email,
        password: a.password,
      })
    ).status,
    401,
  );
  await ok("POST", url + "/active", A.admin, { active: true });
  const t2 = await login(a.email, a.password);
  await ok("DELETE", url, A.admin);
  assert.equal((await call("GET", "/auth/me", t2)).status, 401);
  assert.ok(
    !(await ok("GET", "/resources/faculty", A.admin)).some(
      (x) => x.email === a.email,
    ),
  );
});

test("bulk passwords from the file work, and staff can be deleted", async () => {
  const r = await ok("POST", "/import/students", A.admin, {
    commit: true,
    rows: [
      {
        name: "Own Pass",
        email: "own@aaa.test",
        rollNo: "P1",
        department: "CSE",
        className: "CSE-A",
        password: "Chosen@123",
      },
      {
        name: "Short",
        email: "short@aaa.test",
        rollNo: "P2",
        department: "CSE",
        className: "CSE-A",
        password: "abc",
      },
    ],
  });
  assert.equal(r.accounts.length, 1);
  assert.equal(r.failed.length, 1);
  await login("own@aaa.test", "Chosen@123");
  assert.equal(
    await mongoose.connection.db
      .collection("records")
      .countDocuments({ "data.password": { $exists: true } }),
    0,
  );
  const s = await ok("POST", "/staff", A.admin, {
      name: "Temp",
      email: "temp@aaa.test",
      permissions: [],
    }),
    t = await login("temp@aaa.test", s.password);
  const id = (await ok("GET", "/staff", A.admin)).staff.find(
    (x) => x.email === "temp@aaa.test",
  )._id;
  assert.equal((await call("DELETE", "/staff/" + id, A.faculty)).status, 403);
  await ok("DELETE", "/staff/" + id, A.admin);
  assert.equal((await call("GET", "/auth/me", t)).status, 401);
});
