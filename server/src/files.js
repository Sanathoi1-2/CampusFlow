// PDFs live in MongoDB (GridFS), so they survive redeploys. Older local uploads still open.
import mongoose from "mongoose";
import fs from "fs";
import path from "path";
const bucket = () =>
  new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: "pdfs",
  });
export const saveFile = (name, buffer) =>
  new Promise((ok, no) =>
    bucket()
      .openUploadStream(name)
      .on("error", no)
      .on("finish", ok)
      .end(buffer),
  );
export async function sendFile(res, name, folder) {
  name = path.basename(name);
  if ((await bucket().find({ filename: name }).toArray()).length) {
    res.type("pdf");
    return bucket()
      .openDownloadStreamByName(name)
      .on("error", () => res.destroy())
      .pipe(res);
  }
  const local = path.join(folder, name);
  if (fs.existsSync(local)) return res.sendFile(local);
  res.status(404).json({ message: "File is unavailable." });
}
