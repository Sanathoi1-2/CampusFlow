import { Loading } from "./ui.jsx";
import { toast } from "./ui.jsx";
import React, { useEffect, useState } from "react";
import { API, PageHeading } from "./shared.jsx";
export function MarksPage({ auth }) {
  const [ctx, setCtx] = useState(null),
    [sheets, setSheets] = useState([]),
    [pick, setPick] = useState(""),
    [exam, setExam] = useState(""),
    [text, setText] = useState(""),
    [preview, setPreview] = useState(null),
    [cfg, setCfg] = useState({}),
    [hod, setHod] = useState({ email: "", department: "" }),
    [busy, setBusy] = useState(false);
  const raw = async (path, body) => {
    const r = await fetch(API + path, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth.token}`,
      },
      body: body && JSON.stringify(body),
    });
    if (!r.ok) throw new Error((await r.json()).message);
    return r;
  };
  const call = async (p, b) => (await raw(p, b)).json();
  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast(e.message);
    }
    setBusy(false);
  };
  const load = async () => setSheets(await call("/marks"));
  useEffect(() => {
    run(async () => {
      const c = await call("/exam/context");
      setCtx(c);
      setCfg(c.config);
      await load();
    });
  }, []);
  if (!ctx) return <Loading />;
  const chosen = ctx.classes[pick];
  const template = () =>
    run(async () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        await (
          await raw("/exam/template?" + new URLSearchParams(chosen))
        ).blob(),
      );
      a.download = "consolidated-marks.csv";
      a.click();
    });
  const send = (submit) =>
    run(async () => {
      const d = await call("/exam/upload", {
        ...chosen,
        exam,
        csv: text,
        submit,
      });
      setPreview(d);
      if (d.submitted) {
        await load();
        toast(
          d.published
            ? "Results published."
            : "Sent to the College Admin for approval.",
        );
      }
    });
  const act = (s, a) =>
    run(async () => {
      const note = a === "reject" ? window.prompt("Reason for rejection") : "";
      if (note === null) return;
      await call(`/marks/${s._id}/${a}`, { note });
      await load();
    });
  const direct = ctx.config.mode === "direct";
  return (
    <>
      <PageHeading
        eyebrow="EXAMINATIONS"
        title="Examination Marks"
        sub={
          direct
            ? "Workflow: HOD publishes directly."
            : "Workflow: College Admin approves before publishing."
        }
      />
      {ctx.isAdmin && (
        <>
          <div className="panel ui">
            <div className="panel-heading">
              <div>
                <h3>Exam settings</h3>
                <p>Approval workflow and minimum pass percentages.</p>
              </div>
            </div>
            <div className="form-grid">
              <label>
                Workflow
                <select
                  value={cfg.mode}
                  onChange={(e) => setCfg({ ...cfg, mode: e.target.value })}
                >
                  <option value="approval">Admin approval required</option>
                  <option value="direct">Direct publication</option>
                </select>
              </label>
              {[
                ["passInternal", "Pass % internal"],
                ["passExternal", "Pass % external"],
                ["passTotal", "Pass % total"],
              ].map(([k, l]) => (
                <label key={k}>
                  {l}
                  <input
                    type="number"
                    value={cfg[k]}
                    onChange={(e) => setCfg({ ...cfg, [k]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <div className="row">
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const config = await call("/exam/config", cfg);
                    setCtx({ ...ctx, config });
                    toast("Saved.");
                  })
                }
              >
                Save settings
              </button>
            </div>
          </div>
          <div className="panel ui">
            <h3>Assign HOD</h3>
            <div className="form-grid">
              <label>
                Department
                <input
                  value={hod.department}
                  onChange={(e) =>
                    setHod({ ...hod, department: e.target.value })
                  }
                />
              </label>
              <label>
                Faculty email
                <input
                  value={hod.email}
                  onChange={(e) => setHod({ ...hod, email: e.target.value })}
                />
              </label>
            </div>
            <div className="row">
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await call("/exam/hod", hod);
                    toast("HOD assigned.");
                  })
                }
              >
                Assign HOD
              </button>
            </div>
          </div>
        </>
      )}
      {ctx.isAdmin || ctx.hod ? (
        <div className="panel ui">
          <div className="panel-heading">
            <div>
              <h3>Upload consolidated marks</h3>
              <p>One CSV file with all subjects of a class.</p>
            </div>
            <button
              className="btn btn-light"
              disabled={!chosen || busy}
              onClick={template}
            >
              Download template
            </button>
          </div>
          <div className="form-grid">
            <label>
              Department and class
              <select
                value={pick}
                onChange={(e) => {
                  setPick(e.target.value);
                  setText("");
                  setPreview(null);
                }}
              >
                <option value="">Choose</option>
                {ctx.classes.map((c, i) => (
                  <option key={i} value={i}>
                    {c.department}: {c.className}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Examination name
              <input
                placeholder="Sem 3 End Term, Dec 2026"
                value={exam}
                onChange={(e) => {
                  setExam(e.target.value);
                  setPreview(null);
                }}
              />
            </label>
            <label>
              CSV file
              <input
                key={pick}
                type="file"
                accept=".csv"
                onChange={async (e) => {
                  const f = e.target.files[0];
                  if (f) {
                    setText(await f.text());
                    setPreview(null);
                  }
                }}
              />
            </label>
          </div>
          <div className="row">
            <button
              className="btn btn-primary"
              disabled={!chosen || !text || busy}
              onClick={() => send(false)}
            >
              Preview
            </button>
            {preview && !preview.errors.length && !preview.submitted && (
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={() => send(true)}
              >
                {direct ? "Confirm and publish" : "Submit for approval"}
              </button>
            )}
          </div>
          {preview && (
            <div>
              <span
                className={"status" + (preview.errors.length ? " warn" : "")}
              >
                {preview.rows.length} valid rows, {preview.errors.length} errors
              </span>
              {preview.errors.slice(0, 100).map((x, i) => (
                <p className="error-text" key={i}>
                  {x}
                </p>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="panel ui">
          <p>
            Marks are uploaded by your department HOD. Please send your subject
            marks to them.
          </p>
        </div>
      )}
      {sheets.map((s) => (
        <div className="panel ui" key={s._id}>
          <div className="panel-heading">
            <div>
              <h3>{s.exam}</h3>
              <p>
                {s.department || s.subject} · {s.className}
              </p>
            </div>
            <span
              className={
                "status" +
                (s.status === "Published"
                  ? ""
                  : s.status === "Rejected"
                    ? " warn"
                    : " blue-status")
              }
            >
              {s.status}
            </span>
          </div>
          {s.status === "Rejected" && (
            <p className="error-text">Reason: {s.history.at(-1).note}</p>
          )}
          <details>
            <summary>View {s.rows.length} rows</summary>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Roll No</th>
                    <th>Student</th>
                    <th>Subject</th>
                    <th>Internal</th>
                    <th>External</th>
                  </tr>
                </thead>
                <tbody>
                  {s.rows.map((r, i) => (
                    <tr key={i}>
                      <td>{r.rollNo}</td>
                      <td>{r.name}</td>
                      <td>{r.subject || s.subject}</td>
                      <td>{r.internal ?? r.marks}</td>
                      <td>{r.external}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <div className="row">
            {ctx.isAdmin && s.status === "Submitted" && (
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={() => act(s, "approve")}
              >
                Approve
              </button>
            )}
            {ctx.isAdmin && ["Submitted", "Approved"].includes(s.status) && (
              <button
                className="btn btn-light"
                disabled={busy}
                onClick={() => act(s, "reject")}
              >
                Reject
              </button>
            )}
            {(s.status === "Publishing" ||
              (ctx.isAdmin && s.status === "Approved")) && (
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={() => act(s, "publish")}
              >
                Publish
              </button>
            )}
          </div>
        </div>
      ))}
    </>
  );
}
