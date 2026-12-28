import { Loading } from "./ui.jsx";
import React, { useEffect, useState } from "react";
import { ask } from "./shared.jsx";

const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const DEFAULTS = [
  ["9:00 AM", "10:00 AM"],
  ["10:00 AM", "11:00 AM"],
  ["11:00 AM", "12:00 PM"],
  ["1:00 PM", "2:00 PM"],
  ["2:00 PM", "3:00 PM"],
  ["3:00 PM", "4:00 PM"],
].map(([start, end]) => ({ start, end }));
const mins = (t) => {
  const m = String(t).match(/(\d+):(\d+)\s*([AP]M)?/i);
  if (!m) return 0;
  let h = +m[1];
  if (m[3]) h = (h % 12) + (/pm/i.test(m[3]) ? 12 : 0);
  return h * 60 + +m[2];
};
const slot = (p) => mins(p.start) + "-" + mins(p.end);

function toGrid(entries, admin) {
  const found = new Map(
    entries.map((e) => [slot(e), { start: e.start, end: e.end }]),
  );
  const periods = [...found.values()].sort(
    (a, b) => mins(a.start) - mins(b.start),
  );
  if (!periods.length && admin)
    periods.push(...DEFAULTS.map((p) => ({ ...p })));
  const rows = periods.map((p, i) => ({ ...p, id: i }));
  const cells = {};
  for (const e of entries) {
    const day = DAYS.find(
      (d) => d.toLowerCase() === String(e.day).trim().toLowerCase(),
    );
    const row = rows.find((p) => slot(p) === slot(e));
    if (!day || !row) continue;
    const k = day + row.id,
      old = cells[k];
    cells[k] = {
      subject: old ? old.subject + " / " + e.subject : e.subject,
      room: old?.room || e.room || "",
    };
  }
  return { periods: rows, cells };
}

