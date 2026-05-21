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

// ─── Admin: Consumer Users ────────────────────────────────────────────────────

export const consumers = sqliteTable("consumers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  fullName: text("full_name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash"),
  phone: text("phone"),
  authUserId: text("auth_user_id"), // link to Better Auth user.id
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  lastLogin: integer("last_login", { mode: "timestamp" }),
});

// ─── Admin: Pharmacy Owners ───────────────────────────────────────────────────

export const pharmacyOwners = sqliteTable("pharmacy_owners", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerName: text("owner_name").notNull(),
  email: text("email").notNull().unique(),
  phone: text("phone"),
  pharmacyId: integer("pharmacy_id"), // FK → partner_pharmacies.id
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

// ─── Search History ──────────────────────────────────────────────────────────

export const searches = sqliteTable("searches", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id"), // null for anonymous searches
  query: text("query").notNull(),
  type: text("type").default("compare"), // compare | generic | prescription
  resultsCount: integer("results_count").default(0),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

// ─── Admin Accounts ───────────────────────────────────────────────────────────

export const adminAccounts = sqliteTable("admin_accounts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

// ─── Admin Sessions (server-side, not persisted in browser localStorage) ─────

export const adminSessions = sqliteTable("admin_sessions", {
  id: text("id").primaryKey(),
  adminId: integer("admin_id").notNull(),
  adminEmail: text("admin_email").notNull(),
  adminName: text("admin_name").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
});

// ─── Orders ───────────────────────────────────────────────────────────────────

export const orders = sqliteTable("orders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  consumerId: text("consumer_id").notNull(),
  pharmacyId: integer("pharmacy_id").notNull(),
  status: text("status").notNull().default("placed"),
  subtotal: real("subtotal").notNull(),
  deliveryFee: real("delivery_fee").notNull().default(20),
  total: real("total").notNull(),
  deliveryAddress: text("delivery_address").notNull(),
  deliveryBoyName: text("delivery_boy_name"),
  deliveryBoyPhone: text("delivery_boy_phone"),
  notes: text("notes"),
  createdAt: text("created_at").$defaultFn(() => new Date().toISOString()),
  updatedAt: text("updated_at").$defaultFn(() => new Date().toISOString()),
});

// ─── Order Items ──────────────────────────────────────────────────────────────

export const orderItems = sqliteTable("order_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  orderId: integer("order_id").notNull(),
  inventoryId: integer("inventory_id").notNull(),
  medicineName: text("medicine_name").notNull(),
  quantity: integer("quantity").notNull(),
  unitPrice: real("unit_price").notNull(),
  totalPrice: real("total_price").notNull(),
});

// ─── Delivery Tracking ────────────────────────────────────────────────────────

export const deliveryTracking = sqliteTable("delivery_tracking", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  orderId: integer("order_id").notNull().unique(),
  status: text("status").notNull().default("placed"),
  placedAt: text("placed_at").$defaultFn(() => new Date().toISOString()),
  acceptedAt: text("accepted_at"),
  preparingAt: text("preparing_at"),
  assignedAt: text("assigned_at"),
  onTheWayAt: text("on_the_way_at"),
  deliveredAt: text("delivered_at"),
  cancelledAt: text("cancelled_at"),
  rejectedAt: text("rejected_at"),
  rejectionReason: text("rejection_reason"),
});
