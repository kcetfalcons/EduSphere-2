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
type LibraryBook = { id: string; schoolId: string; title: string; author: string; category: string; year: number; available: number; total: number; shelf: string; summary: string };
type LibraryRequest = { id: string; schoolId: string; bookId: string; userId: string; status: "requested" | "approved" | "declined" | "returned"; requestedAt: string };

const dataFile = process.env.PORTAL_DATA_PATH || join(process.cwd(), "data", "portal-schools.json");
const seedSchools: School[] = [
  { id: "bih01", name: "Bihar International School", location: "Patna, Bihar", principal: "Dr. Anjali Sharma", students: "1,248", status: "Active", addedBy: "Main admin" },
  { id: "bih02", name: "Bihar Inter College", location: "Gaya, Bihar", principal: "Rajesh Kumar", students: "986", status: "Active", addedBy: "Main admin" },
  { id: "del01", name: "Delhi Public Academy", location: "New Delhi, Delhi", principal: "Neha Verma", students: "1,560", status: "Active", addedBy: "Super admin" },
  { id: "pat03", name: "The Heritage School", location: "Patna, Bihar", principal: "Amit Sinha", students: "842", status: "Active", addedBy: "Main admin" },
];
const libraryFile = join(process.cwd(), "data", "portal-library.json");
const seedBooks: LibraryBook[] = [
  { id: "book-bih01-001", schoolId: "bih01", title: "The Blue Umbrella", author: "Ruskin Bond", category: "Fiction", year: 1980, available: 4, total: 6, shelf: "A · 12", summary: "A small umbrella brings unexpected change to a quiet Himalayan village." },
  { id: "book-bih01-002", schoolId: "bih01", title: "Wings of Fire", author: "A. P. J. Abdul Kalam", category: "Biography", year: 1999, available: 3, total: 5, shelf: "B · 04", summary: "An inspiring account of curiosity, perseverance, and a life in science." },
  { id: "book-bih01-003", schoolId: "bih01", title: "The Hobbit", author: "J. R. R. Tolkien", category: "Fantasy", year: 1937, available: 2, total: 4, shelf: "C · 08", summary: "An unexpected adventure takes a quiet hobbit far beyond the Shire." },
  { id: "book-bih01-004", schoolId: "bih01", title: "A Brief History of Time", author: "Stephen Hawking", category: "Science", year: 1988, available: 2, total: 3, shelf: "S · 02", summary: "A curious journey through space, time, and the universe." },
  { id: "book-bih01-005", schoolId: "bih01", title: "Malgudi Days", author: "R. K. Narayan", category: "Fiction", year: 1943, available: 5, total: 7, shelf: "A · 06", summary: "Warm and witty stories from the memorable town of Malgudi." },
  { id: "book-bih01-006", schoolId: "bih01", title: "The Diary of a Young Girl", author: "Anne Frank", category: "Biography", year: 1947, available: 1, total: 4, shelf: "B · 09", summary: "A moving account of hope and courage through a young writer's diary." },
  { id: "book-bih01-007", schoolId: "bih01", title: "The Jungle Book", author: "Rudyard Kipling", category: "Adventure", year: 1894, available: 3, total: 5, shelf: "C · 03", summary: "Mowgli's adventures unfold in a world full of friendship and discovery." },
  { id: "book-bih01-008", schoolId: "bih01", title: "Matilda", author: "Roald Dahl", category: "Fiction", year: 1988, available: 4, total: 5, shelf: "A · 15", summary: "A brilliant young reader discovers that courage can change everything." },
  { id: "book-bih02-001", schoolId: "bih02", title: "Discovery of India", author: "Jawaharlal Nehru", category: "History", year: 1946, available: 2, total: 4, shelf: "H · 01", summary: "An exploration of India's history, culture, and ideas." },
  { id: "book-bih02-002", schoolId: "bih02", title: "Cosmos", author: "Carl Sagan", category: "Science", year: 1980, available: 3, total: 4, shelf: "S · 03", summary: "A celebration of scientific discovery and our place in the universe." },
];
const seedRequests: LibraryRequest[] = [];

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

