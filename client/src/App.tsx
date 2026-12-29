import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import {
  Armchair,
  BadgeCheck,
  CalendarDays,
  Check,
  ChefHat,
  Clock,
  Copy,
  Database,
  LayoutDashboard,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  Presentation,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  UserRound,
  Users,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();
import heroImg from "./assets/cala-hero.webp";

type Reservation = ApiResponse<typeof api, "createReservation">["reservation"];
type HostDay = ApiResponse<typeof api, "getHostDay">;
type View = "reserve" | "host" | "pitch";

const AREAS = ["Any", "Main Dining", "Oceanfront Terrace", "Private Alcove"];
const OCCASIONS = ["", "Birthday", "Anniversary", "Date night", "Family dinner", "Business dinner", "Celebration"];
const ALL_SLOTS = ["19:00", "19:30", "20:00", "20:30", "21:00", "21:30", "22:00", "22:30", "23:00", "23:30"];
const RESTAURANT_WHATSAPP = "923001302252";

function karachiDate(offset = 0): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + offset * 86400000));
}

function fmtSlot(slot: string): string {
  const [h = 0, m = 0] = slot.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

function fmtDate(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const inputCls =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base text-[var(--text)] outline-none focus:border-[var(--accent)]";
const labelCls = "mb-1 block text-sm font-medium text-[var(--dim)]";

export function App() {
  const [view, setView] = useState<View>("reserve");
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <nav
        aria-label="Demo views"
        className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--bg)]/95 pt-safe backdrop-blur"
      >
        <div className="mx-auto flex max-w-5xl items-center gap-1 px-3 py-2">
          <span className="font-display mr-1 text-2xl font-semibold tracking-wide">Càla</span>
          <span className="mr-2 hidden rounded-full border border-[var(--accent)] px-2 py-0.5 text-xs font-semibold text-[var(--accent)] sm:inline">
            DEMO
          </span>
          <div className="ml-auto flex gap-1">
            {(
              [
                ["reserve", "Reserve", UtensilsCrossed],
                ["host", "Host Desk", LayoutDashboard],
                ["pitch", "For the Owner", Presentation],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                aria-pressed={view === key}
                aria-label={label}
                onClick={() => setView(key)}
                className={`flex items-center gap-1 rounded-full px-2.5 py-2 text-[13px] font-medium sm:px-3 sm:text-sm ${
                  view === key
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "text-[var(--dim)]"
                }`}
              >
                <Icon size={16} aria-hidden />
                <span>{label === "For the Owner" ? "Owner" : label}</span>
              </button>
            ))}
          </div>
        </div>
      </nav>
      <main className="mx-auto max-w-5xl px-4 pb-16">
        {view === "reserve" && <GuestView goHost={() => setView("host")} />}
        {view === "host" && <HostView />}
        {view === "pitch" && <PitchView goReserve={() => setView("reserve")} />}
      </main>
    </div>
  );
}

/* ---------------- Guest booking (SevenRooms-style flow) ---------------- */

