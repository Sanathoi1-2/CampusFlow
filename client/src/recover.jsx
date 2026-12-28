import React, { useState } from "react";

export default function Recover({ api, type, notify, back }) {
  const [v, setV] = useState({ email: "", code: "", password: "" });
  const post = async (path) => {
    try {
      const r = await fetch(api + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(v),
      });
      const d = await r.json();
      notify(d.message);
      if (r.ok && path !== "/auth/forgot") back();
    } catch (e) {
      notify(e.message);
    }
  };
  const field = (k, l, t = "text") => (
    <label>
      {l}
      <input
        type={t}
        value={v[k]}
        onChange={(e) => setV({ ...v, [k]: e.target.value })}
      />
    </label>
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        post(type === "forgot" ? "/auth/reset" : "/auth/verify");
      }}
    >
      {field("email", "Email", "email")}
      {type === "forgot" && (
        <button
          type="button"
          className="btn btn-light full"
          onClick={() => post("/auth/forgot")}
        >
          Send code
        </button>
      )}
      {field("code", "6-digit code")}
      {type === "forgot" && field("password", "New password", "password")}
      <button className="btn btn-primary full">
        {type === "forgot" ? "Reset password" : "Verify email"}
      </button>
      <p className="switch-auth">
        <a onClick={back}>Back to sign in</a>
      </p>
    </form>
  );
}