function loadLibraryData<T>(file: string, seed: T[]): T[] {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(seed, null, 2), { mode: 0o600 });
    return seed;
  }
}

let books = loadLibraryData(libraryFile, seedBooks);
let libraryRequests = loadLibraryData(join(process.cwd(), "data", "portal-library-requests.json"), seedRequests);

function persistLibraryData(file: string, value: unknown) {
  writeFileSync(file, JSON.stringify(value, null, 2), { mode: 0o600 });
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

router.get("/library/books", (req, res) => {
  const session = requireUser(req, res, ["Principal", "Teacher", "Student"]);
  if (!session) return;
  if (!session.user.schoolId) {
    res.status(403).json({ error: "A school account is required to open the library." });
    return;
  }
  res.json({ books: books.filter(book => book.schoolId === session.user.schoolId) });
});

router.get("/library/requests", (req, res) => {
  const session = requireUser(req, res, ["Principal", "Student"]);
  if (!session) return;
  if (!session.user.schoolId) {
    res.status(403).json({ error: "A school account is required to open library requests." });
    return;
  }
  const schoolRequests = libraryRequests.filter(request => request.schoolId === session.user.schoolId);
  res.json({ requests: session.user.role === "Principal" ? schoolRequests : schoolRequests.filter(request => request.userId === session.user.id) });
});

router.post("/library/requests", (req, res) => {
  const session = requireUser(req, res, ["Student"]);
  if (!session) return;
  const bookId = typeof req.body?.bookId === "string" ? req.body.bookId : "";
  const schoolId = session.user.schoolId;
  const book = books.find(entry => entry.id === bookId && entry.schoolId === schoolId);
  if (!schoolId || !book) {
    res.status(404).json({ error: "That book isn't available in your school library." });
    return;
  }
  const hasOpenRequest = libraryRequests.some(request => request.userId === session.user.id && request.bookId === bookId && (request.status === "requested" || request.status === "approved"));
  const pendingCount = libraryRequests.filter(request => request.bookId === bookId && request.status === "requested").length;
  if (hasOpenRequest) {
    res.status(409).json({ error: "You already have an open request for this book." });
    return;
  }
  if (book.available - pendingCount < 1) {
    res.status(409).json({ error: "This title is currently fully reserved." });
    return;
  }
  const request: LibraryRequest = { id: `LIB-${randomBytes(8).toString("hex")}`, schoolId, bookId, userId: session.user.id, status: "requested", requestedAt: new Date().toISOString() };
  libraryRequests = [...libraryRequests, request];
  persistLibraryData(join(process.cwd(), "data", "portal-library-requests.json"), libraryRequests);
  res.status(201).json({ request });
});

router.patch("/library/requests/:requestId", (req, res) => {
  const session = requireUser(req, res, ["Principal"]);
  if (!session) return;
  const action = req.body?.action;
  if (!session.user.schoolId || !["approve", "decline", "return"].includes(action)) {
    res.status(400).json({ error: "Choose a valid library action." });
    return;
  }
  const request = libraryRequests.find(entry => entry.id === req.params.requestId && entry.schoolId === session.user.schoolId);
  if (!request) {
    res.status(404).json({ error: "Library request not found." });
    return;
  }
  const book = books.find(entry => entry.id === request.bookId && entry.schoolId === session.user.schoolId);
  if (!book) {
    res.status(404).json({ error: "The requested book is no longer in this library." });
    return;
  }
  if (action === "approve" && request.status === "requested") {
    if (book.available < 1) {
      res.status(409).json({ error: "No copies are currently available to approve." });
      return;
    }
    book.available -= 1;
    request.status = "approved";
  } else if (action === "decline" && request.status === "requested") {
    request.status = "declined";
  } else if (action === "return" && request.status === "approved") {
    book.available = Math.min(book.total, book.available + 1);
    request.status = "returned";
  } else {
    res.status(409).json({ error: "That action isn't valid for this request status." });
    return;
  }
  persistLibraryData(libraryFile, books);
  persistLibraryData(join(process.cwd(), "data", "portal-library-requests.json"), libraryRequests);
  res.json({ request, book });
});

export const portalRouter = router;
