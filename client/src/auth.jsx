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
import { API } from "./shared.jsx";
import Recover from "./recover.jsx";
export function Public({ login, notify }) {
  const [mode, setMode] = useState(
    location.pathname === "/login" ? "login" : "none",
  );
  const [role, setRole] = useState("admin");
  const [form, setForm] = useState({ email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await fetch(API + "/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, expectedRole: role }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.message);
      login(d);
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="public-page">
      <header className="public-nav">
        <div className="brand dark">
          <span className="brand-mark">
            <GraduationCap />
          </span>
          Campus<span>Flow</span>
        </div>
        <nav>
          <a href="#home">Home</a>
          <a href="#features">Features</a>
          <a href="#about">About</a>
          <a href="#contact">Contact</a>
        </nav>
        <div>
          <button className="btn btn-light" onClick={() => setMode("login")}>
            Sign in
          </button>
          <button
            className="btn btn-primary"
            onClick={() => setMode("register")}
          >
            Get Started <ArrowRight size={15} />
          </button>
        </div>
      </header>
      <section className="hero" id="home">
        <div className="hero-copy">
          <span className="eyebrow">
            <i /> SMART · SECURE · SCALABLE
          </span>
          <h1>
            A smarter way to <em>manage campus life.</em>
          </h1>
          <p>
            Connect colleges, faculty and students with a modern and easy-to-use
            Student Management System.
          </p>
          <div className="hero-actions">
            <button
              className="btn btn-primary"
              onClick={() => setMode("register")}
            >
              Get started <ArrowRight size={16} />
            </button>
            <a className="btn btn-outline" href="#features">
              Explore platform
            </a>
          </div>
        </div>
        <div className="hero-visual">
          <div className="mock-window">
            <div className="mock-sidebar">
              <div className="mock-brand">
                <GraduationCap /> CampusFlow
              </div>
              {[
                "Dashboard",
                "Students",
                "Faculty",
                "Courses",
                "Attendance",
                "Assignments",
                "Notices",
              ].map((x, i) => (
                <div className={i === 0 ? "mock-active" : "mock-nav"} key={x}>
                  <span>{["⌂", "♙", "♧", "▤", "◷", "▣", "◈"][i]}</span>
                  {x}
                </div>
              ))}
            </div>
            <div className="mock-content">
              <div className="mock-top">
                Search anything... <span>● SA</span>
              </div>
              <h3>Welcome back, Admin!</h3>
              <p>Here's what's happening at your college today.</p>
              <div className="mock-stats">
                <i>
                  1,250<small>Total Students</small>
                </i>
                <i>
                  120<small>Faculty Members</small>
                </i>
                <i>
                  45<small>Courses</small>
                </i>
                <i>
                  92%<small>Attendance</small>
                </i>
              </div>
              <div className="mock-chart">
                <b>College Overview</b>
                <svg viewBox="0 0 420 130">
                  <path
                    d="M0 110 C40 80 55 95 90 65 S145 100 180 70 S230 95 270 45 S330 75 370 25 S400 35 420 15"
                    fill="none"
                    stroke="#6844f5"
                    strokeWidth="3"
                  />
                  <path
                    d="M0 110 C40 80 55 95 90 65 S145 100 180 70 S230 95 270 45 S330 75 370 25 S400 35 420 15 V130 H0Z"
                    fill="url(#g)"
                    opacity=".2"
                  />
                  <defs>
                    <linearGradient id="g">
                      <stop stopColor="#6844f5" />
                      <stop offset="1" stopColor="#fff" />
                    </linearGradient>
                  </defs>
                </svg>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section className="feature-strip" id="features">
        <div>
          <Users />
          <b>Student Management</b>
          <small>One source of truth</small>
        </div>
        <div>
          <BookOpen />
          <b>Academic Operations</b>
          <small>All in one workspace</small>
        </div>
        <div>
          <ShieldCheck />
          <b>Role-based Access</b>
          <small>Secure by design</small>
        </div>
        <div>
          <ChartNoAxesCombined />
          <b>Connected Campus</b>
          <small>Clear insights</small>
        </div>
      </section>
      <section className="feature-section" id="about">
        <div>
          <span className="eyebrow">POWERFUL FEATURES</span>
          <h2>
            Everything your campus <em>needs.</em>
          </h2>
          <p>
            From managing students to tracking attendance, CampusFlow brings
            essential academic tools together in one connected platform.
          </p>
        </div>
        <div className="feature-grid">
          {[
            ["Students & Faculty", Users],
            ["Timetable Management", CalendarDays],
            ["Attendance Tracking", CalendarCheck],
            ["Notices & Announcements", Megaphone],
            ["Assignments", ClipboardList],
            ["Fee Records", Wallet],
            ["Student ID Cards", IdCard],
            ["Multi-college Control", Building2],
          ].map(([x, I]) => (
            <div key={x}>
              <I />
              <b>{x}</b>
            </div>
          ))}
        </div>
      </section>
      <section className="how">
        <h2>How it works</h2>
        <div>
          <article>
            <b>01</b>
            <strong>Register your college</strong>
            <p>Set up your institution on CampusFlow.</p>
          </article>
          <ArrowRight />
          <article>
            <b>02</b>
            <strong>Manage your campus</strong>
            <p>Add people, organize academics and records.</p>
          </article>
          <ArrowRight />
          <article>
            <b>03</b>
            <strong>Grow together</strong>
            <p>Build a connected academic community.</p>
          </article>
        </div>
      </section>
      <footer id="contact">
        <div className="brand">
          <GraduationCap /> CampusFlow
        </div>
        <span>One platform. Multiple colleges.</span>
        <small>© 2026 CampusFlow. All rights reserved.</small>
      </footer>
      {mode !== "none" && (
        <div className="auth-overlay">
          <div className="auth-card">
            <button className="auth-close" onClick={() => setMode("none")}>
              <X />
            </button>
            <div className="auth-art">
              <div className="brand">
                <GraduationCap /> CampusFlow
              </div>
              <div className="art-copy">
                <h2>
                  {mode === "login" || mode === "forgot"
                    ? "Welcome back!"
                    : "Bring your college to CampusFlow."}
                </h2>
                <p>
                  {mode === "login" || mode === "forgot"
                    ? "Sign in to continue your academic journey."
                    : "A smarter, simpler way to manage your campus."}
                </p>
              </div>
              <div className="cap-illustration">
                <GraduationCap size={100} />
                <BookOpen size={65} />
              </div>
            </div>
            <div className="auth-form">
              <h2>
                {{
                  login: "Sign in",
                  forgot: "Reset your password",
                  verify: "Verify your email",
                }[mode] || "Register your college"}
              </h2>
              <p>
                {{
                  login: "Access your CampusFlow account",
                  forgot:
                    "Get a 6-digit code by email, then choose a new password.",
                  verify: "Enter the code sent to your college email.",
                }[mode] || "Start your institution’s CampusFlow workspace"}
              </p>
              {mode === "forgot" || mode === "verify" ? (
                <Recover
                  api={API}
                  type={mode}
                  notify={notify}
                  back={() => setMode("login")}
                />
              ) : mode === "login" ? (
                <form onSubmit={submit}>
                  <div className="role-tabs">
                    {["student", "faculty", "admin"].map((x) => (
                      <button
                        type="button"
                        className={role === x ? "selected" : ""}
                        onClick={() => setRole(x)}
                        key={x}
                      >
                        {x}
                      </button>
                    ))}
                  </div>
                  <label>
                    Email address
                    <input
                      required
                      type="email"
                      value={form.email}
                      onChange={(e) =>
                        setForm({ ...form, email: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    Password
                    <span className="password-field">
                      <input
                        required
                        type={show ? "text" : "password"}
                        value={form.password}
                        onChange={(e) =>
                          setForm({ ...form, password: e.target.value })
                        }
                      />
                      <button type="button" onClick={() => setShow(!show)}>
                        {show ? "Hide" : "Show"}
                      </button>
                    </span>
                  </label>
                  <button className="btn btn-primary full" disabled={busy}>
                    {busy ? "Signing in..." : "Sign in"}{" "}
                    <ArrowRight size={16} />
                  </button>
                  <p className="switch-auth">
                    <a onClick={() => setMode("forgot")}>Forgot password?</a> ·{" "}
                    <a onClick={() => setMode("verify")}>
                      Verify college email
                    </a>
                  </p>
                  <p className="switch-auth">
                    New to CampusFlow?{" "}
                    <a onClick={() => setMode("register")}>
                      Register your college
                    </a>
                  </p>
                </form>
              ) : (
                <RegisterForm done={notify} back={() => setMode("verify")} />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export function RegisterForm({ done, back }) {
  const [v, setV] = useState({
    collegeName: "",
    location: "",
    name: "",
    email: "",
    password: "",
    confirm: "",
  });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (v.password !== v.confirm) return done("Passwords do not match.");
    setBusy(true);
    try {
      const r = await fetch(API + "/auth/register-college", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(v),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.message);
      done(
        "College registration submitted. It will be reviewed by CampusFlow. Enter the code sent to your email, then wait for approval.",
      );
      back();
    } catch (e) {
      done(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit}>
      {[
        ["collegeName", "College name"],
        ["location", "City, State"],
        ["name", "College contact name"],
        ["email", "Official contact email"],
        ["password", "Password (at least 8 characters)"],
        ["confirm", "Confirm password"],
      ].map(([k, l]) => (
        <label key={k}>
          {l}
          <input
            required
            type={
              k === "email"
                ? "email"
                : k === "password" || k === "confirm"
                  ? "password"
                  : "text"
            }
            minLength={k === "password" ? 8 : undefined}
            value={v[k]}
            onChange={(e) => setV({ ...v, [k]: e.target.value })}
          />
        </label>
      ))}
      <button className="btn btn-primary full" disabled={busy}>
        {busy ? "Submitting..." : "Create college account"}
      </button>
      <p className="switch-auth">
        <a onClick={back}>Back to sign in</a>
      </p>
    </form>
  );
}
