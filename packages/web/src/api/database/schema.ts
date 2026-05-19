import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

export * from "./auth-schema";

// Better Auth tables will be added via auth-schema.ts

export const medicines = sqliteTable("medicines", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  salt: text("salt").notNull(),
  type: text("type").notNull().default("branded"), // branded | generic
  brandedId: integer("branded_id"), // null if generic, else ref to branded
  manufacturer: text("manufacturer"),
  mrp: real("mrp").notNull(),
  category: text("category"), // antibiotic, painkiller, etc.
  dosage: text("dosage"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const pharmacies = sqliteTable("pharmacies", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  address: text("address").notNull(),
  phone: text("phone"),
  type: text("type").default("retail"), // retail | online
  rating: real("rating").default(4.2),
  openNow: integer("open_now", { mode: "boolean" }).default(true),
  logo: text("logo"),
});

export const pharmacyMedicines = sqliteTable("pharmacy_medicines", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  pharmacyId: integer("pharmacy_id").notNull(),
  medicineId: integer("medicine_id").notNull(),
  price: real("price").notNull(),
  availability: integer("availability", { mode: "boolean" }).default(true),
  deliveryEta: text("delivery_eta"), // "2 hrs", "Next day", etc.
  stock: integer("stock").default(100),
});

export const prescriptions = sqliteTable("prescriptions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull(),
  fileUrl: text("file_url"),
  fileName: text("file_name"),
  medicinesDetected: text("medicines_detected"), // JSON array
  status: text("status").default("pending"), // pending | processed
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const savingsHistory = sqliteTable("savings_history", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull(),
  medicineName: text("medicine_name").notNull(),
  originalPrice: real("original_price").notNull(),
  savedPrice: real("saved_price").notNull(),
  amountSaved: real("amount_saved").notNull(),
  pharmacyName: text("pharmacy_name"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

// ─── Partner Portal Tables ──────────────────────────────────────────────────

export const partnerPharmacies = sqliteTable("partner_pharmacies", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerEmail: text("owner_email").notNull().unique(),
  ownerName: text("owner_name").notNull(),
  passwordHash: text("password_hash").notNull(),
  pharmacyName: text("pharmacy_name").notNull(),
  pharmacyType: text("pharmacy_type").default("retail"),
  address: text("address").notNull(),
  phone: text("phone"),
  lat: real("lat"),
  lng: real("lng"),
  openTime: text("open_time").default("09:00"),
  closeTime: text("close_time").default("21:00"),
  openDays: text("open_days").default("Mon-Sat"),
  logo: text("logo").default("generic"),
  rating: real("rating").default(4.0),
  isVerified: integer("is_verified", { mode: "boolean" }).default(false),
  isActive: integer("is_active", { mode: "boolean" }).default(true),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const partnerInventory = sqliteTable("partner_inventory", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  pharmacyId: integer("pharmacy_id").notNull(),
  medicineName: text("medicine_name").notNull(),
  genericName: text("generic_name"),
  dosage: text("dosage"),
  category: text("category"),
  mrp: real("mrp").notNull(),
  sellingPrice: real("selling_price").notNull(),
  stock: integer("stock").default(0),
  minStockAlert: integer("min_stock_alert").default(10),
  expiryDate: text("expiry_date"),
  availability: integer("availability", { mode: "boolean" }).default(true),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});
