// Counters kept in MongoDB, so every server behind the load balancer shares them.
import mongoose from "mongoose";
const Hit = mongoose.model(
  "Hit",
  new mongoose.Schema({
    _id: String,
    n: Number,
    until: Date,
    expires: { type: Date, index: { expires: 0 } },
  }),
);
export const tries = {
  get: async (k) => {
    const h = await Hit.findById(k).lean();
    return h ? { n: h.n, until: h.until.getTime() } : undefined;
  },
  set: (k, v) =>
    Hit.updateOne(
      { _id: k },
      { n: v.n, until: v.until, expires: v.until },
      { upsert: true },
    ),
  delete: (k) => Hit.deleteOne({ _id: k }),
};
// Counts one request in a fixed one-hour window and returns the total so far.
export async function count(k) {
  const hour = Math.floor(Date.now() / 36e5);
  const h = await Hit.findOneAndUpdate(
    { _id: `${k}|${hour}` },
    { $inc: { n: 1 }, $setOnInsert: { expires: new Date((hour + 1) * 36e5) } },
    { upsert: true, returnDocument: "after" },
  );
  return h.n;
}
