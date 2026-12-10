import "dotenv/config";

const baseURL = (process.env.API_BASE_URL || "http://localhost:5000").replace(
  /\/$/,
  "",
);
const origin = process.env.TEST_ORIGIN || "http://localhost:3000";
const allowRemote = process.env.ALLOW_REMOTE_API_TESTS === "true";
if (
  !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(baseURL) &&
  !allowRemote
) {
  console.error(
    "Safety stop: API_BASE_URL is not localhost. Set ALLOW_REMOTE_API_TESTS=true only if you intentionally want to test a remote server.",
  );
  process.exit(2);
}

let passed = 0;
let failed = 0;
const results = [];

function report(name, ok, detail = "") {
  if (ok) passed++;
  else failed++;
  results.push({ name, ok, detail });
  console.log(
    `${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`,
  );
}

async function request(
  path,
  { method = "GET", body, cookie, token, headers = {} } = {},
) {
  const requestHeaders = { Origin: origin, ...headers };
  if (body !== undefined && !(body instanceof FormData))
    requestHeaders["Content-Type"] = "application/json";
  if (body instanceof FormData) delete requestHeaders["Content-Type"];
  if (cookie) requestHeaders.Cookie = cookie;
  if (token) requestHeaders.Authorization = `Bearer ${token}`;
  const response = await fetch(`${baseURL}${path}`, {
    method,
    headers: requestHeaders,
    body:
      body === undefined
        ? undefined
        : body instanceof FormData
          ? body
          : JSON.stringify(body),
  });
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  const cookies =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : [response.headers.get("set-cookie")].filter(Boolean);
  return { status: response.status, ok: response.ok, data, cookies };
}

async function test(name, fn) {
  try {
    await fn();
  } catch (error) {
    report(name, false, error.message);
  }
}

async function login(email, password, label) {
  const response = await request("/api/auth/sign-in/email", {
    method: "POST",
    body: { email, password },
  });
  if (!response.ok)
    throw new Error(
      `Login returned ${response.status}: ${JSON.stringify(response.data)}`,
    );
  const cookie = response.cookies
    .map((value) => value.split(";")[0])
    .join("; ");
  if (!cookie)
    throw new Error("Login succeeded but no Set-Cookie header was received.");
  const tokenResponse = await request("/api/auth-tools/token", {
    method: "POST",
    cookie,
  });
  if (!tokenResponse.ok || !tokenResponse.data?.token)
    throw new Error(
      `JWT endpoint returned ${tokenResponse.status}: ${JSON.stringify(tokenResponse.data)}`,
    );
  return {
    cookie,
    token: tokenResponse.data.token,
    user: tokenResponse.data.user,
    label,
  };
}

console.log(`\nMentorLagbe API smoke tests: ${baseURL}`);
console.log(
  "These checks do not create, edit, or delete application records.\n",
);

await test("GET /health", async () => {
  const r = await request("/health");
  if (!r.ok || r.data?.success !== true)
    throw new Error(`HTTP ${r.status}: ${JSON.stringify(r.data)}`);
  report("GET /health", true, `HTTP ${r.status}`);
});

await test("GET /api/tuitions (public listing)", async () => {
  const r = await request("/api/tuitions");
  if (!r.ok || !Array.isArray(r.data?.data))
    throw new Error(`HTTP ${r.status}: ${JSON.stringify(r.data)}`);
  report(
    "GET /api/tuitions (public listing)",
    true,
    `${r.data.data.length} item(s) in first page`,
  );
});

await test("GET /api/auth-tools/me rejects anonymous requests", async () => {
  const r = await request("/api/auth-tools/me");
  if (r.status !== 401)
    throw new Error(`Expected 401, got ${r.status}: ${JSON.stringify(r.data)}`);
  report("GET /api/auth-tools/me rejects anonymous requests", true, "HTTP 401");
});

