import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import "./App.css";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const emptyDonor = { full_name: "", phone: "", blood_group: "", district: "", upazila: "", last_donation_date: "", is_available: true, consent: false };

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [auth, setAuth] = useState({ name: "", email: "", password: "" });
  const [donor, setDonor] = useState(emptyDonor);
  const [search, setSearch] = useState({ blood_group: "", district: "" });
  const [donors, setDonors] = useState([]);
  const [requests, setRequests] = useState([]);
  const [requestForm, setRequestForm] = useState({ patient_name: "", blood_group: "", units: 1, hospital_name: "", district: "", upazila: "", contact_phone: "", needed_at: "", details: "" });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => { if (alive) setSession(data.session); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (session?.user) {
  checkAdmin();
  loadProfile();
  loadRequests();
} else {
  setIsAdmin(false);
}
  }, [session]);

  async function checkAdmin() {
  const { data, error } = await supabase
    .from("admin_users")
    .select("user_id")
    .eq("user_id", session.user.id)
    .maybeSingle();

  if (error) {
    setError(error.message);
    return;
  }

  setIsAdmin(!!data);
}
  async function loadProfile() {
    const { data, error: e } = await supabase.from("donors").select("*").eq("user_id", session.user.id).maybeSingle();
    if (e) { setError(e.message); return; }
    if (data) { setProfile(data); setDonor({ ...emptyDonor, ...data }); }
  }

  async function loadRequests() {
    const { data, error: e } = await supabase.from("blood_requests").select("*").order("created_at", { ascending: false });
    if (e) setError(e.message); else setRequests(data || []);
  }

  async function handleAuth(e) {
    e.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      if (authMode === "signup") {
        const { data, error: e1 } = await supabase.auth.signUp({ email: auth.email.trim(), password: auth.password, options: { data: { full_name: auth.name.trim() } } });
        if (e1) throw e1;
        if (!data.session) setMessage("Account created. Please check your email to confirm, then log in.");
        else setMessage("Account created successfully. You can now complete your donor profile.");
      } else {
        const { error: e1 } = await supabase.auth.signInWithPassword({ email: auth.email.trim(), password: auth.password });
        if (e1) throw e1;
        setMessage("Logged in successfully.");
      }
    } catch (e1) { setError(e1.message); } finally { setBusy(false); }
  }

  async function saveDonor(e) {
    e.preventDefault(); setBusy(true); setError(""); setMessage("");
    if (!donor.consent) { setError("You must give consent before publishing your donor availability."); setBusy(false); return; }
    const payload = { ...donor, user_id: session.user.id, full_name: donor.full_name.trim(), phone: donor.phone.trim(), district: donor.district.trim(), upazila: donor.upazila.trim() };
    try {
      const { data, error: e1 } = await supabase.from("donors").upsert(payload, { onConflict: "user_id" }).select().single();
      if (e1) throw e1;
      setProfile(data); setDonor({ ...emptyDonor, ...data }); setMessage("Your donor profile has been saved.");
    } catch (e1) { setError(e1.message); } finally { setBusy(false); }
  }

  async function searchDonors(e) {
    e.preventDefault(); setBusy(true); setError(""); setMessage(""); setDonors([]);
    try {
      const { data, error: e1 } = await supabase.rpc("search_available_donors", { p_blood_group: search.blood_group || null, p_district: search.district.trim() || null });
      if (e1) throw e1;
      setDonors(data || []);
      if (!data?.length) setMessage("No available donors matched. Try another district or blood group.");
    } catch (e1) { setError(`Donor search is not configured yet: ${e1.message}`); } finally { setBusy(false); }
  }

  async function createRequest(e) {
    e.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const payload = { ...requestForm, requester_id: session.user.id, units: Number(requestForm.units), needed_at: new Date(requestForm.needed_at).toISOString() };
      const { error: e1 } = await supabase.from("blood_requests").insert(payload);
      if (e1) throw e1;
      setRequestForm({ patient_name: "", blood_group: "", units: 1, hospital_name: "", district: "", upazila: "", contact_phone: "", needed_at: "", details: "" });
      setMessage("Blood request submitted."); await loadRequests();
    } catch (e1) { setError(e1.message); } finally { setBusy(false); }
  }

  async function logout() { await supabase.auth.signOut(); setProfile(null); setRequests([]); setDonors([]); setMessage("You have been logged out."); }
  const updateDonor = (key, value) => setDonor((old) => ({ ...old, [key]: value }));
  const updateRequest = (key, value) => setRequestForm((old) => ({ ...old, [key]: value }));

  return <div className="app">
    <nav className="navbar"><a href="#home" className="logo"><span className="logo-icon">♥</span> LifeLink <span>BD</span></a><div className="nav-links"><a href="#home">Home</a><a href="#find-donors">Find Donors</a><a href="#how-it-works">How It Works</a>{session && <a href="#dashboard">Dashboard</a>}{session && isAdmin && <a href="#admin">Admin Panel</a>}</div><div className="nav-actions">{session ? <button className="nav-button" onClick={logout}>Log out</button> : <a className="nav-button" href="#account">Login / Join</a>}</div></nav>
    <section className="hero" id="home"><div className="hero-content"><span className="hero-tag">♥ &nbsp; GIVE BLOOD, SAVE LIVES</span><h1>Your Blood Can<br/><span>Save a Life.</span></h1><p>Connect with voluntary blood donors across Bangladesh. A simple connection can make a life-changing difference.</p><div className="hero-buttons"><a href="#find-donors" className="primary-button">Find Blood Donors →</a><a href="#account" className="secondary-button">Become a Donor</a></div><div className="hero-note">✓ Free to use &nbsp; ✓ Voluntary donation</div></div><div className="hero-visual"><div className="blood-circle"><span className="big-heart">♥</span><div className="floating-badge">A+</div><div className="floating-badge badge-two">O+</div></div><h3>Every Drop Matters</h3><p>Be someone's reason to smile.</p></div></section>
    {(message || error) && <div className={`notice ${error ? "notice-error" : "notice-success"}`}>{error || message}<button onClick={() => { setError(""); setMessage(""); }} aria-label="Dismiss">×</button></div>}

    <section className="donor-section" id="find-donors"><div className="section-heading"><span>FIND A DONOR</span><h2>Find Blood Donors</h2><p>Search available volunteers by blood group and district.</p></div><form className="search-box" onSubmit={searchDonors}><div className="form-group"><label>Blood Group</label><select value={search.blood_group} onChange={(e) => setSearch({ ...search, blood_group: e.target.value })}><option value="">Any blood group</option>{BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}</select></div><div className="form-group"><label>District</label><input value={search.district} onChange={(e) => setSearch({ ...search, district: e.target.value })} placeholder="e.g. Dhaka" /></div><button className="search-button" disabled={busy}>{busy ? "Searching…" : "Search Donors →"}</button></form><div className="results-grid">{donors.map((d) => <article className="result-card" key={d.id}><span className="result-blood">{d.blood_group}</span><h3>{d.full_name}</h3><p>{d.upazila ? `${d.upazila}, ` : ""}{d.district}</p><small>Available volunteer · Contact details are kept private</small></article>)}</div><div className="section-heading blood-heading"><span>CHOOSE BLOOD GROUP</span><h2>Blood Groups</h2></div><div className="blood-grid">{BLOOD_GROUPS.map((g) => <button className={`blood-card ${search.blood_group === g ? "selected" : ""}`} key={g} onClick={() => setSearch({ ...search, blood_group: g })}><span className="blood-icon">♥</span><strong>{g}</strong><small>Blood Group</small></button>)}</div></section>

    <section className="how-section" id="how-it-works"><div className="section-heading"><span>SIMPLE PROCESS</span><h2>How LifeLink BD Works</h2><p>Three simple steps to help someone in need.</p></div><div className="steps-grid"><div className="step-card"><div className="step-number">01</div><h3>Search Donors</h3><p>Select a blood group and location to find potential voluntary donors.</p></div><div className="step-card"><div className="step-number">02</div><h3>Connect Safely</h3><p>Use the platform to discover available volunteers while their private contact details remain protected.</p></div><div className="step-card"><div className="step-number">03</div><h3>Save Lives</h3><p>Coordinate with the hospital and confirm compatibility with qualified medical staff.</p></div></div></section>

    <section className="workspace" id="account"><div className="section-heading"><span>JOIN THE COMMUNITY</span><h2>{session ? "Your LifeLink Account" : "Login or Become a Donor"}</h2><p>{session ? `Signed in as ${session.user.email}` : "Create an account to register as a donor or submit a blood request."}</p></div>{!session ? <div className="panel auth-panel"><div className="tabs"><button className={authMode === "login" ? "active" : ""} onClick={() => setAuthMode("login")}>Login</button><button className={authMode === "signup" ? "active" : ""} onClick={() => setAuthMode("signup")}>Create account</button></div><form onSubmit={handleAuth} className="form-grid">{authMode === "signup" && <label>Full name<input required value={auth.name} onChange={(e) => setAuth({ ...auth, name: e.target.value })} placeholder="Your name" /></label>}<label>Email address<input type="email" required value={auth.email} onChange={(e) => setAuth({ ...auth, email: e.target.value })} placeholder="you@example.com" /></label><label>Password<input type="password" minLength="6" required value={auth.password} onChange={(e) => setAuth({ ...auth, password: e.target.value })} placeholder="At least 6 characters" /></label><button className="primary-button form-submit" disabled={busy}>{busy ? "Please wait…" : authMode === "signup" ? "Create account" : "Login"}</button></form><p className="fine-print">Email confirmation may be required. Phone/SMS verification is not enabled in this free demo.</p></div> : <div className="dashboard-grid" id="dashboard"><div className="panel"><h3>Donor Profile</h3><p className="panel-subtitle">Register or update your voluntary donor details.</p><form className="form-grid" onSubmit={saveDonor}><label>Full name<input required value={donor.full_name} onChange={(e) => updateDonor("full_name", e.target.value)} /></label><label>Phone number<input required type="tel" value={donor.phone} onChange={(e) => updateDonor("phone", e.target.value)} placeholder="01XXXXXXXXX" /></label><label>Blood group<select required value={donor.blood_group} onChange={(e) => updateDonor("blood_group", e.target.value)}><option value="">Choose blood group</option>{BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}</select></label><label>District<input required value={donor.district} onChange={(e) => updateDonor("district", e.target.value)} /></label><label>Upazila<input value={donor.upazila} onChange={(e) => updateDonor("upazila", e.target.value)} /></label><label>Last donation date<input type="date" value={donor.last_donation_date || ""} onChange={(e) => updateDonor("last_donation_date", e.target.value || null)} /></label><label className="check-row"><input type="checkbox" checked={donor.is_available} onChange={(e) => updateDonor("is_available", e.target.checked)} /> I am currently available to donate</label><label className="check-row consent"><input type="checkbox" checked={donor.consent} onChange={(e) => updateDonor("consent", e.target.checked)} /> I consent to show my name, blood group and district in donor search. My phone number will remain private.</label><button className="primary-button form-submit" disabled={busy}>{busy ? "Saving…" : profile ? "Update donor profile" : "Save donor profile"}</button></form></div><div className="panel"><h3>Request blood</h3><p className="panel-subtitle">Submit a request for someone who needs blood.</p><form className="form-grid" onSubmit={createRequest}><label>Patient name<input required value={requestForm.patient_name} onChange={(e) => updateRequest("patient_name", e.target.value)} /></label><label>Blood group<select required value={requestForm.blood_group} onChange={(e) => updateRequest("blood_group", e.target.value)}><option value="">Choose blood group</option>{BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}</select></label><label>Units needed<input type="number" min="1" max="10" required value={requestForm.units} onChange={(e) => updateRequest("units", e.target.value)} /></label><label>Hospital<input required value={requestForm.hospital_name} onChange={(e) => updateRequest("hospital_name", e.target.value)} /></label><label>District<input required value={requestForm.district} onChange={(e) => updateRequest("district", e.target.value)} /></label><label>Upazila<input value={requestForm.upazila} onChange={(e) => updateRequest("upazila", e.target.value)} /></label><label>Contact phone<input required type="tel" value={requestForm.contact_phone} onChange={(e) => updateRequest("contact_phone", e.target.value)} /></label><label>Needed by<input required type="datetime-local" value={requestForm.needed_at} onChange={(e) => updateRequest("needed_at", e.target.value)} /></label><label className="wide">Details (optional)<textarea rows="2" value={requestForm.details} onChange={(e) => updateRequest("details", e.target.value)} /></label><button className="primary-button form-submit" disabled={busy}>Submit blood request</button></form><h4 className="request-heading">Your recent requests</h4>{requests.length ? requests.map((r) => <div className="request-item" key={r.id}><strong>{r.blood_group} · {r.patient_name}</strong><span>{r.hospital_name}, {r.district} · {r.status}</span></div>) : <p className="fine-print">No requests submitted yet.</p>}</div></div>}</section>

    <section className="donor-cta"><h2>Become a Hero. Become a Donor.</h2><p>Your voluntary donation may give someone another chance at life.</p><a href="#account">Join LifeLink BD →</a></section>
    <footer className="footer"><a href="#home" className="logo footer-logo"><span className="logo-icon">♥</span> LifeLink <span>BD</span></a><p>Connecting voluntary blood donors across Bangladesh.</p><small>© 2026 LifeLink BD. Built for voluntary blood donation awareness.</small></footer>
  </div>;
}

export default App;
