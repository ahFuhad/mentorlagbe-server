import { Router } from "express";
import { ObjectId } from "mongodb";
import { collections } from "../config/database.js";
import { requireAuth, requireTutor, requireAdmin } from "../middleware/auth.js";
import { asyncHandler, pageOptions } from "../utils/http.js";

const router = Router();
const validModes = ["Online", "Offline"];
const fields = [
  "title",
  "subject",
  "classLevel",
  "mode",
  "location",
  "monthlyFee",
  "daysPerWeek",
  "bannerImage",
  "description",
];
const clean = (body) =>
  Object.fromEntries(
    fields.filter((k) => body[k] !== undefined).map((k) => [k, body[k]]),
  );

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageOptions(req.query);
    const filter = { approvalStatus: "approved", isActive: true };
    if (req.query.subject)
      filter.subject = new RegExp(
        String(req.query.subject).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i",
      );
    if (req.query.classLevel) filter.classLevel = req.query.classLevel;
    if (req.query.mode && validModes.includes(req.query.mode))
      filter.mode = req.query.mode;
    if (req.query.minFee || req.query.maxFee) filter.monthlyFee = {};
    if (filter.monthlyFee) {
      if (req.query.minFee) filter.monthlyFee.$gte = Number(req.query.minFee);
      if (req.query.maxFee) filter.monthlyFee.$lte = Number(req.query.maxFee);
    }
    if (req.query.search)
      filter.$or = ["title", "subject"].map((k) => ({
        [k]: {
          $regex: String(req.query.search).replace(
            /[.*+?^${}()|[\]\\]/g,
            "\\$&",
          ),
          $options: "i",
        },
      }));
    const [items, total] = await Promise.all([
      collections.tuitions
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      collections.tuitions.countDocuments(filter),
    ]);
    res.json({
      success: true,
      data: items,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  }),
);
router.get(
  "/mine",
  requireAuth,
  requireTutor,
  asyncHandler(async (req, res) => {
    const data = await collections.tuitions
      .find({ tutorEmail: req.user.email })
      .sort({ createdAt: -1 })
      .toArray();
    res.json({ success: true, data });
  }),
);
router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    if (!ObjectId.isValid(req.params.id))
      return res
        .status(400)
        .json({ success: false, message: "Invalid tuition ID." });
    const item = await collections.tuitions.findOne({
      _id: new ObjectId(req.params.id),
      approvalStatus: "approved",
      isActive: true,
    });
    if (!item)
      return res
        .status(404)
        .json({ success: false, message: "Tuition not found." });
    res.json({ success: true, data: item });
  }),
);
router.post(
  "/",
  requireAuth,
  requireTutor,
  asyncHandler(async (req, res) => {
    const count = await collections.tuitions.countDocuments({
      tutorEmail: req.user.email,
    });
    if (req.user.plan !== "pro" && count >= 2)
      return res
        .status(403)
        .json({
          success: false,
          message:
            "Free tutors can post up to 2 tuitions. Upgrade to Pro for unlimited posts.",
        });
    const data = clean(req.body);
    const missing = [
      "title",
      "subject",
      "classLevel",
      "mode",
      "monthlyFee",
      "daysPerWeek",
      "description",
    ].filter((k) => data[k] === undefined || data[k] === "");
    if (missing.length)
      return res
        .status(400)
        .json({
          success: false,
          message: `Missing fields: ${missing.join(", ")}`,
        });
    if (!validModes.includes(data.mode))
      return res
        .status(400)
        .json({ success: false, message: "Mode must be Online or Offline." });
    data.monthlyFee = Number(data.monthlyFee);
    data.daysPerWeek = Number(data.daysPerWeek);
    if (
      !Number.isFinite(data.monthlyFee) ||
      data.monthlyFee <= 0 ||
      !Number.isInteger(data.daysPerWeek) ||
      data.daysPerWeek < 1 ||
      data.daysPerWeek > 7
    )
      return res
        .status(400)
        .json({ success: false, message: "Invalid fee or days per week." });
    const doc = {
      ...data,
      tutorName: req.user.name,
      tutorEmail: req.user.email,
      approvalStatus: "pending",
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const result = await collections.tuitions.insertOne(doc);
    res
      .status(201)
      .json({
        success: true,
        message: "Tuition submitted for admin approval.",
        data: { ...doc, _id: result.insertedId },
      });
  }),
);
router.patch(
  "/:id",
  requireAuth,
  requireTutor,
  asyncHandler(async (req, res) => {
    if (!ObjectId.isValid(req.params.id))
      return res
        .status(400)
        .json({ success: false, message: "Invalid tuition ID." });
    const data = clean(req.body);
    if (data.monthlyFee !== undefined)
      data.monthlyFee = Number(data.monthlyFee);
    if (data.daysPerWeek !== undefined)
      data.daysPerWeek = Number(data.daysPerWeek);
    if (data.mode !== undefined && !validModes.includes(data.mode))
      return res.status(400).json({ success: false, message: "Invalid mode." });
    const result = await collections.tuitions.updateOne(
      { _id: new ObjectId(req.params.id), tutorEmail: req.user.email },
      { $set: { ...data, approvalStatus: "pending", updatedAt: new Date() } },
    );
    if (!result.matchedCount)
      return res
        .status(404)
        .json({ success: false, message: "Tuition not found." });
    res.json({
      success: true,
      message: "Tuition updated and sent for approval.",
    });
  }),
);
router.patch(
  "/:id/toggle",
  requireAuth,
  requireTutor,
  asyncHandler(async (req, res) => {
    if (!ObjectId.isValid(req.params.id))
      return res
        .status(400)
        .json({ success: false, message: "Invalid tuition ID." });
    const item = await collections.tuitions.findOne({
      _id: new ObjectId(req.params.id),
      tutorEmail: req.user.email,
    });
    if (!item)
      return res
        .status(404)
        .json({ success: false, message: "Tuition not found." });
    await collections.tuitions.updateOne(
      { _id: item._id },
      { $set: { isActive: !item.isActive, updatedAt: new Date() } },
    );
    res.json({ success: true, isActive: !item.isActive });
  }),
);
router.delete(
  "/:id",
  requireAuth,
  requireTutor,
  asyncHandler(async (req, res) => {
    if (!ObjectId.isValid(req.params.id))
      return res
        .status(400)
        .json({ success: false, message: "Invalid tuition ID." });
    const result = await collections.tuitions.deleteOne({
      _id: new ObjectId(req.params.id),
      tutorEmail: req.user.email,
    });
    if (!result.deletedCount)
      return res
        .status(404)
        .json({ success: false, message: "Tuition not found." });
    await collections.applications.deleteMany({ tuitionId: req.params.id });
    res.json({ success: true, message: "Tuition deleted." });
  }),
);
router.get(
  "/admin/pending",
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const data = await collections.tuitions
      .find({ approvalStatus: "pending" })
      .sort({ createdAt: 1 })
      .toArray();
    res.json({ success: true, data });
  }),
);
router.patch(
  "/admin/:id/review",
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { approvalStatus } = req.body;
    if (!["approved", "rejected"].includes(approvalStatus))
      return res
        .status(400)
        .json({
          success: false,
          message: "approvalStatus must be approved or rejected.",
        });
    if (!ObjectId.isValid(req.params.id))
      return res
        .status(400)
        .json({ success: false, message: "Invalid tuition ID." });
    const result = await collections.tuitions.updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { approvalStatus, reviewedAt: new Date() } },
    );
    if (!result.matchedCount)
      return res
        .status(404)
        .json({ success: false, message: "Tuition not found." });
    res.json({ success: true, message: `Tuition ${approvalStatus}.` });
  }),
);
export default router;
