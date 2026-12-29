import { useEffect, useState, type FormEvent } from "react";
import { addDoc, collection, getDocs, query, serverTimestamp, where } from "firebase/firestore";
import {
  ArrowRight, BadgeCheck, CalendarDays, ChefHat, Clock, MapPin, Menu, MessageCircle,
  Minus, Phone, Plus, Sparkles, Star, Users, UtensilsCrossed, Waves, X,
} from "lucide-react";
import { firebaseReady, getDb } from "./firebase";

const PHONE = "+92 300 1302252";
const WHATSAPP = "923001302252";
const ADDRESS = "Coral Towers Retail 9 & 10, Crescent Bay Emaar, Karachi";
const SLOTS = ["19:00", "19:30", "20:00", "20:30", "21:00", "21:30", "22:00", "22:30", "23:00", "23:30"];
const AREAS = ["Any seating", "Main Dining", "Oceanfront Terrace", "Private Alcove"];
const OCCASIONS = ["", "Birthday", "Anniversary", "Date night", "Family dinner", "Business dinner", "Celebration"];

function karachiDate(offset = 0) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date(Date.now() + offset * 86400000));
}
function fmtSlot(slot: string) {
  const [h = 0, m = 0] = slot.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}
function fmtDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}
function go(path: string) {
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo({ top: 0 });
}

export default function App() {
  const [path, setPath] = useState(window.location.pathname);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const booking = path.startsWith("/booking");
  return (
    <div className="site">
      <header className="nav">
        <button className="brand" onClick={() => go("/")}>Càla<span>Karachi</span></button>
        <nav className={open ? "links open" : "links"}>
          <button onClick={() => { go("/"); setOpen(false); }}>Home</button>
          <a href="/#experience" onClick={() => setOpen(false)}>Experience</a>
          <a href="/#menu" onClick={() => setOpen(false)}>Menu</a>
          <a href={`tel:${PHONE.replace(/\s/g, "")}`}><Phone size={16} /> {PHONE}</a>
          <button className="btn small" onClick={() => { go("/booking"); setOpen(false); }}>Book a Table</button>
        </nav>
        <button className="burger" aria-label="Menu" onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
      </header>
      {booking ? <BookingPage /> : <HomePage />}
      <footer>
        <div className="brand light">Càla</div>
        <p>{ADDRESS}</p>
        <p>Dinner 7:00 PM to 12:00 AM · {PHONE}</p>
        <button className="btn" onClick={() => go("/booking")}>Reserve Your Evening <ArrowRight size={17} /></button>
      </footer>
    </div>
  );
}

function HomePage() {
  return (
    <main>
      <section className="hero">
        <img src="/cala-hero.webp" alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} />
        <div className="heroShade" />
        <div className="heroText">
          <p className="eyebrow"><Sparkles size={16} /> Modern fine dining by the sea</p>
          <h1>Where Karachi<br /><em>comes to dine.</em></h1>
          <p className="lead">Sculpted stone, warm light and a kitchen built for long evenings. Reserve in under a minute, no phone call needed.</p>
          <div className="row">
            <button className="btn big" onClick={() => go("/booking")}>Book a Table <ArrowRight size={18} /></button>
            <a className="btn ghost big" href="#menu">Explore Menu</a>
          </div>
          <div className="heroMeta">
            <span><MapPin size={16} /> Crescent Bay, Emaar</span>
            <span><Clock size={16} /> 7:00 PM to 12:00 AM</span>
            <span><Star size={16} /> Oceanfront Terrace</span>
          </div>
        </div>
      </section>

      <section id="experience" className="section">
        <p className="eyebrow dark">The experience</p>
        <h2>Three ways to spend the evening</h2>
        <div className="cards">
          {[
            [UtensilsCrossed, "Main Dining", "The heart of Cala. Sculpted walls, set tables and the full dinner menu."],
            [Waves, "Oceanfront Terrace", "Sea air, city lights and sunset tables on the Crescent Bay terrace."],
            [ChefHat, "Private Alcove", "A quiet corner for birthdays, anniversaries and business dinners."],
          ].map(([Icon, title, text]) => {
            const I = Icon as typeof UtensilsCrossed;
            return <article className="card" key={title as string}><I size={30} /><h3>{title as string}</h3><p>{text as string}</p>
              <button onClick={() => go("/booking")}>Reserve <ArrowRight size={15} /></button></article>;
          })}
        </div>
      </section>

      <section id="menu" className="section darkSection">
        <p className="eyebrow">From the kitchen</p>
        <h2>Tonight at Cala</h2>
        <div className="menuGrid">
          {[["Chef's Tasting", "A guided sequence from the kitchen, served in the Main Dining room."],
            ["Standard Dinner", "The full Cala dinner menu, your table, your pace."],
            ["Private Alcove Dinner", "A set evening for your party, away from the main floor."]]
            .map(([t, d]) => <article key={t}><h3>{t}</h3><p>{d}</p></article>)}
        </div>
        <button className="btn big" onClick={() => go("/booking")}>Check Tonight's Tables <ArrowRight size={18} /></button>
      </section>

      <section className="section split">
        <div>
          <p className="eyebrow dark">Visit us</p>
          <h2>Find your table by the bay</h2>
          <p className="muted">{ADDRESS}</p>
          <p className="muted">Dinner daily, 7:00 PM to 12:00 AM. For parties of 11 or more, call us and we will arrange the alcove.</p>
          <a className="btn" href={`tel:${PHONE.replace(/\s/g, "")}`}><Phone size={17} /> {PHONE}</a>
        </div>
        <div className="visitCard">
          <CalendarDays size={34} />
          <h3>Book in 3 steps</h3>
          <ol><li>Pick guests, date and seating</li><li>Choose an available time</li><li>Get your booking code instantly</li></ol>
          <button className="btn" onClick={() => go("/booking")}>Start Booking</button>
        </div>
      </section>
    </main>
  );
}

