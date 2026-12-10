import "dotenv/config";
import express from "express";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";
import { connectDB } from "./config/database.js";
import { auth } from "./config/auth.js";
import { fulfillCheckout } from "./routes/payment.routes.js";
import authRoutes from "./routes/auth.routes.js";
import tuitionRoutes from "./routes/tuition.routes.js";
import applicationRoutes from "./routes/application.routes.js";
import bookmarkRoutes from "./routes/bookmark.routes.js";
import uploadRoutes from "./routes/upload.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";

const app = express();
const PORT = process.env.PORT || 5000;
app.disable("x-powered-by");
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  }),
);
app.get("/", (_req, res) =>
  res.json({ success: true, message: "MentorLagbe API is running." }),
);
app.get("/health", (_req, res) => res.json({ success: true, message: "OK" }));

// Stripe requires the unparsed raw request body for signature verification.
app.post(
  "/api/payments/webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    try {
      if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET)
        return res.status(503).send("Stripe webhook is not configured.");
      const Stripe = (await import("stripe")).default;
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
      const signature = req.headers["stripe-signature"];
      const event = stripe.webhooks.constructEvent(
        req.body,
        signature,
        process.env.STRIPE_WEBHOOK_SECRET,
      );
      if (event.type === "checkout.session.completed")
        await fulfillCheckout(event.data.object);
      res.json({ received: true });
    } catch (error) {
      console.error("Stripe webhook error:", error.message);
      res.status(400).send(`Webhook Error: ${error.message}`);
    }
  },
);

// Better Auth owns /api/auth/*; mount before express.json().
app.all("/api/auth/*splat", toNodeHandler(auth));
app.use(express.json({ limit: "1mb" }));
app.use("/api/auth-tools", authRoutes);
app.use("/api/tuitions", tuitionRoutes);
app.use("/api/applications", applicationRoutes);
app.use("/api/bookmarks", bookmarkRoutes);
app.use("/api/uploads", uploadRoutes);
app.use(
  "/api/payments",
  (req, res, next) => {
    console.log("[PAYMENT REQUEST]", req.method, req.originalUrl);
    next();
  },
  paymentRoutes,
);
app.use("/api/admin", adminRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use((_req, res) =>
  res.status(404).json({ success: false, message: "API route not found." }),
);
app.use((error, _req, res, _next) => {
  console.error(
    "[API ERROR]",
    _req.method,
    _req.originalUrl,
    error.stack || error,
  );
  const status = error.status || 500;
  res.status(status).json({
    success: false,
    message: status === 500 ? "Internal server error." : error.message,
  });
});

const start = async () => {
  try {
    await connectDB();
    app.listen(PORT, () =>
      console.log(`MentorLagbe API listening on port ${PORT}`),
    );
  } catch (error) {
    console.error("Server startup failed:", error);
    process.exit(1);
  }
};
start();