const studentEmail = process.env.TEST_STUDENT_EMAIL;
const studentPassword = process.env.TEST_STUDENT_PASSWORD;
if (!studentEmail || !studentPassword) {
  report(
    "Student authentication + JWT checks",
    false,
    "Set TEST_STUDENT_EMAIL and TEST_STUDENT_PASSWORD in .env",
  );
} else {
  let student;
  await test("Student login and cookie session", async () => {
    student = await login(studentEmail, studentPassword, "student");
    if (student.user?.role !== "student")
      throw new Error(
        `Expected student role, got ${student.user?.role || "unknown"}`,
      );
    const session = await request("/api/auth/get-session", {
      cookie: student.cookie,
    });
    if (!session.ok || !session.data?.user)
      throw new Error(
        `Session check returned ${session.status}: ${JSON.stringify(session.data)}`,
      );
    report(
      "Student login and cookie session",
      true,
      "session cookie recognized",
    );
  });
  if (student) {
    await test("Application JWT issuance and protected profile", async () => {
      const me = await request("/api/auth-tools/me", { token: student.token });
      if (!me.ok || me.data?.user?.email !== studentEmail)
        throw new Error(`HTTP ${me.status}: ${JSON.stringify(me.data)}`);
      report(
        "Application JWT issuance and protected profile",
        true,
        "Bearer token accepted",
      );
    });
    await test("Student can access student application list", async () => {
      const r = await request("/api/applications/mine", {
        token: student.token,
      });
      if (!r.ok || !Array.isArray(r.data?.data))
        throw new Error(`HTTP ${r.status}: ${JSON.stringify(r.data)}`);
      report(
        "Student can access student application list",
        true,
        `HTTP ${r.status}`,
      );
    });
    await test("Student can access bookmarks", async () => {
      const r = await request("/api/bookmarks", { token: student.token });
      if (!r.ok || !Array.isArray(r.data?.data))
        throw new Error(`HTTP ${r.status}: ${JSON.stringify(r.data)}`);
      report("Student can access bookmarks", true, `HTTP ${r.status}`);
    });
    await test("Student can access dashboard stats", async () => {
      const r = await request("/api/dashboard/stats", { token: student.token });
      if (!r.ok || !r.data?.success)
        throw new Error(`HTTP ${r.status}: ${JSON.stringify(r.data)}`);
      report("Student can access dashboard stats", true, `HTTP ${r.status}`);
    });
    await test("Student is blocked from tutor-only tuition list", async () => {
      const r = await request("/api/tuitions/mine", { token: student.token });
      if (r.status !== 403)
        throw new Error(
          `Expected 403, got ${r.status}: ${JSON.stringify(r.data)}`,
        );
      report(
        "Student is blocked from tutor-only tuition list",
        true,
        "HTTP 403",
      );
    });
  }
}

const tutorEmail = process.env.TEST_TUTOR_EMAIL;
const tutorPassword = process.env.TEST_TUTOR_PASSWORD;
if (tutorEmail && tutorPassword) {
  await test("Tutor JWT and role permissions", async () => {
    const tutor = await login(tutorEmail, tutorPassword, "tutor");
    if (tutor.user?.role !== "tutor")
      throw new Error(
        `Expected tutor role, got ${tutor.user?.role || "unknown"}`,
      );
    const own = await request("/api/tuitions/mine", { token: tutor.token });
    if (!own.ok || !Array.isArray(own.data?.data))
      throw new Error(`Tutor tuition list returned ${own.status}`);
    const denied = await request("/api/applications/mine", {
      token: tutor.token,
    });
    if (denied.status !== 403)
      throw new Error(
        `Expected student-only route to return 403, got ${denied.status}`,
      );
    report(
      "Tutor JWT and role permissions",
      true,
      "tutor route allowed; student route blocked",
    );
  });
} else {
  console.log(
    "SKIP  Tutor checks — optional TEST_TUTOR_EMAIL / TEST_TUTOR_PASSWORD not configured",
  );
}

const adminEmail = process.env.TEST_ADMIN_EMAIL;
const adminPassword = process.env.TEST_ADMIN_PASSWORD;
if (adminEmail && adminPassword) {
  await test("Admin JWT and admin dashboard permissions", async () => {
    const admin = await login(adminEmail, adminPassword, "admin");
    if (admin.user?.role !== "admin")
      throw new Error(
        `Expected admin role, got ${admin.user?.role || "unknown"}`,
      );
    const stats = await request("/api/admin/stats", { token: admin.token });
    if (!stats.ok || !stats.data?.success)
      throw new Error(`Admin stats returned ${stats.status}`);
    report(
      "Admin JWT and admin dashboard permissions",
      true,
      "admin-only route accepted",
    );
  });
} else {
  console.log(
    "SKIP  Admin checks — optional TEST_ADMIN_EMAIL / TEST_ADMIN_PASSWORD not configured",
  );
}

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed) process.exitCode = 1;
