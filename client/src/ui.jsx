import React from "react";
export const Loading = ({ text = "Loading…" }) => (
  <div className="loader" role="status">
    <i />
    {text}
  </div>
);
export const toast = (message) =>
  dispatchEvent(new CustomEvent("cf-toast", { detail: message }));
