import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Bell, BookOpen, BookOpenCheck,
  Building2, Check, CheckCircle2, ChevronDown, ChevronRight, CircleHelp, ClipboardList,
  Clock3, Eye, EyeOff, GraduationCap, LayoutGrid, LibraryBig, LockKeyhole, LogOut,
  MapPin, Menu, Plus, Search, Settings, ShieldCheck, Sparkles, Trash2, Users, X,
} from "lucide-react";

type School = { id: string; name: string; location: string; principal: string; students: string; status: "Active" | "Pending"; addedBy: string };
type Role = "Super admin" | "Main admin" | "Principal" | "Teacher" | "Student";
type User = { id: string; role: Role; name: string };
type Book = { id: string; schoolId: string; title: string; author: string; category: string; year: number; available: number; total: number; shelf: string; summary: string };
type LibraryRequest = { id: string; schoolId: string; bookId: string; userId: string; status: "requested" | "approved" | "declined" | "returned"; requestedAt: string };
type ApiError = { error?: string };

function Brand() {
  return <div className="brand"><span className="brand-mark"><GraduationCap size={21} strokeWidth={2.2} /></span><span>EduSphere<span className="brand-period">.</span></span></div>;
}

async function readError(response: Response) {
  const data = await response.json().catch(() => ({})) as ApiError;
  return data.error || "Something went wrong. Please try again.";
}

function BookArtwork({ index }: { index: number }) {
  const palettes = ["book-cover-blue", "book-cover-green", "book-cover-rose", "book-cover-gold", "book-cover-violet"];
  return <div className={`book-art ${palettes[index % palettes.length]}`}><span className="book-art-top">EDUSPHERE LIBRARY</span><BookOpen size={30} strokeWidth={1.4} /><span className="book-art-bottom">READ · WONDER · GROW</span></div>;
}

