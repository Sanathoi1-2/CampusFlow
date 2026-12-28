import React, { useEffect, useState } from "react";
import { ask } from "./shared.jsx";

export function printReceipt(fee) {
  const w = window.open("", "_blank");
  if (!w) return ask("Allow pop-ups to print the receipt.", [], "OK");
  const pre = w.document.createElement("pre");
  pre.textContent = [
    `FEE RECEIPT`,
    `${fee.studentName} (${fee.rollNo}) · ${fee.semester}`,
    "",
    ...(fee.payments || []).map(
      (p) => `${p.date}  ${p.receipt}  Rs ${p.amount}  ${p.method}`,
    ),
    ...(fee.adjustments || []).map((a) => `${a.type}: Rs ${a.amount}`),
    "",
    `Total Rs ${fee.totalFee}   Paid Rs ${fee.paid}   Balance Rs ${fee.balance}`,
    "Receipts starting DEMO are test payments. No real money was charged.",
  ].join("\n");
  w.document.body.append(pre);
  w.print();
}

export function Submissions({ auth, api, req, notify }) {
  const student = auth.user.role === "student";
  const [list, setList] = useState([]),
    [id, setId] = useState(""),
    [subs, setSubs] = useState([]);
  useEffect(() => {
    req("/resources/assignments")
      .then((d) => {
        setList(d);
        if (d[0]) setId(d[0]._id);
      })
      .catch((e) => notify(e.message));
  }, []);
  const load = () => {
    setSubs([]);
    if (id)
      req(`/assignments/${id}/submissions`)
        .then(setSubs)
        .catch((e) => notify(e.message));
  };
  useEffect(load, [id]);
  const send = async (file) => {
    if (!file) return;
    const body = new FormData();
    body.append("file", file);
    const r = await fetch(`${api}/assignments/${id}/submit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${auth.token}` },
      body,
    });
    notify(r.ok ? "Submitted." : (await r.json()).message);
    load();
  };
  const view = async (s) => {
    const r = await fetch(`${api}/submissions/${s._id}/file`, {
      headers: { Authorization: `Bearer ${auth.token}` },
    });
    if (!r.ok) return notify("File unavailable.");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await r.blob());
    a.download = `${s.rollNo}.pdf`;
    a.click();
  };
  const grade = async (s) => {
    const v = await ask(
      "Grade submission",
      [
        { label: "Marks out of 100", type: "number", value: s.marks ?? "" },
        { label: "Feedback", value: s.feedback || "", optional: true },
      ],
      "Save grade",
    );
    if (!v) return;
    const [marks, feedback] = v;
    try {
      await req(`/submissions/${s._id}/grade`, {
        method: "POST",
        body: JSON.stringify({ marks, feedback }),
      });
      load();
    } catch (e) {
      notify(e.message);
    }
  };
  return (
    <>
      <div className="page-heading">
        <h1>Submissions</h1>
      </div>
      <div className="attendance-controls">
        <select value={id} onChange={(e) => setId(e.target.value)}>
          {list.map((a) => (
            <option key={a._id} value={a._id}>
              {a.title}
            </option>
          ))}
        </select>
        {student && id && (
          <input
            type="file"
            accept=".pdf"
            onChange={(e) => send(e.target.files[0])}
          />
        )}
      </div>
      <div className="panel table-panel">
        <table>
          <thead>
            <tr>
              <th>Student</th>
              <th>Date</th>
              <th>Marks</th>
              <th>Feedback</th>
              <th>File</th>
            </tr>
          </thead>
          <tbody>
            {subs.map((s) => (
              <tr key={s._id}>
                <td>{s.name}</td>
                <td>{s.date}</td>
                <td>{s.marks ?? "Not graded"}</td>
                <td>{s.feedback}</td>
                <td>
                  <button className="btn btn-light" onClick={() => view(s)}>
                    Download
                  </button>
                  {!student && (
                    <button className="btn btn-light" onClick={() => grade(s)}>
                      Grade
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!subs.length && <p>No submissions yet.</p>}
      </div>
    </>
  );
}

const shrink = (file) =>
  new Promise((ok, no) => {
    const img = new Image(),
      url = URL.createObjectURL(file);
    img.onload = () => {
      const c = document.createElement("canvas"),
        side = Math.min(img.width, img.height);
      c.width = c.height = 320;
      const g = c.getContext("2d");
      g.fillStyle = "#fff";
      g.fillRect(0, 0, 320, 320);
      g.drawImage(
        img,
        (img.width - side) / 2,
        (img.height - side) / 2,
        side,
        side,
        0,
        0,
        320,
        320,
      );
      URL.revokeObjectURL(url);
      ok(c.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => no(Error("That file is not a readable image."));
    img.src = url;
  });

export function Profile({ auth, req, notify, onUser }) {
  const user = auth.user,
    student = user.role === "student";
  const [record, setRecord] = useState(null),
    [phone, setPhone] = useState(user.phone || "");
  useEffect(() => {
    if (student)
      req("/resources/students")
        .then((d) => {
          setRecord(d[0] || {});
          setPhone(user.phone || d[0]?.phone || "");
        })
        .catch((e) => notify(e.message));
  }, []);
  const save = async (body) => {
    try {
      const d = await req("/profile", {
        method: "POST",
        body: JSON.stringify(body),
      });
      onUser(d.user);
      notify(d.message);
    } catch (e) {
      notify(e.message);
    }
  };
  const upload = async (file) => {
    if (!file) return;
    try {
      await save({ photo: await shrink(file) });
    } catch (e) {
      notify(e.message);
    }
  };
  const photo = user.photo || record?.photo;
  const rows = [
    ["Name", user.name],
    ["Email", user.email],
    [
      "Role",
      {
        admin: "College Admin",
        faculty: "Faculty",
        student: "Student",
        superadmin: "Super Admin",
      }[user.role],
    ],
    ["College", user.college?.name],
    ...(student
      ? [
          ["Roll number", record?.rollNo],
          ["Department", record?.department],
          ["Course", record?.course],
          ["Semester", record?.semester],
          ["Class", record?.className],
        ]
      : []),
  ];
  return (
    <>
      <div className="page-heading">
        <h1>My profile</h1>
      </div>
      <div className="panel settings-panel profile-panel">
        <div className="profile-photo">
          {photo ? (
            <img src={photo} alt="Your profile" />
          ) : (
            <span>{user.name?.slice(0, 1)}</span>
          )}
          <label className="btn btn-light">
            Upload photo
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => upload(e.target.files[0])}
            />
          </label>
        </div>
        {rows.map(([l, v]) => (
          <div className="detail-line" key={l}>
            <span>{l}</span>
            <b>{v || "—"}</b>
          </div>
        ))}
        <form
          className="profile-phone"
          onSubmit={(e) => {
            e.preventDefault();
            save({ phone });
          }}
        >
          <label>
            Phone
            <input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <button className="btn btn-primary">Save phone</button>
        </form>
      </div>
    </>
  );
}
