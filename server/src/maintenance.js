// Platform-wide maintenance mode. Stored in MongoDB, so it survives restarts.
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { User } from "./models.js";
import { auth, allow } from "./middleware.js";
const Setting = mongoose.model(
  "Setting",
  new mongoose.Schema({
    key: { type: String, unique: true },
    on: Boolean,
    message: String,
    until: Date,
  }),
);
const state = async () => {
  const s = await Setting.findOne({ key: "maintenance" }).lean();
  return { on: !!s?.on, message: s?.message || "", until: s?.until || null };
};
async function isSuperRequest(req, path) {
  // Sign-in is open to the Super Admin account only; the password is still checked by the login route.
  if (req.method === "POST" && path === "/auth/login")
    return !!(await User.exists({
      email: String(req.body?.email || "")
        .trim()
        .toLowerCase(),
      role: "superadmin",
    }));
  try {
    const { id } = jwt.verify(
      (req.headers.authorization || "").replace(/^Bearer\s+/, ""),
      process.env.JWT_SECRET,
    );
    return !!(await User.exists({ _id: id, role: "superadmin", active: true }));
  } catch {
    return false;
  }
}
export default function maintenance(app) {
  app.use("/api", async (req, res, next) => {
    try {
      const path = req.path.toLowerCase().replace(/\/+$/, "");
      if (
        path === "/health" ||
        (path === "/maintenance" && req.method === "GET")
      )
        return next();
      const s = await state();
      if (!s.on || (await isSuperRequest(req, path))) return next();
      res
        .status(503)
        .json({
          maintenance: true,
          message: "CampusFlow is under maintenance. Please try again later.",
        });
    } catch (e) {
      next(e);
    }
  });
  app.get("/api/maintenance", async (_req, res, next) => {
    try {
      res.json(await state());
    } catch (e) {
      next(e);
    }
  });
  app.put(
    "/api/maintenance",
    auth,
    allow("superadmin"),
    async (req, res, next) => {
      try {
        const { on, message = "", until = "" } = req.body;
        if (
          typeof on !== "boolean" ||
          typeof message !== "string" ||
          message.length > 500
        )
          return res
            .status(400)
            .json({ message: "Enter a message of up to 500 characters." });
        if (until && Number.isNaN(Date.parse(until)))
          return res.status(400).json({ message: "Enter a valid end time." });
        await Setting.updateOne(
          { key: "maintenance" },
          { on, message: message.trim(), until: until || null },
          { upsert: true },
        );
        res.json(await state());
      } catch (e) {
        next(e);
      }
    },
  );
}
