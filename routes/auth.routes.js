import { Router } from "express";
import { auth } from "../config/auth.js";
import { collections } from "../config/database.js";
import { requireAuth, issueAccessToken } from "../middleware/auth.js";
import { asyncHandler } from "../utils/http.js";

const router = Router();
router.get("/me", requireAuth, (req, res) =>
  res.json({ success: true, user: req.user }),
);
router.post("/token", requireAuth, (req, res) =>
  res.json({
    success: true,
    token: issueAccessToken(req.user),
    user: req.user,
  }),
);
router.patch(
  "/profile",
  requireAuth,
  asyncHandler(async (req, res) => {
    const allowed = ["name", "phone", "bio", "image"];
    const update = {};
    for (const key of allowed)
      if (typeof req.body[key] === "string") update[key] = req.body[key].trim();
    if (update.name !== undefined && update.name.length < 2)
      return res
        .status(400)
        .json({
          success: false,
          message: "Name must contain at least 2 characters.",
        });
    await collections.users.updateOne(
      { email: req.user.email },
      { $set: update },
    );
    res.json({
      success: true,
      user: await collections.users.findOne({ email: req.user.email }),
    });
  }),
);
router.post("/logout", (req, res) =>
  res.json({
    success: true,
    message:
      "Sign out using Better Auth on the client to clear its session cookie.",
  }),
);
export default router;
