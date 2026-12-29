import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "./schema";

// ---- Venue configuration (demo values, editable in production) ----
export const TABLES = [
  { id: "M1", area: "Main Dining", seats: 2 },
  { id: "M2", area: "Main Dining", seats: 2 },
  { id: "M3", area: "Main Dining", seats: 4 },
  { id: "M4", area: "Main Dining", seats: 4 },
  { id: "M5", area: "Main Dining", seats: 6 },
  { id: "T1", area: "Oceanfront Terrace", seats: 2 },
  { id: "T2", area: "Oceanfront Terrace", seats: 4 },
  { id: "T3", area: "Oceanfront Terrace", seats: 4 },
  { id: "T4", area: "Oceanfront Terrace", seats: 6 },
  { id: "P1", area: "Private Alcove", seats: 8 },
  { id: "P2", area: "Private Alcove", seats: 10 },
] as const;

const SLOTS = [
  "19:00", "19:30", "20:00", "20:30", "21:00", "21:30",
  "22:00", "22:30", "23:00", "23:30",
];
const TURN_MINUTES = 120;
const ACTIVE = ["confirmed", "seated"] as const;

type Reservation = typeof schema.reservations.$inferSelect;

function slotMinutes(slot: string): number {
  const [h = 0, m = 0] = slot.split(":").map(Number);
  return h * 60 + m;
}

function overlaps(a: string, b: string): boolean {
  return Math.abs(slotMinutes(a) - slotMinutes(b)) < TURN_MINUTES;
}

function karachiToday(offsetDays = 0): string {
  const now = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function makeCode(): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let tail = "";
  for (let i = 0; i < 5; i++) {
    tail += chars[Math.floor(Math.random() * chars.length)];
  }
  return `CALA-${tail}`;
}

/** Tables that fit the party, in the preferred area, free at that slot. Smallest fit first. */
function freeTables(
  rows: Reservation[],
  date: string,
  slot: string,
  guests: number,
  area: string,
) {
  const busy = new Set(
    rows
      .filter(
        (r) =>
          r.date === date &&
          r.tableId &&
          (ACTIVE as readonly string[]).includes(r.status) &&
          overlaps(r.slot, slot),
      )
      .map((r) => r.tableId as string),
  );
  return TABLES.filter(
    (t) =>
      t.seats >= guests &&
      (area === "Any" || t.area === area) &&
      !busy.has(t.id),
  ).sort((a, b) => a.seats - b.seats);
}

const reservationOut = z.object({
  id: z.number(),
  code: z.string(),
  guestName: z.string(),
  phone: z.string(),
  email: z.string(),
  guests: z.number(),
  date: z.string(),
  slot: z.string(),
  area: z.string(),
  tableId: z.string().nullable(),
  occasion: z.string(),
  notes: z.string(),
  status: z.string(),
  source: z.string(),
  createdAt: z.string(),
});

function toOut(r: Reservation): z.infer<typeof reservationOut> {
  return { ...r, createdAt: r.createdAt.toISOString() };
}

/** Non-owner (demo PIN) responses never carry guest contact details. */
function toOutMasked(ctx: Ctx, r: Reservation): z.infer<typeof reservationOut> {
  if (ctx.viewer?.isOwner || r.source === "demo") return toOut(r);
  const initials = r.guestName
    .split(/\s+/)
    .map((w) => (w[0] ? `${w[0]}.` : ""))
    .join(" ");
  return {
    ...toOut(r),
    guestName: initials || "Guest",
    phone: maskPhone(r.phone),
    email: "",
    notes: "",
  };
}

const createRequest = z.object({
  guestName: z.string().trim().min(2, "Please enter the guest name.").max(80),
  phone: z.string().trim().min(7, "Please enter a valid phone / WhatsApp number.").max(20),
  email: z.string().trim().max(120).default(""),
  guests: z.number().int().min(1).max(10),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slot: z.string().regex(/^\d{2}:\d{2}$/),
  area: z.string().max(40).default("Any"),
  occasion: z.string().max(60).default(""),
  notes: z.string().max(400).default(""),
  source: z.enum(["guest", "walkin"]).default("guest"),
  hostPin: z.string().max(10).default(""),
  waitlistIfFull: z.boolean().default(false),
});

// Demo host access: the artifact owner, or anyone entering the demo PIN shown
// on the Host Desk login. Non-owner host views get masked guest contact details.
// Production replaces the PIN with staff accounts.
const DEMO_HOST_PIN = "2468";
function requireHost(ctx: Ctx, pin: string): boolean {
  const isOwner = Boolean(ctx.viewer?.isOwner);
  if (!isOwner && pin !== DEMO_HOST_PIN) {
    throw new Error("Enter the host PIN to open the Host Desk.");
  }
  return isOwner;
}
/** Demo-PIN access may only change demo rows; real bookings need the owner. */
function requireMutable(ctx: Ctx, pin: string, row: Reservation) {
  const isOwner = requireHost(ctx, pin);
  if (!isOwner && row.source !== "demo") {
    throw new Error("Demo PIN can only manage demo reservations. Real bookings need the owner sign-in.");
  }
}
function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length > 3 ? `••• ••• ${digits.slice(-3)}` : "•••";
}

