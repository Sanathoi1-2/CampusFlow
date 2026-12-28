import jwt from "jsonwebtoken";
import { staffMay, audit } from "./staff.js";
import { User } from "./models.js";
export async function auth(req, res, next) {
  try {
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/, "");
    if (!token)
      return res.status(401).json({ message: "Please sign in to continue." });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.id).populate("college");
    if (!user || !user.active || payload.v !== user.password.slice(-12))
      return res.status(401).json({ message: "Your account is unavailable." });
    if (user.role !== "superadmin" && user.college?.status !== "Active")
      return res.status(401).json({ message: "Your college is not active." });
    if (
      user.passwordChangedAt &&
      payload.iat < Math.floor(user.passwordChangedAt / 1000)
    )
      return res
        .status(401)
        .json({ message: "Password changed. Sign in again." });
    if (
      user.mustChange &&
      !/\/auth\/(me|change-password)$/.test(req.originalUrl)
    )
      return res
        .status(403)
        .json({ message: "Change your temporary password in Settings first." });
    req.user = user;
    if (user.role === "staff") {
      if (!staffMay(req))
        return res
          .status(403)
          .json({ message: "You do not have permission to do that." });
      if (req.method !== "GET")
        res.on("finish", () => {
          if (res.statusCode < 300)
            audit(req, "staff." + req.method, req.originalUrl);
        });
    }
    next();
  } catch {
    return res
      .status(401)
      .json({ message: "Session expired. Please sign in again." });
  }
}
export function allow(...roles) {
  return (req, res, next) =>
    roles.includes(req.user.role)
      ? next()
      : res
          .status(403)
          .json({ message: "You do not have permission to do that." });
}
export function requireCollege(req, res, next) {
  if (!req.user.college?._id)
    return res
      .status(403)
      .json({ message: "This account is not assigned to a college." });
  next();
}
