import { Trash2 } from "lucide-react";
import { ask } from "./shared.jsx";
import { toast } from "./ui.jsx";
import React, { useEffect, useState } from "react";
import { API, PageHeading } from "./shared.jsx";
const HEAD = [
  "Full Name",
  "Email Address",
  "Temporary Password",
  "Role",
  "Department",
  "Course",
  "Status",
];
function Report({ result }) {
  const lines = [...result.accounts, ...result.failed].map((a) => [
    a.name,
    a.email,
    a.password || "",
    a.role || "",
    a.department,
    a.course,
    a.status,
  ]);
  const [note, setNote] = useState("");
  const copy = () =>
    navigator.clipboard
      .writeText([HEAD, ...lines].map((l) => l.join("\t")).join("\n"))
      .then(
        () => setNote("Copied."),
        () => setNote("Copy failed. Use the download button."),
      );
  return (
    <>
      <p>
        <b>Save these now.</b> Passwords can’t be shown again. Each must be
        changed at first sign-in.
      </p>
      <div className="row">
        <button className="btn btn-primary" onClick={copy}>
          Copy all
        </button>
        <button
          className="btn btn-light"
          onClick={() => save("login-report.csv", [HEAD, ...lines])}
        >
          Download CSV (opens in Excel)
        </button>
        <span role="status">{note}</span>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {HEAD.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={i}>
                {l.map((v, j) => (
                  <td key={j}>{j === 2 && v ? <code>{v}</code> : v || "—"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
const save = (name, lines) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [
        lines
          .map((r) =>
            r
              .map(
                (v) =>
                  `"${String(v)
                    .replace(/^[=+\-@]/, "'$&")
                    .replace(/"/g, '""')}"`,
              )
              .join(","),
          )
          .join("\r\n"),
      ],
      { type: "text/csv" },
    ),
  );
  a.download = name;
  a.click();
};
const parse = (t) =>
  t
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.replace(/[,\s"]/g, ""))
    .map((l) =>
      l
        .split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
        .map((v) => v.trim().replace(/^"|"$/g, "").replace(/""/g, '"')),
    );
export function StaffPage({ auth }) {
  const me = auth.user,
    isAdmin = me.role === "admin",
    types = ["students", "faculty"].filter(
      (t) => isAdmin || me.permissions?.includes(t + ".import"),
    );
  const [data, setData] = useState(null),
    [f, setF] = useState({
      name: "",
      email: "",
      jobTitle: "",
      permissions: [],
    }),
    [type, setType] = useState(types[0]),
    [rows, setRows] = useState(null),
    [result, setResult] = useState(null),
    [busy, setBusy] = useState(false);
  const call = async (path, method = "GET", body) => {
    const r = await fetch(API + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth.token}`,
      },
      body: body && JSON.stringify(body),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.message);
    return d;
  };
  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      alert(e.message);
    }
    setBusy(false);
  };
  const load = async () => isAdmin && setData(await call("/staff"));
  useEffect(() => {
    run(load);
  }, []);
  const head =
    type === "students"
      ? [
          "name",
          "email",
          "rollNo",
          "department",
          "course",
          "semester",
          "className",
          "phone",
          "password",
        ]
      : ["name", "email", "employeeId", "department", "phone", "password"];
  const send = (commit) =>
    run(async () => {
      const d = await call("/import/" + type, "POST", { rows, commit });
      setResult(d);
      if (d.accounts) {
        save(type + "-logins.csv", [
          ["name", "email", "temporaryPassword"],
          ...d.accounts.map((a) => [a.name, a.email, a.password]),
        ]);
        setRows(null);
        await load();
      }
    });
  const toggle = (l, p) =>
    l.includes(p) ? l.filter((x) => x !== p) : [...l, p];
  const permName = (p) => {
    const [what, act] = p.split(".");
    return `${{ view: "View", create: "Add", update: "Edit", import: "Bulk import", manage: "Add, edit and delete" }[act] || act} ${what}`;
  };
  const checks = (list, change) => (
    <div className="checks">
      {data.perms.map((p) => (
        <label className="check" key={p}>
          <input
            type="checkbox"
            checked={list.includes(p)}
            onChange={() => change(toggle(list, p))}
          />{" "}
          {permName(p)}
        </label>
      ))}
    </div>
  );
  return (
    <>
      <PageHeading
        eyebrow={isAdmin ? "ADMINISTRATION" : "STAFF WORKSPACE"}
        title={isAdmin ? "Staff & Import" : `Welcome, ${me.name}`}
        sub={
          isAdmin
            ? "Delegate work and register people in bulk."
            : me.permissions?.length
              ? "Use the menu to open the sections assigned to you."
              : "No sections are assigned to you yet. Ask your college admin for access."
        }
      />
      {!!types.length && (
        <div className="panel ui">
          <div className="panel-heading">
            <div>
              <h3>Bulk registration</h3>
              <p>
                Up to 300 rows per CSV file. Fill the password column (8+
                characters) or leave it blank to generate one.
              </p>
            </div>
            <button
              className="btn btn-light"
              onClick={() => save(type + "-template.csv", [head])}
            >
              Download template
            </button>
          </div>
          <div className="form-grid">
            <label>
              Register
              <select
                value={type}
                onChange={(e) => {
                  setType(e.target.value);
                  setRows(null);
                  setResult(null);
                }}
              >
                {types.map((t) => (
                  <option key={t} value={t}>
                    {t === "students" ? "Students" : "Faculty"}
                  </option>
                ))}
              </select>
            </label>
            <label>
              CSV file
              <input
                key={type}
                type="file"
                accept=".csv"
                onChange={async (e) => {
                  const file = e.target.files[0];
                  if (!file) return;
                  const [h = [], ...lines] = parse(await file.text());
                  setResult(null);
                  if (!lines.length) {
                    setRows(null);
                    toast(
                      "This file has only headings. Add at least one row below them.",
                    );
                    return;
                  }
                  setRows(
                    lines.map((l) =>
                      Object.fromEntries(h.map((k, i) => [k, l[i] || ""])),
                    ),
                  );
                }}
              />
            </label>
          </div>
          <div className="row">
            <button
              className="btn btn-primary"
              disabled={!rows || busy}
              onClick={() => send(false)}
            >
              Check file
            </button>
            {result && !result.accounts && result.valid > 0 && (
              <button
                className="btn btn-primary"
                disabled={!rows || busy}
                onClick={() => send(true)}
              >
                Register {result.valid} valid
              </button>
            )}
          </div>
          {result && (
            <div>
              <span
                className={"status" + (result.errors.length ? " warn" : "")}
              >
                {result.accounts
                  ? `${result.count} registered, ${result.failed.length} failed`
                  : `${result.count} rows, ${result.errors.length} errors`}
              </span>
              {result.accounts && <Report result={result} />}
              {result.errors.slice(0, 100).map((x, i) => (
                <p className="error-text" key={i}>
                  {x}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
      {isAdmin && data && (
        <>
          <div className="panel ui">
            <div className="panel-heading">
              <div>
                <h3>New staff account</h3>
                <p>Tick only what this person needs.</p>
              </div>
            </div>
            <div className="form-grid">
              {[
                ["name", "Name"],
                ["email", "Email"],
                ["jobTitle", "Job title"],
              ].map(([k, l]) => (
                <label key={k}>
                  {l}
                  <input
                    list={k === "jobTitle" ? "job-titles" : undefined}
                    value={f[k]}
                    onChange={(e) => setF({ ...f, [k]: e.target.value })}
                  />
                </label>
              ))}
              <datalist id="job-titles">
                <option value="Intern" />
              </datalist>
            </div>
            <p>
              For an intern, use the job title “Intern”. An account can only
              open the sections ticked below.
            </p>
            {checks(f.permissions, (permissions) =>
              setF({ ...f, permissions }),
            )}
            <div className="row">
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const a = await call("/staff", "POST", f);
                    save("staff-login.csv", [
                      ["email", "temporaryPassword"],
                      [a.email, a.password],
                    ]);
                    setF({
                      name: "",
                      email: "",
                      jobTitle: "",
                      permissions: [],
                    });
                    await load();
                  })
                }
              >
                Create account
              </button>
            </div>
          </div>
          {data.staff.map((s) => (
            <div className="panel ui" key={s._id}>
              <div className="panel-heading">
                <div>
                  <h3>
                    {s.name}{" "}
                    <span className={"status" + (s.active ? "" : " warn")}>
                      {s.active ? "Active" : "Suspended"}
                    </span>
                  </h3>
                  <p>
                    {s.jobTitle} · {s.email}
                    {!s.permissions.length && " · No access yet"}
                  </p>
                </div>
                <button
                  className="btn btn-light"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await call("/staff/" + s._id, "PATCH", {
                        active: !s.active,
                      });
                      await load();
                    })
                  }
                >
                  {s.active ? "Suspend" : "Activate"}
                </button>
                <button
                  className="btn btn-danger"
                  disabled={busy}
                  onClick={async () => {
                    if (
                      await ask(
                        `Permanently delete ${s.name}'s account? This cannot be undone.`,
                      )
                    )
                      run(async () => {
                        await call("/staff/" + s._id, "DELETE");
                        toast("Account deleted.");
                        await load();
                      });
                  }}
                >
                  <Trash2 size={15} /> Delete
                </button>
              </div>
              {checks(s.permissions, (permissions) =>
                run(async () => {
                  await call("/staff/" + s._id, "PATCH", { permissions });
                  await load();
                }),
              )}
            </div>
          ))}
          <div className="panel ui">
            <h3>Recent activity</h3>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Who</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {data.log.map((l, i) => (
                    <tr key={i}>
                      <td>{new Date(l.at).toLocaleString()}</td>
                      <td>{l.actor}</td>
                      <td>{l.action}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </>
  );
}