async function createReservation(ctx: Ctx, args: z.infer<typeof createRequest>) {
  if (args.source === "walkin") requireHost(ctx, args.hostPin);
  const db = ctx.db<typeof schema>();
  if (args.date < karachiToday()) {
    throw new Error("That date has passed. Please choose an upcoming date.");
  }
  if (!SLOTS.includes(args.slot)) {
    throw new Error("Please choose a dinner time between 7:00 PM and 11:30 PM.");
  }
  const rows = await db
    .select()
    .from(schema.reservations)
    .where(eq(schema.reservations.date, args.date));
  const free = freeTables(rows, args.date, args.slot, args.guests, args.area);
  const table = free[0];
  if (!table && !args.waitlistIfFull) {
    throw new Error(
      "That time just filled for this party size. Pick another time or join the waitlist.",
    );
  }
  const [inserted] = await db
    .insert(schema.reservations)
    .values({
      code: makeCode(),
      guestName:
        args.source === "walkin" && !ctx.viewer?.isOwner
          ? "Demo Walk-in"
          : args.guestName,
      phone:
        args.source === "walkin" && !ctx.viewer?.isOwner
          ? "+92 300 0000000"
          : args.phone,
      email:
        args.source === "walkin" && !ctx.viewer?.isOwner ? "" : args.email,
      guests: args.guests,
      date: args.date,
      slot: args.slot,
      area: table ? table.area : args.area,
      tableId: table ? table.id : null,
      occasion: args.occasion,
      notes:
        args.source === "walkin" && !ctx.viewer?.isOwner
          ? "Demo walk-in"
          : args.notes,
      status: table ? "confirmed" : "waitlist",
      source:
        args.source === "walkin" && !ctx.viewer?.isOwner ? "demo" : args.source,
    })
    .returning();
  if (!inserted) throw new Error("Booking could not be saved. Please try again.");
  ctx.invalidateQueries();
  return { reservation: toOut(inserted) };
}

const DEMO_ROWS: Array<{
  dayOffset: number;
  slot: string;
  guests: number;
  area: string;
  name: string;
  occasion: string;
  status: "confirmed" | "seated";
}> = [
  { dayOffset: 0, slot: "19:30", guests: 2, area: "Oceanfront Terrace", name: "Demo Guest · Ahmed R.", occasion: "Anniversary", status: "seated" },
  { dayOffset: 0, slot: "20:00", guests: 4, area: "Main Dining", name: "Demo Guest · Sara K.", occasion: "Birthday", status: "confirmed" },
  { dayOffset: 0, slot: "20:30", guests: 2, area: "Main Dining", name: "Demo Guest · Bilal M.", occasion: "", status: "confirmed" },
  { dayOffset: 0, slot: "21:00", guests: 6, area: "Oceanfront Terrace", name: "Demo Guest · Fatima A.", occasion: "Family dinner", status: "confirmed" },
  { dayOffset: 0, slot: "21:30", guests: 8, area: "Private Alcove", name: "Demo Guest · Corporate Table", occasion: "Business dinner", status: "confirmed" },
  { dayOffset: 1, slot: "19:00", guests: 2, area: "Main Dining", name: "Demo Guest · Usman T.", occasion: "Date night", status: "confirmed" },
  { dayOffset: 1, slot: "20:00", guests: 4, area: "Oceanfront Terrace", name: "Demo Guest · Hira S.", occasion: "", status: "confirmed" },
  { dayOffset: 1, slot: "22:00", guests: 4, area: "Main Dining", name: "Demo Guest · Ali N.", occasion: "Birthday", status: "confirmed" },
];

async function seedDemo(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const existing = await db
    .select()
    .from(schema.reservations)
    .where(eq(schema.reservations.source, "demo"));
  if (existing.length > 0) return { seeded: 0 };
  let seeded = 0;
  for (const d of DEMO_ROWS) {
    const date = karachiToday(d.dayOffset);
    const rows = await db
      .select()
      .from(schema.reservations)
      .where(eq(schema.reservations.date, date));
    const table = freeTables(rows, date, d.slot, d.guests, d.area)[0];
    if (!table) continue;
    await db.insert(schema.reservations).values({
      code: makeCode(),
      guestName: d.name,
      phone: "+92 300 0000000",
      email: "",
      guests: d.guests,
      date,
      slot: d.slot,
      area: table.area,
      tableId: table.id,
      occasion: d.occasion,
      notes: "Demo reservation",
      status: d.status,
      source: "demo",
    });
    seeded++;
  }
  ctx.invalidateQueries();
  return { seeded };
}