export default function Index() {
  const [step, setStep] = useState<"school" | "confirm" | "login" | "dashboard">("school");
  const [schoolId, setSchoolId] = useState("");
  const [selectedSchool, setSelectedSchool] = useState<School | null>(null);
  const [schools, setSchools] = useState<School[]>([]);
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [section, setSection] = useState("Overview");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<"add" | "delete" | null>(null);
  const [target, setTarget] = useState<School | null>(null);
  const [confirmId, setConfirmId] = useState("");
  const [newSchool, setNewSchool] = useState({ name: "", id: "", location: "", principal: "" });
  const [mobileMenu, setMobileMenu] = useState(false);
  const [books, setBooks] = useState<Book[]>([]);
  const [libraryRequests, setLibraryRequests] = useState<LibraryRequest[]>([]);
  const [bookSearch, setBookSearch] = useState("");
  const [category, setCategory] = useState("All books");
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState("");
  const [busyBook, setBusyBook] = useState("");

  const isAdminPortal = schoolId.trim().toLowerCase() === "@admn";
  const fetchSchools = async () => {
    const response = await fetch("/api/portal/schools", { credentials: "same-origin" });
    if (response.ok) setSchools((await response.json() as { schools: School[] }).schools);
  };
  const acceptSession = (data: { user: User; school?: School }) => {
    setUser(data.user);
    setSelectedSchool(data.school || null);
    setSchoolId(data.school ? data.school.id : "@admn");
    setSection("Overview");
    setStep("dashboard");
    setPassword("");
    if (data.user.role === "Super admin" || data.user.role === "Main admin") void fetchSchools();
    else void loadLibrary();
  };
  useEffect(() => {
    fetch("/api/portal/auth/me", { credentials: "same-origin" })
      .then(async response => response.ok ? response.json() as Promise<{ user: User; school?: School }> : null)
      .then(data => { if (data) acceptSession(data); })
      .catch(() => undefined);
  }, []);

  const loadLibrary = async () => {
    setLibraryLoading(true);
    setLibraryError("");
    try {
      const bookResponse = await fetch("/api/portal/library/books", { credentials: "same-origin" });
      if (!bookResponse.ok) throw new Error(await readError(bookResponse));
      setBooks((await bookResponse.json() as { books: Book[] }).books);
      if (user?.role === "Principal" || user?.role === "Student") {
        const requestResponse = await fetch("/api/portal/library/requests", { credentials: "same-origin" });
        if (!requestResponse.ok) throw new Error(await readError(requestResponse));
        setLibraryRequests((await requestResponse.json() as { requests: LibraryRequest[] }).requests);
      } else setLibraryRequests([]);
    } catch (cause) {
      setLibraryError(cause instanceof Error ? cause.message : "Unable to load the library.");
    } finally {
      setLibraryLoading(false);
    }
  };
  const setActiveSection = (next: string) => {
    setSection(next);
    setMobileMenu(false);
    if (next === "Library") void loadLibrary();
  };
  const verifySchool = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      const response = await fetch(`/api/portal/lookup/${encodeURIComponent(schoolId.trim())}`);
      const data = await response.json() as { portal?: string; school?: School; error?: string };
      if (!response.ok) { setError(data.error || "We couldn't find that school ID. Please check and try again."); return; }
      if (data.portal === "admin") { setSelectedSchool(null); setStep("login"); return; }
      setSelectedSchool(data.school || null);
      setStep("confirm");
    } catch { setError("Unable to reach the school directory. Please try again."); }
  };
  const login = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      const response = await fetch("/api/portal/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ id: userId, password, schoolId: isAdminPortal ? "@admn" : selectedSchool?.id }),
      });
      const data = await response.json() as { user?: User; school?: School; error?: string };
      if (!response.ok || !data.user) { setError(data.error || "Invalid ID or password for this portal. Please try again."); return; }
      acceptSession({ ...data, user: data.user });
    } catch { setError("Unable to sign in right now. Please try again."); }
  };
  const logout = async () => {
    await fetch("/api/portal/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => undefined);
    setStep("school"); setSchoolId(""); setUserId(""); setPassword(""); setError(""); setUser(null); setSelectedSchool(null); setSchools([]); setBooks([]); setLibraryRequests([]);
  };
  const addSchool = async (event: React.FormEvent) => {
    event.preventDefault(); setError("");
    try {
      const response = await fetch("/api/portal/schools", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify(newSchool),
      });
      const data = await response.json() as { school?: School; error?: string };
      if (!response.ok || !data.school) { setError(data.error || "Unable to add this school."); return; }
      setSchools(current => [...current, data.school!]);
      setNewSchool({ name: "", id: "", location: "", principal: "" }); setModal(null); setSection("Schools");
    } catch { setError("Unable to save this school. Please try again."); }
  };
  const requestBook = async (book: Book) => {
    setBusyBook(book.id); setLibraryError("");
    try {
      const response = await fetch("/api/portal/library/requests", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ bookId: book.id }),
      });
      if (!response.ok) throw new Error(await readError(response));
      const data = await response.json() as { request: LibraryRequest };
      setLibraryRequests(current => [...current, data.request]);
    } catch (cause) {
      setLibraryError(cause instanceof Error ? cause.message : "Unable to request this book.");
    } finally { setBusyBook(""); }
  };
  const updateRequest = async (request: LibraryRequest, action: "approve" | "decline" | "return") => {
    setBusyBook(request.id); setLibraryError("");
    try {
      const response = await fetch(`/api/portal/library/requests/${encodeURIComponent(request.id)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ action }),
      });
      if (!response.ok) throw new Error(await readError(response));
      const data = await response.json() as { request: LibraryRequest; book: Book };
      setLibraryRequests(current => current.map(item => item.id === data.request.id ? data.request : item));
      setBooks(current => current.map(book => book.id === data.book.id ? data.book : book));
    } catch (cause) {
      setLibraryError(cause instanceof Error ? cause.message : "Unable to update this request.");
    } finally { setBusyBook(""); }
  };
  const filteredSchools = schools.filter(school => `${school.name} ${school.id} ${school.location}`.toLowerCase().includes(search.toLowerCase()));
  const categories = useMemo(() => ["All books", ...new Set(books.map(book => book.category))], [books]);
  const filteredBooks = books.filter(book => {
    const matchesCategory = category === "All books" || book.category === category;
    const matchesSearch = `${book.title} ${book.author} ${book.category}`.toLowerCase().includes(bookSearch.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  if (step === "dashboard" && user) {
    const admin = user.role === "Super admin" || user.role === "Main admin";
    const schoolUser = !admin;
    const nav = admin
      ? ["Overview", "Schools", "Administrators", "Requests", "Settings"]
      : ["Overview", "Classes", "Teachers", "Notices", "Library", "Settings"];
    const icons = [LayoutGrid, BookOpen, Users, ClipboardList, Settings, LibraryBig];
    const openRequests = libraryRequests.filter(request => request.status === "requested").length;
    const myOpenLoans = libraryRequests.filter(request => request.userId === user.id && request.status === "approved").length;
    return <div className="dashboard-shell">
      <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""}`}>
        <Brand />
        <button className="mobile-close" onClick={() => setMobileMenu(false)} aria-label="Close menu"><X size={20}/></button>
        <div className="workspace-label">YOUR WORKSPACE</div>
        <div className="workspace"><span className="workspace-icon"><Building2 size={18}/></span><span><strong>{admin ? "EduSphere Network" : selectedSchool?.name}</strong><small>{user.role} account</small></span><ChevronDown size={15}/></div>
        <div className="workspace-label nav-label">MENU</div>
        <nav>{nav.map((item, index) => { const Icon = item === "Library" ? LibraryBig : icons[index]; return <button key={item} className={`nav-item ${section === item ? "selected" : ""}`} onClick={() => setActiveSection(item)}><Icon size={18}/>{item}{item === "Library" && <span className="nav-count">New</span>}</button>; })}</nav>
        <div className="sidebar-bottom"><div className="help-card"><span className="help-icon"><Sparkles size={17}/></span><strong>A little more connected.</strong><p>Everything your school community needs, all in one place.</p></div><button className="profile" onClick={logout}><span className="avatar">{user.name.split(" ").map(part => part[0]).join("").slice(0,2)}</span><span><strong>{user.name}</strong><small>{user.role}</small></span><LogOut size={17}/></button></div>
      </aside>
      <main className="dashboard-main">
        <header className="dash-header"><button className="mobile-menu" onClick={() => setMobileMenu(true)} aria-label="Open menu"><Menu size={22}/></button><div className="breadcrumbs">Workspace <ChevronRight size={14}/> <strong>{section}</strong></div><div className="dash-header-right"><span className="connected-pill"><span/> Connected</span><button className="notification-button" aria-label="Notifications"><Bell size={18}/></button><span className="header-avatar">{user.name[0]}</span></div></header>
        <div className="dashboard-content">
          <div className="dash-title-row"><div><div className="eyebrow"><span/> EDUSPHERE · {user.role.toUpperCase()}</div><h1>{section === "Overview" ? `Good morning, ${user.name.split(" ")[0]}.` : section}</h1><p>{section === "Overview" ? "Your school day, thoughtfully organized." : section === "Library" ? "A world of ideas, just one good book away." : `Everything you need for ${section.toLowerCase()}, in one place.`}</p></div>{admin && (section === "Overview" || section === "Schools") && <button className="primary-button add-button" onClick={() => { setError(""); setModal("add"); }}><Plus size={18}/> Add school</button>}</div>
          {section === "Overview" && <>
            <div className="welcome-banner"><div className="banner-copy"><span className="banner-tag"><Sparkles size={14}/> A BRIGHTER WAY TO LEARN</span><h2>Make room for<br/>what matters<span>.</span></h2><p>Bring your school community together with one simple, welcoming space.</p><button onClick={() => setActiveSection(admin ? "Schools" : "Library")}>{admin ? "Explore your schools" : "Visit the library"} <ArrowRight size={16}/></button></div><div className="banner-illustration"><div className="banner-sun"/><div className="banner-stack stack-one"/><div className="banner-stack stack-two"/><div className="banner-book"><BookOpenCheck size={42}/></div><span className="banner-spark spark-a">✦</span><span className="banner-spark spark-b">✳</span></div></div>
            <div className="section-heading"><div><h2>At a glance</h2><p>A small snapshot of your school community.</p></div><span className="updated"><span/> JUST FOR YOU</span></div>
            <div className="stats-grid">{(admin ? [
              { label: "Schools", value: String(schools.length).padStart(2,"0"), icon: Building2, color: "lavender", note: "In your network" },
              { label: "Active schools", value: String(schools.filter(school => school.status === "Active").length).padStart(2,"0"), icon: CheckCircle2, color: "sage", note: "Ready for learning" },
              { label: "Administrators", value: user.role === "Super admin" ? "02" : "01", icon: Users, color: "sky", note: "Across your network" },
              { label: "Requests", value: "00", icon: ClipboardList, color: "blush", note: "Nothing waiting" },
            ] : [
              { label: "Students", value: selectedSchool?.students || "0", icon: GraduationCap, color: "lavender", note: "Learning every day" },
              { label: "Teachers", value: "48", icon: Users, color: "sage", note: "Here for your growth" },
              { label: "Library books", value: books.length ? String(books.length).padStart(2,"0") : "10", icon: BookOpen, color: "sky", note: "Stories to discover" },
              { label: user.role === "Student" ? "My loans" : "Notices", value: user.role === "Student" ? String(myOpenLoans).padStart(2,"0") : "03", icon: user.role === "Student" ? BookOpenCheck : ClipboardList, color: "blush", note: user.role === "Student" ? "Currently checked out" : "For your community" },
            ]).map(stat => <div className="stat-card" key={stat.label}><div className="stat-top"><span className={`stat-icon ${stat.color}`}><stat.icon size={20}/></span><ArrowUpRight size={17}/></div><span className="stat-label">{stat.label}</span><strong>{stat.value}</strong><small>{stat.note}</small></div>)}</div>
          </>}
          {(section === "Overview" || section === "Schools") && admin && <div className="school-panel"><div className="panel-header"><div><h2>{section === "Overview" ? "Your schools" : "School directory"}</h2><p>A growing community, all connected.</p></div>{section === "Overview" ? <button className="text-button" onClick={() => setActiveSection("Schools")}>View all schools <ArrowRight size={15}/></button> : <div className="search-box"><Search size={16}/><input placeholder="Find a school" value={search} onChange={event => setSearch(event.target.value)}/></div>}</div><div className="table-wrap"><table><thead><tr><th>SCHOOL</th><th>SCHOOL ID</th><th>PRINCIPAL</th><th>STUDENTS</th><th>STATUS</th><th/></tr></thead><tbody>{filteredSchools.map((school, index) => <tr key={school.id}><td><div className="school-cell"><span className={`school-icon school-icon-${index % 4}`}><Building2 size={17}/></span><span><strong>{school.name}</strong><small>{school.location}</small></span></div></td><td><span className="id-tag">{school.id}</span></td><td>{school.principal}</td><td>{school.students}</td><td><span className="status"><span/> {school.status}</span></td><td><button className="icon-button" aria-label={`Remove ${school.name}`} onClick={() => { setTarget(school); setConfirmId(""); setError(""); setModal("delete"); }}><Trash2 size={16}/></button></td></tr>)}</tbody></table>{filteredSchools.length === 0 && <p className="empty-inline">No schools found.</p>}</div><div className="panel-footer">Showing {filteredSchools.length} of {schools.length} schools <span>Made for brighter school days <span className="purple-dot">✳</span></span></div></div>}
          {section === "Overview" && schoolUser && <div className="quick-grid">{[
            { title: "My classes", icon: LayoutGrid, color: "sage", caption: "A place to learn together" },
            { title: "My teachers", icon: Users, color: "lavender", caption: "Meet your school community" },
            { title: "School library", icon: LibraryBig, color: "sky", caption: "Find your next favorite book", action: "Library" },
          ].map(card => <button className="quick-card" key={card.title} onClick={() => setActiveSection(card.action || card.title.replace("My ",""))}><span className={`stat-icon ${card.color}`}><card.icon size={22}/></span><strong>{card.title}</strong><span>{card.caption}<ArrowRight size={16}/></span></button>)}</div>}
          {section === "Library" && schoolUser && <section className="library-section">
            <div className="library-hero"><div><span className="library-kicker"><LibraryBig size={15}/> THE EDUSPHERE LIBRARY</span><h2>Find a story<br/>that stays with you<span>.</span></h2><p>Curiosity lives here. Browse the shelves, discover something new, and request your next read.</p></div><div className="library-hero-art"><div className="library-orbit orbit-a"/><div className="library-orbit orbit-b"/><div className="library-hero-book"><BookOpen size={48}/></div><span className="library-star">✦</span></div><div className="library-count"><strong>{books.length || 10}</strong><span>thoughtful reads<br/>on your shelves</span></div></div>
            <div className="library-tools"><div><h2>Explore the collection</h2><p>Good books. Great places to begin.</p></div><label className="library-search"><Search size={18}/><input value={bookSearch} onChange={event => setBookSearch(event.target.value)} placeholder="Search titles, authors, subjects"/><kbd>⌘ K</kbd></label></div>
            <div className="category-list">{categories.map(item => <button key={item} className={`category-chip ${category === item ? "active" : ""}`} onClick={() => setCategory(item)}>{item}</button>)}</div>
            {(libraryError || error) && <div className="library-alert"><CircleHelp size={17}/>{libraryError || error}<button onClick={() => { setLibraryError(""); setError(""); }} aria-label="Dismiss"><X size={15}/></button></div>}
            {libraryLoading ? <div className="library-empty"><span className="loading-dot"/><p>Opening the library…</p></div> : filteredBooks.length === 0 ? <div className="library-empty"><BookOpen size={27}/><strong>No books found</strong><p>Try another title or category.</p></div> : <div className="book-grid">{filteredBooks.map((book,index) => {
              const mine = libraryRequests.find(request => request.bookId === book.id && request.userId === user.id && (request.status === "requested" || request.status === "approved"));
              const pending = libraryRequests.filter(request => request.bookId === book.id && request.status === "requested").length;
              const canRequest = user.role === "Student" && !mine && book.available - pending > 0;
              return <article className="book-card" key={book.id}><div className="book-cover-wrap"><BookArtwork index={index}/><span className="book-category">{book.category}</span><span className="book-year">{book.year}</span></div><div className="book-details"><div className="book-title-row"><h3>{book.title}</h3><span className="book-rating">✦ <span>4.9</span></span></div><p className="book-author">by {book.author}</p><p className="book-summary">{book.summary}</p><div className="book-meta"><span><MapPin size={13}/> Shelf {book.shelf}</span><span className={book.available > 0 ? "in-stock" : "out-stock"}><i/> {book.available} of {book.total} available</span></div>{user.role === "Student" && <button className={`book-action ${mine ? "requested" : ""}`} disabled={!!mine || !canRequest || busyBook === book.id} onClick={() => void requestBook(book)}>{mine ? <><Check size={15}/> {mine.status === "approved" ? "Checked out" : "Request pending"}</> : canRequest ? <><Plus size={16}/> Request this book</> : "Currently unavailable"}</button>}</div></article>;
            })}</div>}
            {(user.role === "Student" || user.role === "Principal") && <div className="requests-panel"><div className="requests-heading"><div><span className="library-kicker"><ClipboardList size={14}/> {user.role === "Principal" ? "LIBRARIAN DESK" : "YOUR READING LIST"}</span><h2>{user.role === "Principal" ? "Borrowing requests" : "My book requests"}</h2><p>{user.role === "Principal" ? "Keep the reading shelves moving." : "Your library journey, all in one place."}</p></div>{user.role === "Principal" && <span className="request-count">{openRequests} awaiting review</span>}</div>
              {libraryRequests.length === 0 ? <div className="requests-empty"><BookOpenCheck size={20}/><span>{user.role === "Principal" ? "No borrowing requests yet." : "You haven't requested a book yet."}</span></div> : <div className="request-list">{libraryRequests.slice().sort((a,b) => b.requestedAt.localeCompare(a.requestedAt)).map(request => { const book = books.find(item => item.id === request.bookId); return <div className="request-row" key={request.id}><span className="request-book-icon"><BookOpen size={17}/></span><div className="request-copy"><strong>{book?.title || "Library book"}</strong><span>{user.role === "Principal" ? `Student ${request.userId} · ` : ""}{new Date(request.requestedAt).toLocaleDateString()}</span></div><span className={`request-status status-${request.status}`}>{request.status}</span>{user.role === "Principal" && <div className="request-actions">{request.status === "requested" && <><button className="approve-button" disabled={busyBook === request.id} onClick={() => void updateRequest(request,"approve")}>Approve</button><button className="decline-button" disabled={busyBook === request.id} onClick={() => void updateRequest(request,"decline")}>Decline</button></>}{request.status === "approved" && <button className="approve-button" disabled={busyBook === request.id} onClick={() => void updateRequest(request,"return")}>Mark returned</button>}</div>}</div>; })}</div>}
            </div>}
          </section>}
          {section !== "Overview" && section !== "Schools" && section !== "Library" && <div className="empty-panel"><span className="empty-icon">{section === "Settings" ? <Settings size={24}/> : section === "Requests" ? <ClipboardList size={24}/> : <Users size={24}/>}</span><h2>{section === "Requests" ? "You're all caught up" : `${section}, all in one place`}</h2><p>{section === "Requests" ? "There are no pending school requests in this demo." : `Your ${section.toLowerCase()} workspace is ready to grow with your school.`}</p></div>}
          <div className="dashboard-foot">© 2026 EduSphere. A brighter school day starts here. <span>Session protected · Library requests stay within your school</span></div>
        </div>
      </main>
      {modal && <div className="modal-backdrop" onClick={() => setModal(null)}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" onClick={event => event.stopPropagation()}><button className="modal-close" onClick={() => setModal(null)} aria-label="Close"><X size={20}/></button>{modal === "add" ? <><span className="modal-icon"><Building2 size={22}/></span><h2 id="modal-title">Add a school</h2><p>Add a school to the EduSphere network.</p><form onSubmit={addSchool} className="modal-form"><label>School name<input required value={newSchool.name} onChange={event => setNewSchool({...newSchool,name:event.target.value})} placeholder="e.g. Springdale School"/></label><label>School ID<input required value={newSchool.id} onChange={event => setNewSchool({...newSchool,id:event.target.value})} placeholder="e.g. spr01"/></label><label>Location<input required value={newSchool.location} onChange={event => setNewSchool({...newSchool,location:event.target.value})} placeholder="City, state"/></label><label>Principal name<input required value={newSchool.principal} onChange={event => setNewSchool({...newSchool,principal:event.target.value})} placeholder="Principal's name"/></label>{error && <p className="error">{error}</p>}<button className="primary-button" type="submit">Add school <ArrowRight size={17}/></button></form></> : <><span className="modal-icon danger"><Trash2 size={22}/></span><h2 id="modal-title">Remove this school?</h2><p>This will remove <strong>{target?.name}</strong>. Type <strong>{target?.id}</strong> to confirm.</p><div className="modal-form"><label>School ID<input value={confirmId} onChange={event => setConfirmId(event.target.value)} placeholder="Enter school ID"/></label>{error && <p className="error">{error}</p>}<button className="delete-button" disabled={confirmId !== target?.id} onClick={async () => { if (!target) return; try { const response = await fetch(`/api/portal/schools/${encodeURIComponent(target.id)}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ confirmId }) }); if (!response.ok) { setError(await readError(response)); return; } setSchools(current => current.filter(school => school.id !== target.id)); setModal(null); } catch { setError("Unable to remove this school right now."); } }}>Remove school</button></div></>}</div></div>}
    </div>;
  }

  return <div className="landing">
    <header className="landing-header"><Brand/><div className="header-links"><span className="top-chip"><span/> SCHOOL COMMUNITY PLATFORM</span><button onClick={() => document.getElementById("help")?.scrollIntoView({behavior:"smooth"})}><CircleHelp size={16}/> Need help?</button></div></header>
    <main className="landing-main"><div className="landing-copy"><span className="top-tag"><Sparkles size={15}/> A NEW CHAPTER STARTS HERE</span><h1>School life,<br/><em>in sync<span>.</span></em></h1><p className="hero-description">One thoughtful space for your school community to learn, connect, and grow.</p>
      <div className="access-card"><div className="card-top"><span className="card-icon">{step === "school" ? <Building2 size={21}/> : step === "confirm" ? <CheckCircle2 size={21}/> : <LockKeyhole size={20}/>}</span><span className="step-count">STEP {step === "school" ? "01" : step === "confirm" ? "02" : "03"}<span>/</span>03</span></div>
        {step === "school" && <><h2>Find your school</h2><p>Enter your school ID to get started.</p><form onSubmit={verifySchool}><label htmlFor="school-id">School ID <span>Provided by your school</span></label><div className="input-wrap"><Building2 size={18}/><input id="school-id" value={schoolId} onChange={event => setSchoolId(event.target.value)} placeholder="Enter your school ID" autoComplete="off" required/><span className="input-example">e.g. bih01</span></div>{error && <p className="error">{error}</p>}<button className="primary-button" type="submit">Verify school <ArrowRight size={18}/></button></form><div className="card-note"><ShieldCheck size={16}/> Your school community, kept together</div></>}
        {step === "confirm" && <><h2>You're in the right place</h2><p>We found your school in the EduSphere network.</p><div className="school-confirm"><span className="school-confirm-icon"><Building2 size={22}/></span><div><strong>{selectedSchool?.name}</strong><small><MapPin size={13}/> {selectedSchool?.location} · {selectedSchool?.id}</small></div><CheckCircle2 size={20}/></div><button className="primary-button" onClick={() => setStep("login")}>Continue to sign in <ArrowRight size={18}/></button><button className="back-button" onClick={() => {setStep("school");setError("");}}> <ArrowLeft size={15}/> Use a different school ID</button></>}
        {step === "login" && <><h2>{isAdminPortal ? "Admin sign in" : "Welcome back"}</h2><p>{isAdminPortal ? "Sign in to your EduSphere administration." : `Sign in to ${selectedSchool?.name}.`}</p><form onSubmit={login}><label htmlFor="user-id">{isAdminPortal ? "Admin ID" : "Student or faculty ID"}</label><div className="input-wrap"><Users size={18}/><input id="user-id" value={userId} onChange={event => setUserId(event.target.value)} placeholder={isAdminPortal ? "Enter your admin ID" : "Enter your ID"} required/></div><label htmlFor="password" className="password-label">Password</label><div className="input-wrap"><LockKeyhole size={18}/><input id="password" type={showPassword ? "text" : "password"} value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter your password" required/><button type="button" className="eye-button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div>{error && <p className="error">{error}</p>}<button className="primary-button" type="submit">Sign in <ArrowRight size={18}/></button></form><button className="back-button" onClick={() => {setStep("school");setError("");setPassword("");}}><ArrowLeft size={15}/> Change school ID</button></>}
      </div><div className="demo-hint"><span className="demo-hint-icon"><Sparkles size={15}/></span><div><strong>Ready to explore?</strong><span>School ID <button onClick={() => {setSchoolId("bih01");setError("");}}>bih01</button> · Admin portal <button onClick={() => {setSchoolId("@admn");setError("");}}>@admn</button><span className="demo-details">Demo sign-ins: principal / demo123 · Student ADM1001 / demo123 · sup / 99882</span></span></div></div></div>
      <div className="landing-visual"><div className="visual-panel"><div className="visual-head"><span className="visual-status"><span/> A PLACE TO BELONG</span><span className="visual-index">01 / 04</span></div><div className="visual-art"><div className="visual-sun"/><div className="visual-arch arch-back"/><div className="visual-arch arch-front"/><div className="visual-person person-left"><span className="person-head"/><span className="person-body"/></div><div className="visual-person person-right"><span className="person-head"/><span className="person-body"/></div><div className="visual-open-book"><BookOpen size={62}/></div><span className="visual-star star-left">✦</span><span className="visual-star star-right">✳</span><span className="visual-leaf leaf-one"/><span className="visual-leaf leaf-two"/></div><div className="visual-caption"><div><span>FOR EVERY CURIOUS MIND</span><h2>There’s room<br/>to grow here<span>.</span></h2></div><div className="visual-next"><ArrowDownRight size={19}/></div></div></div><div className="floating-card"><span className="floating-icon"><LibraryBig size={21}/></span><span><strong>A library of possibilities</strong><small>Your next favorite story is waiting.</small></span><span className="floating-check"><Check size={14}/></span></div><div className="visual-footnote"><span>LEARN TOGETHER</span><span>GROW TOGETHER <Sparkles size={13}/></span></div></div>
    </main><footer className="landing-footer" id="help"><span>© 2026 EduSphere <i/> Built for brighter school days.</span><span>Secure server-backed demo <i/> Local file storage</span><span className="footer-right">A LITTLE MORE CONNECTED <span>✳</span></span></footer>
  </div>;
}
