import bcrypt from "bcryptjs";
import { User } from "./models.js";
// Keeps exactly one Super Admin. Credentials come from server/.env and are only used to create it.
export async function ensureSuperAdmin() {
  const email = String(process.env.SUPER_ADMIN_EMAIL || "")
      .trim()
      .toLowerCase(),
    password = process.env.SUPER_ADMIN_PASSWORD || "";
  const all = await User.find({ role: "superadmin" }).sort({ createdAt: 1 });
  let main = all.find((u) => u.email === email) || all[0];
  if (!main) {
    if (!email || password.length < 10)
      throw new Error(
        "Set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD (10+ characters) in server/.env",
      );
    if (await User.exists({ email }))
      throw new Error(
        "SUPER_ADMIN_EMAIL already belongs to a college account.",
      );
    main = await User.create({
      name: "Platform Super Admin",
      email,
      password: await bcrypt.hash(password, 12),
      role: "superadmin",
      college: null,
    });
  }
  if (email && password.length >= 10) {
    if (email !== main.email && !(await User.exists({ email })))
      main.email = email;
    if (!(await bcrypt.compare(password, main.password)))
      main.password = await bcrypt.hash(password, 12);
    main.active = true;
    await main.save();
  }
  for (const extra of all)
    if (!extra._id.equals(main._id))
      await User.updateOne(
        { _id: extra._id },
        { role: "admin", active: false, college: null },
      );
  if (await bcrypt.compare("CampusFlow@Super2026!", main.password)) {
    if (password.length >= 10 && password !== "CampusFlow@Super2026!") {
      main.password = await bcrypt.hash(password, 12);
      await main.save();
    } else
      console.warn(
        "WARNING: Super Admin still uses the old public password. Set SUPER_ADMIN_PASSWORD in server/.env.",
      );
  }
}
