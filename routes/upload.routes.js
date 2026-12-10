import { Router } from "express";
import multer from "multer";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler } from "../utils/http.js";
const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) =>
    cb(null, /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)),
});
router.post(
  "/image",
  requireAuth,
  upload.single("image"),
  asyncHandler(async (req, res) => {
    if (!req.file)
      return res
        .status(400)
        .json({
          success: false,
          message: "Upload an image file (JPEG, PNG, WEBP or GIF), max 5MB.",
        });
    if (!process.env.IMGBB_API_KEY)
      return res
        .status(503)
        .json({
          success: false,
          message: "ImgBB is not configured on the server.",
        });
    const body = new URLSearchParams();
    body.set("key", process.env.IMGBB_API_KEY);
    body.set("image", req.file.buffer.toString("base64"));
    const response = await fetch("https://api.imgbb.com/1/upload", {
      method: "POST",
      body,
    });
    const result = await response.json();
    if (!response.ok || !result.success)
      return res
        .status(502)
        .json({
          success: false,
          message: result.error?.message || "Image upload failed.",
        });
    res
      .status(201)
      .json({
        success: true,
        data: {
          url: result.data.url,
          displayUrl: result.data.display_url,
          deleteUrl: result.data.delete_url,
        },
      });
  }),
);
export default router;
