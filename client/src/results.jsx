import { Loading } from "./ui.jsx";
import React, { useEffect, useState } from "react";
import { API, PageHeading } from "./shared.jsx";
const Badge = ({ value }) => {
  const v = String(value || "");
  return (
    <span
      className={
        "status" +
        (/^(FAIL|ABSENT)/.test(v)
          ? " bad"
          : v.startsWith("PASS")
            ? ""
            : " warn")
      }
    >
      {v.split(":")[0] || "NOT DECLARED"}
    </span>
  );
};
export function StudentResults({ auth }) {
  const [rows, setRows] = useState(null),
    [err, setErr] = useState("");
  useEffect(() => {
    fetch(API + "/resources/results", {
      headers: { Authorization: `Bearer ${auth.token}` },
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.message);
        setRows(d);
      })
      .catch((e) => setErr(e.message));
  }, [auth.token]);
  const exams = [...new Set((rows || []).map((r) => r.exam))];
  return (
    <>
      <PageHeading
        eyebrow="ACADEMICS"
        title="My Results"
        sub="Click an exam to see your marks."
      />
      {err && <p className="error-text">{err}</p>}
      {!rows && !err && <Loading />}
      {rows && !rows.length && (
        <div className="panel ui">
          <p>No results have been published yet.</p>
        </div>
      )}
      {exams.map((exam) => {
        const all = rows.filter((r) => r.exam === exam),
          total = all.find((r) => r.subject === "OVERALL"),
          subjects = all.filter((r) => r !== total);
        return (
          <details className="panel exam" key={exam}>
            <summary>
              <b>{exam}</b>
              <span>
                {total && `${total.marks}/${total.maxMarks} · ${total.grade}`}
              </span>
              <Badge value={total?.status} />
            </summary>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th>Internal</th>
                    <th>External</th>
                    <th>Marks</th>
                    <th>Out of</th>
                    <th>Grade</th>
                    <th>Result</th>
                  </tr>
                </thead>
                <tbody>
                  {subjects.map((r) => (
                    <tr key={r._id}>
                      <td>{r.subject}</td>
                      <td>{r.internal ?? "-"}</td>
                      <td>{r.external ?? "-"}</td>
                      <td>{r.marks}</td>
                      <td>{r.maxMarks}</td>
                      <td>{r.grade || "-"}</td>
                      <td>
                        <Badge value={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {total?.status?.startsWith("FAIL") && (
              <p className="error-text">
                Failed in: {total.status.replace("FAIL: ", "")}
              </p>
            )}
          </details>
        );
      })}
    </>
  );
}
