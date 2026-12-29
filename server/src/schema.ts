import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const reservations = sqliteTable("reservations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  code: text("code").notNull(),
  guestName: text("guest_name").notNull(),
  phone: text("phone").notNull(),
  email: text("email").notNull().default(""),
  guests: integer("guests").notNull(),
  date: text("date").notNull(), // Karachi local calendar date YYYY-MM-DD
  slot: text("slot").notNull(), // 24h "19:30"
  area: text("area").notNull().default("Any"),
  tableId: text("table_id"),
  occasion: text("occasion").notNull().default(""),
  notes: text("notes").notNull().default(""),
  status: text("status", {
    enum: ["confirmed", "seated", "completed", "no_show", "cancelled", "waitlist"],
  })
    .notNull()
    .default("confirmed"),
  source: text("source", { enum: ["guest", "walkin", "demo"] })
    .notNull()
    .default("guest"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
