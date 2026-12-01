import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, Building2, Check, CheckCircle2, ChevronDown, ChevronRight, CircleHelp, ClipboardList, Eye, EyeOff, GraduationCap, LayoutGrid, LockKeyhole, LogOut, Mail, MapPin, Menu, Plus, Search, Settings, ShieldCheck, Sparkles, Trash2, Users, X } from "lucide-react";

type School = { id: string; name: string; location: string; principal: string; students: string; status: "Active" | "Pending"; addedBy: string };
type Role = "Super admin" | "Main admin" | "Principal" | "Teacher" | "Student";


function Brand({ light = false }: { light?: boolean }) {
  return <div className={`brand ${light ? "brand-light" : ""}`}><span className="brand-mark"><GraduationCap size={21} strokeWidth={2.1} /></span><span>campus<span className="brand-accent">.</span>ly</span></div>;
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
  const [user, setUser] = useState<{ role: Role; name: string } | null>(null);
  const [section, setSection] = useState("Overview");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<"add" | "delete" | null>(null);
  const [target, setTarget] = useState<School | null>(null);
  const [confirmId, setConfirmId] = useState("");
  const [newSchool, setNewSchool] = useState({ name: "", id: "", location: "", principal: "" });
  const [mobileMenu, setMobileMenu] = useState(false);

  const isAdminPortal = schoolId.trim().toLowerCase() === "@admn";
  const fetchSchools = async () => {
    const response = await fetch("/api/portal/schools", { credentials: "same-origin" });
    if (!response.ok) return;
    const data = await response.json() as { schools: School[] };
    setSchools(data.schools);
  };
  const acceptSession = (data: { user: { role: Role; name: string }; school?: School }) => {
    setUser(data.user);
    setSelectedSchool(data.school || null);
    setSchoolId(data.school ? data.school.id : "@admn");
    setSection("Overview");
    setStep("dashboard");
    setPassword("");
    if (data.user.role === "Super admin" || data.user.role === "Main admin") void fetchSchools();
  };
  useEffect(() => {
    fetch("/api/portal/auth/me", { credentials: "same-origin" })
      .then(async response => response.ok ? response.json() as Promise<{ user: { role: Role; name: string }; school?: School }> : null)
      .then(data => { if (data) acceptSession(data); })
      .catch(() => undefined);
  }, []);
  const verifySchool = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    try {
      const response = await fetch(`/api/portal/lookup/${encodeURIComponent(schoolId.trim())}`);
      const data = await response.json() as { portal?: string; school?: School; error?: string };
      if (!response.ok) { setError(data.error || "We couldn't find that school ID. Please check and try again."); return; }
      if (data.portal === "admin") { setSelectedSchool(null); setStep("login"); return; }
      setSelectedSchool(data.school || null); setStep("confirm");
    } catch { setError("Unable to reach the school directory. Please try again."); }
  };
  const login = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    try {
      const response = await fetch("/api/portal/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ id: userId, password, schoolId: isAdminPortal ? "@admn" : selectedSchool?.id }) });
      const data = await response.json() as { user?: { role: Role; name: string }; school?: School; error?: string };
      if (!response.ok || !data.user) { setError(data.error || "Invalid ID or password for this portal. Please try again."); return; }
      acceptSession({ ...data, user: data.user });
    } catch { setError("Unable to sign in right now. Please try again."); }
  };
  const reset = async () => {
    await fetch("/api/portal/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => undefined);
    setStep("school"); setSchoolId(""); setUserId(""); setPassword(""); setError(""); setUser(null); setSelectedSchool(null); setSchools([]);
  };
  const addSchool = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    try {
      const response = await fetch("/api/portal/schools", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify(newSchool) });
      const data = await response.json() as { school?: School; error?: string };
      if (!response.ok || !data.school) { setError(data.error || "Unable to add this school."); return; }
      setSchools(current => [...current, data.school!]);
      setNewSchool({ name: "", id: "", location: "", principal: "" }); setModal(null); setSection("Schools");
    } catch { setError("Unable to save this school. Please try again."); }
  };
  const filteredSchools = schools.filter(s => `${s.name} ${s.id} ${s.location}`.toLowerCase().includes(search.toLowerCase()));

  if (step === "dashboard" && user) {
    const admin = user.role === "Super admin" || user.role === "Main admin";
    const nav = admin ? ["Overview", "Schools", "Administrators", "Requests", "Settings"] : ["Overview", "Classes", "Teachers", "Notices", "Settings"];
    const navIcons = [LayoutGrid, Building2, Users, ClipboardList, Settings];
    return <div className="dashboard-shell">
      <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""}`}>
        <Brand /><button className="mobile-close" onClick={() => setMobileMenu(false)} aria-label="Close menu"><X size={20}/></button>
        <div className="workspace-label">WORKSPACE</div>
        <div className="workspace"><span className="workspace-icon"><Building2 size={18}/></span><span><strong>{admin ? "Administration" : selectedSchool?.name}</strong><small>{user.role} portal</small></span><ChevronDown size={15}/></div>
        <div className="workspace-label nav-label">MAIN MENU</div>
        <nav>{nav.map((item, i) => { const Icon = navIcons[i]; return <button key={item} className={`nav-item ${section === item ? "selected" : ""}`} onClick={() => { setSection(item); setMobileMenu(false); }}><Icon size={18}/>{item}{item === "Requests" && <span className="nav-count">0</span>}</button>; })}</nav>
        <div className="sidebar-bottom"><div className="help-card"><span className="help-icon"><Sparkles size={17}/></span><strong>Better together.</strong><p>Everything your school needs, all in one place.</p></div><button className="profile" onClick={reset}><span className="avatar">{user.name.split(" ").map(n => n[0]).join("").slice(0,2)}</span><span><strong>{user.name}</strong><small>{user.role}</small></span><LogOut size={17}/></button></div>
      </aside>
      <main className="dashboard-main">
        <header className="dash-header"><button className="mobile-menu" onClick={() => setMobileMenu(true)} aria-label="Open menu"><Menu size={22}/></button><div className="breadcrumbs">Workspace <ChevronRight size={14}/> <strong>{section}</strong></div><div className="dash-header-right"><span className="demo-pill"><span/> Connected workspace</span><span className="header-avatar">{user.name[0]}</span></div></header>
        <div className="dashboard-content">
          <div className="dash-title-row"><div><div className="eyebrow"><span/> YOUR WORKSPACE</div><h1>{section === "Overview" ? `Good morning, ${user.name.split(" ")[0]}.` : section}</h1><p>{section === "Overview" ? "Here's what's happening across your school community today." : `Manage and explore your ${section.toLowerCase()} in one place.`}</p></div>{admin && (section === "Overview" || section === "Schools") && <button className="primary-button add-button" onClick={() => { setError(""); setModal("add"); }}><Plus size={18}/> Add school</button>}</div>
          {section === "Overview" && <><div className="welcome-banner"><div><div className="banner-tag"><Sparkles size={14}/> A LITTLE MORE CONNECTED</div><h2>Big things happen<br/>when we learn together<span>.</span></h2><p>One place for your people, your schools, and all the possibilities ahead.</p><button onClick={() => setSection(admin ? "Schools" : "Classes")}>Explore your workspace <ArrowRight size={16}/></button></div><div className="banner-art"><span className="art-orbit orbit-one"/><span className="art-orbit orbit-two"/><div className="art-book"><GraduationCap size={70} strokeWidth={1.1}/></div><span className="art-star star-one">✳</span><span className="art-star star-two">✦</span></div></div>
            <div className="section-heading"><div><h2>At a glance</h2><p>A quick look at your community.</p></div><span className="updated"><span/> LIVE OVERVIEW</span></div>
            <div className="stats-grid">{(admin ? [{ label: "Total schools", value: String(schools.length).padStart(2,"0"), icon: Building2, color: "purple", note: "Across your network" }, { label: "Active schools", value: String(schools.filter(s => s.status === "Active").length).padStart(2,"0"), icon: CheckCircle2, color: "green", note: "Ready for learning" }, { label: "Administrators", value: user.role === "Super admin" ? "02" : "01", icon: Users, color: "orange", note: "Managing your network" }, { label: "Pending requests", value: "00", icon: ClipboardList, color: "blue", note: "All caught up" }] : [{ label: "Students", value: selectedSchool?.students || "0", icon: GraduationCap, color: "purple", note: "In your school" }, { label: "Teachers", value: "48", icon: Users, color: "green", note: "Your faculty" }, { label: "Classes", value: "24", icon: BookOpen, color: "orange", note: "Across all grades" }, { label: "Notices", value: "03", icon: ClipboardList, color: "blue", note: "For your community" }]).map(stat => <div className="stat-card" key={stat.label}><div className="stat-top"><span className={`stat-icon ${stat.color}`}><stat.icon size={20}/></span><ArrowUpRight size={17}/></div><span className="stat-label">{stat.label}</span><strong>{stat.value}</strong><small>{stat.note}</small></div>)}</div></>}
          {(section === "Overview" || section === "Schools") && admin && <div className="school-panel"><div className="panel-header"><div><h2>{section === "Overview" ? "Your schools" : "School directory"}</h2><p>A little community making a big difference.</p></div>{section === "Overview" ? <button className="text-button" onClick={() => setSection("Schools")}>View all schools <ArrowRight size={15}/></button> : <div className="search-box"><Search size={16}/><input placeholder="Search schools" value={search} onChange={e => setSearch(e.target.value)}/></div>}</div><div className="table-wrap"><table><thead><tr><th>SCHOOL NAME</th><th>SCHOOL ID</th><th>PRINCIPAL</th><th>STUDENTS</th><th>STATUS</th><th></th></tr></thead><tbody>{filteredSchools.map((school, i) => <tr key={school.id}><td><div className="school-cell"><span className={`school-icon school-icon-${i % 4}`}><Building2 size={17}/></span><span><strong>{school.name}</strong><small>{school.location}</small></span></div></td><td><span className="id-tag">{school.id}</span></td><td>{school.principal}</td><td>{school.students}</td><td><span className="status"><span/> {school.status}</span></td><td><button className="icon-button" aria-label={`Remove ${school.name}`} onClick={() => { setTarget(school); setConfirmId(""); setModal("delete"); }}><Trash2 size={16}/></button></td></tr>)}</tbody></table>{filteredSchools.length === 0 && <p className="empty-inline">No schools found.</p>}</div><div className="panel-footer">Showing {filteredSchools.length} of {schools.length} schools <span>Made for brighter school days <span className="purple-dot">✳</span></span></div></div>}
          {section !== "Overview" && section !== "Schools" && <div className="empty-panel"><span className="empty-icon">{section === "Settings" ? <Settings size={24}/> : section === "Requests" ? <ClipboardList size={24}/> : <Users size={24}/>}</span><h2>{section === "Requests" ? "You're all caught up" : `${section}, all in one place`}</h2><p>{section === "Requests" ? "There are no pending school requests in this demo." : `This is a preview of your ${section.toLowerCase()} workspace. More management tools can be connected to the backend.`}</p></div>}
          {section === "Overview" && !admin && <div className="quick-grid">{["Classes", "Teachers", "Notices"].map((item, i) => { const Icon = [BookOpen, Users, ClipboardList][i]; return <button className="quick-card" key={item} onClick={() => setSection(item)}><span className={`stat-icon ${["purple", "green", "orange"][i]}`}><Icon size={22}/></span><strong>{item}</strong><span>Explore {item.toLowerCase()} <ArrowRight size={16}/></span></button>; })}</div>}
          <div className="dashboard-foot">© 2025 Campusly. Made for the people shaping tomorrow. <span>Session protected · School directory stored on the server</span></div>
        </div>
      </main>
      {modal && <div className="modal-backdrop" onClick={() => setModal(null)}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={() => setModal(null)} aria-label="Close"><X size={20}/></button>{modal === "add" ? <><span className="modal-icon"><Building2 size={22}/></span><h2 id="modal-title">Add a school</h2><p>Add a school to this demo workspace.</p><form onSubmit={addSchool} className="modal-form"><label>School name<input required value={newSchool.name} onChange={e => setNewSchool({...newSchool,name:e.target.value})} placeholder="e.g. Springdale School"/></label><label>School ID<input required value={newSchool.id} onChange={e => setNewSchool({...newSchool,id:e.target.value})} placeholder="e.g. spr01"/></label><label>Location<input required value={newSchool.location} onChange={e => setNewSchool({...newSchool,location:e.target.value})} placeholder="City, state"/></label><label>Principal name<input required value={newSchool.principal} onChange={e => setNewSchool({...newSchool,principal:e.target.value})} placeholder="Principal's name"/></label>{error && <p className="error">{error}</p>}<button className="primary-button" type="submit">Add school <ArrowRight size={17}/></button></form></> : <><span className="modal-icon danger"><Trash2 size={22}/></span><h2 id="modal-title">Remove this school?</h2><p>This will remove <strong>{target?.name}</strong> from the demo list. Type <strong>{target?.id}</strong> to confirm.</p><div className="modal-form"><label>School ID<input value={confirmId} onChange={e => setConfirmId(e.target.value)} placeholder="Enter school ID"/></label><button className="delete-button" disabled={confirmId !== target?.id} onClick={async () => { if (!target) return; const response = await fetch(`/api/portal/schools/${encodeURIComponent(target.id)}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ confirmId }) }); const data = await response.json() as { error?: string }; if (!response.ok) { setError(data.error || "Unable to remove this school."); return; } setSchools(current => current.filter(school => school.id !== target.id)); setModal(null); }}>Remove school</button></div></>}</div></div>}
    </div>;
  }

  return <div className="landing">
    <header className="landing-header"><Brand/><div className="header-links"><span>MADE FOR EDUCATION</span><span className="header-divider"/><button onClick={() => document.getElementById("help")?.scrollIntoView({behavior:"smooth"})}><CircleHelp size={16}/> Need help?</button></div></header>
    <main className="landing-main"><div className="landing-copy"><div className="top-tag"><span className="tag-sparkle">✳</span> A BETTER SCHOOL DAY STARTS HERE</div><h1>Where school<br/>comes <em>together<span>.</span></em></h1><p className="hero-description">A little more connection. A lot more possibility. Welcome to a simpler way to manage school life.</p>
      <div className="access-card"><div className="card-top"><span className="card-icon">{step === "school" ? <Building2 size={21}/> : step === "confirm" ? <CheckCircle2 size={21}/> : <LockKeyhole size={20}/>}</span><span className="step-count">STEP {step === "school" ? "01" : step === "confirm" ? "02" : "03"} <span>/</span> 03</span></div>
        {step === "school" && <><h2>Let's find your school</h2><p>First things first, enter your school ID to get started.</p><form onSubmit={verifySchool}><label htmlFor="school-id">School ID <span>Provided by your school</span></label><div className="input-wrap"><Building2 size={18}/><input id="school-id" value={schoolId} onChange={e => setSchoolId(e.target.value)} placeholder="Enter your school ID" autoComplete="off" required/><span className="input-example">e.g. bih01</span></div>{error && <p className="error">{error}</p>}<button className="primary-button" type="submit">Continue <ArrowRight size={18}/></button></form><div className="card-note"><ShieldCheck size={16}/> A safe space for your school community</div></>}
        {step === "confirm" && <><h2>Is this your school?</h2><p>Let's make sure you're in the right place.</p><div className="school-confirm"><span className="school-confirm-icon"><Building2 size={22}/></span><div><strong>{selectedSchool?.name}</strong><small><MapPin size={13}/> {selectedSchool?.location} · {selectedSchool?.id}</small></div><CheckCircle2 size={20}/></div><button className="primary-button" onClick={() => setStep("login")}>Yes, continue <ArrowRight size={18}/></button><button className="back-button" onClick={() => {setStep("school"); setError("");}}><ArrowLeft size={15}/> Try a different school ID</button></>}
        {step === "login" && <><h2>{isAdminPortal ? "Admin portal" : "Welcome back"}</h2><p>{isAdminPortal ? "Sign in to your administration workspace." : `Sign in to ${selectedSchool?.name}.`}</p><form onSubmit={login}><label htmlFor="user-id">{isAdminPortal ? "Admin ID" : "Student or faculty ID"}</label><div className="input-wrap"><Users size={18}/><input id="user-id" value={userId} onChange={e => setUserId(e.target.value)} placeholder={isAdminPortal ? "Enter your admin ID" : "Enter your ID"} required/></div><label htmlFor="password" className="password-label">Password</label><div className="input-wrap"><LockKeyhole size={18}/><input id="password" type={showPassword ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" required/><button type="button" className="eye-button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div>{error && <p className="error">{error}</p>}<button className="primary-button" type="submit">Sign in <ArrowRight size={18}/></button></form><button className="back-button" onClick={() => {setStep("school");setError("");setPassword("");}}><ArrowLeft size={15}/> Change school ID</button></>}
      </div><div className="demo-hint"><span className="demo-hint-icon"><Sparkles size={15}/></span><div><strong>Just looking around?</strong><span>Try school ID <button onClick={() => {setSchoolId("bih01");setError("");}}>bih01</button> or admin portal <button onClick={() => {setSchoolId("@admn");setError("");}}>@admn</button>. <span className="demo-details">Demo logins: principal / demo123 or sup / 99882.</span></span></div></div></div>
      <div className="landing-visual"><div className="image-frame"><img src="https://images.pexels.com/photos/5212331/pexels-photo-5212331.jpeg" alt="Teacher and students learning together in a classroom"/><div className="image-overlay"/><div className="image-top"><span className="image-badge"><span/> MADE FOR YOUR COMMUNITY</span><span className="image-arrow"><ArrowUpRight size={20}/></span></div><div className="image-bottom"><div className="image-quote">“A brighter future<br/>starts in the classroom<span>.</span>”</div><div className="image-caption"><span className="caption-line"/> FOR EVERY SCHOOL, EVERY STORY</div></div></div><div className="floating-card"><div className="floating-icon"><GraduationCap size={22}/></div><div><strong>Made for learning</strong><span>Built for belonging.</span></div><span className="floating-check"><Check size={14}/></span></div><div className="visual-decoration decoration-one">✳</div><div className="visual-decoration decoration-two">✦</div><div className="visual-caption"><span>ONE CONNECTED COMMUNITY</span><span>01 — 03 <ArrowDownRight size={15}/></span></div></div>
    </main><footer className="landing-footer" id="help"><span>© 2025 Campusly <span className="footer-dot">•</span> Made for brighter school days.</span><span>Secure server-backed demo <span className="footer-dot">•</span> Local file storage</span><span className="footer-love">MADE WITH PURPOSE <span>✳</span></span></footer>
  </div>;
}
