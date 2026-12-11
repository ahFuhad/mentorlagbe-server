import "dotenv/config";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { jwt } from "better-auth/plugins";
import { authDb, mongoClient, collections } from "./database.js";
import {
  addOAuthServerContext,
  createAuthMiddleware,
  getOAuthState,
} from "better-auth/api";

if (!process.env.BETTER_AUTH_SECRET)
  throw new Error("BETTER_AUTH_SECRET is missing.");

export const auth = betterAuth({
  database: mongodbAdapter(authDb, { client: mongoClient }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL || "http://localhost:5000",
  trustedOrigins: [process.env.CLIENT_URL || "http://localhost:3000"],
  advanced: {
    cookies: {
      state: {
        attributes: {
          sameSite: "none",
          secure: true,
        },
      },
    },
  },
  emailAndPassword: { enabled: true, requireEmailVerification: false },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: true,
        defaultValue: "student",
        input: true,
      },
    },
  },
    hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (
        ctx.path === "/sign-in/social" &&
        ctx.body?.provider === "google"
      ) {
        const requestedRole = ctx.body?.additionalData?.role;

        if (requestedRole === "student" || requestedRole === "tutor") {
          await addOAuthServerContext({ role: requestedRole });
        } else if (requestedRole !== undefined) {
          throw new Error("Invalid account role.");
        }
      }
    }),
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user, ctx) => {
          let requestedRole = user.role;

          if (ctx.path === "/callback/:id") {
            const oauthState = await getOAuthState();
            const oauthRole = oauthState?.serverContext?.role;

            if (oauthRole !== "student" && oauthRole !== "tutor") {
              throw new Error("Please select a valid account role.");
            }

            requestedRole = oauthRole;
          }

          if (requestedRole && !["student", "tutor"].includes(requestedRole)) {
            throw new Error(
              "Public registration only supports student or tutor roles.",
            );
          }

          return { data: { ...user, role: requestedRole || "student" } };
        },
        after: async (user) => {
          const safeRole = ["student", "tutor"].includes(user.role)
            ? user.role
            : "student";
          await collections.users.updateOne(
            { email: user.email },
            {
              $setOnInsert: {
                name: user.name || "",
                email: user.email,
                image: user.image || "",
                role: safeRole,
                phone: "",
                bio: "",
                plan: "free",
                createdAt: new Date(),
              },
            },
            { upsert: true },
          );
        },
      },
    },
  },
  plugins: [jwt()],
});