export const Actions = {
  getAvailability: defineAction({
    description:
      "Returns dinner time slots for a date, party size and seating area, with tables left at each slot.",
    request: z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      guests: z.number().int().min(1).max(10),
      area: z.string().max(40).default("Any"),
    }),
    response: z.object({
      today: z.string(),
      slots: z.array(
        z.object({
          slot: z.string(),
          tablesLeft: z.number(),
          state: z.enum(["available", "limited", "full"]),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.reservations)
        .where(eq(schema.reservations.date, args.date));
      const today = karachiToday();
      const nowKarachi = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Karachi",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date());
      return {
        today,
        slots: SLOTS.map((slot) => {
          const past =
            args.date < today ||
            (args.date === today && slotMinutes(slot) <= slotMinutes(nowKarachi));
          const left = past
            ? 0
            : freeTables(rows, args.date, slot, args.guests, args.area).length;
          return {
            slot,
            tablesLeft: left,
            state: (left === 0 ? "full" : left <= 2 ? "limited" : "available") as
              | "available"
              | "limited"
              | "full",
          };
        }),
      };
    },
  }),

  createReservation: defineAction({
    description:
      "Books a table (or joins the waitlist when full) and returns the confirmation with booking code and assigned table.",
    request: createRequest,
    response: z.object({ reservation: reservationOut }),
    handler: (ctx, args) => createReservation(ctx, args),
  }),

  cancelByCode: defineAction({
    description: "Cancels a guest reservation using its booking code and phone number.",
    request: z.object({
      code: z.string().trim().min(4).max(20),
      phone: z.string().trim().min(7).max(20),
    }),
    response: z.object({ ok: z.boolean(), message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.reservations)
        .where(eq(schema.reservations.code, args.code.toUpperCase()));
      const row = rows[0];
      const digits = (s: string) => s.replace(/\D/g, "").slice(-10);
      if (!row || digits(row.phone) !== digits(args.phone)) {
        return { ok: false, message: "No booking found for that code and phone number." };
      }
      if (row.status === "cancelled") {
        return { ok: true, message: "This booking is already cancelled." };
      }
      await db
        .update(schema.reservations)
        .set({ status: "cancelled" })
        .where(eq(schema.reservations.id, row.id));
      ctx.invalidateQueries();
      return { ok: true, message: `Booking ${row.code} cancelled. The table is released.` };
    },
  }),

  getHostDay: defineAction({
    description:
      "Host dashboard data for one date: reservations, waitlist, table floor state and covers stats.",
    request: z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      hostPin: z.string().max(10).default(""),
    }),
    response: z.object({
      today: z.string(),
      reservations: z.array(reservationOut),
      tables: z.array(
        z.object({ id: z.string(), area: z.string(), seats: z.number() }),
      ),
      stats: z.object({
        bookings: z.number(),
        covers: z.number(),
        seated: z.number(),
        waitlist: z.number(),
        noShows: z.number(),
      }),
    }),
    async handler(ctx, args) {
      const isOwner = requireHost(ctx, args.hostPin);
      const db = ctx.db<typeof schema>();
      const allRows = await db
        .select()
        .from(schema.reservations)
        .where(eq(schema.reservations.date, args.date))
        .orderBy(asc(schema.reservations.slot), asc(schema.reservations.id));
      const rows = isOwner ? allRows : allRows.filter((r) => r.source === "demo");
      const live = rows.filter((r) => r.status !== "cancelled");
      return {
        today: karachiToday(),
reservations: rows.map((r) => toOutMasked(ctx, r)),
        tables: TABLES.map((t) => ({ ...t })),
        stats: {
          bookings: live.filter((r) => r.status !== "waitlist").length,
          covers: live
            .filter((r) => ["confirmed", "seated", "completed"].includes(r.status))
            .reduce((sum, r) => sum + r.guests, 0),
          seated: live.filter((r) => r.status === "seated").length,
          waitlist: live.filter((r) => r.status === "waitlist").length,
          noShows: live.filter((r) => r.status === "no_show").length,
        },
      };
    },
  }),

  updateStatus: defineAction({
    description:
      "Host action: seat, complete, mark no-show, cancel, or confirm a waitlisted party onto a free table.",
    request: z.object({
      id: z.number().int().positive(),
      status: z.enum(["confirmed", "seated", "completed", "no_show", "cancelled"]),
      hostPin: z.string().max(10).default(""),
    }),
    response: z.object({ reservation: reservationOut }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .select()
        .from(schema.reservations)
        .where(eq(schema.reservations.id, args.id));
      if (!row) throw new Error("Reservation not found.");
      requireMutable(ctx, args.hostPin, row);
      let tableId = row.tableId;
      let area = row.area;
      if (args.status === "confirmed" && row.status === "waitlist") {
        const rows = await db
          .select()
          .from(schema.reservations)
          .where(eq(schema.reservations.date, row.date));
        const table = freeTables(rows, row.date, row.slot, row.guests, row.area)[0];
        if (!table) throw new Error("Still no free table for this party at that time.");
        tableId = table.id;
        area = table.area;
      }
      const [updated] = await db
        .update(schema.reservations)
        .set({ status: args.status, tableId, area })
        .where(eq(schema.reservations.id, args.id))
        .returning();
      if (!updated) throw new Error("Update failed. Please try again.");
      ctx.invalidateQueries();
      return { reservation: toOutMasked(ctx, updated) };
    },
  }),

  seedDemo: defineAction({
    description:
      "Seeds clearly labeled demo reservations for today and tomorrow (idempotent; does nothing if demo rows exist).",
    request: z.object({}),
    response: z.object({ seeded: z.number() }),
    handler: (ctx) => seedDemo(ctx),
  }),

  resetDemo: defineAction({
    description: "Deletes demo reservations and reseeds a fresh demo day for the client presentation.",
    request: z.object({ hostPin: z.string().max(10).default("") }),
    response: z.object({ seeded: z.number() }),
    async handler(ctx, args) {
      requireHost(ctx, args.hostPin);
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.reservations)
        .where(eq(schema.reservations.source, "demo"));
      return seedDemo(ctx);
    },
  }),

  getCalendar: defineAction({
    description:
      "Owner-only bookings calendar: booking, cover and waitlist counts for the next 14 days from a start date.",
    request: z.object({
      from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      hostPin: z.string().max(10).default(""),
    }),
    response: z.object({
      days: z.array(
        z.object({
          date: z.string(),
          bookings: z.number(),
          covers: z.number(),
          waitlist: z.number(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const isOwner = requireHost(ctx, args.hostPin);
      const db = ctx.db<typeof schema>();
      const allRows = await db.select().from(schema.reservations);
      const rows = isOwner ? allRows : allRows.filter((r) => r.source === "demo");
      const days = [];
      for (let i = 0; i < 14; i++) {
        const d = new Date(`${args.from}T12:00:00Z`);
        d.setUTCDate(d.getUTCDate() + i);
        const date = d.toISOString().slice(0, 10);
        const dayRows = rows.filter((r) => r.date === date && r.status !== "cancelled");
        days.push({
          date,
          bookings: dayRows.filter((r) => r.status !== "waitlist").length,
          covers: dayRows
            .filter((r) => ["confirmed", "seated", "completed"].includes(r.status))
            .reduce((sum, r) => sum + r.guests, 0),
          waitlist: dayRows.filter((r) => r.status === "waitlist").length,
        });
      }
      return { days };
    },
  }),

  reassignTable: defineAction({
    description:
      "Owner-only: moves a reservation to a specific table after checking it fits the party and is free at that time.",
    request: z.object({
      id: z.number().int().positive(),
      tableId: z.string().min(2).max(4),
      hostPin: z.string().max(10).default(""),
    }),
    response: z.object({ reservation: reservationOut }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .select()
        .from(schema.reservations)
        .where(eq(schema.reservations.id, args.id));
      if (!row) throw new Error("Reservation not found.");
      requireMutable(ctx, args.hostPin, row);
      const table = TABLES.find((t) => t.id === args.tableId);
      if (!table) throw new Error("That table does not exist.");
      if (table.seats < row.guests) {
        throw new Error(`Table ${table.id} seats ${table.seats}, this party is ${row.guests}.`);
      }
      const rows = await db
        .select()
        .from(schema.reservations)
        .where(eq(schema.reservations.date, row.date));
      const clash = rows.some(
        (r) =>
          r.id !== row.id &&
          r.tableId === table.id &&
          (ACTIVE as readonly string[]).includes(r.status) &&
          overlaps(r.slot, row.slot),
      );
      if (clash) throw new Error(`Table ${table.id} is already booked at that time.`);
      const [updated] = await db
        .update(schema.reservations)
        .set({ tableId: table.id, area: table.area, status: row.status === "waitlist" ? "confirmed" : row.status })
        .where(eq(schema.reservations.id, args.id))
        .returning();
      if (!updated) throw new Error("Table change failed. Please try again.");
      ctx.invalidateQueries();
      return { reservation: toOutMasked(ctx, updated) };
    },
  }),
} satisfies ActionsModule;
