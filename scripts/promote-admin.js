import "dotenv/config";
import { connectDB, collections, mongoClient } from "../config/database.js";
const email = process.argv[2] || process.env.ADMIN_EMAIL;
if (!email) {
  console.error("Usage: npm run promote-admin -- admin@example.com");
  process.exit(1);
}
try {
  await connectDB();
  const result = await collections.users.updateOne(
    { email: email.toLowerCase() },
    { $set: { role: "admin", updatedAt: new Date() } },
  );
  if (!result.matchedCount) {
    console.error(
      "No app user found. First register this email through Better Auth, then run this command.",
    );
    process.exitCode = 1;
  } else
    console.log(
      `Promoted ${email} to admin. Sign out and sign in again, then request a fresh JWT.`,
    );
} finally {
  await mongoClient.close();
}
