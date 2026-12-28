import { Loading } from "./ui.jsx";
import React, { useEffect, useState } from "react";

const localToday = () => new Date().toLocaleDateString("en-CA");
const Table = ({ head, rows, empty }) => (
  <div className="panel table-panel">
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p>{empty}</p>}
    </div>
  </div>
);

const yearOf = (d) => {
  const [y, m] = d.split("-").map(Number),
    a = m >= 6 ? y : y - 1;
  return `${a}-${String(a + 1).slice(2)}`;
};
const years = (() => {
  const a = +yearOf(localToday()).slice(0, 4);
  return [0, 1, 2, 3].map((i) => `${a - i}-${String(a - i + 1).slice(2)}`);
})();
const Pick = ({ label, value, set, options }) => (
  <label>
    {label}
    <select value={value} onChange={(e) => set(e.target.value)}>
      {options.map(([v, t]) => (
        <option key={v} value={v}>
          {t}
        </option>
      ))}
    </select>
  </label>
);
const uniq = (l) => [...new Set(l)].sort();

const csvCell = (v) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
};
function Summary({ req, notify }) {
  const [f, setF] = useState({
      academicYear: "",
      semester: "",
      className: "",
      subject: "",
    }),
    [by, setBy] = useState("students"),
    [search, setSearch] = useState(""),
    [d, setD] = useState(null);
  useEffect(() => {
    let live = true;
    req("/attendance/summary?" + new URLSearchParams(f))
      .then((x) => live && setD(x))
      .catch((e) => notify(e.message));
    return () => {
      live = false;
    };
  }, [f]);
  if (!d) return <p>Loading…</p>;
  const cols = [
    ["academicYear", "Year"],
    ["semester", "Semester"],
    ["className", "Class"],
    ...(by === "students"
      ? [
          ["rollNo", "Roll No"],
          ["name", "Student"],
        ]
      : [["students", "Students"]]),
    ["present", "Present"],
    ["total", "Marked"],
    ["percent", "Percentage"],
  ];
  const list = d[by].filter(
    (r) =>
      by !== "students" ||
      `${r.name} ${r.rollNo}`.toLowerCase().includes(search.toLowerCase()),
  );
  const download = () => {
    const text = [
        cols.map((c) => c[1]),
        ...list.map((r) => cols.map((c) => r[c[0]])),
      ]
        .map((l) => l.map(csvCell).join(","))
        .join("\r\n"),
      a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\uFEFF" + text], { type: "text/csv" }),
    );
    a.download = `attendance-${by}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <>
      <div className="attendance-controls">
        <Pick
          label="View"
          value={by}
          set={setBy}
          options={[
            ["students", "By student"],
            ["classes", "By class"],
          ]}
        />
        {[
          ["academicYear", "Academic year"],
          ["semester", "Semester"],
          ["className", "Class"],
          ["subject", "Subject"],
        ].map(([k, l]) => (
          <Pick
            key={k}
            label={l}
            value={f[k]}
            set={(v) => setF({ ...f, [k]: v })}
            options={[["", "All"], ...d.options[k].map((x) => [x, x])]}
          />
        ))}
        {by === "students" && (
          <label>
            Student
            <input
              value={search}
              placeholder="Name or roll number"
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        )}
      </div>
      <p>
        <button
          className="btn btn-light"
          disabled={!list.length}
          onClick={download}
        >
          Export CSV
        </button>
      </p>
      <Table
        head={cols.map((c) => c[1])}
        empty="No attendance matches these filters."
        rows={list.map((r) =>
          cols.map((c) => (c[0] === "percent" ? r.percent + "%" : r[c[0]])),
        )}
      />
    </>
  );
}

export function Attendance(props) {
  const [view, setView] = useState("mark");
  return (
    <>
      <div className="row">
        {[
          ["mark", "Mark attendance"],
          ["summary", "Summaries"],
        ].map(([k, l]) => (
          <button
            key={k}
            className={"btn " + (view === k ? "btn-primary" : "btn-light")}
            onClick={() => setView(k)}
          >
            {l}
          </button>
        ))}
      </div>
      {view === "mark" ? <MarkAttendance {...props} /> : <Summary {...props} />}
    </>
  );
}

function MarkAttendance({ req, notify }) {
  const [subjects, setSubjects] = useState([]),
    [sem, setSem] = useState(""),
    [cls, setCls] = useState(""),
    [sid, setSid] = useState(""),
    [year, setYear] = useState(years[0]),
    [date, setDate] = useState(localToday()),
    [period, setPeriod] = useState(1),
    [rows, setRows] = useState([]),
    [report, setReport] = useState(null);
  useEffect(() => {
    req("/attendance/subjects")
      .then(setSubjects)
      .catch((e) => notify(e.message));
  }, []);
  const sems = uniq(subjects.map((s) => String(s.semester || ""))),
    semester = sems.includes(sem) ? sem : sems[0] || "";
  const inSem = subjects.filter((s) => String(s.semester || "") === semester),
    classes = uniq(inSem.map((s) => s.className)),
    className = classes.includes(cls) ? cls : classes[0] || "";
  const list = inSem.filter((s) => s.className === className),
    subjectId = list.some((s) => s._id === sid) ? sid : list[0]?._id || "";
  const query = `subjectId=${subjectId}&academicYear=${year}&semester=${semester}`,
    dateOk = date && yearOf(date) === year;
  useEffect(() => {
    setRows([]);
    setReport(null);
    if (!subjectId || !dateOk) return;
    let live = true;
    req(`/attendance/sheet?${query}&date=${date}&period=${period}`)
      .then(
        (d) =>
          live &&
          setRows(d.map((s) => ({ ...s, status: s.status || "Present" }))),
      )
      .catch((e) => notify(e.message));
    return () => {
      live = false;
    };
  }, [subjectId, semester, year, date, period]);
  const save = () =>
    req("/attendance/sheet", {
      method: "POST",
      body: JSON.stringify({
        subjectId,
        academicYear: year,
        semester,
        date,
        period,
        entries: rows.map((s) => ({ studentId: s._id, status: s.status })),
      }),
    })
      .then((d) => notify(`Saved for ${d.count} students.`))
      .catch((e) => notify(e.message));
  const show = () =>
    req(`/attendance/report?${query}`)
      .then(setReport)
      .catch((e) => notify(e.message));
  return (
    <>
      <div className="page-heading">
        <h1>Attendance</h1>
        <div>
          <button
            className="btn btn-light"
            disabled={!subjectId}
            onClick={show}
          >
            Semester report
          </button>{" "}
          <button
            className="btn btn-primary"
            disabled={!rows.length}
            onClick={save}
          >
            Save attendance
          </button>
        </div>
      </div>
      <div className="attendance-controls">
        <Pick
          label="Academic year"
          value={year}
          set={setYear}
          options={years.map((y) => [y, y])}
        />
        <Pick
          label="Semester"
          value={semester}
          set={setSem}
          options={sems.map((x) => [x, x || "Not set"])}
        />
        <Pick
          label="Class"
          value={className}
          set={setCls}
          options={classes.map((x) => [x, x])}
        />
        <Pick
          label="Subject"
          value={subjectId}
          set={setSid}
          options={list.map((s) => [s._id, s.name])}
        />
        <label>
          Date
          <input
            type="date"
            max={localToday()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <Pick
          label="Period"
          value={period}
          set={(v) => setPeriod(+v)}
          options={[1, 2, 3, 4, 5, 6, 7, 8].map((p) => [p, p])}
        />
      </div>
      <Table
        head={["Roll No", "Student", "Attendance"]}
        empty={
          !subjects.length
            ? "No subjects assigned yet."
            : !dateOk
              ? `Choose a date in ${year}.`
              : "No students in this class and semester."
        }
        rows={rows.map((s) => [
          s.rollNo,
          s.name,
          <select
            value={s.status}
            onChange={(e) =>
              setRows(
                rows.map((x) =>
                  x._id === s._id ? { ...x, status: e.target.value } : x,
                ),
              )
            }
          >
            <option>Present</option>
            <option>Absent</option>
          </select>,
        ])}
      />
      {report && (
        <>
          <h3>Semester report · {year}</h3>
          <Table
            head={["Roll No", "Student", "Present", "Classes", "Percentage"]}
            empty="Nothing marked for this semester."
            rows={report.map((r) => [
              r.rollNo,
              r.name,
              r.present,
              r.total,
              r.percent + "%",
            ])}
          />
        </>
      )}
    </>
  );
}

export function MyAttendance({ req, notify }) {
  const [terms, setTerms] = useState(null),
    [i, setI] = useState(0);
  useEffect(() => {
    req("/attendance/me")
      .then((d) => setTerms(d.terms))
      .catch((e) => {
        setTerms([]);
        notify(e.message);
      });
  }, []);
  if (!terms) return <Loading />;
  const d = terms[i];
  if (!d)
    return (
      <>
        <div className="page-heading">
          <h1>My attendance</h1>
        </div>
        <div className="panel empty">
          Nothing marked yet. Your attendance appears here once your faculty
          records it.
        </div>
      </>
    );
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>My attendance</h1>
          <p>
            <b>
              {d.overall.present} of {d.overall.total} classes (
              {d.overall.percent}%)
            </b>
          </p>
        </div>
        <Pick
          label="Semester"
          value={i}
          set={(v) => setI(+v)}
          options={terms.map((t, n) => [
            n,
            `${t.academicYear} · Semester ${t.semester || "not set"}`,
          ])}
        />
      </div>
      <h3>By subject</h3>
      <Table
        head={["Subject", "Present", "Classes", "Percentage"]}
        empty="Nothing marked yet."
        rows={d.subjects.map((s) => [
          s.subject,
          s.present,
          s.total,
          s.percent + "%",
        ])}
      />
      <h3>Day by day</h3>
      <Table
        head={["Date", "Attended", "Classes"]}
        empty="Nothing marked yet."
        rows={d.days.map((x) => [
          x.date,
          `${x.present} of ${x.total}`,
          x.classes.map((c) => (
            <div key={c.period}>
              Period {c.period} · {c.subject} · <b>{c.status}</b>
            </div>
          )),
        ])}
      />
    </>
  );
}
