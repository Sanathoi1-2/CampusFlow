import {
  UserX as DeactivateIcon,
  UserCheck as ReactivateIcon,
} from "lucide-react";
import { Loading } from "./ui.jsx";
import { MaintenancePanel } from "./maintenance.jsx";
import React, { useEffect, useMemo, useState } from "react";
import { BrowserRouter, useNavigate, useLocation } from "react-router-dom";
import {
  GraduationCap,
  LayoutDashboard,
  Users,
  UserRound,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  Megaphone,
  Wallet,
  CalendarDays,
  Settings,
  LogOut,
  Bell,
  Search,
  Plus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Trash2,
  Building2,
  ChartNoAxesCombined,
  ShieldCheck,
  Menu,
  X,
  ArrowUpRight,
  Download,
  Printer,
  Filter,
  Clock,
  CheckCircle2,
  IndianRupee,
  MoreVertical,
  Mail,
  Lock,
  ArrowRight,
  PanelLeftClose,
  IdCard,
  FileText,
  MapPin,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  AreaChart,
  Area,
  BarChart,
  Bar,
} from "recharts";
import { Submissions, Profile, printReceipt } from "./extra.jsx";
import { Attendance, MyAttendance } from "./academic.jsx";
import { Link } from "react-router-dom";
import {
  ask,
  showCredentials,
  useApi,
  configs,
  PageHeading,
  StatCard,
  Status,
  Empty,
  API,
} from "./shared.jsx";
export function CollegeDashboard({ auth }) {
  const req = useApi(auth);
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    req("/dashboard")
      .then(setData)
      .catch((e) => setErr(e.message));
  }, []);
  const s = data?.stats || {};
  return (
    <>
      <div className="welcome-banner">
        <div>
          <span className="eyebrow">
            {auth.user.role === "student"
              ? "STUDENT PORTAL"
              : auth.user.role === "faculty"
                ? "FACULTY WORKSPACE"
                : "COLLEGE OVERVIEW"}
          </span>
          <h1>Welcome back, {auth.user.name?.split(" ")[0]}!</h1>
          <p>
            {auth.user.role === "student"
              ? "Your academic information and updates."
              : auth.user.role === "faculty"
                ? "Manage your classes, assignments and attendance."
                : "Here’s what’s happening at your college today."}
          </p>
        </div>
        <div className="banner-art">
          <Building2 size={88} />
          <GraduationCap size={35} />
        </div>
      </div>
      {data?.scope === "faculty" && (
        <div className="panel" style={{ padding: 16, marginBottom: 16 }}>
          {data.classes.length ? (
            <>
              Your classes: <b>{data.classes.join(", ")}</b>
            </>
          ) : (
            <>
              <b>No class is assigned to you yet.</b>
              <p>
                Ask your college admin to add you in Class Subjects. Your
                students and attendance will appear after that.
              </p>
            </>
          )}
        </div>
      )}
      {err && (
        <p className="error-text">
          {err} — Check that the API and MongoDB are running.
        </p>
      )}
      <div className="stats-grid">
        {(auth.user.role === "student"
          ? [
              ["Assignments", s.assignments, ClipboardList],
              ["Notices", s.notices, Megaphone],
            ]
          : [
              ["Total Students", s.students, Users],
              ...(auth.user.role === "admin"
                ? [
                    ["Faculty Members", s.faculty, UserRound],
                    ["Courses", s.courses, GraduationCap],
                  ]
                : []),
              ["Assignments", s.assignments, ClipboardList],
            ]
        ).map(([l, v, I]) => (
          <StatCard key={l} icon={I} label={l} value={v} />
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="panel activity-panel">
          <div className="panel-heading">
            <h3>Recent activity</h3>
          </div>
          {(data?.recent || [])
            .slice(0, 5)
            .map((r) => ({ ...r.data, ...r }))
            .map((x, i) => (
              <div className="activity-row" key={x._id}>
                <span className={"activity-icon c" + i}>
                  {i % 2 ? <ClipboardList /> : <Users />}
                </span>
                <div>
                  <b>{x.name || x.title || x.type}</b>
                  <small>{x.rollNo || x.course || "Recently updated"}</small>
                </div>
                <time>{new Date(x.createdAt).toLocaleDateString()}</time>
              </div>
            ))}
          {!data?.recent?.length && (
            <Empty text="Your recent campus activity will appear here." />
          )}
        </section>
      </div>
      {auth.user.role === "admin" && (
        <div className="quick-grid">
          <Link to="/students" className="quick-card">
            <Users />
            <b>Manage students</b>
            <span>Keep student records organized.</span>
          </Link>
          <Link to="/assignments" className="quick-card">
            <ClipboardList />
            <b>Assignments</b>
            <span>Create and track academic work.</span>
          </Link>
          <Link to="/fees" className="quick-card">
            <Wallet />
            <b>Fee records</b>
            <span>Monitor payments and dues.</span>
          </Link>
        </div>
      )}
    </>
  );
}
export function ResourcePage({ config, auth, notify, refresh, bump }) {
  const req = useApi(auth);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const [filter, setFilter] = useState("All");
  const [departments, setDepartments] = useState([]);
  const [courses, setCourses] = useState([]);
  useEffect(() => {
    if (
      auth.user.role === "admin" &&
      ["fees", "feestructures"].includes(config.type)
    )
      req("/resources/students")
        .then((d) =>
          setCourses([...new Set(d.map((x) => x.course).filter(Boolean))]),
        )
        .catch(() => {});
  }, []);
  useEffect(() => {
    if (auth.user.role === "admin")
      req("/resources/departments")
        .then((d) => setDepartments(d.map((x) => x.name)))
        .catch(() => {});
  }, []);
  const load = () => {
    setLoading(true);
    req("/resources/" + config.type)
      .then(setItems)
      .catch((e) => notify(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, [refresh]);
  const filtered = useMemo(
    () =>
      items.filter(
        (x) =>
          JSON.stringify(x, (k, v) => (k === "photo" ? undefined : v))
            .toLowerCase()
            .includes(search.toLowerCase()) &&
          (filter === "All" || x.status === filter || x.priority === filter),
      ),
    [items, search, filter],
  );
  const save = async (data) => {
    try {
      const type = modal?.feePlan ? "feestructures" : config.type;
      let payload = { ...data };
      const selectedFile = payload.file;
      delete payload.file;
      if (config.type === "assignments" && selectedFile instanceof File) {
        const fd = new FormData();
        fd.append("file", selectedFile);
        const up = await fetch(API + "/uploads/assignment-pdf", {
          method: "POST",
          headers: { Authorization: `Bearer ${auth.token}` },
          body: fd,
        });
        const ud = await up.json();
        if (!up.ok) throw Error(ud.message || "PDF upload failed");
        payload.fileUrl = ud.fileUrl;
        payload.fileName = ud.fileName;
      }
      let result;
      if (modal?._id)
        result = await req(`/resources/${type}/${modal._id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      else
        result = await req(`/resources/${type}`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
      if (result?.account) showCredentials(result.account);
      notify(
        result?.updated
          ? `Saved. ${result.updated} unpaid dues updated.`
          : result?.billed
            ? `Saved. ${result.billed} student fee dues created.`
            : modal?._id
              ? "Record updated"
              : "Record created",
      );
      setModal(null);
      load();
      bump();
    } catch (e) {
      notify(e.message);
    }
  };
  const setActive = async (x) => {
    const on = x.status === "Inactive";
    if (
      !(await ask(
        on
          ? `Reactivate ${x.name}? They will be able to sign in again.`
          : `Deactivate ${x.name}? Sign-in is blocked and all records are kept.`,
      ))
    )
      return;
    try {
      const d = await req(`/resources/${config.type}/${x._id}/active`, {
        method: "POST",
        body: JSON.stringify({ active: on }),
      });
      notify(d.message);
      load();
    } catch (e) {
      notify(e.message);
    }
  };
  const remove = async (id) => {
    if (
      !(await ask(
        ["students", "faculty"].includes(config.type)
          ? "Permanently delete this account? This cannot be undone. Past academic records are kept."
          : "Delete this record? This cannot be undone.",
      ))
    )
      return;
    try {
      await req(`/resources/${config.type}/${id}`, { method: "DELETE" });
      notify(
        ["students", "faculty"].includes(config.type)
          ? "Account deactivated"
          : "Record deleted",
      );
      load();
    } catch (e) {
      notify(e.message);
    }
  };
  const generate = async (x) => {
    try {
      const d = await req("/fees/generate/" + x._id, { method: "POST" });
      notify(d.count + " student dues created");
    } catch (e) {
      notify(e.message);
    }
  };
  const pay = async (x) => {
    const v = await ask(
      "Record payment (balance ₹" + x.balance + ")",
      [
        { label: "Amount received", type: "number", value: x.balance },
        { label: "Method", options: ["Cash", "UPI", "Card", "Bank"] },
      ],
      "Record payment",
    );
    if (!v) return;
    const [amount, method] = v;
    try {
      const d = await req(`/fees/${x._id}/pay`, {
        method: "POST",
        body: JSON.stringify({
          amount,
          method,
          requestId: Date.now() + "-" + Math.random().toString(36).slice(2),
        }),
      });
      notify("Receipt " + d.receipt);
      load();
    } catch (e) {
      notify(e.message);
    }
  };
  const payDemo = async (x) => {
    const v = await ask(
      "Demo payment: no real money is charged",
      [{ label: "Amount", type: "number", value: x.balance }],
      "Pay",
    );
    if (!v) return;
    const [amount] = v;
    try {
      const d = await req(`/fees/${x._id}/pay-demo`, {
        method: "POST",
        body: JSON.stringify({ amount }),
      });
      notify("Demo payment successful: " + d.receipt);
      load();
    } catch (e) {
      notify(e.message);
    }
  };
  const adjust = async (x) => {
    const v = await ask(
      "Scholarship or fine",
      [
        { label: "Type", options: ["Fine", "Scholarship"] },
        { label: "Amount", type: "number" },
      ],
      "Apply",
    );
    if (!v) return;
    const amount = (v[0] === "Fine" ? 1 : -1) * Math.abs(v[1]);
    try {
      await req(`/fees/${x._id}/adjust`, {
        method: "POST",
        body: JSON.stringify({ amount }),
      });
      load();
    } catch (e) {
      notify(e.message);
    }
  };
  const role = auth.user.role,
    canEdit = (x) =>
      role === "admin" ||
      role === "staff" ||
      (role === "faculty" &&
        ["assignments", "notices"].includes(config.type) &&
        x.createdByFaculty === auth.user.id);
  const reset = async (x) => {
    if (!(await ask("Issue a new temporary password for " + x.name + "?")))
      return;
    try {
      const { account } = await req(
        `/resources/${config.type}/${x._id}/reset-password`,
        { method: "POST" },
      );
      showCredentials(account);
    } catch (e) {
      notify(e.message);
    }
  };
  return (
    <>
      <PageHeading
        eyebrow="CAMPUS MANAGEMENT"
        title={config.title}
        sub={config.sub}
        action={
          config.type === "fees" && auth.user.role === "admin" ? (
            <button
              className="btn btn-primary"
              onClick={() => setModal({ feePlan: true })}
            >
              <Plus size={17} />
              Add Course Fee
            </button>
          ) : auth.user.role !== "student" &&
            config.type !== "fees" &&
            !(
              auth.user.role === "faculty" &&
              !["assignments", "notices"].includes(config.type)
            ) ? (
            <button className="btn btn-primary" onClick={() => setModal({})}>
              <Plus size={17} />
              {config.add}
            </button>
          ) : null
        }
      />
      {config.type === "fees" && (
        <div className="stats-grid compact-stats">
          {[
            ["Fee records", items.length, Users],
            [
              "Total paid",
              "₹" +
                items
                  .reduce((t, x) => t + Number(x.paid || 0), 0)
                  .toLocaleString("en-IN"),
              IndianRupee,
            ],
            [
              "Pending amount",
              "₹" +
                items
                  .reduce((t, x) => t + Number(x.balance || 0), 0)
                  .toLocaleString("en-IN"),
              Clock,
            ],
          ].map(([l, v, I]) => (
            <StatCard key={l} icon={I} label={l} value={v} />
          ))}
        </div>
      )}
      {config.type === "notices" ? (
        <div className="notice-filters">
          {["All", "Important", "General", "Update"].map((x) => (
            <button
              className={filter === x ? "selected" : ""}
              onClick={() => setFilter(x)}
            >
              {x === "All" ? "All Notices" : x}
            </button>
          ))}
        </div>
      ) : null}
      <section className="panel table-panel">
        <div className="table-toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              placeholder={config.search}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {["students", "faculty", "assignments", "fees"].includes(
            config.type,
          ) && (
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              {[
                "All",
                ...(config.type === "fees"
                  ? ["Paid", "Pending"]
                  : config.type === "assignments"
                    ? ["Active", "Upcoming", "Inactive"]
                    : ["Active", "Inactive"]),
              ].map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          )}
          <span className="result-count">{filtered.length} records</span>
        </div>
        {loading ? (
          <Loading />
        ) : config.type === "notices" ? (
          <div className="notice-list">
            {filtered.map((x) => (
              <div className="notice-row" key={x._id}>
                <span className="notice-symbol">
                  <Megaphone />
                </span>
                <div className="notice-main">
                  <b>{x.title}</b>
                  <p>{x.body}</p>
                  <small>
                    {x.audience} · {x.date}
                  </small>
                </div>
                <Status value={x.priority} />
                {canEdit(x) && (
                  <div className="row-actions">
                    <button onClick={() => setModal(x)}>
                      <Pencil size={15} />
                    </button>
                    <button className="danger" onClick={() => remove(x._id)}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                )}
              </div>
            ))}
            {!filtered.length && (
              <Empty text="No notices found. Create your first announcement." />
            )}
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  {config.columns.map((c) => (
                    <th key={c}>{config.labels[c] || c}</th>
                  ))}
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((x, i) => (
                  <tr key={x._id}>
                    <td>{i + 1}</td>
                    {config.columns.map((c) => (
                      <td key={c}>
                        {c === "fileUrl" ? (
                          x.fileUrl ? (
                            <button
                              type="button"
                              className="text-link"
                              onClick={async () => {
                                try {
                                  const rr = await fetch(API + x.fileUrl, {
                                    headers: {
                                      Authorization: `Bearer ${auth.token}`,
                                    },
                                  });
                                  if (!rr.ok) throw Error("Unable to open PDF");
                                  const blob = await rr.blob();
                                  const url = URL.createObjectURL(blob);
                                  window.open(url, "_blank", "noopener");
                                } catch (e) {
                                  notify(e.message);
                                }
                              }}
                            >
                              View PDF
                            </button>
                          ) : (
                            "—"
                          )
                        ) : c === "status" || c === "priority" ? (
                          <Status value={x[c]} />
                        ) : ["totalFee", "paid", "balance"].includes(c) ? (
                          `₹${Number(x[c] || 0).toLocaleString("en-IN")}`
                        ) : (
                          x[c] || "—"
                        )}
                      </td>
                    ))}
                    <td>
                      <div className="row-actions">
                        <button
                          title="View"
                          onClick={() => setModal({ ...x, view: true })}
                        >
                          <Eye size={15} />
                        </button>
                        {config.type === "feestructures" && (
                          <button
                            title="Create student dues"
                            onClick={() => generate(x)}
                          >
                            <IndianRupee size={15} />
                          </button>
                        )}
                        {config.type === "fees" && (
                          <>
                            <button
                              title="Print receipt"
                              onClick={() => printReceipt(x)}
                            >
                              <Printer size={15} />
                            </button>
                            {import.meta.env.DEV &&
                              import.meta.env.VITE_DEMO_PAYMENTS === "true" &&
                              role === "student" &&
                              x.balance > 0 && (
                                <button
                                  title="Pay online (demo)"
                                  style={{ width: "auto", padding: "0 8px" }}
                                  onClick={() => payDemo(x)}
                                >
                                  Pay (demo)
                                </button>
                              )}
                            {role === "admin" && (
                              <button
                                title="Scholarship or fine"
                                onClick={() => adjust(x)}
                              >
                                <IndianRupee size={15} />
                              </button>
                            )}
                            {role === "admin" && x.balance > 0 && (
                              <button
                                title="Record payment"
                                onClick={() => pay(x)}
                              >
                                <Plus size={15} />
                              </button>
                            )}
                          </>
                        )}
                        {role === "admin" &&
                          ["students", "faculty"].includes(config.type) && (
                            <button
                              title="Reset password"
                              onClick={() => reset(x)}
                            >
                              <Lock size={15} />
                            </button>
                          )}
                        {canEdit(x) && (
                          <>
                            <button title="Edit" onClick={() => setModal(x)}>
                              <Pencil size={15} />
                            </button>
                            {["students", "faculty"].includes(config.type) &&
                              auth.user.role === "admin" && (
                                <button
                                  title={
                                    x.status === "Inactive"
                                      ? "Reactivate"
                                      : "Deactivate"
                                  }
                                  aria-label={
                                    x.status === "Inactive"
                                      ? "Reactivate"
                                      : "Deactivate"
                                  }
                                  className={
                                    x.status === "Inactive"
                                      ? "restore"
                                      : "warn-action"
                                  }
                                  onClick={() => setActive(x)}
                                >
                                  {x.status === "Inactive" ? (
                                    <ReactivateIcon size={15} />
                                  ) : (
                                    <DeactivateIcon size={15} />
                                  )}
                                </button>
                              )}
                            <button
                              className="danger"
                              title="Delete"
                              onClick={() => remove(x._id)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!filtered.length && (
              <Empty text="No records found. Add your first record to get started." />
            )}
          </div>
        )}
        <div className="table-footer">
          Showing {filtered.length} of {items.length} records
        </div>
      </section>
      {modal && (
        <RecordModal
          courses={courses}
          departments={departments}
          config={modal.feePlan ? configs.feestructures : config}
          initial={modal}
          close={() => setModal(null)}
          save={save}
        />
      )}
    </>
  );
}
export function RecordModal({
  courses = [],
  departments = [],
  config,
  initial,
  close,
  save,
}) {
  const [data, setData] = useState({ ...initial });
  const view = initial.view;
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && close()}
    >
      <form
        className="modal"
        onSubmit={(e) => {
          e.preventDefault();
          if (!view) save(data);
          else close();
        }}
      >
        <div className="modal-head">
          <div>
            <h2>
              {view
                ? "Record details"
                : initial._id
                  ? "Edit record"
                  : config.add}
            </h2>
            <p>Enter the details below.</p>
          </div>
          <button type="button" className="icon-btn" onClick={close}>
            <X />
          </button>
        </div>
        <div className="form-grid">
          {[
            ...config.fields,
            ...(!initial._id && ["students", "faculty"].includes(config.type)
              ? [["password", "Password (blank = auto)"]]
              : []),
          ]
            .filter(([k]) => !(config.type === "fees" && k === "status"))
            .map(([key, label]) => (
              <label
                className={
                  ["description", "body", "subjects"].includes(key)
                    ? "span-2"
                    : ""
                }
                key={key}
              >
                {label}
                {key === "file" ? (
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    disabled={view}
                    onChange={(e) =>
                      setData({ ...data, file: e.target.files?.[0] || null })
                    }
                  />
                ) : ["description", "body", "subjects"].includes(key) ? (
                  <textarea
                    disabled={view}
                    rows="3"
                    value={data[key] || ""}
                    onChange={(e) =>
                      setData({ ...data, [key]: e.target.value })
                    }
                  />
                ) : key === "status" ||
                  key === "priority" ||
                  key === "audience" ? (
                  <select
                    disabled={view}
                    value={
                      data[key] ||
                      (key === "status"
                        ? "Active"
                        : key === "priority"
                          ? "General"
                          : "Everyone")
                    }
                    onChange={(e) =>
                      setData({ ...data, [key]: e.target.value })
                    }
                  >
                    {(key === "status"
                      ? config.type === "assignments"
                        ? ["Active", "Upcoming", "Inactive"]
                        : ["Active", "Inactive"]
                      : key === "priority"
                        ? ["General", "Important", "Update"]
                        : ["Everyone", "Students", "Faculty"]
                    ).map((x) => (
                      <option>{x}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    list={
                      key === "department"
                        ? "departments"
                        : key === "course"
                          ? "courses"
                          : undefined
                    }
                    disabled={view}
                    required={
                      (config.type === "students" && key === "className") ||
                      (!(
                        config.type === "feestructures" && key === "semester"
                      ) &&
                        ![
                          "phone",
                          "room",
                          "file",
                          "password",
                          "hod",
                          "className",
                          "dueDate",
                          "description",
                        ].includes(key) &&
                        !(
                          config.type === "assignments" && key === "department"
                        ))
                    }
                    minLength={key === "password" ? 8 : undefined}
                    type={
                      key === "email"
                        ? "email"
                        : key === "dueDate" || key === "date"
                          ? "date"
                          : key === "totalFee" ||
                              key === "paid" ||
                              key === "credits"
                            ? "number"
                            : "text"
                    }
                    value={data[key] ?? ""}
                    onChange={(e) =>
                      setData({ ...data, [key]: e.target.value })
                    }
                  />
                )}
              </label>
            ))}
          {config.type === "faculty" && !initial._id && (
            <div className="span-2">
              <b>Classes this faculty teaches</b>
              <p>
                Faculty see students, attendance, timetable and results only for
                these classes. You can change them later in Class Subjects.
              </p>
              {(data.teaching || [{}]).map((t, i, rows) => (
                <div className="form-grid" key={i}>
                  {[
                    ["className", "Class (e.g. CSE-5A)"],
                    ["name", "Subject"],
                    ["semester", "Semester (1-12)"],
                  ].map(([k, l]) => (
                    <label key={k}>
                      {l}
                      <input
                        value={t[k] || ""}
                        onChange={(e) =>
                          setData({
                            ...data,
                            teaching: rows.map((r, j) =>
                              j === i ? { ...r, [k]: e.target.value } : r,
                            ),
                          })
                        }
                      />
                    </label>
                  ))}
                </div>
              ))}
              <button
                type="button"
                className="btn btn-light"
                onClick={() =>
                  setData({
                    ...data,
                    teaching: [...(data.teaching || [{}]), {}],
                  })
                }
              >
                Add another class
              </button>
            </div>
          )}
          <datalist id="courses">
            {courses.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <datalist id="departments">
            {departments.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-light" onClick={close}>
            Cancel
          </button>
          {!view && <button className="btn btn-primary">Save record</button>}
        </div>
      </form>
    </div>
  );
}
export function IdCards({ auth, notify }) {
  const req = useApi(auth);
  const [students, setStudents] = useState([]);
  const [selected, setSelected] = useState("");
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    req("/resources/students")
      .then((d) => {
        setStudents(d);
        if (d[0]) setSelected(d[0]._id);
      })
      .catch((e) => notify(e.message));
  }, []);
  const s = students.find((x) => x._id === selected);
  return (
    <>
      <PageHeading
        eyebrow="STUDENT SERVICES"
        title="Student ID Cards"
        sub="Generate and manage student identity cards."
        action={
          <button className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={16} /> Print ID Card
          </button>
        }
      />
      <div className="id-layout">
        <section className="panel id-controls">
          <h3>Find a student</h3>
          <label>
            Select student
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
            >
              {students.map((x) => (
                <option value={x._id}>
                  {x.name} · {x.rollNo}
                </option>
              ))}
            </select>
          </label>
          <label>
            Card layout
            <select
              value={compact ? "compact" : "standard"}
              onChange={(e) => setCompact(e.target.value === "compact")}
            >
              <option value="standard">Standard card</option>
              <option value="compact">Compact card</option>
            </select>
          </label>
        </section>
        <section className="id-preview">
          <div className={"student-id " + (compact ? "compact-id" : "")}>
            <div className="id-top">
              <GraduationCap /> <b>CampusFlow</b>
              <span>{auth.user.college?.name}</span>
            </div>
            <div className="id-body">
              <div className="id-photo">
                {s?.photo ? (
                  <img src={s.photo} alt="" />
                ) : (
                  s?.name?.slice(0, 1) || "S"
                )}
              </div>
              <div>
                <h2>{s?.name || "Student Name"}</h2>
                <b>
                  {s?.course || "B.Tech"} · {s?.department || "Department"}
                </b>
                <p>Roll No: {s?.rollNo || "—"}</p>
                <p>Semester: {s?.semester || "—"}</p>
              </div>
            </div>
            <div className="id-bottom">
              <span>LEARN · GROW · ACHIEVE</span>
              <div className="barcode">▥▥▥▥▥▥▥▥▥▥</div>
            </div>
          </div>
          <p className="id-caption">
            Live ID card preview · Print-ready layout
          </p>
        </section>
        <section className="panel id-details">
          <h3>Student details</h3>
          {[
            ["Name", s?.name],
            ["Roll number", s?.rollNo],
            ["Department", s?.department],
            ["Course", s?.course],
            ["Semester", s?.semester],
            ["Status", s?.status],
          ].map(([k, v]) => (
            <div className="detail-line">
              <span>{k}</span>
              <b>{v || "—"}</b>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
export function AccessDenied() {
  return (
    <div className="panel" style={{ padding: 32 }}>
      <h2>Access restricted</h2>
      <p>
        Your account does not have permission to access this section. Contact
        your college administrator if you need access.
      </p>
    </div>
  );
}
export function SettingsPage({ auth }) {
  return (
    <>
      <PageHeading
        eyebrow="PREFERENCES"
        title="Settings"
        sub="Manage your CampusFlow account and workspace preferences."
      />
      <div className="settings-grid">
        {auth.user.role === "superadmin" && <MaintenancePanel auth={auth} />}
        {auth.user.role !== "superadmin" && <ChangePassword auth={auth} />}
        <section className="panel settings-panel">
          <div className="setting-icon">
            <UserRound />
          </div>
          <h3>Profile information</h3>
          <p>Signed in as {auth.user.name}</p>
          <div className="detail-line">
            <span>Name</span>
            <b>{auth.user.name}</b>
          </div>
          <div className="detail-line">
            <span>Email</span>
            <b>{auth.user.email}</b>
          </div>
          <div className="detail-line">
            <span>Role</span>
            <b>{auth.user.role}</b>
          </div>
          <div className="detail-line">
            <span>College</span>
            <b>{auth.user.college?.name || "Platform"}</b>
          </div>
        </section>
      </div>
    </>
  );
}

export function ChangePassword({ auth }) {
  const req = useApi(auth);
  const [v, setV] = useState({ current: "", next: "" });
  const [msg, setMsg] = useState("");
  return (
    <form
      className="panel settings-panel auth-form"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          const d = await req("/auth/change-password", {
            method: "POST",
            body: JSON.stringify(v),
          });
          await ask(d.message + " Sign in again.", [], "OK");
          localStorage.removeItem("cf-auth");
          location.assign("/login");
        } catch (x) {
          setMsg(x.message);
        }
      }}
    >
      <h3>Change password</h3>
      {[
        ["current", "Current password"],
        ["next", "New password (8+ characters)"],
      ].map(([k, l]) => (
        <label key={k}>
          {l}
          <input
            type="password"
            required
            value={v[k]}
            onChange={(e) => setV({ ...v, [k]: e.target.value })}
          />
        </label>
      ))}
      <button className="btn btn-primary">Update password</button>
      <p>{msg}</p>
    </form>
  );
}

export function FirstPassword({ auth, login, logout }) {
  const req = useApi(auth);
  const [v, setV] = useState({ current: "", next: "", confirm: "" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (v.next !== v.confirm) return setMsg("The new passwords do not match.");
    setBusy(true);
    try {
      const d = await req("/auth/change-password", {
        method: "POST",
        body: JSON.stringify(v),
      });
      login({ token: d.token, user: d.user });
    } catch (x) {
      setMsg(x.message);
      setBusy(false);
    }
  };
  return (
    <div style={{ maxWidth: 420, margin: "48px auto", padding: 16 }}>
      <form className="panel settings-panel auth-form" onSubmit={submit}>
        <h2>Set your password</h2>
        <p>
          Signed in as {auth.user.email}. Choose your own password to open your{" "}
          {auth.user.role === "admin" ? "college" : auth.user.role} workspace.
        </p>
        {[
          ["current", "Temporary password"],
          ["next", "New password (8+ characters)"],
          ["confirm", "Confirm new password"],
        ].map(([k, l]) => (
          <label key={k}>
            {l}
            <input
              type="password"
              required
              minLength={k === "current" ? undefined : 8}
              value={v[k]}
              onChange={(e) => setV({ ...v, [k]: e.target.value })}
            />
          </label>
        ))}
        <button className="btn btn-primary full" disabled={busy}>
          {busy ? "Saving..." : "Save and continue"}
        </button>
        <p role="alert">{msg}</p>
        <button type="button" className="btn btn-light" onClick={logout}>
          Sign out
        </button>
      </form>
    </div>
  );
}
