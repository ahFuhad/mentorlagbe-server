import { Router } from "express";
import { collections } from "../config/database.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler } from "../utils/http.js";
const router = Router();
router.get(
  "/stats",
  requireAuth,
  asyncHandler(async (req, res) => {
    const email = req.user.email;
    if (req.user.role === "student") {
      const [totalApplied, accepted, pending] = await Promise.all([
        collections.applications.countDocuments({ studentEmail: email }),
        collections.applications.countDocuments({
          studentEmail: email,
          status: "accepted",
        }),
        collections.applications.countDocuments({
          studentEmail: email,
          status: "pending",
        }),
      ]);
      return res.json({
        success: true,
        data: { totalApplied, accepted, pending, plan: req.user.plan },
      });
    }
    if (req.user.role === "tutor") {
      const [totalTuitions, activeApproved, applicants] = await Promise.all([
        collections.tuitions.countDocuments({ tutorEmail: email }),
        collections.tuitions.countDocuments({
          tutorEmail: email,
          approvalStatus: "approved",
          isActive: true,
        }),
        collections.applications.countDocuments({ tutorEmail: email }),
      ]);
      return res.json({
        success: true,
        data: {
          totalTuitions,
          activeApproved,
          applicants,
          plan: req.user.plan,
        },
      });
    }
    const [users, tutors, pending, approved, rev] = await Promise.all([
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
        users,
        tutors,
        pendingTuitions: pending,
        approvedTuitions: approved,
        revenue: rev[0]?.total || 0,
      },
    });
  }),
);
export default router;
