import mongoose from "mongoose";
const { Schema } = mongoose;
export const College = mongoose.model(
  "College",
  new Schema(
    {
      name: { type: String, required: true },
      code: { type: String, unique: true },
      location: String,
      status: { type: String, default: "Active" },
      email: String,
      phone: String,
      contactName: String,
      examConfig: Object,
      emailVerified: Boolean,
      createdAt: { type: Date, default: Date.now },
    },
    { timestamps: true },
  ),
);
export const User = mongoose.model(
  "User",
  new Schema(
    {
      name: { type: String, required: true },
      email: { type: String, required: true, unique: true, lowercase: true },
      password: { type: String, required: true },
      role: {
        type: String,
        enum: ["superadmin", "admin", "faculty", "student", "staff"],
        default: "admin",
      },
      college: { type: Schema.Types.ObjectId, ref: "College", default: null },
      active: { type: Boolean, default: true },
      mustChange: Boolean,
      photo: String,
      hodDepartment: String,
      permissions: [String],
      jobTitle: String,
      phone: String,
      passwordChangedAt: Date,
      codeHash: String,
      codeUntil: Number,
      codeTries: Number,
    },
    { timestamps: true },
  ).pre("save", function () {
    if (!this.isNew && this.isModified("password"))
      this.passwordChangedAt = new Date();
  }),
);
const recordSchema = new Schema(
  {
    type: { type: String, required: true, index: true },
    college: { type: Schema.Types.ObjectId, ref: "College", index: true },
    data: { type: Schema.Types.Mixed, default: {} },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
recordSchema.index({ college: 1, type: 1, createdAt: -1 });
recordSchema.index({ college: 1, type: 1, "data.email": 1 });
recordSchema.index({ college: 1, type: 1, "data.subjectId": 1 });
recordSchema.index({ college: 1, type: 1, "data.className": 1 });
recordSchema.index(
  { college: 1, "data.email": 1, "data.date": 1, "data.period": 1 },
  {
    unique: true,
    partialFilterExpression: {
      type: "attendance",
      "data.period": { $exists: true },
    },
  },
);
recordSchema.index(
  { college: 1, "data.key": 1 },
  { unique: true, partialFilterExpression: { type: "marksheets" } },
);
export const Record = mongoose.model("Record", recordSchema);
