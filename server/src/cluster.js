// Runs WEB_CONCURRENCY copies of the server on one machine; Node balances requests between them.
import cluster from "node:cluster";
const size = Math.max(1, Number(process.env.WEB_CONCURRENCY) || 1);
if (cluster.isPrimary && size > 1) {
  let started = 1;
  cluster.fork();
  // Start the rest after the first is ready, so first-run setup happens once.
  cluster.once("listening", () => {
    for (; started < size; started++) cluster.fork();
  });
  let stopping = false;
  for (const s of ["SIGTERM", "SIGINT"])
    process.on(s, () => {
      stopping = true;
      for (const w of Object.values(cluster.workers)) w.kill(s);
    });
  cluster.on("exit", () => {
    if (!stopping) setTimeout(() => cluster.fork(), 1000);
  });
} else await import("./index.js");
