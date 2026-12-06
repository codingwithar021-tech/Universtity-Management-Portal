import "dotenv/config";
import { v2 as cloudinary } from "cloudinary";
import multer from "multer";
import { Readable } from "node:stream";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

export const uploadAvatar = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    if (!file.mimetype?.startsWith("image/")) return callback(new Error("Avatar must be an image."));
    return callback(null, true);
  },
}).single("avatar");

export const uploadToCloudinary = (buffer, folder) => new Promise((resolve, reject) => {
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return reject(new Error("Cloudinary environment variables are not configured."));
  }
  const stream = cloudinary.uploader.upload_stream({ folder, resource_type: "image" }, (error, result) => {
    if (error) return reject(error);
    if (!result?.secure_url) return reject(new Error("Cloudinary did not return a secure image URL."));
    return resolve(result.secure_url);
  });
  Readable.from([buffer]).pipe(stream);
});

export default cloudinary;
