import { Loading } from "./ui.jsx";
import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Wrench } from "lucide-react";
import { API, useApi } from "./shared.jsx";

// Any API call that answers "under maintenance" switches the whole app to the maintenance page.
const nativeFetch = window.fetch.bind(window);
window.fetch = async (...args) => {
  const r = await nativeFetch(...args);
  if (r.status === 503)
    r.clone()
      .json()
      .then((d) => d.maintenance && dispatchEvent(new Event("cf-maintenance")))
      .catch(() => {});
  return r;
};
const stored = () => {
  try {
    return JSON.parse(localStorage.getItem("cf-auth"));
  } catch {
    return null;
  }
};
// Tabs share one sign-in. If another tab changes the account, reload so no tab shows the wrong dashboard.
const account = () => stored()?.user?.email || "";
let loaded = account();

export function MaintenanceGate({ children }) {
  const [info, setInfo] = useState(null),
    [switched, setSwitched] = useState(false);
  useEffect(() => {
    const h = (e) => {
      if (e.key === "cf-auth" && loaded && account() && account() !== loaded)
        setSwitched(true);
    };
    addEventListener("storage", h);
    return () => removeEventListener("storage", h);
  }, []);
  const { pathname, search } = useLocation();
  const [isSuper, setSuper] = useState(null);
  const token = stored()?.token || "";
  if (!switched) loaded = account();
  // Ask the server who this is; the stored role is not trusted.
  useEffect(() => {
    setSuper(null);
    if (!token) return setSuper(false);
    nativeFetch(API + "/auth/me", {
      headers: { Authorization: "Bearer " + token },
    })
      .then((r) => (r.ok ? r.json() : {}))
      .then(
        (d) => setSuper(d.user?.role === "superadmin"),
        () => setSuper(false),
      );
  }, [token, info?.on]);
  const load = () =>
    nativeFetch(API + "/maintenance")
      .then((r) => r.json())
      .then(setInfo)
      .catch(() => setInfo((i) => i || { on: false }));
  useEffect(() => {
    load();
    const t = setInterval(load, 10000);
    addEventListener("cf-maintenance", load);
    return () => {
      clearInterval(t);
      removeEventListener("cf-maintenance", load);
    };
  }, []);
  if (switched)
    return (
      <main className="maintenance">
        <section className="panel">
          <h1>Account changed</h1>
          <p>
            This browser is now signed in with a different account in another
            tab. To use two accounts at once, open one in a private window.
          </p>
          <button
            className="btn btn-primary"
            onClick={() => location.assign("/")}
          >
            Continue
          </button>
        </section>
      </main>
    );
  if (!info || (info.on && isSuper === null))
    return (
      <div className="maintenance">
        <Loading />
      </div>
    );
  if (!info.on || isSuper || (pathname === "/login" && search === "?super"))
    return children;
  return (
    <main className="maintenance">
      <section className="panel">
        <Wrench size={44} />
        <h1>Under Maintenance</h1>
        <p>
          {info.message ||
            "We’re currently performing scheduled maintenance. CampusFlow will be back shortly. Thank you for your patience."}
        </p>
        {info.until && (
          <p>
            Expected back: <b>{new Date(info.until).toLocaleString()}</b>
          </p>
        )}
        <p>
          System status: <b>Under maintenance</b>
        </p>
        <button className="btn btn-primary" onClick={load}>
          Check again
        </button>
      </section>
    </main>
  );
}

const toLocal = (d) =>
  d
    ? new Date(new Date(d) - new Date(d).getTimezoneOffset() * 6e4)
        .toISOString()
        .slice(0, 16)
    : "";
export function MaintenancePanel({ auth }) {
  const req = useApi(auth);
  const [v, setV] = useState(null),
    [ask, setAsk] = useState(null),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false);
  const fill = (d) => setV({ ...d, until: toLocal(d.until) });
  useEffect(() => {
    req("/maintenance")
      .then(fill)
      .catch((e) => setNote(e.message));
  }, []);
  const save = async (on) => {
    setBusy(true);
    setNote("");
    try {
      fill(
        await req("/maintenance", {
          method: "PUT",
          body: JSON.stringify({
            on,
            message: v.message,
            until: v.until ? new Date(v.until).toISOString() : "",
          }),
        }),
      );
      setNote(on ? "Maintenance mode is on." : "Maintenance mode is off.");
    } catch (e) {
      setNote(e.message);
    }
    setBusy(false);
    setAsk(null);
  };
  return (
    <section className="panel settings-panel maintenance-panel">
      <div className="setting-icon">
        <Wrench />
      </div>
      <h3>Maintenance mode</h3>
      {!v ? (
        <p>{note || "Loading…"}</p>
      ) : (
        <>
          <p>
            Status:{" "}
            <b>{v.on ? "On. Only Super Admin can use CampusFlow." : "Off"}</b>
          </p>
          <label>
            Message to users
            <textarea
              rows="3"
              maxLength="500"
              value={v.message}
              onChange={(e) => setV({ ...v, message: e.target.value })}
            />
          </label>
          <label>
            Expected end time (optional)
            <input
              type="datetime-local"
              value={v.until}
              onChange={(e) => setV({ ...v, until: e.target.value })}
            />
          </label>
          <button className="btn btn-primary" onClick={() => setAsk(!v.on)}>
            {v.on ? "Turn off" : "Turn on"}
          </button>
          {v.on && (
            <button
              className="btn btn-light"
              disabled={busy}
              onClick={() => save(true)}
            >
              Update message
            </button>
          )}
          {note && <p role="status">{note}</p>}
        </>
      )}
      {ask !== null && (
        <div className="modal-backdrop">
          <div className="panel confirm" role="dialog" aria-modal="true">
            <h3>
              {ask ? "Turn on maintenance mode?" : "Turn off maintenance mode?"}
            </h3>
            <p>
              {ask
                ? "Everyone except Super Admin will be blocked from their next request."
                : "All users will be able to use CampusFlow again."}
            </p>
            <button className="btn btn-light" onClick={() => setAsk(null)}>
              Cancel
            </button>{" "}
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={() => save(ask)}
            >
              Confirm
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
