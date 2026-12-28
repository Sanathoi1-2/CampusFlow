import { count } from "./limiter.js";
// Forgot password and email verification. Without SMTP settings, codes are printed in the server terminal.
import crypto from "crypto";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import { User, College } from "./models.js";
const hash = (c) => crypto.createHash("sha256").update(String(c)).digest("hex");
// Set SMTP_URL, or for Gmail just SMTP_USER and SMTP_PASS (a 16-letter App Password).
const mailer = () =>
  process.env.SMTP_URL ||
  (process.env.SMTP_USER && process.env.SMTP_PASS
    ? {
        service: "gmail",
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS.replace(/\s/g, ""),
        },
      }
    : null);
export async function sendCode(user, invite = false) {
  const code = String(crypto.randomInt(100000, 1000000));
  await User.updateOne(
    { _id: user._id },
    { codeHash: hash(code), codeUntil: Date.now() + 9e5, codeTries: 0 },
  );
  const smtp = mailer();
  if (smtp)
    await nodemailer
      .createTransport(smtp)
      .sendMail({
        from: process.env.MAIL_FROM || process.env.SMTP_USER,
        to: user.email,
        subject: invite
          ? "Set your CampusFlow password"
          : "Your CampusFlow code",
        text: `${invite ? "An account was created for you. " : ""}Your code is ${code}. It expires in 15 minutes.\nOpen ${process.env.CLIENT_URL || "CampusFlow"}/login and choose Forgot password. Enter this email, the code and a new password. If the code has expired, use Send code.`,
      });
  else if (process.env.NODE_ENV !== "production")
    console.log(`EMAIL CODE for ${user.email}: ${code}`);
  else throw new Error("Email is not configured.");
}
async function check(email, code) {
  const u = await User.findOneAndUpdate(
    {
      email: String(email || "")
        .trim()
        .toLowerCase(),
      role: { $ne: "superadmin" },
      codeUntil: { $gt: Date.now() },
    },
    { $inc: { codeTries: 1 } },
    { new: true },
  );
  if (!u || u.codeTries > 5 || u.codeHash !== hash(code))
    throw new Error("Wrong or expired code.");
  u.codeHash = undefined;
  u.codeUntil = undefined;
  return u;
}
// Returns true only when a real email was handed to the mail server.
export async function invite(user) {
  try {
    await sendCode(user, true);
    return !!mailer();
  } catch (e) {
    console.error("Invite email failed:", e.message);
    return false;
  }
}
export async function limit(req, res, next) {
  try {
    const all = req.ip + req.path,
      one =
        all +
        String(req.body?.email || "")
          .trim()
          .toLowerCase();
    if ((await count("one:" + one)) > 10 || (await count("all:" + all)) > 200)
      return res
        .status(429)
        .json({ message: "Too many requests. Try again later." });
    next();
  } catch (e) {
    next(e);
  }
}
export default function recover(app) {
  app.post("/api/auth/forgot", limit, async (req, res) => {
    try {
      if (!mailer() && process.env.NODE_ENV === "production")
        return res
          .status(503)
          .json({
            message: "Email is not configured. Contact your administrator.",
          });
      const u = await User.findOne({
        email: String(req.body.email || "")
          .trim()
          .toLowerCase(),
        role: { $ne: "superadmin" },
        active: true,
      });
      if (u) await sendCode(u);
      res.json({
        message:
          !mailer() && process.env.NODE_ENV !== "production"
            ? "Email is not set up. If that account exists, the code is printed in the server terminal."
            : "If that account exists, a code has been sent.",
      });
    } catch (e) {
      (console.error(e),
        res
          .status(500)
          .json({
            message: "Could not send the email. Please try again later.",
          }));
    }
  });
  app.post("/api/auth/reset", limit, async (req, res) => {
    try {
      const { email, code, password } = req.body;
      if (String(password || "").length < 8)
        throw new Error("Password must be at least 8 characters.");
      const u = await check(email, code);
      u.password = await bcrypt.hash(String(password), 12);
      u.mustChange = false;
      await u.save();
      res.json({ message: "Password reset. You can sign in now." });
    } catch (e) {
      res.status(400).json({ message: e.message });
    }
  });
  app.post("/api/auth/verify", limit, async (req, res) => {
    try {
      const u = await check(req.body.email, req.body.code);
      await u.save();
      await College.updateOne({ _id: u.college }, { emailVerified: true });
      res.json({ message: "Email verified. Wait for approval." });
    } catch (e) {
      res.status(400).json({ message: e.message });
    }
  });
}
