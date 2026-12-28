import { lazy, Suspense } from "react";
import { Loading } from "./ui.jsx";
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

import { createRoot } from "react-dom/client";
import { MaintenanceGate } from "./maintenance.jsx";

import "./style.css";

import { useApi, API, configs } from "./shared.jsx";
import { Public } from "./auth.jsx";
import { SuperRouter, Colleges } from "./platform.jsx";
import {
  CollegeDashboard,
  ResourcePage,
  IdCards,
  AccessDenied,
  SettingsPage,
  FirstPassword,
} from "./college.jsx";
import "./design.css";
import "./enhance.js";
const navCollege = [
  ["Dashboard", LayoutDashboard, "/dashboard"],
  ["Students", Users, "/students"],
  ["Faculty", UserRound, "/faculty"],
  ["Departments", Building2, "/departments"],
  ["Courses", BookOpen, "/courses"],
  ["Class Subjects", BookOpen, "/subjects"],
  ["Fee Structure", IndianRupee, "/feestructures"],
  ["Attendance", CalendarCheck, "/attendance"],
  ["Assignments", ClipboardList, "/assignments"],
  ["Notices", Megaphone, "/notices"],
  ["Fee Records", Wallet, "/fees"],
  ["Timetable", CalendarDays, "/timetable"],
  ["Student ID Cards", IdCard, "/id-cards"],
  ["Submissions", FileText, "/submissions"],
  ["Staff & Import", ShieldCheck, "/staff"],
  ["Marks Upload", FileText, "/marks"],
  ["Results", ChartNoAxesCombined, "/results"],
  ["Settings", Settings, "/settings"],
];
const navFaculty = [
  ["Dashboard", LayoutDashboard, "/dashboard"],
  ["Students", Users, "/students"],
  ["Assignments", ClipboardList, "/assignments"],
  ["Attendance", CalendarCheck, "/attendance"],
  ["Notices", Megaphone, "/notices"],
  ["Timetable", CalendarDays, "/timetable"],
  ["Submissions", FileText, "/submissions"],
  ["Marks Upload", FileText, "/marks"],
  ["Results", ChartNoAxesCombined, "/results"],
  ["Settings", Settings, "/settings"],
];
const navStudent = [
  ["Dashboard", LayoutDashboard, "/dashboard"],
  ["Assignments", ClipboardList, "/assignments"],
  ["Notices", Megaphone, "/notices"],
  ["Timetable", CalendarDays, "/timetable"],
  ["Attendance", CalendarCheck, "/attendance"],
  ["Fee Records", Wallet, "/fees"],
  ["Submissions", FileText, "/submissions"],
  ["Results", ChartNoAxesCombined, "/results"],
  ["My Profile", UserRound, "/profile"],
  ["Settings", Settings, "/settings"],
];
const navSuper = [
  ["Dashboard", LayoutDashboard, "/dashboard"],
  ["Colleges", Building2, "/colleges"],
  ["Users", Users, "/users"],
  ["Settings", Settings, "/settings"],
];
const Attendance = lazy(() =>
  import("./academic.jsx").then((m) => ({ default: m.Attendance })),
);
const MyAttendance = lazy(() =>
  import("./academic.jsx").then((m) => ({ default: m.MyAttendance })),
);
const WeeklyTimetable = lazy(() =>
  import("./timetable.jsx").then((m) => ({ default: m.WeeklyTimetable })),
);
const StudentResults = lazy(() =>
  import("./results.jsx").then((m) => ({ default: m.StudentResults })),
);
const StaffPage = lazy(() =>
  import("./staff.jsx").then((m) => ({ default: m.StaffPage })),
);
const MarksPage = lazy(() =>
  import("./marks.jsx").then((m) => ({ default: m.MarksPage })),
);
export function App() {
  const [auth, setAuth] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("cf-auth"));
    } catch {
      return null;
    }
  });
  const [page, setPage] = useState("/");
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [toast, setToast] = useState("");
  const [refresh, setRefresh] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    setPage(location.pathname);
  }, [location]);
  const notify = (m) => {
    setToast(m);
    setTimeout(() => setToast(""), 3000);
  };
  useEffect(() => {
    const h = (e) => notify(e.detail);
    addEventListener("cf-toast", h);
    return () => removeEventListener("cf-toast", h);
  }, []);
  const logout = () => {
    localStorage.removeItem("cf-auth");
    setAuth(null);
    navigate("/login");
  };
  const login = (data) => {
    localStorage.setItem("cf-auth", JSON.stringify(data));
    setAuth(data);
    navigate("/dashboard");
  };
  const updateUser = (user) => {
    const next = { ...auth, user };
    localStorage.setItem("cf-auth", JSON.stringify(next));
    setAuth(next);
  };
  const profile = (
    <Profile
      auth={auth}
      req={auth && useApi(auth)}
      notify={notify}
      onUser={updateUser}
    />
  );
  return (
    <>
      {!auth ? (
        <Public login={login} notify={notify} />
      ) : auth.user.mustChange ? (
        <FirstPassword auth={auth} login={login} logout={logout} />
      ) : (
        <div className="app-shell">
          <Sidebar
            auth={auth}
            page={location.pathname}
            navigate={navigate}
            collapsed={collapsed}
            mobile={mobile}
            close={() => setMobile(false)}
            logout={logout}
          />
          <main className={"main " + (collapsed ? "wide" : "")}>
            <Topbar
              auth={auth}
              navigate={navigate}
              toggle={() => setCollapsed(!collapsed)}
              openMobile={() => setMobile(true)}
              logout={logout}
            />
            <div className="page-wrap">
              {location.pathname === "/profile" && !auth.user.mustChange ? (
                profile
              ) : auth.user.role === "superadmin" ? (
                <SuperRouter
                  page={location.pathname}
                  auth={auth}
                  notify={notify}
                  refresh={refresh}
                  bump={() => setRefresh((x) => x + 1)}
                />
              ) : (
                <CollegeRouter
                  page={location.pathname}
                  auth={auth}
                  notify={notify}
                  refresh={refresh}
                  bump={() => setRefresh((x) => x + 1)}
                />
              )}
            </div>
          </main>
        </div>
      )}
      {toast && (
        <div className="toast">
          <CheckCircle2 size={17} />
          {toast}
        </div>
      )}
    </>
  );
}
export function Sidebar({
  auth,
  page,
  navigate,
  collapsed,
  mobile,
  close,
  logout,
}) {
  const superRole = auth.user.role === "superadmin";
  const role = auth.user.role;
  const items = superRole
    ? navSuper
    : role === "faculty"
      ? navFaculty
      : role === "student"
        ? navStudent
        : role === "staff"
          ? [
              ["Home", LayoutDashboard, "/dashboard"],
              ...navCollege.filter((x) =>
                auth.user.permissions?.includes(x[2].slice(1) + ".view"),
              ),
            ]
          : navCollege;
  return (
    <>
      <div
        className={"mobile-scrim " + (mobile ? "show" : "")}
        onClick={close}
      />
      <aside
        className={
          "sidebar " +
          (collapsed ? "collapsed" : "") +
          (mobile ? " mobile-open" : "")
        }
      >
        <div className="brand">
          <span className="brand-mark">
            <GraduationCap size={25} />
          </span>
          {!collapsed && (
            <span>
              Campus<span>Flow</span>
            </span>
          )}
          <button className="mobile-close" onClick={close}>
            <X />
          </button>
        </div>
        <div className="side-scroll">
          <div className="nav-label">
            {!collapsed && (superRole ? "PLATFORM" : "WORKSPACE")}
          </div>
          {items.map(([label, Icon, path]) => (
            <button
              key={path}
              className={"nav-link " + (page === path ? "active" : "")}
              title={collapsed ? label : ""}
              onClick={() => {
                navigate(path);
                close();
              }}
            >
              <Icon size={18} />
              {!collapsed && <span>{label}</span>}
            </button>
          ))}
        </div>
        <div className="side-profile">
          <Avatar user={auth.user} />
          {!collapsed && (
            <div>
              <b>
                {superRole
                  ? "Super Admin"
                  : role === "faculty"
                    ? "Faculty"
                    : role === "student"
                      ? "Student"
                      : role === "staff"
                        ? "Staff"
                        : "College Admin"}
              </b>
              <small>{auth.user.college?.name || "Platform Control"}</small>
            </div>
          )}
        </div>
        <button className="logout-link" onClick={logout}>
          <LogOut size={17} />
          {!collapsed && "Sign out"}
        </button>
      </aside>
    </>
  );
}
const Avatar = ({ user, small }) =>
  user.photo ? (
    <img
      className={"avatar" + (small ? " small" : "")}
      src={user.photo}
      alt=""
    />
  ) : (
    <div className={"avatar" + (small ? " small" : "")}>
      {user.name?.slice(0, 2).toUpperCase()}
    </div>
  );
