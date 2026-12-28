// Gives every data table phone-friendly card labels, and shows a retry banner when loading fails.
const label = () =>
  document.querySelectorAll("table:not(.week-table)").forEach((t) => {
    const heads = [...t.querySelectorAll("thead th")].map((h) =>
      h.textContent.trim(),
    );
    if (!heads.length) return;
    t.classList.add("stack");
    t.querySelectorAll("tbody tr").forEach((r) =>
      [...r.cells].forEach((c, i) => {
        if (c.dataset.label !== (heads[i] || ""))
          c.dataset.label = heads[i] || "";
      }),
    );
  });
new MutationObserver(label).observe(document.body, {
  childList: true,
  subtree: true,
});

const failed = () => {
  if (document.querySelector(".load-error")) return;
  const box = document.createElement("div");
  box.className = "load-error";
  box.setAttribute("role", "alert");
  box.innerHTML =
    '<span><b>Couldn’t load this data.</b> Check your connection and try again.</span><button class="btn btn-primary">Retry</button><button class="btn btn-light">Dismiss</button>';
  const [retry, close] = box.querySelectorAll("button");
  retry.onclick = () => location.reload();
  close.onclick = () => box.remove();
  document.body.append(box);
};
const send = window.fetch.bind(window);
window.fetch = async (url, options = {}) => {
  const read = !options.method || options.method === "GET";
  try {
    const r = await send(url, options);
    if (
      r.status === 401 &&
      !String(url).includes("/auth/") &&
      localStorage.getItem("cf-auth")
    ) {
      localStorage.removeItem("cf-auth");
      location.assign("/login");
    }
    if (read && r.status >= 500 && r.status !== 503) failed();
    return r;
  } catch (e) {
    if (read && e.name !== "AbortError") failed();
    throw e;
  }
};
