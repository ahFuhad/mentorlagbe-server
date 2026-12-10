import jwt from "jsonwebtoken";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../config/auth.js";
import { collections } from "../config/database.js";
import { asyncHandler } from "../utils/http.js";

export const requireAuth = asyncHandler(async (req, res, next) => {
  let user = null;
  const header = req.headers.authorization || "";
  if (header.startsWith("Bearer ")) {
    try {
      const payload = jwt.verify(header.slice(7), process.env.JWT_SECRET);
      user = await collections.users.findOne({ email: payload.email });
      if (!user || user.role !== payload.role)
        return res
          .status(401)
          .json({ success: false, message: "Invalid or expired token." });
    } catch {
      return res
        .status(401)
        .json({ success: false, message: "Invalid or expired token." });
    }
  } else {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });
    if (!session?.user)
      return res
        .status(401)
        .json({ success: false, message: "Please sign in first." });
    user = await collections.users.findOne({ email: session.user.email });
    if (!user) {
      const role = ["student", "tutor"].includes(session.user.role)
        ? session.user.role
        : "student";
      const doc = {
        name: session.user.name || "",
        email: session.user.email,
        image: session.user.image || "",
        role,
        phone: "",
        bio: "",
        plan: "free",
        createdAt: new Date(),
      };
      await collections.users.updateOne(
        { email: doc.email },
        { $setOnInsert: doc },
        { upsert: true },
      );
      user = await collections.users.findOne({ email: doc.email });
    }
  }
  req.user = { ...user, _id: user._id.toString() };
  next();
});

export const requireRole =
  (...roles) =>
  (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role))
      return res
        .status(403)
        .json({
          success: false,
          message: "You do not have permission to perform this action.",
        });
    next();
  };
export const requireStudent = requireRole("student");
export const requireTutor = requireRole("tutor");
export const requireAdmin = requireRole("admin");

export function issueAccessToken(user) {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is missing.");
  return jwt.sign(
    { sub: user._id.toString(), email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" },
  );
}
