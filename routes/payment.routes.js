import { Router } from "express";
import Stripe from "stripe";
import { collections } from "../config/database.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler } from "../utils/http.js";
const router = Router();
const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;
const prices = { student: 10, tutor: 15 };
router.post(
  "/checkout",
  requireAuth,
  asyncHandler(async (req, res) => {
    if (!stripe)
      return res
        .status(503)
        .json({ success: false, message: "Stripe is not configured." });
    if (req.user.plan === "pro")
      return res
        .status(400)
        .json({ success: false, message: "Your account is already Pro." });
    const amount = prices[req.user.role];
    if (!amount)
      return res.status(403).json({
        success: false,
        message: "Admin accounts cannot purchase this plan.",
      });
    const client = process.env.CLIENT_URL || "http://localhost:3000";
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      allowed_payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: process.env.STRIPE_CURRENCY || "usd",
            product_data: { name: `MentorLagbe Pro - ${req.user.role}` },
            unit_amount: amount * 100,
            recurring: { interval: "month" },
          },
          quantity: 1,
        },
      ],
      customer_email: req.user.email,
      metadata: {
        userEmail: req.user.email,
        userRole: req.user.role,
        userName: req.user.name,
        planName: "Pro",
        amount: String(amount),
      },
      success_url: `${client}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${client}/payment/cancel`,
    });
    res
      .status(201)
      .json({ success: true, url: session.url, sessionId: session.id });
  }),
);
router.get(
  "/verify/:sessionId",
  requireAuth,
  asyncHandler(async (req, res) => {
    if (!stripe)
      return res
        .status(503)
        .json({ success: false, message: "Stripe is not configured." });
    const session = await stripe.checkout.sessions.retrieve(
      req.params.sessionId,
    );
    if (session.metadata?.userEmail !== req.user.email)
      return res.status(403).json({
        success: false,
        message: "This checkout does not belong to you.",
      });
    if (session.payment_status === "paid") await fulfillCheckout(session);
    res.json({
      success: true,
      paid: session.payment_status === "paid",
      plan: (await collections.users.findOne({ email: req.user.email }))?.plan,
    });
  }),
);
export async function fulfillCheckout(session) {
  if (session.payment_status !== "paid" || !session.metadata?.userEmail) return;
  const email = session.metadata.userEmail;
  const user = await collections.users.findOne({ email });
  if (!user)
    throw new Error(
      `Paid Stripe user ${email} was not found in application users.`,
    );
  await collections.payments.updateOne(
    { stripeSessionId: session.id },
    {
      $setOnInsert: {
        userEmail: email,
        userName: session.metadata.userName || user.name,
        userRole: session.metadata.userRole || user.role,
        planName: "Pro",
        amount: Number(
          session.metadata.amount || (session.amount_total || 0) / 100,
        ),
        currency: session.currency || "usd",
        transactionId: session.payment_intent || session.id,
        stripeSessionId: session.id,
        paymentStatus: "paid",
        paidAt: new Date(),
      },
    },
    { upsert: true },
  );
  await collections.users.updateOne(
    { email },
    { $set: { plan: "pro", planUpdatedAt: new Date() } },
  );
}
export default router;
