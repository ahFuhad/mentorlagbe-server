import { Router } from "express";
import { ObjectId } from "mongodb";
import { collections } from "../config/database.js";
import { requireAuth, requireAdmin } from "../middleware/auth.js";
import { asyncHandler } from "../utils/http.js";
const router = Router();
router.use(requireAuth, requireAdmin);
router.get(
  "/stats",
  asyncHandler(async (_req, res) => {
    const [
      totalUsers,
      totalTutors,
      pendingTuitions,
      approvedTuitions,
      revenue,
    ] = await Promise.all([
      collections.users.countDocuments({}),
      collections.users.countDocuments({ role: "tutor" }),
      collections.tuitions.countDocuments({ approvalStatus: "pending" }),
      collections.tuitions.countDocuments({ approvalStatus: "approved" }),
      collections.payments
        .aggregate([
          { $match: { paymentStatus: "paid" } },
          { $group: { _id: null, total: { $sum: "$amount" } } },
        ])
        .toArray(),
    ]);
    res.json({
      success: true,
      data: {
        totalUsers,
        totalTutors,
        pendingTuitions,
        approvedTuitions,
        totalRevenue: revenue[0]?.total || 0,
      },
    });
  }),
);
router.get(
  "/users",
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1),
      limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const [data, total] = await Promise.all([
      collections.users
        .find({}, { projection: { bookmarks: 0 } })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),
      collections.users.countDocuments({}),
    ]);
    res.json({
      success: true,
      data,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  }),
);
router.patch(
  "/users/:id/role",
  asyncHandler(async (req, res) => {
    const { role } = req.body;
    if (!["student", "tutor", "admin"].includes(role))
      return res.status(400).json({ success: false, message: "Invalid role." });
    if (!ObjectId.isValid(req.params.id))
      return res
        .status(400)
        .json({ success: false, message: "Invalid user ID." });
    if (req.user._id === req.params.id && role !== "admin")
      return res
        .status(400)
        .json({
          success: false,
          message: "You cannot remove your own admin role.",
        });
    const result = await collections.users.updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { role, updatedAt: new Date() } },
    );
    if (!result.matchedCount)
      return res
        .status(404)
        .json({ success: false, message: "User not found." });
    res.json({ success: true, message: "User role updated." });
  }),
);
router.get(
  "/payments",
  asyncHandler(async (_req, res) => {
    const data = await collections.payments
      .find({})
      .sort({ paidAt: -1 })
      .toArray();
    res.json({ success: true, data });
  }),
);
router.get(
  "/tuitions",
  asyncHandler(async (_req, res) => {
    const data = await collections.tuitions
      .find({})
      .sort({ createdAt: -1 })
      .toArray();
    res.json({ success: true, data });
  }),
);
export default router;