export function Topbar({ auth, navigate, toggle, openMobile, logout }) {
  const [open, setOpen] = useState(false);
  const go = (path) => {
    setOpen(false);
    navigate(path);
  };
  return (
    <header className="topbar">
      <button className="icon-btn" onClick={openMobile}>
        <Menu size={19} />
      </button>
      <button className="icon-btn desktop-toggle" onClick={toggle}>
        <PanelLeftClose size={18} />
      </button>
      <div className="college-switch">
        <b>{auth.user.college?.name || "CampusFlow Platform"}</b>
      </div>
      <div className="top-spacer" />
      <div
        className="profile-wrap"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
        }}
      >
        <button
          className="profile-btn"
          aria-expanded={open}
          onClick={(e) => {
            e.currentTarget.focus();
            setOpen(!open);
          }}
        >
          <Avatar user={auth.user} small />
          <span>{auth.user.name}</span>
          <ChevronDown size={13} />
        </button>
        {open && (
          <div className="profile-menu">
            <button onClick={() => go("/profile")}>
              <UserRound size={15} />
              My profile
            </button>
            <button onClick={() => go("/settings")}>
              <Settings size={15} />
              Settings
            </button>
            <button onClick={logout}>
              <LogOut size={15} />
              Sign out
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
export function CollegeRouter({ page, auth, notify, refresh, bump }) {
  const role = auth.user.role;
  if (
    role === "staff" &&
    !["/settings", "/profile"].includes(page) &&
    !auth.user.permissions?.includes(page.slice(1) + ".view")
  )
    return <StaffPage auth={auth} />;
  if (page === "/results" && role === "student")
    return <StudentResults auth={auth} />;
  if (page === "/dashboard") return <CollegeDashboard auth={auth} />;
  if (page === "/attendance" && (role === "admin" || role === "faculty"))
    return <Attendance req={useApi(auth)} notify={notify} />;
  if (page === "/attendance" && role === "student")
    return <MyAttendance req={useApi(auth)} notify={notify} />;
  if (page === "/id-cards" && role === "admin") return <IdCards auth={auth} />;
  if (page === "/settings") return <SettingsPage auth={auth} />;
  if (page === "/timetable")
    return <WeeklyTimetable auth={auth} req={useApi(auth)} notify={notify} />;
  if (page === "/submissions")
    return (
      <Submissions auth={auth} api={API} req={useApi(auth)} notify={notify} />
    );
  if (page === "/staff" && role === "admin") return <StaffPage auth={auth} />;
  if (page === "/marks" && ["admin", "faculty"].includes(role))
    return <MarksPage auth={auth} notify={notify} />;
  const key = Object.keys(configs).find((k) => "/" + k === page);
  if (key) {
    if (
      role === "student" &&
      !["assignments", "notices", "timetable", "fees", "results"].includes(key)
    )
      return <AccessDenied />;
    if (
      role === "faculty" &&
      !["students", "assignments", "notices", "timetable", "results"].includes(
        key,
      )
    )
      return <AccessDenied />;
    return (
      <ResourcePage
        key={key}
        config={configs[key]}
        auth={auth}
        notify={notify}
        refresh={refresh}
        bump={bump}
      />
    );
  }
  return <CollegeDashboard auth={auth} />;
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <MaintenanceGate>
      <Suspense fallback={<Loading />}>
        <App />
      </Suspense>
    </MaintenanceGate>
  </BrowserRouter>,
);