type Confirmed = { code: string; name: string; guests: number; date: string; slot: string; area: string; savedTo: string };

function BookingPage() {
  const [guests, setGuests] = useState(2);
  const [date, setDate] = useState(karachiDate(1));
  const [area, setArea] = useState(AREAS[0]);
  const [experience, setExperience] = useState("Standard Dinner");
  const [slot, setSlot] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [occasion, setOccasion] = useState("");
  const [notes, setNotes] = useState("");
  const [taken, setTaken] = useState<Record<string, number>>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmed, setConfirmed] = useState<Confirmed | null>(null);

  useEffect(() => {
    let live = true;
    async function load() {
      const counts: Record<string, number> = {};
      const db = getDb();
      try {
        if (db) {
          const snap = await getDocs(query(collection(db, "reservations"), where("date", "==", date)));
          snap.forEach((d) => { const s = String(d.data().slot ?? ""); counts[s] = (counts[s] ?? 0) + 1; });
        } else {
          const local = JSON.parse(localStorage.getItem("cala-reservations") ?? "[]") as { date: string; slot: string }[];
          local.filter((r) => r.date === date).forEach((r) => { counts[r.slot] = (counts[r.slot] ?? 0) + 1; });
        }
      } catch { /* availability is best effort for the demo */ }
      if (live) setTaken(counts);
    }
    void load();
    return () => { live = false; };
  }, [date]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!slot) return setError("Please choose a time first.");
    if (name.trim().length < 2) return setError("Please enter the guest name.");
    if (phone.trim().length < 7) return setError("Please enter a valid phone / WhatsApp number.");
    setError(""); setSaving(true);
    const code = `CALA-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const record = {
      code, guestName: name.trim(), phone: phone.trim(), email: email.trim(), guests, date, slot,
      area, experience, occasion, notes: notes.trim(), status: "confirmed", source: "website",
    };
    let savedTo = "this device (demo mode)";
    try {
      const db = getDb();
      if (db) {
        await addDoc(collection(db, "reservations"), { ...record, createdAt: serverTimestamp() });
        savedTo = "Firebase Firestore";
      } else {
        const local = JSON.parse(localStorage.getItem("cala-reservations") ?? "[]");
        local.push(record);
        localStorage.setItem("cala-reservations", JSON.stringify(local));
      }
      setConfirmed({ code, name: record.guestName, guests, date, slot, area, savedTo });
    } catch {
      setError("Could not save the booking. Please call the restaurant or try again.");
    } finally { setSaving(false); }
  }

  if (confirmed) {
    const summary = `Cala Restaurant reservation ${confirmed.code}: ${confirmed.name}, ${confirmed.guests} guests, ${fmtDate(confirmed.date)} at ${fmtSlot(confirmed.slot)}, ${confirmed.area}.`;
    return (
      <main className="bookingWrap"><section className="confirm">
        <BadgeCheck size={56} />
        <h1>Table reserved</h1>
        <p>Show this code at the host desk.</p>
        <div className="code">{confirmed.code}</div>
        <dl>
          <div><dt>Guest</dt><dd>{confirmed.name}</dd></div>
          <div><dt>Date</dt><dd>{fmtDate(confirmed.date)}</dd></div>
          <div><dt>Time</dt><dd>{fmtSlot(confirmed.slot)}</dd></div>
          <div><dt>Guests</dt><dd>{confirmed.guests}</dd></div>
          <div><dt>Seating</dt><dd>{confirmed.area}</dd></div>
        </dl>
        <a className="btn big" target="_blank" rel="noreferrer" href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(summary)}`}>
          <MessageCircle size={18} /> Confirm on WhatsApp</a>
        <button className="linkBtn" onClick={() => go("/")}>Back to homepage</button>
        <p className="tiny">Saved to {confirmed.savedTo}.</p>
      </section></main>
    );
  }

  return (
    <main className="bookingWrap">
      <p className="eyebrow dark">Reservations</p>
      <h1 className="pageTitle">Book your table</h1>
      <p className="muted">{ADDRESS} · Dinner 7:00 PM to 12:00 AM</p>
      {!firebaseReady && <p className="notice">Demo mode: bookings save on this device until Firebase variables are added in Vercel.</p>}
      <form className="bookingCard" onSubmit={submit}>
        <div className="grid3">
          <div><span className="label">Guests</span>
            <div className="stepper">
              <button type="button" aria-label="One fewer guest" onClick={() => setGuests(Math.max(1, guests - 1))}><Minus size={18} /></button>
              <strong><Users size={17} /> {guests}</strong>
              <button type="button" aria-label="One more guest" onClick={() => setGuests(Math.min(10, guests + 1))}><Plus size={18} /></button>
            </div>
            {guests >= 10 && <p className="tiny">For 11+ guests, call {PHONE}.</p>}
          </div>
          <label>Date<input type="date" value={date} min={karachiDate()} max={karachiDate(60)} onChange={(e) => { setDate(e.target.value); setSlot(null); }} /></label>
          <label>Seating<select value={area} onChange={(e) => setArea(e.target.value)}>{AREAS.map((a) => <option key={a}>{a}</option>)}</select></label>
        </div>

        <span className="label">Experience</span>
        <div className="expGrid">
          {[["Standard Dinner", UtensilsCrossed], ["Chef's Tasting", ChefHat], ["Private Alcove", Sparkles]].map(([label, Icon]) => {
            const I = Icon as typeof UtensilsCrossed;
            return <button type="button" key={label as string} className={experience === label ? "exp active" : "exp"}
              onClick={() => { setExperience(label as string); if (label === "Private Alcove") setArea("Private Alcove"); }}>
              <I size={20} />{label as string}</button>;
          })}
        </div>

        <span className="label">Available times · {fmtDate(date)}</span>
        <div className="slots">
          {SLOTS.map((s) => {
            const full = (taken[s] ?? 0) >= 8;
            return <button type="button" key={s} disabled={full} className={slot === s ? "slot active" : "slot"} onClick={() => setSlot(s)}>
              {fmtSlot(s)}{full && <small>full</small>}</button>;
          })}
        </div>

        <div className="grid2">
          <label>Guest name<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" /></label>
          <label>Phone / WhatsApp<input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+92 3xx xxxxxxx" autoComplete="tel" /></label>
          <label>Email (optional)<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" /></label>
          <label>Occasion<select value={occasion} onChange={(e) => setOccasion(e.target.value)}>
            {OCCASIONS.map((o) => <option key={o} value={o}>{o || "No occasion"}</option>)}</select></label>
        </div>
        <label>Notes<textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Window seat, allergies, cake, anything we should know" rows={3} /></label>
        {error && <p className="error">{error}</p>}
        <button className="btn big full" disabled={saving}>{saving ? "Saving your table..." : "Confirm Reservation"}</button>
        <p className="tiny center">No advance payment. Show your booking code at the host desk.</p>
      </form>
    </main>
  );
}
