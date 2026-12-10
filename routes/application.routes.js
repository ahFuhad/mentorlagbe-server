import { Router } from "express";
import { ObjectId } from "mongodb";
import { collections } from "../config/database.js";
import {
  requireAuth,
  requireStudent,
  requireTutor,
} from "../middleware/auth.js";
import { asyncHandler } from "../utils/http.js";
const router = Router();

router.post(
  "/",
  requireAuth,
  requireStudent,
  asyncHandler(async (req, res) => {
    const {
      tuitionId,
      studentPhone,
      preferredSchedule,
      studentNote = "",
    } = req.body;
    if (!ObjectId.isValid(tuitionId))
      return res
        .status(400)
        .json({ success: false, message: "Invalid tuition ID." });
    if (!studentPhone || !preferredSchedule)
      return res
        .status(400)
        .json({
          success: false,
          message: "Phone and preferred schedule are required.",
        });
    const tuition = await collections.tuitions.findOne({
      _id: new ObjectId(tuitionId),
      approvalStatus: "approved",
      isActive: true,
    });
    if (!tuition)
      return res
        .status(404)
        .json({ success: false, message: "This tuition is not available." });
    const doc = {
      tuitionId: tuition._id.toString(),
      tuitionTitle: tuition.title,
      subject: tuition.subject,
      monthlyFee: tuition.monthlyFee,
      tutorEmail: tuition.tutorEmail,
      studentName: req.user.name,
      studentEmail: req.user.email,
      studentPhone: String(studentPhone).trim(),
      preferredSchedule: String(preferredSchedule).trim(),
      studentNote: String(studentNote).trim(),
      status: "pending",
      appliedAt: new Date(),
    };
    try {
      const result = await collections.applications.insertOne(doc);
      res
        .status(201)
        .json({
          success: true,
          message: "Application submitted.",
          data: { ...doc, _id: result.insertedId },
        });
    } catch (error) {
      if (error.code === 11000)
        return res
          .status(409)
          .json({
            success: false,
            message: "You have already applied for this tuition.",
          });
      throw error;
    }
  }),
);
router.get(
  "/mine",
  requireAuth,
  requireStudent,
  asyncHandler(async (req, res) => {
    const data = await collections.applications
      .find({ studentEmail: req.user.email })
      .sort({ appliedAt: -1 })
      .toArray();
    res.json({ success: true, data });
  }),
);
router.delete(
  "/:id",
  requireAuth,
  requireStudent,
  asyncHandler(async (req, res) => {
    if (!ObjectId.isValid(req.params.id))
      return res
        .status(400)
        .json({ success: false, message: "Invalid application ID." });
    const result = await collections.applications.deleteOne({
      _id: new ObjectId(req.params.id),
      studentEmail: req.user.email,
      status: "pending",
    });
    if (!result.deletedCount)
      return res
        .status(404)
        .json({ success: false, message: "Pending application not found." });
    res.json({ success: true, message: "Application cancelled." });
  }),
);
router.get(
  "/tutor",
  requireAuth,
  requireTutor,
  asyncHandler(async (req, res) => {
    const data = await collections.applications
      .find({ tutorEmail: req.user.email })
      .sort({ appliedAt: -1 })
      .toArray();
    res.json({ success: true, data });
  }),
);
router.patch(
  "/:id/status",
  requireAuth,
  requireTutor,
  asyncHandler(async (req, res) => {
    const { status } = req.body;
    if (!["accepted", "rejected"].includes(status))
      return res
        .status(400)
        .json({
          success: false,
          message: "Status must be accepted or rejected.",
        });
    if (!ObjectId.isValid(req.params.id))
      return res
        .status(400)
        .json({ success: false, message: "Invalid application ID." });
    const result = await collections.applications.updateOne(
      { _id: new ObjectId(req.params.id), tutorEmail: req.user.email },
      { $set: { status, updatedAt: new Date() } },
    );
    if (!result.matchedCount)
      return res
        .status(404)
        .json({ success: false, message: "Application not found." });
    res.json({ success: true, message: `Application ${status}.` });
  }),
);
export default router;
