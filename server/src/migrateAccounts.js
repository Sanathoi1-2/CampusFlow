import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { User, Record } from "./models.js";
dotenv.config();
await mongoose.connect(
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/campusflow",
);
const created = [];
for (const [type, role] of [
  ["students", "student"],
  ["faculty", "faculty"],
]) {
  const records = await Record.find({ type });
  for (const record of records) {
    const email = String(record.data?.email || "")
      .trim()
      .toLowerCase();
    if (!email || !record.college) continue;
    const existing = await User.findOne({ email });
    if (existing) continue;
    const temporaryPassword =
      crypto.randomBytes(7).toString("base64url") + "A1!";
    await User.create({
      name: record.data.name || email,
      email,
      password: await bcrypt.hash(temporaryPassword, 12),
      role,
      college: record.college,
      mustChange: true,
      active: record.data.status !== "Inactive",
    });
    created.push({
      role,
      name: record.data.name || email,
      email,
      temporaryPassword,
    });
  }
}
console.log(`Created ${created.length} missing student/faculty accounts.`);
for (const account of created)
  console.log(
    `${account.role.toUpperCase()} | ${account.name} | ${account.email} | TEMP PASSWORD: ${account.temporaryPassword}`,
  );
console.log("Share these temporary credentials securely.");
await mongoose.disconnect();
