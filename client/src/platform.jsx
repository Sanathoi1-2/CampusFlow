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
import {
  ask,
  showCredentials,
  useApi,
  PageHeading,
  StatCard,
  Status,
  Empty,
} from "./shared.jsx";
import { SettingsPage } from "./college.jsx";
export function SuperRouter({ page, auth, notify, refresh, bump }) {
  if (page === "/dashboard" || page === "/analytics")
    return <SuperDashboard auth={auth} />;
  if (page === "/colleges")
    return (
      <Colleges auth={auth} notify={notify} refresh={refresh} bump={bump} />
    );
  if (page === "/users") return <UsersPage auth={auth} />;
  return <SettingsPage auth={auth} />;
}
export function Colleges({ auth, notify, refresh, bump }) {
  const req = useApi(auth);
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const load = () => {
    req("/colleges")
      .then(setItems)
      .catch((e) => notify(e.message));
  };
  useEffect(load, [refresh]);
  const save = async (d) => {
    try {
      let result;
      if (modal._id)
        result = await req("/colleges/" + modal._id, {
          method: "PATCH",
          body: JSON.stringify(d),
        });
      else
        result = await req("/colleges", {
          method: "POST",
          body: JSON.stringify(d),
        });
      if (result?.account) showCredentials(result.account);
      notify("College saved successfully");
      setModal(null);
      load();
      bump();
    } catch (e) {
      notify(e.message);
    }
  };
  const remove = async (id) => {
    if (
      !(await ask(
        "Deactivate this college? Its users cannot sign in. Records are kept.",
      ))
    )
      return;
    try {
      await req("/colleges/" + id, { method: "DELETE" });
      notify("College deactivated");
      load();
    } catch (e) {
      notify(e.message);
    }
  };
  const filtered = items.filter((x) =>
    JSON.stringify(x).toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <PageHeading
        eyebrow="PLATFORM CONTROL"
        title="College Management"
        sub="Manage and monitor all registered colleges."
        action={
          <button className="btn btn-primary" onClick={() => setModal({})}>
            <Plus size={17} /> Add College
          </button>
        }
      />
      <div className="stats-grid">
        <StatCard
          icon={Building2}
          label="Total Colleges"
          value={items.length}
        />
        <StatCard
          icon={CheckCircle2}
          label="Active Colleges"
          value={items.filter((x) => x.status === "Active").length}
          color="green"
        />
        <StatCard
          icon={ShieldCheck}
          label="Inactive Colleges"
          value={items.filter((x) => x.status !== "Active").length}
          color="orange"
        />
      </div>
      <section className="panel table-panel">
        <div className="table-toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              placeholder="Search colleges..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <span className="result-count">{filtered.length} colleges</span>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>College name</th>
                <th>Location</th>
                <th>College code</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c, i) => (
                <tr>
                  <td>{i + 1}</td>
                  <td>
                    <b>{c.name}</b>
                  </td>
                  <td>
                    <MapPin size={13} className="inline-icon" />
                    {c.location || "—"}
                  </td>
                  <td>{c.code}</td>
                  <td>
                    <Status value={c.status} />
                  </td>
                  <td>
                    <div className="row-actions">
                      <button onClick={() => setModal(c)}>
                        <Pencil size={15} />
                      </button>
                      <button className="danger" onClick={() => remove(c._id)}>
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && <Empty text="No colleges found." />}
        </div>
        <div className="table-footer">Showing {filtered.length} colleges</div>
      </section>
      {modal && (
        <CollegeModal
          initial={modal}
          close={() => setModal(null)}
          save={save}
        />
      )}
    </>
  );
}
export function CollegeModal({ initial, close, save }) {
  const [v, setV] = useState({ ...initial });
  return (
    <div className="modal-backdrop">
      <form
        className="modal"
        onSubmit={(e) => {
          e.preventDefault();
          save(v);
        }}
      >
        <div className="modal-head">
          <div>
            <h2>{initial._id ? "Edit college" : "Add college"}</h2>
            <p>College information and platform status.</p>
          </div>
          <button type="button" className="icon-btn" onClick={close}>
            <X />
          </button>
        </div>
        <div className="form-grid">
          {[
            ["name", "College name"],
            ["location", "Location"],
            ["code", "College code"],
            ["email", "Contact email"],
            ["phone", "Phone"],
            ["adminName", "New admin name (optional)"],
            ["adminEmail", "New admin email (optional)"],
            ["adminPassword", "New admin password (blank = auto)"],
          ].map(([k, l]) => (
            <label>
              {l}
              <input
                required={["name", "code"].includes(k)}
                type={k === "adminEmail" ? "email" : "text"}
                value={v[k] || ""}
                onChange={(e) => setV({ ...v, [k]: e.target.value })}
              />
            </label>
          ))}
          <label>
            Status
            <select
              value={v.status || "Active"}
              onChange={(e) => setV({ ...v, status: e.target.value })}
            >
              <option>Pending</option>
              <option>Active</option>
              <option>Inactive</option>
            </select>
          </label>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-light" onClick={close}>
            Cancel
          </button>
          <button className="btn btn-primary">Save college</button>
        </div>
      </form>
    </div>
  );
}
export function SuperDashboard({ auth }) {
  const req = useApi(auth);
  const [data, setData] = useState(null);
  useEffect(() => {
    req("/dashboard")
      .then(setData)
      .catch(() => {});
  }, []);
  const s = data?.stats || {};
  return (
    <>
      <div className="welcome-banner super-banner">
        <div>
          <span className="eyebrow">PLATFORM OVERVIEW</span>
          <h1>Welcome, Super Admin!</h1>
          <p>Here’s what’s happening across CampusFlow today.</p>
        </div>
        <div className="banner-art">
          <Building2 size={88} />
          <ShieldCheck size={34} />
        </div>
      </div>
      <div className="stats-grid">
        <StatCard icon={Building2} label="Total Colleges" value={s.colleges} />
        <StatCard
          icon={Users}
          label="Total Students"
          value={s.students?.toLocaleString()}
          color="blue"
        />
        <StatCard
          icon={UserRound}
          label="Total Faculty"
          value={s.faculty?.toLocaleString()}
          color="green"
        />
        <StatCard
          icon={ChartNoAxesCombined}
          label="Active Colleges"
          value={s.active}
          color="orange"
        />
      </div>
      <div className="dashboard-grid">
        <section className="panel activity-panel">
          <div className="panel-heading">
            <h3>Recent activity</h3>
          </div>
          {(data?.recent || []).slice(0, 5).map((x, i) => (
            <div className="activity-row">
              <span className="activity-icon c0">
                <Building2 />
              </span>
              <div>
                <b>{x.name}</b>
                <small>{x.location || "College registered"}</small>
              </div>
              <time>{new Date(x.createdAt).toLocaleDateString()}</time>
            </div>
          ))}
          {!data?.recent?.length && (
            <Empty text="New college registrations will appear here." />
          )}
        </section>
      </div>
    </>
  );
}
export function UsersPage({ auth }) {
  const req = useApi(auth);
  const [users, setUsers] = useState([]);
  useEffect(() => {
    req("/users")
      .then(setUsers)
      .catch(() => {});
  }, []);
  return (
    <>
      <PageHeading
        eyebrow="PLATFORM CONTROL"
        title="Platform Users"
        sub="Administrator accounts across the platform."
      />
      <section className="panel table-panel">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>College</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr>
                  <td>
                    <b>{u.name}</b>
                  </td>
                  <td>{u.email}</td>
                  <td>
                    <Status value={u.role} />
                  </td>
                  <td>{u.college?.name || "Platform"}</td>
                  <td>
                    <Status value={u.active ? "Active" : "Inactive"} />
                    {u.role === "admin" && (
                      <button
                        className="btn btn-light"
                        onClick={async () => {
                          if (!(await ask("Reset this password?"))) return;
                          try {
                            const d = await req(
                              `/users/${u._id}/reset-password`,
                              { method: "POST" },
                            );
                            showCredentials(d.account);
                          } catch (e) {
                            ask(e.message, [], "OK");
                          }
                        }}
                      >
                        Reset password
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
