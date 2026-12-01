import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Request, RequestHandler } from "express";
import { Router } from "express";

type Role = "Super admin" | "Main admin" | "Principal" | "Teacher" | "Student";
type School = { id: string; name: string; location: string; principal: string; students: string; status: "Active" | "Pending"; addedBy: string };
type User = { id: string; name: string; role: Role; schoolId?: string };
type Account = User & { salt: Buffer; passwordHash: Buffer };
type Session = { user: User; expiresAt: number };

const dataFile = process.env.PORTAL_DATA_PATH || join(process.cwd(), "data", "portal-schools.json");
const seedSchools: School[] = [
  { id: "bih01", name: "Bihar International School", location: "Patna, Bihar", principal: "Dr. Anjali Sharma", students: "1,248", status: "Active", addedBy: "Main admin" },
  { id: "bih02", name: "Bihar Inter College", location: "Gaya, Bihar", principal: "Rajesh Kumar", students: "986", status: "Active", addedBy: "Main admin" },
  { id: "del01", name: "Delhi Public Academy", location: "New Delhi, Delhi", principal: "Neha Verma", students: "1,560", status: "Active", addedBy: "Super admin" },
  { id: "pat03", name: "The Heritage School", location: "Patna, Bihar", principal: "Amit Sinha", students: "842", status: "Active", addedBy: "Main admin" },
];

function loadSchools(): School[] {
  try {
    return JSON.parse(readFileSync(dataFile, "utf8")) as School[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    mkdirSync(dirname(dataFile), { recursive: true });
    writeFileSync(dataFile, JSON.stringify(seedSchools, null, 2), { mode: 0o600 });
    return seedSchools;
  }
}

let schools = loadSchools();
const sessions = new Map<string, Session>();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const accounts: Account[] = [];
const dummySalt = randomBytes(16);
const dummyHash = scryptSync("invalid-password", dummySalt, 64);

function addAccount(id: string, password: string, name: string, role: Role, schoolId?: string) {
  const salt = randomBytes(16);
  accounts.push({ id, name, role, schoolId, salt, passwordHash: scryptSync(password, salt, 64) });
}

addAccount("sup", process.env.DEMO_SUPER_ADMIN_PASSWORD || "99882", "Super Admin", "Super admin");
addAccount("admin", process.env.DEMO_MAIN_ADMIN_PASSWORD || "12345", "Main Admin", "Main admin");
addAccount("principal", process.env.DEMO_PRINCIPAL_PASSWORD || "demo123", "Anjali Sharma", "Principal", "bih01");
addAccount("teacher", process.env.DEMO_TEACHER_PASSWORD || "demo123", "Priya Singh", "Teacher", "bih01");
addAccount("ADM1001", process.env.DEMO_STUDENT_PASSWORD || "demo123", "Aarav Kumar", "Student", "bih01");

const router = Router();
const sessionCookie = "campusly_session";
const sessionDuration = 8 * 60 * 60 * 1000;

function readSession(req: Request): Session | undefined {
  const cookie = req.headers.cookie?.split(";").map(value => value.trim()).find(value => value.startsWith(`${sessionCookie}=`));
  const sessionId = cookie?.slice(sessionCookie.length + 1);
  if (!sessionId) return undefined;
  const session = sessions.get(sessionId);
  if (!session || session.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return undefined;
  }
  return session;
}

function sendSessionCookie(res: Parameters<RequestHandler>[1], sessionId: string) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${sessionCookie}=${sessionId}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${sessionDuration / 1000}${secure}`);
}

function clearSessionCookie(res: Parameters<RequestHandler>[1]) {
  res.setHeader("Set-Cookie", `${sessionCookie}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
}

function requireUser(req: Request, res: Parameters<RequestHandler>[1], allowed?: Role[]): Session | undefined {
  const session = readSession(req);
  if (!session) {
    res.status(401).json({ error: "Please sign in to continue." });
    return undefined;
  }
  if (allowed && !allowed.includes(session.user.role)) {
    res.status(403).json({ error: "You don't have permission to do that." });
    return undefined;
  }
  return session;
}

function persistSchools() {
  writeFileSync(dataFile, JSON.stringify(schools, null, 2), { mode: 0o600 });
}

router.get("/lookup/:schoolId", (req, res) => {
  const schoolId = req.params.schoolId.trim().toLowerCase();
  if (schoolId === "@admn") {
    res.json({ portal: "admin" });
    return;
  }
  const school = schools.find(entry => entry.id.toLowerCase() === schoolId && entry.status === "Active");
  if (!school) {
    res.status(404).json({ error: "We couldn't find that school ID. Please check and try again." });
    return;
  }
  res.json({ portal: "school", school: { id: school.id, name: school.name, location: school.location } });
});

