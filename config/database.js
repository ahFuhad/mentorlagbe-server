import "dotenv/config";
import { MongoClient } from "mongodb";

if (!process.env.MONGODB_URI)
  throw new Error(
    "MONGODB_URI is missing. Copy .env.example to .env and configure it.",
  );

export const mongoClient = new MongoClient(process.env.MONGODB_URI);
export const authDb = mongoClient.db(
  process.env.AUTH_DB_NAME || "mentorlagbe_auth",
);
export const appDb = mongoClient.db(process.env.APP_DB_NAME || "mentorlagbe");

export const collections = {
  users: appDb.collection("users"),
  tuitions: appDb.collection("tuitions"),
  applications: appDb.collection("applications"),
  payments: appDb.collection("payments"),
};

export async function connectDB() {
  await mongoClient.connect();
  await mongoClient.db("admin").command({ ping: 1 });
  await Promise.all([
    collections.users.createIndex({ email: 1 }, { unique: true }),
    collections.tuitions.createIndex({ tutorEmail: 1, createdAt: -1 }),
    collections.tuitions.createIndex({
      approvalStatus: 1,
      isActive: 1,
      createdAt: -1,
    }),
    collections.tuitions.createIndex({
      title: "text",
      subject: "text",
      description: "text",
    }),
    collections.applications.createIndex(
      { tuitionId: 1, studentEmail: 1 },
      { unique: true },
    ),
    collections.applications.createIndex({ tutorEmail: 1, appliedAt: -1 }),
    collections.applications.createIndex({ studentEmail: 1, appliedAt: -1 }),
    collections.payments.createIndex(
      { stripeSessionId: 1 },
      { unique: true, sparse: true },
    ),
    collections.payments.createIndex({ userEmail: 1, paidAt: -1 }),
  ]);
  console.log(
    `MongoDB connected. Application DB: ${appDb.databaseName}; Better Auth DB: ${authDb.databaseName}`,
  );
  return { authDb, appDb, collections };
}