function GuestView({ goHost }: { goHost: () => void }) {
  const queryClient = useQueryClient();
  const [guests, setGuests] = useState(2);
  const [date, setDate] = useState(karachiDate(1));
  const [area, setArea] = useState("Any");
  const [slot, setSlot] = useState<string | null>(null);
  const [experience, setExperience] = useState("Standard Dinner");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [occasion, setOccasion] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState<Reservation | null>(null);
  const [copied, setCopied] = useState(false);
  const [cancelCode, setCancelCode] = useState("");
  const [cancelPhone, setCancelPhone] = useState("");
  const [cancelMsg, setCancelMsg] = useState("");

  const availability = useQuery({
    queryKey: ["availability", date, guests, area],
    queryFn: () => api.getAvailability({ date, guests, area }),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["availability"] });
    void queryClient.invalidateQueries({ queryKey: ["host"] });
  };

  const book = useMutation({
    mutationFn: (waitlistIfFull: boolean) =>
      api.createReservation({
        guestName: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        guests,
        date,
        slot: slot ?? "20:00",
        area,
        occasion,
        notes: [experience !== "Standard Dinner" ? experience : "", notes.trim()]
          .filter(Boolean)
          .join(" · "),
        source: "guest",
        waitlistIfFull,
      }),
    onSuccess: ({ reservation }) => {
      setConfirmed(reservation);
      setError("");
      invalidate();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Booking failed. Please try again."),
  });

  const cancel = useMutation({
    mutationFn: () => api.cancelByCode({ code: cancelCode.trim(), phone: cancelPhone.trim() }),
    onSuccess: ({ message }) => {
      setCancelMsg(message);
      invalidate();
    },
    onError: () => setCancelMsg("Could not cancel right now. Please call the restaurant."),
  });

  const selectedSlotState = availability.data?.slots.find((s) => s.slot === slot);
  const slotIsFull = selectedSlotState?.state === "full";

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!slot) {
      setError("Please choose a time first.");
      return;
    }
    if (name.trim().length < 2) {
      setError("Please enter the guest name.");
      return;
    }
    if (phone.trim().length < 7) {
      setError("Please enter a valid phone / WhatsApp number.");
      return;
    }
    setError("");
    book.mutate(slotIsFull);
  }

  if (confirmed) {
    const isWaitlist = confirmed.status === "waitlist";
    const summary = `Càla Restaurant reservation ${confirmed.code}: ${confirmed.guestName}, ${confirmed.guests} guests, ${fmtDate(confirmed.date)} at ${fmtSlot(confirmed.slot)}${confirmed.tableId ? `, table ${confirmed.tableId} (${confirmed.area})` : " (waitlist)"}.`;
    return (
      <section className="mx-auto max-w-xl pt-10 text-center">
        <BadgeCheck size={52} className="mx-auto text-[var(--good)]" aria-hidden />
        <h1 className="font-display mt-3 text-4xl font-semibold">
          {isWaitlist ? "You are on the waitlist" : "Table reserved"}
        </h1>
        <p className="mt-2 text-[var(--dim)]">
          {isWaitlist
            ? "We will message you on WhatsApp the moment a table opens."
            : "Show this code at the host desk. A WhatsApp confirmation can be sent in one tap."}
        </p>
        <div className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-left">
          <p className="text-sm text-[var(--dim)]">Booking code</p>
          <p className="font-display text-4xl font-bold tracking-wider text-[var(--accent)]">
            {confirmed.code}
          </p>
          <dl className="mt-4 space-y-2 text-base">
            <div className="flex justify-between gap-4"><dt className="text-[var(--dim)]">Guest</dt><dd className="font-medium">{confirmed.guestName}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[var(--dim)]">Date</dt><dd className="font-medium">{fmtDate(confirmed.date)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[var(--dim)]">Time</dt><dd className="font-medium">{fmtSlot(confirmed.slot)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[var(--dim)]">Guests</dt><dd className="font-medium">{confirmed.guests}</dd></div>
            <div className="flex justify-between gap-4">
              <dt className="text-[var(--dim)]">Table</dt>
              <dd className="font-medium">{confirmed.tableId ? `${confirmed.tableId} · ${confirmed.area}` : "Waitlist"}</dd>
            </div>
            {confirmed.occasion && (
              <div className="flex justify-between gap-4"><dt className="text-[var(--dim)]">Occasion</dt><dd className="font-medium">{confirmed.occasion}</dd></div>
            )}
          </dl>
        </div>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <a
            href={`https://wa.me/${RESTAURANT_WHATSAPP}?text=${encodeURIComponent(`Assalamualaikum Càla, ${summary}`)}`}
            target="_blank"
            rel="noreferrer"
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 py-3 font-semibold text-[var(--on-accent)]"
          >
            <MessageCircle size={18} aria-hidden /> Confirm on WhatsApp
          </a>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(summary).catch(() => undefined);
              setCopied(true);
            }}
            className="flex flex-1 items-center justify-center gap-2 rounded-full border border-[var(--border)] px-5 py-3 font-medium"
          >
            {copied ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
            {copied ? "Copied" : "Copy details"}
          </button>
        </div>
        <button
          type="button"
          onClick={goHost}
          className="mt-4 w-full rounded-full border border-dashed border-[var(--accent)] px-5 py-3 font-medium text-[var(--accent)]"
        >
          Demo: see this booking land on the Host Desk →
        </button>
        <button
          type="button"
          onClick={() => {
            setConfirmed(null);
            setSlot(null);
          }}
          className="mt-3 text-sm text-[var(--dim)] underline"
        >
          Make another reservation
        </button>
      </section>
    );
  }

  return (
    <>
      <section className="relative -mx-4 overflow-hidden sm:mx-0 sm:mt-4 sm:rounded-[2rem]">
        <img
          src={heroImg}
          alt="Inside Càla Restaurant Karachi: sculpted cave-like stone walls, set tables and warm pendant light"
          className="h-72 w-full object-cover sm:h-96"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-5 pb-12 text-[#f3ead9] sm:p-8 sm:pb-12">
          <h1 className="font-display text-5xl font-semibold leading-none">Welcome to Càla</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span className="flex items-center gap-1">
              <MapPin size={15} aria-hidden /> Coral Towers Retail 9 &amp; 10, Crescent Bay Emaar, Karachi
            </span>
            <a href="tel:+923001302252" className="flex items-center gap-1 underline">
              <Phone size={15} aria-hidden /> +92 300 1302252
            </a>
            <span className="flex items-center gap-1">
              <Clock size={15} aria-hidden /> Dinner 7:00 PM – 12:00 AM
            </span>
          </p>
        </div>
      </section>

      <form onSubmit={submit} className="relative z-10 mx-auto -mt-8 max-w-3xl rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl sm:p-7">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <span className={labelCls} id="guests-label">Guests</span>
            <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2 py-1" role="group" aria-labelledby="guests-label">
              <button type="button" aria-label="One fewer guest" className="p-2" onClick={() => { setGuests(Math.max(1, guests - 1)); setSlot(null); }}>
                <Minus size={18} aria-hidden />
              </button>
              <span className="flex items-center gap-1.5 font-semibold">
                <Users size={17} aria-hidden /> {guests} {guests === 1 ? "Guest" : "Guests"}
              </span>
              <button type="button" aria-label="One more guest" className="p-2" onClick={() => { setGuests(Math.min(10, guests + 1)); setSlot(null); }}>
                <Plus size={18} aria-hidden />
              </button>
            </div>
            {guests >= 10 && <p className="mt-1 text-xs text-[var(--dim)]">For 11+ guests, call us and we will arrange the alcove.</p>}
          </div>
          <div>
            <label className={labelCls} htmlFor="res-date">Date</label>
            <input
              id="res-date"
              type="date"
              className={inputCls}
              value={date}
              min={karachiDate()}
              max={karachiDate(60)}
              onChange={(e) => { setDate(e.target.value); setSlot(null); }}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="res-area">Seating</label>
            <select id="res-area" className={inputCls} value={area} onChange={(e) => { setArea(e.target.value); setSlot(null); }}>
              {AREAS.map((a) => (
                <option key={a} value={a}>{a === "Any" ? "Any seating" : a}</option>
              ))}
            </select>
          </div>
        </div>

        <fieldset className="mt-5">
          <legend className="text-sm font-medium text-[var(--dim)]">
            Experience
          </legend>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {[
              ["Standard Dinner", UtensilsCrossed, "Any"],
              ["Chef's Tasting", ChefHat, "Main Dining"],
              ["Private Alcove", Sparkles, "Private Alcove"],
            ].map(([label, Icon, areaFor]) => {
              const IconC = Icon as typeof UtensilsCrossed;
              return (
                <button
                  key={label as string}
                  type="button"
                  aria-pressed={experience === label}
                  onClick={() => {
                    setExperience(label as string);
                    setArea(areaFor as string);
                    setSlot(null);
                  }}
                  className={`flex flex-col items-center gap-1 rounded-2xl border px-2 py-3 text-sm font-medium ${
                    experience === label
                      ? "border-[var(--accent)] bg-[var(--surface2)] text-[var(--text)]"
                      : "border-[var(--border)] text-[var(--dim)]"
                  }`}
                >
                  <IconC size={19} aria-hidden />
                  {label as string}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="mt-5">
          <p className="text-sm font-medium text-[var(--dim)]">
            Available times · {fmtDate(date)}
          </p>
          {availability.isPending ? (
            <p className="py-4 text-[var(--dim)]">Checking tables…</p>
          ) : availability.isError ? (
            <p className="py-4 text-[var(--ember)]">
              Could not check availability.{" "}
              <button type="button" className="underline" onClick={() => void availability.refetch()}>
                Try again
              </button>
            </p>
          ) : (
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
              {availability.data.slots.map((s) => (
                <button
                  key={s.slot}
                  type="button"
                  aria-pressed={slot === s.slot}
                  aria-label={`${fmtSlot(s.slot)}${s.state === "full" ? ", full, waitlist only" : s.state === "limited" ? `, only ${s.tablesLeft} tables left` : ", available"}`}
                  onClick={() => setSlot(s.slot)}
                  className={`rounded-xl border px-2 py-2.5 text-sm font-semibold ${
                    slot === s.slot
                      ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                      : s.state === "full"
                        ? "border-[var(--border)] text-[var(--dim)] line-through opacity-70"
                        : "border-[var(--border)] bg-[var(--bg)]"
                  }`}
                >
                  {fmtSlot(s.slot)}
                  {s.state === "limited" && slot !== s.slot && (
                    <span className="block text-[11px] font-medium text-[var(--ember)]">
                      {s.tablesLeft} left
                    </span>
                  )}
                  {s.state === "full" && <span className="block text-[11px] font-medium no-underline">waitlist</span>}
                </button>
              ))}
            </div>
          )}
          <p className="mt-2 text-xs text-[var(--dim)]">
            Live from the table plan: a booked table is held for 2 hours, so overlapping times close automatically.
          </p>
        </div>

        {slot && (
          <div className="mt-6 border-t border-[var(--border)] pt-5">
            <h2 className="font-display text-2xl font-semibold">
              {slotIsFull ? "Join the waitlist" : "Your details"} · {fmtSlot(slot)}
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelCls} htmlFor="guest-name">Name</label>
                <input id="guest-name" {...FIELDS.createReservation.guestName} className={inputCls} value={name} autoComplete="name" placeholder="Full name" onChange={(e) => setName(e.target.value)} />
              </div>
              <div>
                <label className={labelCls} htmlFor="guest-phone">Phone / WhatsApp</label>
                <input id="guest-phone" {...FIELDS.createReservation.phone} className={inputCls} value={phone} autoComplete="tel" inputMode="tel" placeholder="03xx xxxxxxx" onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div>
                <label className={labelCls} htmlFor="guest-email">Email (optional)</label>
                <input id="guest-email" {...FIELDS.createReservation.email} type="email" className={inputCls} value={email} autoComplete="email" placeholder="you@example.com" onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div>
                <label className={labelCls} htmlFor="guest-occasion">Occasion (optional)</label>
                <select id="guest-occasion" className={inputCls} value={occasion} onChange={(e) => setOccasion(e.target.value)}>
                  {OCCASIONS.map((o) => (
                    <option key={o || "none"} value={o}>{o || "Just dinner"}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="guest-notes">Special requests</label>
                <textarea id="guest-notes" {...FIELDS.createReservation.notes} className={inputCls} value={notes} rows={2} placeholder="Window seat, allergies, a cake at 9…" onChange={(e) => setNotes(e.target.value)} />
              </div>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-4 rounded-xl border border-[var(--ember)] px-4 py-3 text-sm text-[var(--ember)]">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={book.isPending || !slot}
          className="mt-5 w-full rounded-full bg-[var(--accent)] py-3.5 text-base font-semibold text-[var(--on-accent)] disabled:opacity-50"
        >
          {book.isPending
            ? "Reserving…"
            : !slot
              ? "Choose a time to continue"
              : slotIsFull
                ? `Join waitlist · ${fmtSlot(slot)}`
                : `Reserve table · ${fmtSlot(slot)}`}
        </button>
        <p className="mt-2 text-center text-xs text-[var(--dim)]">
          No card needed to book in this demo. Deposit rules are set by the restaurant.
        </p>
      </form>

      <section className="mx-auto mt-10 grid max-w-3xl gap-8 sm:grid-cols-2">
        <div>
          <h2 className="font-display text-3xl font-semibold">Before you dine</h2>
          <ul className="mt-3 space-y-2 text-[var(--dim)]">
            <li className="flex gap-2"><Check size={18} className="mt-0.5 shrink-0 text-[var(--accent)]" aria-hidden /> Please arrive 10 minutes early; tables are held for 15 minutes.</li>
            <li className="flex gap-2"><Check size={18} className="mt-0.5 shrink-0 text-[var(--accent)]" aria-hidden /> Each seating is yours for 2 hours.</li>
            <li className="flex gap-2"><Check size={18} className="mt-0.5 shrink-0 text-[var(--accent)]" aria-hidden /> Running late or cancelling? One WhatsApp message is enough.</li>
          </ul>
          <blockquote className="font-display mt-5 text-xl italic text-[var(--dim)]">
            “This is not really about food. It’s about hunger. Hunger for communication. For
            connection. For continuity.”
            <span className="mt-1 block text-base not-italic">— Leslie Li, Daughters of Heaven</span>
          </blockquote>
        </div>
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="font-display text-2xl font-semibold">Cancel a reservation</h2>
          <p className="mt-1 text-sm text-[var(--dim)]">Booking code plus the phone number you booked with.</p>
          <div className="mt-3 space-y-3">
            <div>
              <label className={labelCls} htmlFor="cancel-code">Booking code</label>
              <input id="cancel-code" {...FIELDS.cancelByCode.code} className={inputCls} value={cancelCode} placeholder="CALA-XXXXX" onChange={(e) => setCancelCode(e.target.value)} />
            </div>
            <div>
              <label className={labelCls} htmlFor="cancel-phone">Phone</label>
              <input id="cancel-phone" {...FIELDS.cancelByCode.phone} className={inputCls} value={cancelPhone} inputMode="tel" placeholder="03xx xxxxxxx" onChange={(e) => setCancelPhone(e.target.value)} />
            </div>
            <button
              type="button"
              disabled={cancel.isPending || cancelCode.trim().length < 4 || cancelPhone.trim().length < 7}
              onClick={() => cancel.mutate()}
              className="w-full rounded-full border border-[var(--ember)] py-2.5 font-medium text-[var(--ember)] disabled:opacity-50"
            >
              {cancel.isPending ? "Cancelling…" : "Cancel my booking"}
            </button>
            {cancelMsg && <p role="status" className="text-sm text-[var(--dim)]">{cancelMsg}</p>}
          </div>
        </div>
      </section>
    </>
  );
}

/* ---------------- Host desk ---------------- */

const STATUS_LABEL: Record<string, string> = {
  confirmed: "Confirmed",
  seated: "Seated",
  completed: "Completed",
  no_show: "No-show",
  cancelled: "Cancelled",
  waitlist: "Waitlist",
};

function HostView() {
  const queryClient = useQueryClient();
  const [pin, setPin] = useState("");
  const [pinInput, setPinInput] = useState("2468");
  const [pinError, setPinError] = useState("");
  const [date, setDate] = useState(karachiDate());
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [walkName, setWalkName] = useState("");
  const [walkGuests, setWalkGuests] = useState(2);
  const [walkSlot, setWalkSlot] = useState("20:00");
  const [walkArea, setWalkArea] = useState("Any");

  const host = useQuery({
    queryKey: ["host", date, pin],
    queryFn: () => api.getHostDay({ date, hostPin: pin }),
    enabled: pin.length > 0,
  });

  const calendar = useQuery({
    queryKey: ["calendar", karachiDate(), pin],
    queryFn: () => api.getCalendar({ from: karachiDate(), hostPin: pin }),
    enabled: pin.length > 0,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["host"] });
    void queryClient.invalidateQueries({ queryKey: ["calendar"] });
    void queryClient.invalidateQueries({ queryKey: ["availability"] });
  };

  const reassign = useMutation({
    mutationFn: (args: { id: number; tableId: string }) => api.reassignTable({ ...args, hostPin: pin }),
    onSuccess: ({ reservation }) => {
      setNotice(`${reservation.guestName} moved to table ${reservation.tableId} (${reservation.area}).`);
      invalidate();
    },
    onError: (e) => setNotice(e instanceof Error ? e.message : "Table change failed."),
  });

  const setStatus = useMutation({
    mutationFn: (args: { id: number; status: "confirmed" | "seated" | "completed" | "no_show" | "cancelled" }) =>
      api.updateStatus({ ...args, hostPin: pin }),
    onSuccess: ({ reservation }) => {
      setNotice(`${reservation.guestName}: ${STATUS_LABEL[reservation.status] ?? reservation.status}${reservation.tableId ? ` · table ${reservation.tableId}` : ""}`);
      invalidate();
    },
    onError: (e) => setNotice(e instanceof Error ? e.message : "Update failed."),
  });

  const walkIn = useMutation({
    mutationFn: () =>
      api.createReservation({
        guestName: walkName.trim() || "Walk-in guest",
        phone: "+92 300 0000000",
        email: "",
        guests: walkGuests,
        date,
        slot: walkSlot,
        area: walkArea,
        occasion: "",
        notes: "Walk-in added at host desk",
        source: "walkin",
        hostPin: pin,
        waitlistIfFull: false,
      }),
    onSuccess: ({ reservation }) => {
      setNotice(`Walk-in seated plan: table ${reservation.tableId} at ${fmtSlot(reservation.slot)} (${reservation.code})`);
      setWalkName("");
      invalidate();
    },
    onError: (e) => setNotice(e instanceof Error ? e.message : "No table for that walk-in."),
  });

  const reset = useMutation({
    mutationFn: () => api.resetDemo({ hostPin: pin }),
    onSuccess: ({ seeded }) => {
      setNotice(`Demo day reset with ${seeded} demo reservations.`);
      invalidate();
    },
    onError: () => setNotice("Demo reset failed."),
  });

  const data: HostDay | undefined = host.data;
  const visible = useMemo(() => {
    const rows = data?.reservations ?? [];
    const q = search.trim().toLowerCase();
    return q
      ? rows.filter((r) =>
          [r.guestName, r.code, r.phone, r.tableId ?? ""].join(" ").toLowerCase().includes(q),
        )
      : rows;
  }, [data, search]);

  const tableBookings = (tableId: string) =>
    (data?.reservations ?? []).filter(
      (r) => r.tableId === tableId && ["confirmed", "seated"].includes(r.status),
    );

  if (!pin) {
    return (
      <section className="mx-auto max-w-sm pt-14 text-center">
        <LayoutDashboard size={40} className="mx-auto text-[var(--accent)]" aria-hidden />
        <h1 className="font-display mt-3 text-4xl font-semibold">Host Desk</h1>
        <p className="mt-2 text-[var(--dim)]">
          Staff side of the demo: bookings calendar, floor plan, waitlist, walk-ins and table
          assignment. Enter the demo PIN to test it.
        </p>
        <form
          className="mt-6 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (pinInput.trim() === "2468") {
              setPin("2468");
              setPinError("");
            } else {
              setPinError("Wrong PIN. Demo PIN is 2468.");
            }
          }}
        >
          <div className="text-left">
            <label className={labelCls} htmlFor="host-pin">Host PIN (demo: 2468)</label>
            <input
              id="host-pin"
              className={`${inputCls} text-center text-xl tracking-[0.4em]`}
              value={pinInput}
              inputMode="numeric"
              autoComplete="off"
              onChange={(e) => setPinInput(e.target.value)}
            />
          </div>
          {pinError && <p role="alert" className="text-sm text-[var(--ember)]">{pinError}</p>}
          <button type="submit" className="w-full rounded-full bg-[var(--accent)] py-3.5 font-semibold text-[var(--on-accent)]">
            Open Host Desk
          </button>
          <p className="text-xs text-[var(--dim)]">
            Production me staff accounts honge; demo PIN sirf client test ke liye hai.
          </p>
        </form>
      </section>
    );
  }

  return (
    <section className="pt-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl font-semibold">Host Desk</h1>
          <p className="text-[var(--dim)]">Tonight at Càla, live from the same bookings guests make.</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="host-date">Host date</label>
          <input id="host-date" type="date" className={`${inputCls} w-auto`} value={date} onChange={(e) => setDate(e.target.value)} />
          <button
            type="button"
            onClick={() => reset.mutate()}
            disabled={reset.isPending}
            className="flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3 py-2.5 text-sm font-medium"
          >
            <RotateCcw size={15} aria-hidden /> Reset demo
          </button>
        </div>
      </div>

      {notice && (
        <p role="status" className="mt-4 rounded-xl border border-[var(--accent)] bg-[var(--surface)] px-4 py-3 text-sm">
          {notice}
        </p>
      )}

      {host.isPending ? (
        <p className="py-10 text-[var(--dim)]">Loading tonight…</p>
      ) : host.isError || !data ? (
        <p className="py-10 text-[var(--ember)]">
          {host.error instanceof Error ? host.error.message : "Could not load the host desk."}{" "}
          <button type="button" className="underline" onClick={() => void host.refetch()}>Try again</button>
        </p>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {[
              ["Bookings", data.stats.bookings],
              ["Covers", data.stats.covers],
              ["Seated now", data.stats.seated],
              ["Waitlist", data.stats.waitlist],
              ["No-shows", data.stats.noShows],
            ].map(([label, value]) => (
              <div key={label as string} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <p className="font-display text-3xl font-bold">{value as number}</p>
                <p className="text-sm text-[var(--dim)]">{label as string}</p>
              </div>
            ))}
          </div>

          <h2 className="font-display mt-8 text-3xl font-semibold">Bookings calendar</h2>
          {calendar.data ? (
            <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-7">
              {calendar.data.days.map((d) => (
                <button
                  key={d.date}
                  type="button"
                  aria-pressed={date === d.date}
                  aria-label={`${fmtDate(d.date)}: ${d.bookings} bookings, ${d.covers} covers${d.waitlist ? `, ${d.waitlist} waitlisted` : ""}`}
                  onClick={() => setDate(d.date)}
                  className={`rounded-2xl border p-2.5 text-left ${
                    date === d.date
                      ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                      : "border-[var(--border)] bg-[var(--surface)]"
                  }`}
                >
                  <span className="block text-xs font-semibold uppercase">
                    {new Date(`${d.date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short" })}
                  </span>
                  <span className="font-display block text-2xl font-bold leading-tight">
                    {new Date(`${d.date}T12:00:00`).getDate()}
                  </span>
                  <span className={`block text-[11px] ${date === d.date ? "" : "text-[var(--dim)]"}`}>
                    {d.bookings} bookings · {d.covers} covers
                    {d.waitlist > 0 ? ` · ${d.waitlist} wait` : ""}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-sm text-[var(--dim)]">Loading calendar…</p>
          )}

          <h2 className="font-display mt-8 text-3xl font-semibold">Floor plan · {fmtDate(date)}</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {data.tables.map((t) => {
              const bookings = tableBookings(t.id);
              const seatedNow = bookings.some((b) => b.status === "seated");
              return (
                <div
                  key={t.id}
                  className={`rounded-2xl border p-3 ${
                    seatedNow
                      ? "border-[var(--good)] bg-[var(--surface)]"
                      : bookings.length
                        ? "border-[var(--accent)] bg-[var(--surface)]"
                        : "border-[var(--border)] bg-[var(--surface)] opacity-80"
                  }`}
                >
                  <p className="flex items-center justify-between font-semibold">
                    <span className="flex items-center gap-1.5"><Armchair size={16} aria-hidden /> {t.id}</span>
                    <span className="text-sm font-normal text-[var(--dim)]">{t.seats} seats</span>
                  </p>
                  <p className="text-xs text-[var(--dim)]">{t.area}</p>
                  {bookings.length === 0 ? (
                    <p className="mt-2 text-sm text-[var(--good)]">Free all evening</p>
                  ) : (
                    <ul className="mt-2 space-y-1 text-sm">
                      {bookings.map((b) => (
                        <li key={b.id}>
                          <span className="font-medium">{fmtSlot(b.slot)}</span> · {b.guestName.replace("Demo Guest · ", "")} ({b.guests})
                          {b.status === "seated" && <span className="text-[var(--good)]"> · seated</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-3xl font-semibold">Reservations</h2>
                <div className="relative">
                  <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--dim)]" aria-hidden />
                  <label className="sr-only" htmlFor="host-search">Search reservations</label>
                  <input id="host-search" className={`${inputCls} pl-9`} placeholder="Name, code, phone…" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
              </div>
              {visible.length === 0 ? (
                <p className="mt-4 rounded-2xl border border-dashed border-[var(--border)] p-6 text-center text-[var(--dim)]">
                  No reservations for this date yet. Book one from the Reserve tab and watch it appear here.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {visible.map((r) => (
                    <li key={r.id} className={`rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 ${r.status === "cancelled" ? "opacity-55" : ""}`}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold">
                            {fmtSlot(r.slot)} · {r.guestName}
                            {r.source === "demo" && (
                              <span className="ml-2 rounded-full border border-[var(--accent)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)]">DEMO</span>
                            )}
                            {r.source === "walkin" && (
                              <span className="ml-2 rounded-full border border-[var(--border)] px-2 py-0.5 text-[11px] font-semibold text-[var(--dim)]">WALK-IN</span>
                            )}
                          </p>
                          <p className="text-sm text-[var(--dim)]">
                            {r.guests} guests · {r.tableId ? `Table ${r.tableId} · ${r.area}` : r.area} · {r.code} · {r.phone}
                            {r.occasion ? ` · ${r.occasion}` : ""}
                          </p>
                          {r.notes && r.source !== "demo" && <p className="text-sm text-[var(--dim)]">{r.notes}</p>}
                        </div>
                        <span className="rounded-full bg-[var(--surface2)] px-3 py-1 text-xs font-semibold">
                          {STATUS_LABEL[r.status] ?? r.status}
                        </span>
                      </div>
                      {!["completed", "cancelled", "no_show"].includes(r.status) && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {r.status === "waitlist" && (
                            <HostBtn label="Confirm table" onClick={() => setStatus.mutate({ id: r.id, status: "confirmed" })} />
                          )}
                          {r.status === "confirmed" && (
                            <>
                              <HostBtn label="Seat guest" primary onClick={() => setStatus.mutate({ id: r.id, status: "seated" })} />
                              <HostBtn label="No-show" onClick={() => setStatus.mutate({ id: r.id, status: "no_show" })} />
                            </>
                          )}
                          {r.status === "seated" && (
                            <HostBtn label="Complete" primary onClick={() => setStatus.mutate({ id: r.id, status: "completed" })} />
                          )}
                          <label className="flex items-center gap-1.5 text-sm text-[var(--dim)]">
                            Table
                            <select
                              aria-label={`Assign table for ${r.guestName}`}
                              className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 text-sm font-medium text-[var(--text)]"
                              value={r.tableId ?? ""}
                              onChange={(e) => {
                                if (e.target.value) reassign.mutate({ id: r.id, tableId: e.target.value });
                              }}
                            >
                              <option value="">—</option>
                              {data.tables.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.id} ({t.seats})
                                </option>
                              ))}
                            </select>
                          </label>
                          <HostBtn label="Cancel" danger onClick={() => setStatus.mutate({ id: r.id, status: "cancelled" })} />
                          <a
                            href={`https://wa.me/${r.phone.replace(/\D/g, "")}?text=${encodeURIComponent(`Assalamualaikum ${r.guestName.replace("Demo Guest · ", "")}, this is Càla Restaurant. Your table for ${r.guests} on ${fmtDate(r.date)} at ${fmtSlot(r.slot)} is confirmed (${r.code}). We look forward to hosting you.`)}`}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`WhatsApp ${r.guestName}`}
                            className="flex items-center gap-1 rounded-full border border-[var(--border)] px-3 py-1.5 text-sm font-medium"
                          >
                            <MessageCircle size={14} aria-hidden /> WhatsApp
                          </a>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <aside className="h-fit rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <h2 className="font-display text-2xl font-semibold">Add walk-in</h2>
              <p className="text-sm text-[var(--dim)]">The engine finds the smallest free table that fits, instantly.</p>
              <div className="mt-3 space-y-3">
                <div>
                  <label className={labelCls} htmlFor="walk-name">Guest name</label>
                  <input id="walk-name" {...FIELDS.createReservation.guestName} className={inputCls} value={walkName} placeholder="Walk-in guest" onChange={(e) => setWalkName(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className={labelCls} htmlFor="walk-guests">Guests</label>
                    <select id="walk-guests" className={inputCls} value={walkGuests} onChange={(e) => setWalkGuests(Number(e.target.value))}>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="walk-slot">Time</label>
                    <select id="walk-slot" className={inputCls} value={walkSlot} onChange={(e) => setWalkSlot(e.target.value)}>
                      {ALL_SLOTS.map((s) => (
                        <option key={s} value={s}>{fmtSlot(s)}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className={labelCls} htmlFor="walk-area">Seating</label>
                  <select id="walk-area" className={inputCls} value={walkArea} onChange={(e) => setWalkArea(e.target.value)}>
                    {AREAS.map((a) => (
                      <option key={a} value={a}>{a === "Any" ? "Any seating" : a}</option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  disabled={walkIn.isPending}
                  onClick={() => walkIn.mutate()}
                  className="w-full rounded-full bg-[var(--accent)] py-3 font-semibold text-[var(--on-accent)] disabled:opacity-50"
                >
                  {walkIn.isPending ? "Finding table…" : "Assign walk-in table"}
                </button>
              </div>
              <p className="mt-4 flex gap-2 text-sm text-[var(--dim)]">
                <CalendarDays size={16} className="mt-0.5 shrink-0" aria-hidden />
                Double-booking is impossible: availability, walk-ins and waitlist confirmations all check the same table plan on the server.
              </p>
            </aside>
          </div>
        </>
      )}
    </section>
  );
}

function HostBtn({
  label,
  onClick,
  primary,
  danger,
}: {
  label: string;
  onClick: () => void;
  primary?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-medium ${
        primary
          ? "bg-[var(--accent)] text-[var(--on-accent)]"
          : danger
            ? "border border-[var(--ember)] text-[var(--ember)]"
            : "border border-[var(--border)]"
      }`}
    >
      {danger ? <X size={14} aria-hidden /> : <Check size={14} aria-hidden />}
      {label}
    </button>
  );
}

/* ---------------- Owner pitch: database answer + close ---------------- */

function PitchView({ goReserve }: { goReserve: () => void }) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const questions = [
    "Exact table count and seats per table (replace the demo floor plan)",
    "Opening days and hours, closed days, last seating time",
    "Deposit per guest? JazzCash / Easypaisa / card, and refund rule",
    "Cancellation window and no-show policy",
    "Instant confirmation, or host approves each booking?",
    "WhatsApp number for confirmations and reminders",
  ];
  const done = questions.filter((q) => checked[q]).length;

  return (
    <section className="pt-6">
      <h1 className="font-display text-4xl font-semibold">Your own booking system</h1>
      <p className="mt-2 max-w-2xl text-[var(--dim)]">
        Everything SevenRooms does for Càla, on your own website: guests book in under a minute,
        the host desk sees it instantly, and the guest list belongs to Càla, not a platform.
      </p>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {[
          [UserRound, "Guest data is yours", "Names, numbers, occasions and visit history stay with the restaurant for repeat-guest marketing."],
          [MessageCircle, "WhatsApp-first", "Confirmations, reminders and cancellations on the channel Karachi actually answers."],
          [BadgeCheck, "No per-cover platform fee", "One system you own, instead of renting every reservation back from a marketplace."],
        ].map(([Icon, title, body]) => {
          const IconC = Icon as typeof UserRound;
          return (
            <div key={title as string} className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <IconC size={22} className="text-[var(--accent)]" aria-hidden />
              <h2 className="font-display mt-2 text-2xl font-semibold">{title as string}</h2>
              <p className="mt-1 text-sm text-[var(--dim)]">{body as string}</p>
            </div>
          );
        })}
      </div>

      <h2 className="font-display mt-10 flex items-center gap-2 text-3xl font-semibold">
        <Database size={24} className="text-[var(--accent)]" aria-hidden />
        Database: PostgreSQL zaroori hai?
      </h2>
      <p className="mt-2 max-w-2xl text-[var(--dim)]">
        Short answer: <strong className="text-[var(--text)]">nahi, sirf PostgreSQL zaroori nahi.</strong>{" "}
        Firebase ka free tier bhi chalega. Lekin booking ke liye PostgreSQL behtar hai, kyunke
        availability ek transaction hai: do guests ek hi table ek hi waqt book nahi kar sakte, aur
        relational database ye guarantee sab se saaf deta hai.
      </p>

      <div className="mt-4 overflow-hidden rounded-3xl border border-[var(--border)]">
        <div className="grid grid-cols-[1.1fr_1fr_1fr] bg-[var(--surface2)] px-4 py-3 text-sm font-semibold sm:grid-cols-[1.2fr_1.4fr_1.4fr_1fr]">
          <span>Option</span>
          <span>Best for</span>
          <span className="hidden sm:inline">Watch out</span>
          <span>Cost to start</span>
        </div>
        {[
          ["PostgreSQL (Supabase / Neon)", "Real bookings, table conflicts, reports, guest history", "Needs a small backend (already built in this demo)", "Free tier"],
          ["Firebase Firestore", "Fast MVP, realtime host screen, auth built in", "Availability logic and reporting get messy as data grows", "Free Spark tier"],
          ["SQLite (this demo)", "Proving the full flow to the client today", "Single server; move to Postgres for production", "Zero"],
        ].map(([option, best, watch, cost], i) => (
          <div
            key={option}
            className={`grid grid-cols-[1.1fr_1fr_1fr] gap-2 px-4 py-3 text-sm sm:grid-cols-[1.2fr_1.4fr_1.4fr_1fr] ${
              i === 0 ? "bg-[var(--surface)] font-medium" : "bg-[var(--surface)] text-[var(--dim)]"
            } border-t border-[var(--border)]`}
          >
            <span className="font-semibold text-[var(--text)]">
              {option}
              {i === 0 && (
                <span className="ml-2 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[11px] font-semibold text-[var(--on-accent)]">
                  RECOMMENDED
                </span>
              )}
            </span>
            <span>{best}</span>
            <span className="hidden sm:inline">{watch}</span>
            <span>{cost}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 max-w-2xl text-sm text-[var(--dim)]">
        Plan: demo SQLite par hai, production Supabase PostgreSQL free tier par jayega. Firebase
        sirf tab, agar client pehle se Firebase use kar raha ho. Dono surat mein shuru mein database
        cost zero hai.
      </p>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="font-display text-2xl font-semibold">Launch checklist</h2>
          <p className="text-sm text-[var(--dim)]">
            Ye {questions.length} sawal client se confirm kar lo, system live ho jayega. {done}/{questions.length} done.
          </p>
          <ul className="mt-3 space-y-2">
            {questions.map((q) => (
              <li key={q}>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border)] px-3 py-2.5 text-sm">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
                    checked={Boolean(checked[q])}
                    onChange={(e) => setChecked({ ...checked, [q]: e.target.checked })}
                  />
                  <span className={checked[q] ? "text-[var(--dim)] line-through" : ""}>{q}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="font-display text-2xl font-semibold">What ships, in order</h2>
          <ol className="mt-3 space-y-3">
            {[
              ["Phase 1 · This demo, productionised", "Guest booking, host desk, floor plan, waitlist, walk-ins, WhatsApp confirmation."],
              ["Phase 2 · Money and reminders", "Deposit via JazzCash / Easypaisa / card, automatic WhatsApp reminder, no-show tracking."],
              ["Phase 3 · Growth", "Guest CRM, repeat-visit offers, experiences and private events, Google Reserve link."],
            ].map(([title, body], i) => (
              <li key={title} className="flex gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <span className="font-display text-3xl font-bold text-[var(--accent)]">{i + 1}</span>
                <span>
                  <span className="block font-semibold">{title}</span>
                  <span className="text-sm text-[var(--dim)]">{body}</span>
                </span>
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={goReserve}
            className="mt-4 w-full rounded-full bg-[var(--accent)] py-3.5 font-semibold text-[var(--on-accent)]"
          >
            Back to the live booking demo
          </button>
          <p className="mt-3 flex gap-2 text-sm text-[var(--dim)]">
            <Trash2 size={15} className="mt-0.5 shrink-0" aria-hidden />
            Demo reservations are labeled DEMO and can be reset from the Host Desk before every client meeting.
          </p>
        </div>
      </div>
    </section>
  );
}