router.post("/auth/login", (req, res) => {
  const ip = req.ip || "unknown";
  const attempt = loginAttempts.get(ip);
  if (attempt && attempt.resetAt > Date.now() && attempt.count >= 10) {
    res.status(429).json({ error: "Too many sign-in attempts. Please try again in a few minutes." });
    return;
  }

  const id = typeof req.body?.id === "string" ? req.body.id.trim() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const schoolId = typeof req.body?.schoolId === "string" ? req.body.schoolId.trim().toLowerCase() : "";
  const eligible = id.length <= 64 && password.length <= 128;
  const account = eligible ? accounts.find(entry => entry.id === id) : undefined;
  const hash = account ? scryptSync(password, account.salt, 64) : scryptSync(password.slice(0, 128), dummySalt, 64);
  const passwordMatches = timingSafeEqual(hash, account?.passwordHash || dummyHash);
  const adminPortal = schoolId === "@admn";
  const correctPortal = adminPortal
    ? account && !account.schoolId
    : account?.schoolId === schoolId && schools.some(school => school.id === schoolId && school.status === "Active");

  if (!account || !passwordMatches || !correctPortal) {
    const current = attempt && attempt.resetAt > Date.now() ? attempt : { count: 0, resetAt: Date.now() + 15 * 60 * 1000 };
    current.count += 1;
    loginAttempts.set(ip, current);
    res.status(401).json({ error: "Invalid ID or password for this portal. Please try again." });
    return;
  }

  loginAttempts.delete(ip);
  const sessionId = randomBytes(32).toString("hex");
  const session: Session = { user: { id: account.id, name: account.name, role: account.role, schoolId: account.schoolId }, expiresAt: Date.now() + sessionDuration };
  sessions.set(sessionId, session);
  sendSessionCookie(res, sessionId);
  res.json({ user: session.user, school: account.schoolId ? schools.find(entry => entry.id === account.schoolId) : undefined });
});

router.get("/auth/me", (req, res) => {
  const session = readSession(req);
  if (!session) {
    res.status(401).json({ error: "Not signed in." });
    return;
  }
  res.json({ user: session.user, school: session.user.schoolId ? schools.find(entry => entry.id === session.user.schoolId) : undefined });
});

router.post("/auth/logout", (req, res) => {
  const cookie = req.headers.cookie?.split(";").map(value => value.trim()).find(value => value.startsWith(`${sessionCookie}=`));
  const sessionId = cookie?.slice(sessionCookie.length + 1);
  if (sessionId) sessions.delete(sessionId);
  clearSessionCookie(res);
  res.status(204).end();
});

router.get("/schools", (req, res) => {
  if (!requireUser(req, res, ["Super admin", "Main admin"])) return;
  res.json({ schools });
});

router.post("/schools", (req, res) => {
  const session = requireUser(req, res, ["Super admin", "Main admin"]);
  if (!session) return;
  const { name, id, location, principal } = req.body ?? {};
  if (![name, id, location, principal].every(value => typeof value === "string" && value.trim().length > 0)) {
    res.status(400).json({ error: "School name, ID, location, and principal are required." });
    return;
  }
  const normalizedId = id.trim().toLowerCase();
  if (!/^[a-z0-9-]{2,24}$/.test(normalizedId)) {
    res.status(400).json({ error: "School IDs must be 2–24 characters and use letters, numbers, or hyphens." });
    return;
  }
  if (schools.some(school => school.id.toLowerCase() === normalizedId)) {
    res.status(409).json({ error: "This school ID is already in use." });
    return;
  }
  const school: School = { id: normalizedId, name: name.trim(), location: location.trim(), principal: principal.trim(), students: "0", status: "Active", addedBy: session.user.role };
  schools = [...schools, school];
  persistSchools();
  res.status(201).json({ school });
});

router.delete("/schools/:schoolId", (req, res) => {
  if (!requireUser(req, res, ["Super admin", "Main admin"])) return;
  const schoolId = req.params.schoolId.trim().toLowerCase();
  if (req.body?.confirmId !== schoolId) {
    res.status(400).json({ error: "Enter the exact school ID to confirm removal." });
    return;
  }
  const existing = schools.find(school => school.id.toLowerCase() === schoolId);
  if (!existing) {
    res.status(404).json({ error: "School not found." });
    return;
  }
  schools = schools.filter(school => school.id.toLowerCase() !== schoolId);
  persistSchools();
  res.status(200).json({ school: existing });
});

export const portalRouter = router;