export function WeeklyTimetable({ auth, req, notify }) {
  const admin = auth.user.role === "admin";
  const [data, setData] = useState(null),
    [grid, setGrid] = useState({ periods: [], cells: {} }),
    [info, setInfo] = useState({ department: "", semester: "" }),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false);
  const load = async (name = "") => {
    try {
      const d = await req(
        "/timetable/week" +
          (name ? "?className=" + encodeURIComponent(name) : ""),
      );
      setData(d);
      setGrid(toGrid(d.entries, admin));
      const e = d.entries.find((x) => x.department || x.semester);
      setInfo({ department: e?.department || "", semester: e?.semester || "" });
      setDirty(false);
    } catch (e) {
      notify(e.message);
    }
  };
  useEffect(() => {
    load();
  }, []);
  if (!data) return <Loading />;

  const change = (next) => {
    setGrid(next);
    setDirty(true);
  };
  const setCell = (k, field, value) =>
    change({
      ...grid,
      cells: { ...grid.cells, [k]: { ...grid.cells[k], [field]: value } },
    });
  const setTime = (id, field, value) =>
    change({
      ...grid,
      periods: grid.periods.map((p) =>
        p.id === id ? { ...p, [field]: value } : p,
      ),
    });
  const addPeriod = () =>
    change({
      ...grid,
      periods: [
        ...grid.periods,
        {
          id: Math.max(-1, ...grid.periods.map((p) => p.id)) + 1,
          start: "",
          end: "",
        },
      ],
    });
  const removePeriod = (id) =>
    change({
      periods: grid.periods.filter((p) => p.id !== id),
      cells: Object.fromEntries(
        Object.entries(grid.cells).filter(
          ([k]) => !DAYS.some((d) => k === d + id),
        ),
      ),
    });
  const copyMonday = async () => {
    if (!(await ask("Replace Tuesday to Saturday with Monday’s periods?")))
      return;
    const cells = { ...grid.cells };
    for (const d of DAYS.slice(1))
      for (const p of grid.periods)
        cells[d + p.id] = { ...grid.cells["Monday" + p.id] };
    change({ ...grid, cells });
  };
  const pick = async (name) => {
    if (!dirty || (await ask("Discard unsaved changes?"))) load(name);
  };
  const newClass = async () => {
    const name = (
      (
        await ask(
          "New class",
          [{ label: "Class name, for example ECE-3A" }],
          "Create",
        )
      )?.[0] || ""
    )
      .trim()
      .toUpperCase();
    if (!name || (dirty && !(await ask("Discard unsaved changes?")))) return;
    if (data.classes.includes(name)) return load(name);
    setData({
      classes: [...data.classes, name].sort(),
      className: name,
      subjects: [],
      entries: [],
    });
    setGrid(toGrid([], true));
    setInfo({ department: "", semester: "" });
    setDirty(false);
  };
  const save = async () => {
    const cells = [];
    grid.periods.forEach((p, i) =>
      DAYS.forEach((day) => {
        const c = grid.cells[day + p.id];
        if (c?.subject?.trim())
          cells.push({
            day,
            period: i,
            subject: c.subject,
            room: c.room || "",
          });
      }),
    );
    if (
      !cells.length &&
      !(await ask(
        "All periods are empty. Clear the timetable for " +
          data.className +
          "?",
      ))
    )
      return;
    setBusy(true);
    try {
      await req("/timetable/week", {
        method: "PUT",
        body: JSON.stringify({
          className: data.className,
          ...info,
          periods: grid.periods,
          cells,
        }),
      });
      notify("Timetable saved for " + data.className);
      await load(data.className);
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Weekly timetable</h1>
          <p>
            {admin
              ? "Fill in the whole week for a class, then save once."
              : "Monday to Saturday."}
          </p>
        </div>
        {admin && data.className && (
          <button
            className="btn btn-primary"
            onClick={save}
            disabled={busy || !grid.periods.length}
          >
            {busy ? "Saving..." : "Save week"}
          </button>
        )}
      </div>
      <div className="week-controls">
        {data.classes.length > 0 && (
          <label>
            Class
            <select
              value={data.className}
              onChange={(e) => pick(e.target.value)}
            >
              {data.classes.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        )}
        {admin && (
          <button className="btn btn-light" onClick={newClass}>
            New class
          </button>
        )}
        {admin && data.className && (
          <>
            <label>
              Department
              <input
                value={info.department}
                onChange={(e) => {
                  setInfo({ ...info, department: e.target.value });
                  setDirty(true);
                }}
              />
            </label>
            <label>
              Semester
              <input
                value={info.semester}
                onChange={(e) => {
                  setInfo({ ...info, semester: e.target.value });
                  setDirty(true);
                }}
              />
            </label>
            <button
              className="btn btn-light"
              onClick={addPeriod}
              disabled={grid.periods.length >= 10}
            >
              Add period
            </button>
            <button className="btn btn-light" onClick={copyMonday}>
              Copy Monday to all days
            </button>
          </>
        )}
      </div>
      {!data.className || !grid.periods.length ? (
        <div className="panel week-empty">
          {admin
            ? "Press “New class” to start a timetable."
            : "No timetable has been published for your class yet."}
        </div>
      ) : (
        <div className="panel table-panel">
          <div className="table-scroll">
            <table className="week-table">
              <thead>
                <tr>
                  <th>Day</th>
                  {grid.periods.map((p, i) => (
                    <th key={p.id}>
                      Period {i + 1}
                      {admin ? (
                        <>
                          <input
                            aria-label={`Period ${i + 1} start`}
                            placeholder="9:00 AM"
                            value={p.start}
                            onChange={(e) =>
                              setTime(p.id, "start", e.target.value)
                            }
                          />
                          <input
                            aria-label={`Period ${i + 1} end`}
                            placeholder="10:00 AM"
                            value={p.end}
                            onChange={(e) =>
                              setTime(p.id, "end", e.target.value)
                            }
                          />
                          <button
                            type="button"
                            className="week-remove"
                            onClick={() => removePeriod(p.id)}
                          >
                            Remove
                          </button>
                        </>
                      ) : (
                        <small>
                          {p.start} – {p.end}
                        </small>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DAYS.map((day) => (
                  <tr key={day}>
                    <th scope="row">{day}</th>
                    {grid.periods.map((p, i) => {
                      const k = day + p.id,
                        c = grid.cells[k] || {};
                      return (
                        <td key={p.id}>
                          {admin ? (
                            <>
                              <input
                                aria-label={`${day} period ${i + 1} subject`}
                                list="week-subjects"
                                placeholder="Subject"
                                value={c.subject || ""}
                                onChange={(e) =>
                                  setCell(k, "subject", e.target.value)
                                }
                              />
                              <input
                                aria-label={`${day} period ${i + 1} room`}
                                placeholder="Room"
                                value={c.room || ""}
                                onChange={(e) =>
                                  setCell(k, "room", e.target.value)
                                }
                              />
                            </>
                          ) : c.subject ? (
                            <>
                              <b>{c.subject}</b>
                              <small>{c.room}</small>
                            </>
                          ) : (
                            "—"
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <datalist id="week-subjects">
        {data.subjects.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </>
  );
}
