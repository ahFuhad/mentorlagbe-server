import { Router } from "express";
import { ObjectId } from "mongodb";
import { collections } from "../config/database.js";
import { requireAuth, requireStudent } from "../middleware/auth.js";
import { asyncHandler } from "../utils/http.js";
const router = Router();
// Bookmarks are stored as an array on the user document to preserve the required four-collection application schema.
router.get(
  "/",
  requireAuth,
  requireStudent,
  asyncHandler(async (req, res) => {
    const ids = (req.user.bookmarks || [])
      .filter(ObjectId.isValid)
      .map((id) => new ObjectId(id));
    const data = await collections.tuitions
      .find({ _id: { $in: ids } })
      .toArray();
    res.json({ success: true, data });
  }),
);
router.post(
  "/:tuitionId",
  requireAuth,
  requireStudent,
  asyncHandler(async (req, res) => {
    const { tuitionId } = req.params;
    if (!ObjectId.isValid(tuitionId))
      return res
        .status(400)
        .json({ success: false, message: "Invalid tuition ID." });
    const tuition = await collections.tuitions.findOne({
      _id: new ObjectId(tuitionId),
      approvalStatus: "approved",
      isActive: true,
    });
    if (!tuition)
      return res
        .status(404)
        .json({ success: false, message: "Tuition not found." });
    const current = req.user.bookmarks || [];
    if (current.includes(tuitionId))
      return res.json({ success: true, message: "Already bookmarked." });
    if (req.user.plan !== "pro" && current.length >= 5)
      return res
        .status(403)
        .json({
          success: false,
          message:
            "Free students can save up to 5 bookmarks. Upgrade to Pro for unlimited bookmarks.",
        });
    await collections.users.updateOne(
      { email: req.user.email },
      { $addToSet: { bookmarks: tuitionId } },
    );
    res.status(201).json({ success: true, message: "Tuition bookmarked." });
  }),
);
router.delete(
  "/:tuitionId",
  requireAuth,
  requireStudent,
  asyncHandler(async (req, res) => {
    await collections.users.updateOne(
      { email: req.user.email },
      { $pull: { bookmarks: req.params.tuitionId } },
    );
    res.json({ success: true, message: "Bookmark removed." });
  }),
);
export default router;
