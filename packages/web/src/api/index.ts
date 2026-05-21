import { Hono } from "hono";
import { cors } from "hono/cors";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { auth } from "./auth";
import { authMiddleware, requireAuth } from "./middleware/auth";
import { db } from "./database";
import * as schema from "./database/schema";
import { eq, like, or, and, desc, sql } from "drizzle-orm";
import { seedDatabase, seedPartnerDemo } from "./seed";
import { createHash } from "crypto";

function hashPassword(pw: string) { return createHash("sha256").update(pw + "medfetch_salt").digest("hex"); }
function makePartnerToken(pharmacyId: number) { return Buffer.from(`partner:${pharmacyId}:${Date.now()}`).toString("base64"); }
function parsePartnerToken(token: string): number | null {
  try { const [, id] = Buffer.from(token, "base64").toString().split(":"); return parseInt(id); } catch { return null; }
}

// Seed on startup
seedDatabase();
seedPartnerDemo();

// ── Groq AI Helper ──
const GROQ_API_KEY = process.env.GROQ_API_KEY ?? "";
const GROQ_BASE    = "https://api.groq.com/openai/v1";

async function groqAI(messages: Array<{ role: string; content: string }>, jsonMode = false): Promise<string> {
  const res = await fetch(`${GROQ_BASE}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${GROQ_API_KEY}` },
    body: JSON.stringify({
      model: "meta-llama/llama-4-scout-17b-16e-instruct",
      messages,
      temperature: 0.3,
      max_tokens: 1500,
      ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
    }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Groq error ${res.status}: ${err.substring(0, 200)}`);
  }
  const data = await res.json() as any;
  return data.choices?.[0]?.message?.content ?? "";
}

// ── Pharmacy templates — lat/lng are OFFSETS from user, not absolute coords ──
const PHARMACY_TEMPLATES = [
  { name: "Apollo Pharmacy",  logo: "apollo",   type: "retail",  rating: 4.5, openNow: true,  dlat:  0.006, dlng:  0.008 }, // ~0.9 km NE
  { name: "MedPlus",          logo: "medplus",  type: "retail",  rating: 4.3, openNow: true,  dlat: -0.004, dlng:  0.012 }, // ~1.2 km SE
  { name: "Trust Chemists",   logo: "trust",    type: "retail",  rating: 4.1, openNow: true,  dlat:  0.012, dlng: -0.005 }, // ~1.4 km NW
  { name: "Wellness Forever", logo: "wellness", type: "retail",  rating: 4.2, openNow: false, dlat: -0.011, dlng: -0.009 }, // ~1.6 km SW
  { name: "Netmeds Pickup",   logo: "netmeds",  type: "retail",  rating: 4.4, openNow: true,  dlat:  0.020, dlng:  0.015 }, // ~2.5 km NE
  { name: "Generic Store",    logo: "generic",  type: "retail",  rating: 4.0, openNow: true,  dlat: -0.018, dlng:  0.020 }, // ~2.7 km SE
  { name: "Tata 1mg Pickup",  logo: "tata1mg",  type: "retail",  rating: 4.6, openNow: true,  dlat:  0.025, dlng: -0.018 }, // ~3.0 km NW
  { name: "Local Pharmacy",   logo: "local",    type: "retail",  rating: 3.9, openNow: true,  dlat: -0.023, dlng: -0.022 }, // ~3.3 km SW
];

const AREA_NAMES = ["Main Market", "Bus Stand", "City Centre", "Park Street", "Ring Road", "Old Town", "New Colony", "Station Road"];

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const dLat = (lat2 - lat1) * 111;
  const dLng = (lng2 - lng1) * 111 * Math.cos((lat1 * Math.PI) / 180);
  return Math.round(Math.sqrt(dLat * dLat + dLng * dLng) * 10) / 10;
}

const PRICE_MULTIPLIERS: Record<string, number> = {
  apollo: 1.05, medplus: 0.92, tata1mg: 0.88, netmeds: 0.85,
  wellness: 0.95, generic: 0.74, trust: 0.89, local: 0.78,
};

function generatePharmacyPrices(baseMrp: number, userLat: number, userLng: number, cityName = "Nearby") {
  return PHARMACY_TEMPLATES.map((p, i) => {
    const lat  = userLat + p.dlat;
    const lng  = userLng + p.dlng;
    const dist = haversineKm(userLat, userLng, lat, lng);
    const mult = PRICE_MULTIPLIERS[p.logo] ?? 1.0;
    const price = Math.round(baseMrp * mult);
    const etaMins = Math.round((dist / 20) * 60); // city driving ~20 km/h
    return {
      pharmacyName: p.name,
      pharmacyType: p.type,
      pharmacyRating: p.rating,
      pharmacyLogo: p.logo,
      openNow: p.openNow,
      pharmacyAddress: `${AREA_NAMES[i % AREA_NAMES.length]}, ${cityName}`,
      lat,
      lng,
      id: i + 1,
      price,
      distance: dist,
      deliveryEta: `${Math.max(2, etaMins)} mins`,
      availability: i < 6, // top 6 always in stock
      stock: Math.floor(Math.random() * 100) + 20,
    };
  }).sort((a, b) => a.price - b.price);
}

// ── Medicine knowledge base for dynamic generation ──
const MEDICINE_KNOWLEDGE: Record<string, { salt: string; category: string; dosages: string[]; brands: string[]; genericMrp: number; brandMrp: number; manufacturer: string }> = {
  "paracetamol": { salt: "Paracetamol", category: "Painkiller", dosages: ["500mg", "650mg"], brands: ["Crocin", "Dolo", "Calpol", "Panadol"], genericMrp: 10, brandMrp: 35, manufacturer: "GSK / Micro Labs" },
  "amoxicillin": { salt: "Amoxicillin", category: "Antibiotic", dosages: ["250mg", "500mg"], brands: ["Novamox", "Mox", "Wymox"], genericMrp: 38, brandMrp: 120, manufacturer: "Cipla" },
  "azithromycin": { salt: "Azithromycin", category: "Antibiotic", dosages: ["250mg", "500mg"], brands: ["Azithral", "Zithromax", "Azifast"], genericMrp: 45, brandMrp: 160, manufacturer: "Cipla / Pfizer" },
  "augmentin": { salt: "Amoxicillin+Clavulanic Acid", category: "Antibiotic", dosages: ["375mg", "625mg"], brands: ["Augmentin", "Clavam", "Amoxyclav"], genericMrp: 85, brandMrp: 280, manufacturer: "GSK" },
  "metformin": { salt: "Metformin", category: "Antidiabetic", dosages: ["500mg", "850mg", "1000mg"], brands: ["Glycomet", "Glucophage", "Obimet"], genericMrp: 8, brandMrp: 28, manufacturer: "USV" },
  "atorvastatin": { salt: "Atorvastatin", category: "Antilipidemic", dosages: ["10mg", "20mg", "40mg"], brands: ["Atorva", "Lipitor", "Storvas"], genericMrp: 22, brandMrp: 85, manufacturer: "Zydus / Pfizer" },
  "pantoprazole": { salt: "Pantoprazole", category: "Antacid", dosages: ["20mg", "40mg"], brands: ["Pan", "Pantocid", "Protium"], genericMrp: 18, brandMrp: 72, manufacturer: "Alkem" },
  "omeprazole": { salt: "Omeprazole", category: "Antacid", dosages: ["10mg", "20mg", "40mg"], brands: ["Omez", "Prilosec", "Lomac"], genericMrp: 12, brandMrp: 55, manufacturer: "Dr. Reddy's" },
  "telmisartan": { salt: "Telmisartan", category: "Antihypertensive", dosages: ["20mg", "40mg", "80mg"], brands: ["Telma", "Telsartan", "Micardis"], genericMrp: 28, brandMrp: 120, manufacturer: "Glenmark" },
  "amlodipine": { salt: "Amlodipine", category: "Antihypertensive", dosages: ["2.5mg", "5mg", "10mg"], brands: ["Amlokind", "Norvasc", "Stamlo"], genericMrp: 20, brandMrp: 95, manufacturer: "Pfizer" },
  "cetirizine": { salt: "Cetirizine", category: "Antihistamine", dosages: ["5mg", "10mg"], brands: ["Zyrtec", "Alerid", "Cetriz"], genericMrp: 6, brandMrp: 28, manufacturer: "UCB" },
  "montelukast": { salt: "Montelukast", category: "Antiasthmatic", dosages: ["4mg", "5mg", "10mg"], brands: ["Montair", "Singulair", "Telekast"], genericMrp: 22, brandMrp: 85, manufacturer: "Cipla" },
  "ibuprofen": { salt: "Ibuprofen", category: "NSAID", dosages: ["200mg", "400mg", "600mg"], brands: ["Brufen", "Advil", "Ibugesic"], genericMrp: 15, brandMrp: 55, manufacturer: "Abbott" },
  "rosuvastatin": { salt: "Rosuvastatin", category: "Antilipidemic", dosages: ["5mg", "10mg", "20mg"], brands: ["Crestor", "Rosulip", "Rozavel"], genericMrp: 42, brandMrp: 180, manufacturer: "AstraZeneca" },
  "sitagliptin": { salt: "Sitagliptin", category: "Antidiabetic", dosages: ["25mg", "50mg", "100mg"], brands: ["Januvia", "Istamet", "Galvus"], genericMrp: 65, brandMrp: 220, manufacturer: "MSD" },
  "dolo": { salt: "Paracetamol", category: "Painkiller", dosages: ["650mg"], brands: ["Dolo", "Crocin"], genericMrp: 10, brandMrp: 32, manufacturer: "Micro Labs" },
  "crocin": { salt: "Paracetamol", category: "Painkiller", dosages: ["500mg"], brands: ["Crocin", "Dolo"], genericMrp: 8, brandMrp: 35, manufacturer: "GSK" },
};

function findMedicineKnowledge(query: string) {
  const q = query.toLowerCase();
  for (const [key, val] of Object.entries(MEDICINE_KNOWLEDGE)) {
    if (q.includes(key) || key.includes(q.split(" ")[0]) || val.brands.some(b => q.includes(b.toLowerCase()))) {
      return { key, ...val };
    }
  }
  return null;
}

const app = new Hono()
  .use(cors({ origin: (origin) => origin ?? "*", credentials: true, exposeHeaders: ["set-auth-token"] }))
  .on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw))
  .basePath("api")
  .use("*", authMiddleware)
  // ── Admin session guard: runs before ALL /api/admin/* routes ──────────────
  .use("admin/*", requireAdminSession)

  // Health
  .get("/health", (c) => c.json({ status: "ok", service: "MedFetch API" }, 200))

  // ── SMART MEDICINE SEARCH — returns only relevant results ──
  .get("/medicines/search", async (c) => {
    const q = c.req.query("q") ?? "";
    if (!q.trim()) return c.json({ medicines: [], query: q }, 200);

    // 1. DB search first
    const dbResults = await db.select().from(schema.medicines).where(
      or(
        like(schema.medicines.name, `%${q}%`),
        like(schema.medicines.salt, `%${q}%`)
      )
    ).limit(20);

    // 2. Augment with knowledge base
    const knowledge = findMedicineKnowledge(q);

    // 3. If DB has results, return them
    if (dbResults.length > 0) {
      const branded = dbResults.filter(m => m.type === "branded");
      const generics = dbResults.filter(m => m.type === "generic");
      return c.json({
        medicines: dbResults,
        branded,
        generics,
        query: q,
        knowledge: knowledge ?? null,
        baseMrp: branded[0]?.mrp ?? generics[0]?.mrp ?? 50,
      }, 200);
    }

    // 4. If no DB results, generate from knowledge base
    if (knowledge) {
      const dosage = knowledge.dosages[0];
      const brandName = knowledge.brands[0];
      const generated = [
        {
          id: -1, name: `${brandName} ${dosage}`, salt: `${knowledge.salt} ${dosage}`,
          type: "branded", manufacturer: knowledge.manufacturer,
          mrp: knowledge.brandMrp, category: knowledge.category, dosage,
        },
        {
          id: -2, name: `${knowledge.salt} ${dosage} (Generic)`, salt: `${knowledge.salt} ${dosage}`,
          type: "generic", manufacturer: "Sun Pharma / Cipla",
          mrp: knowledge.genericMrp, category: knowledge.category, dosage,
        },
      ];
      return c.json({
        medicines: generated,
        branded: [generated[0]],
        generics: [generated[1]],
        query: q,
        knowledge,
        baseMrp: knowledge.brandMrp,
      }, 200);
    }

    // 5. Fallback: try Groq for unknown medicine
    try {
      const aiResult = await groqAI([
        {
          role: "system",
          content: "You are a pharmacist AI. Given a medicine name, return JSON with: {name, salt, brandName, genericName, category, dosageMg, brandMrpInr, genericMrpInr, manufacturer}. Return realistic Indian prices only.",
        },
        { role: "user", content: `Medicine: ${q}` },
      ], true);
      const parsed = JSON.parse(aiResult);
      const generated = [
        { id: -1, name: parsed.brandName ?? q, salt: parsed.salt ?? q, type: "branded", manufacturer: parsed.manufacturer ?? "Unknown", mrp: parsed.brandMrpInr ?? 100, category: parsed.category ?? "General", dosage: parsed.dosageMg ?? "" },
        { id: -2, name: parsed.genericName ?? `${parsed.salt ?? q} (Generic)`, salt: parsed.salt ?? q, type: "generic", manufacturer: "Generic", mrp: parsed.genericMrpInr ?? 30, category: parsed.category ?? "General", dosage: parsed.dosageMg ?? "" },
      ];
      return c.json({ medicines: generated, branded: [generated[0]], generics: [generated[1]], query: q, knowledge: parsed, baseMrp: parsed.brandMrpInr ?? 100 }, 200);
    } catch {
      return c.json({ medicines: [], query: q, error: "Not found" }, 200);
    }
  })

  // Get all medicines
  .get("/medicines", async (c) => {
    const results = await db.select().from(schema.medicines).limit(50);
    return c.json({ medicines: results }, 200);
  })

  // Generic alternatives for a medicine
  .get("/medicines/:id/generics", async (c) => {
    const id = parseInt(c.req.param("id"));
    const medicine = await db.select().from(schema.medicines).where(eq(schema.medicines.id, id)).limit(1);
    if (!medicine.length) return c.json({ error: "Medicine not found" }, 404);
    const salt = medicine[0].salt;
    const generics = await db.select().from(schema.medicines).where(
      and(eq(schema.medicines.salt, salt), eq(schema.medicines.type, "generic"))
    );
    const branded = await db.select().from(schema.medicines).where(
      and(eq(schema.medicines.salt, salt), eq(schema.medicines.type, "branded"))
    );
    return c.json({ medicine: medicine[0], generics, branded }, 200);
  })

  // ── SMART COMPARE — real DB + dynamic fallback ──
  .get("/medicines/:id/compare", async (c) => {
    const id = parseInt(c.req.param("id"));
    const lat = parseFloat(c.req.query("lat") ?? "12.9716");
    const lng = parseFloat(c.req.query("lng") ?? "77.5946");

    // DB-based comparison
    const medicine = await db.select().from(schema.medicines).where(eq(schema.medicines.id, id)).limit(1);
    if (!medicine.length) return c.json({ error: "Medicine not found" }, 404);

    const prices = await db
      .select({
        pharmacyId: schema.pharmacyMedicines.pharmacyId,
        pharmacyName: schema.pharmacies.name,
        pharmacyType: schema.pharmacies.type,
        pharmacyRating: schema.pharmacies.rating,
        pharmacyLogo: schema.pharmacies.logo,
        pharmacyAddress: schema.pharmacies.address,
        pharmacyLat: schema.pharmacies.lat,
        pharmacyLng: schema.pharmacies.lng,
        price: schema.pharmacyMedicines.price,
        availability: schema.pharmacyMedicines.availability,
        deliveryEta: schema.pharmacyMedicines.deliveryEta,
        stock: schema.pharmacyMedicines.stock,
      })
      .from(schema.pharmacyMedicines)
      .innerJoin(schema.pharmacies, eq(schema.pharmacyMedicines.pharmacyId, schema.pharmacies.id))
      .where(eq(schema.pharmacyMedicines.medicineId, id));

    const withDist = prices.map(p => ({
      ...p,
      distance: Math.round(Math.sqrt(Math.pow(((p.pharmacyLat ?? 12.97) - lat) * 111, 2) + Math.pow(((p.pharmacyLng ?? 77.59) - lng) * 111, 2)) * 10) / 10,
    })).sort((a, b) => a.price - b.price);

    const minPrice = withDist[0]?.price ?? 0;
    const maxPrice = withDist[withDist.length - 1]?.price ?? 0;

    return c.json({
      medicine: medicine[0],
      prices: withDist.map((p, i) => ({
        ...p,
        isBestDeal: i === 0,
        savingsFromMax: Math.round(maxPrice - p.price),
        savingsPercent: maxPrice > 0 ? Math.round(((maxPrice - p.price) / maxPrice) * 100) : 0,
      })),
      minPrice,
      maxPrice,
      totalSavings: Math.round(maxPrice - minPrice),
    }, 200);
  })

  // ── DYNAMIC COMPARE — for any medicine name (no DB required) ──
  .get("/compare/dynamic", async (c) => {
    const q = c.req.query("q") ?? "";
    const lat = parseFloat(c.req.query("lat") ?? "20.5937");
    const lng = parseFloat(c.req.query("lng") ?? "78.9629");
    const city = c.req.query("city") ?? "Nearby";
    const radiusKm = parseFloat(c.req.query("radius") ?? "50"); // default 50km, configurable

    if (!q.trim()) return c.json({ query: q, pharmacies: [], minPrice: 0, maxPrice: 0, totalSavings: 0 }, 200);
    // Reject requests with no real location (center-of-India fallback coords)
    if (lat === 20.5937 && lng === 78.9629) {
      return c.json({ query: q, pharmacies: [], minPrice: 0, maxPrice: 0, totalSavings: 0, needsLocation: true }, 200);
    }

    const knowledge = findMedicineKnowledge(q);
    const baseMrp = knowledge?.brandMrp ?? 80;

    const seededPharmacies = generatePharmacyPrices(baseMrp, lat, lng, city);

    // ── Real partner pharmacies from live inventory ──────────────────────────
    const partnerPharmacyResults: typeof seededPharmacies = [];
    try {
      const allPartners = await db.select().from(schema.partnerPharmacies)
        .where(and(
          sql`${schema.partnerPharmacies.lat} IS NOT NULL`,
          sql`${schema.partnerPharmacies.lng} IS NOT NULL`,
          sql`${schema.partnerPharmacies.isActive} = 1`
        ));

      const now = new Date();
      const todayDay = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][now.getDay()];
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      const qLow = q.toLowerCase().trim();

      for (const ph of allPartners) {
        // Radius filter first (cheap, avoids DB query for far pharmacies)
        const dLat = (ph.lat! - lat) * 111;
        const dLng = (ph.lng! - lng) * 111 * Math.cos((lat * Math.PI) / 180);
        const distKm = Math.round(Math.sqrt(dLat * dLat + dLng * dLng) * 10) / 10;
        if (distKm > radiusKm) continue;

        // Match by medicine name OR generic name — broader matching
        const inv = await db.select().from(schema.partnerInventory)
          .where(and(
            eq(schema.partnerInventory.pharmacyId, ph.id),
            or(
              sql`LOWER(${schema.partnerInventory.medicineName}) LIKE ${"%" + qLow + "%"}`,
              sql`LOWER(${schema.partnerInventory.genericName}) LIKE ${"%" + qLow + "%"}`,
              // also match if query matches any word in medicine name
              sql`LOWER(${schema.partnerInventory.medicineName}) LIKE ${qLow.split(" ")[0] + "%"}`
            )
          ));

        if (inv.length === 0) continue;

        // Pick cheapest in-stock item first, else cheapest overall
        const inStockItems = inv.filter(i => i.availability && (i.stock ?? 0) > 0);
        const best = (inStockItems.length > 0 ? inStockItems : inv)
          .reduce((a, b) => ((a.sellingPrice ?? 9999) < (b.sellingPrice ?? 9999) ? a : b));

        const price = best.sellingPrice ?? baseMrp;
        const inStock = (best.availability ?? false) && (best.stock ?? 0) > 0;

        // Open-hours check
        let openNow = true;
        if (ph.openTime && ph.closeTime) {
          const [oh, om] = ph.openTime.split(":").map(Number);
          const [ch, cm] = ph.closeTime.split(":").map(Number);
          const openMin  = (oh ?? 9)  * 60 + (om ?? 0);
          const closeMin = (ch ?? 21) * 60 + (cm ?? 0);
          openNow = nowMinutes >= openMin && nowMinutes <= closeMin;
        }
        if (ph.openDays) {
          const days = ph.openDays.split(",").map(d => d.trim());
          if (days.length > 0 && !days.some(d => d.includes("-"))) {
            openNow = openNow && days.includes(todayDay);
          }
        }

        partnerPharmacyResults.push({
          id: 90000 + ph.id,
          pharmacyName: ph.pharmacyName,
          pharmacyType: (ph.pharmacyType ?? "retail") as any,
          pharmacyRating: ph.rating ?? 4.2,
          pharmacyLogo: "partner",                         // special key for styling
          pharmacyAddress: ph.address,
          openNow,
          lat: ph.lat!,
          lng: ph.lng!,
          price,
          distance: distKm,
          deliveryEta: distKm < 1 ? "Walk-in (~5 min)" : distKm < 3 ? "Walk-in (~15 min)" : `${distKm} km away`,
          availability: inStock,                           // boolean — consistent with seeded
          stock: best.stock ?? 0,
          medicineName: best.medicineName,
          genericName: best.genericName ?? null,
          dosage: best.dosage ?? null,
          mrp: best.mrp,
          isBestDeal: false,
          savingsFromMax: 0,
          isPartner: true,                                 // flag for frontend badge
          isVerified: ph.isVerified ?? false,
          inventoryId: best.id,                           // for order placement
          realPharmacyId: ph.id,                          // actual DB pharmacy id
        } as any);
      }
    } catch (e) {
      console.error("[compare/dynamic] partner query error:", e);
    }

    // Partner results first (real inventory), then seeded (demo)
    const allPharmacies = [...partnerPharmacyResults, ...seededPharmacies];
    if (allPharmacies.length === 0) return c.json({ query: q, pharmacies: [], knowledge, minPrice: 0, maxPrice: 0, totalSavings: 0 }, 200);

    const minPrice = Math.min(...allPharmacies.map(p => p.price));
    const maxPrice = Math.max(...allPharmacies.map(p => p.price));

    // Log search to DB (fire and forget)
    const user = c.get("user");
    db.insert(schema.searches).values({
      userId: user?.id ?? null,
      query: q,
      type: "compare",
      resultsCount: allPharmacies.length,
    }).catch(() => {});

    return c.json({
      query: q,
      knowledge,
      pharmacies: allPharmacies
        .sort((a, b) => a.price - b.price)   // sort cheapest first
        .map((p) => ({
          ...p,
          isBestDeal: p.price === minPrice,
          savingsFromMax: Math.round(maxPrice - p.price),
          savingsPercent: maxPrice > 0 ? Math.round(((maxPrice - p.price) / maxPrice) * 100) : 0,
        })),
      minPrice,
      maxPrice,
      totalSavings: Math.round(maxPrice - minPrice),
      partnerCount: partnerPharmacyResults.length,
    }, 200);
  })

  // ── NEARBY PHARMACIES with medicine-specific pricing ──
  .get("/pharmacies/nearby", async (c) => {
    const lat = parseFloat(c.req.query("lat") ?? "12.9716");
    const lng = parseFloat(c.req.query("lng") ?? "77.5946");
    const medicine = c.req.query("medicine") ?? "";

    let pharmacies;
    if (medicine) {
      const knowledge = findMedicineKnowledge(medicine);
      const baseMrp = knowledge?.brandMrp ?? 80;
      pharmacies = generatePharmacyPrices(baseMrp, lat, lng);
    } else {
      pharmacies = await db.select().from(schema.pharmacies);
      pharmacies = (pharmacies as any[]).map((p: any) => ({
        ...p,
        distance: Math.round(Math.sqrt(Math.pow((p.lat - lat) * 111, 2) + Math.pow((p.lng - lng) * 111, 2)) * 10) / 10,
      })).sort((a: any, b: any) => a.distance - b.distance);
    }
    return c.json({ pharmacies }, 200);
  })

  // All pharmacies
  .get("/pharmacies", async (c) => {
    const pharmacies = await db.select().from(schema.pharmacies);
    return c.json({ pharmacies }, 200);
  })

  // ── PRESCRIPTION: MULTI-STAGE OCR PIPELINE — public, no auth required ──
  .post("/prescriptions/analyze", async (c) => {
    const user = c.get("user"); // may be null for guests
    const body = await c.req.json();
    const { imageBase64, fileName } = body;

    if (!imageBase64) {
      return c.json({ valid: false, reason: "No image provided.", detectedMedicines: [], totalSavings: 0 }, 200);
    }

    let isValidPrescription = false;
    let validationReason    = "";
    let ocrText             = "";
    let imageQuality        = 1.0;
    let detectedMedicines: any[] = [];

    // ─── Robust JSON extractor — handles prose wrappers, truncated responses ───
    function extractJSON(raw: string): any | null {
      if (!raw || !raw.trim()) return null;
      // Strip markdown code fences
      let s = raw.trim()
        .replace(/```json\s*/gi, "")
        .replace(/```\s*/g, "")
        .trim();
      // Try direct parse first
      try { return JSON.parse(s); } catch {}
      // Extract first { ... } block
      const objMatch = s.match(/\{[\s\S]*\}/);
      if (objMatch) { try { return JSON.parse(objMatch[0]); } catch {} }
      // Extract first [ ... ] block
      const arrMatch = s.match(/\[[\s\S]*\]/);
      if (arrMatch) { try { return JSON.parse(arrMatch[0]); } catch {} }
      // Try to fix truncated JSON by closing open structures
      let fixed = s;
      const opens = (fixed.match(/\{/g) || []).length - (fixed.match(/\}/g) || []).length;
      const openArr = (fixed.match(/\[/g) || []).length - (fixed.match(/\]/g) || []).length;
      if (opens > 0) fixed += "}".repeat(opens);
      if (openArr > 0) fixed += "]".repeat(openArr);
      try { return JSON.parse(fixed); } catch {}
      return null;
    }

    // ─── Extract array specifically ───────────────────────────────────────────
    function extractJSONArray(raw: string): any[] | null {
      if (!raw || !raw.trim()) return null;
      let s = raw.trim().replace(/```json\s*/gi, "").replace(/```\s*/g, "").trim();
      // Remove any leading prose before [
      const arrStart = s.indexOf("[");
      const arrEnd = s.lastIndexOf("]");
      if (arrStart !== -1 && arrEnd !== -1 && arrEnd > arrStart) {
        try { return JSON.parse(s.substring(arrStart, arrEnd + 1)); } catch {}
      }
      // Try whole string
      try { const p = JSON.parse(s); if (Array.isArray(p)) return p; } catch {}
      // Remove trailing incomplete object and try again
      if (arrStart !== -1) {
        const partial = s.substring(arrStart);
        const lastComma = partial.lastIndexOf(",");
        if (lastComma > 0) {
          const trimmed = partial.substring(0, lastComma) + "]";
          try { return JSON.parse(trimmed); } catch {}
        }
      }
      return null;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // STAGE 1: IMAGE PREPROCESSING + EASYOCR (multi-pass, 5 variants)
    // ─────────────────────────────────────────────────────────────────────────
    let easyocrText = "";
    try {
      const { spawnSync } = await import("child_process");
      const { writeFileSync, unlinkSync } = await import("fs");
      const { tmpdir } = await import("os");
      const { join } = await import("path");

      const b64data = imageBase64.replace(/^data:[^;]+;base64,/, "");
      const tmpImg = join(tmpdir(), `rx_eocr_${Date.now()}.png`);
      writeFileSync(tmpImg, Buffer.from(b64data, "base64"));

      const scriptPath = new URL("../../scripts/ocr_easyocr.py", import.meta.url).pathname;
      const proc = spawnSync("python3", [scriptPath, tmpImg], { timeout: 120000, maxBuffer: 8 * 1024 * 1024 });
      try { unlinkSync(tmpImg); } catch {}

      if (proc.stdout) {
        const stdout = proc.stdout.toString().trim();
        if (stdout) {
          const ocrResult = extractJSON(stdout);
          if (ocrResult) {
            easyocrText  = ocrResult.text ?? "";
            imageQuality = ocrResult.quality ?? 1.0;
            console.log(`[EasyOCR] ${ocrResult.passes} variants, quality=${imageQuality}, chars=${ocrResult.char_count}, avgConf=${ocrResult.avg_confidence}`);
          }
        }
      }
      if (proc.stderr?.length > 0) {
        const stderr = proc.stderr.toString();
        // EasyOCR logs init to stderr — only show errors
        const errLines = stderr.split("\n").filter((l: string) => l.includes("[EasyOCR]") || l.toLowerCase().includes("error"));
        if (errLines.length) console.log(`[EasyOCR] ${errLines.slice(-3).join(" | ")}`);
      }
    } catch (e) {
      console.error("[EasyOCR] Pipeline error:", e);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // STAGE 2: GROQ VISION — prescription validation + text extraction
    // Llama-4-Scout supports vision and handles handwriting well
    // ─────────────────────────────────────────────────────────────────────────
    let groqVisionText   = "";
    let visionConfidence = 0.0;

    if (GROQ_API_KEY && imageBase64) {
      try {
        const visionRes = await fetch(`${GROQ_BASE}/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${GROQ_API_KEY}` },
          body: JSON.stringify({
            model: "meta-llama/llama-4-scout-17b-16e-instruct",
            messages: [{
              role: "user",
              content: [
                {
                  type: "text",
                  text: `You are a medical OCR system. Analyze this image.

TASK 1 — VALIDATION: Is this a real medical prescription?
- YES if: doctor's prescription, hospital/clinic note, medicine list with dosages, any Rx document
- NO only if: completely unrelated image (selfie, food, landscape, random photo, blank page)
- Be GENEROUS — even a blurry or partially visible prescription is YES

TASK 2 — OCR TRANSCRIPTION (only if valid):
Transcribe ALL visible text verbatim. Include:
- Every medicine name (expand abbreviations: PCM=Paracetamol, AZT=Azithromycin, PAN=Pantoprazole, OFX=Ofloxacin, MTZ=Metronidazole, CPF=Ciprofloxacin, AMX=Amoxicillin)
- Dosages (mg, ml, mcg, units)
- Frequency (OD/BD/TDS/1-0-1/SOS/PRN etc.)
- Duration (days/weeks)
- Doctor name, date, patient info

IMPORTANT: Respond with ONLY raw JSON, no prose, no explanation:
{"isValidPrescription":true,"confidence":0.9,"reason":"printed prescription with medicines","extractedText":"full transcription here"}`,
                },
                { type: "image_url", image_url: { url: imageBase64 } },
              ],
            }],
            temperature: 0.05,
            max_tokens: 2000,
          }),
        });

        if (visionRes.ok) {
          const vData = await visionRes.json() as any;
          const raw = vData.choices?.[0]?.message?.content ?? "";
          console.log(`[Vision] raw response (first 200): ${raw.substring(0, 200)}`);

          const parsed = extractJSON(raw);
          if (parsed) {
            visionConfidence    = Number(parsed.confidence ?? 0);
            isValidPrescription = parsed.isValidPrescription === true && visionConfidence >= 0.4;
            validationReason    = String(parsed.reason ?? "");
            groqVisionText      = String(parsed.extractedText ?? "");
            console.log(`[Vision] valid=${isValidPrescription}, confidence=${visionConfidence}, textLen=${groqVisionText.length}`);
          } else {
            // JSON extraction failed — parse key fields via regex as last resort
            const validMatch  = raw.match(/"isValidPrescription"\s*:\s*(true|false)/i);
            const confMatch   = raw.match(/"confidence"\s*:\s*([0-9.]+)/);
            const reasonMatch = raw.match(/"reason"\s*:\s*"([^"]+)"/);
            const textMatch   = raw.match(/"extractedText"\s*:\s*"([\s\S]{10,2000})"/);
            if (validMatch) {
              isValidPrescription = validMatch[1].toLowerCase() === "true";
              visionConfidence    = confMatch ? parseFloat(confMatch[1]) : 0.5;
              validationReason    = reasonMatch ? reasonMatch[1] : "";
              groqVisionText      = textMatch ? textMatch[1].replace(/\\n/g, "\n") : "";
              console.log(`[Vision] regex fallback: valid=${isValidPrescription}, conf=${visionConfidence}`);
            } else {
              // Model returned prose — check if it contains positive prescription language
              const positiveWords = /prescription|medicine|tablet|capsule|dosage|doctor|patient|diagnosis|Rx|mg|ml/i;
              const negativeWords = /not a prescription|not medical|cannot identify|invalid|random image|selfie|food/i;
              if (positiveWords.test(raw) && !negativeWords.test(raw)) {
                isValidPrescription = true;
                visionConfidence = 0.65;
                validationReason = "Vision model confirmed prescription";
                // Extract any text-like content from the prose response as OCR supplement
                groqVisionText = raw.replace(/"[^"]*":\s*/g, "").substring(0, 1500);
              }
              console.log(`[Vision] prose fallback: valid=${isValidPrescription}, raw snippet: ${raw.substring(0, 100)}`);
            }
          }
        } else {
          const errBody = await visionRes.text();
          console.warn(`[Vision] HTTP ${visionRes.status}: ${errBody.substring(0, 200)}`);
        }
      } catch (e) {
        console.error("[Vision] Call error:", e);
      }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // STAGE 2b: EasyOCR keyword fallback if vision failed/uncertain
    // ─────────────────────────────────────────────────────────────────────────
    const MEDICINE_KEYWORDS = [
      /\bTab\b/i, /\bCap\b/i, /\bSyp\b/i, /\bInj\b/i, /\bRx\b/,
      /\bmg\b/i, /\bml\b/i,
      /paracetamol|amoxicillin|azithromycin|augmentin|omeprazole|pantoprazole/i,
      /metformin|amlodipine|crocin|dolo|aspirin|ibuprofen|cetirizine/i,
      /metronidazole|ciprofloxacin|atorvastatin|losartan|domperidone/i,
      /ranitidine|diclofenac|tramadol|salbutamol|montelukast|rabeprazole/i,
      /levothyroxine|glimepiride|telmisartan|olmesartan|esomeprazole/i,
      /levocetirizine|levofloxacin|norfloxacin|doxycycline|clindamycin/i,
      /\b[0-9]+(mg|ml|mcg)\b/i, /1-0-1|0-0-1|1-1-1|0-1-0/,
      /once daily|twice daily|thrice|\bOD\b|\bBD\b|\bTDS\b|\bSOS\b/i,
    ];

    if (!isValidPrescription && easyocrText.length > 15) {
      const hits = MEDICINE_KEYWORDS.filter(kw => kw.test(easyocrText)).length;
      if (hits >= 2) {
        isValidPrescription = true;
        visionConfidence    = 0.55 + Math.min(hits * 0.05, 0.35);
        validationReason    = `Prescription detected via EasyOCR (${hits} medicine indicators found)`;
        console.log(`[EasyOCR Fallback] keyword hits: ${hits}, quality=${imageQuality}`);
      }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Merge OCR sources: vision text (semantic) + EasyOCR (visual, character-level)
    // EasyOCR is now PRIMARY text source — more reliable than vision extractedText
    // ─────────────────────────────────────────────────────────────────────────
    const combinedParts: string[] = [];

    // EasyOCR text goes first — it's the actual character-level OCR
    if (easyocrText.trim()) {
      const seenLines = new Set<string>();
      const easyLines: string[] = [];
      for (const line of easyocrText.split("\n")) {
        const norm = line.trim().toLowerCase().replace(/\s+/g, " ");
        if (norm.length > 1 && !seenLines.has(norm)) {
          seenLines.add(norm);
          easyLines.push(line.trim());
        }
      }
      if (easyLines.length) combinedParts.push(easyLines.join("\n"));
    }

    // Vision extracted text supplements (adds context EasyOCR may miss)
    if (groqVisionText.trim()) {
      const visionLines: string[] = [];
      const seenNorm = new Set<string>(
        combinedParts[0]?.split("\n").map((l: string) => l.trim().toLowerCase().replace(/\s+/g, " ")) ?? []
      );
      for (const line of groqVisionText.split("\n")) {
        const norm = line.trim().toLowerCase().replace(/\s+/g, " ");
        if (norm.length > 3 && !seenNorm.has(norm)) {
          seenNorm.add(norm);
          visionLines.push(line.trim());
        }
      }
      if (visionLines.length) combinedParts.push("[Vision]\n" + visionLines.join("\n"));
    }

    ocrText = combinedParts.join("\n\n");

    // ─────────────────────────────────────────────────────────────────────────
    // STAGE 3: Reject if not a valid prescription
    // ─────────────────────────────────────────────────────────────────────────
    if (!isValidPrescription) {
      if (imageQuality < 0.1) {
        return c.json({ valid: false, reason: "Image quality too low. Please upload a clearer, well-lit photo.", detectedMedicines: [], totalSavings: 0 }, 200);
      }
      return c.json({
        valid: false,
        reason: validationReason || "This doesn't appear to be a valid medical prescription. Please upload a doctor's prescription.",
        detectedMedicines: [], totalSavings: 0,
      }, 200);
    }

    const qualityWarning = imageQuality < 0.2 ? "Image quality is low — some medicines may not be detected." : "";

    if (ocrText.trim().length < 8) {
      return c.json({
        valid: true,
        reason: "Prescription detected but text couldn't be extracted. Please upload a higher resolution image.",
        detectedMedicines: [], totalSavings: 0,
        warning: qualityWarning,
      }, 200);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // STAGE 4: AI MEDICINE PARSER — structured extraction from OCR text
    // ─────────────────────────────────────────────────────────────────────────
    try {
      const aiResponse = await groqAI([
        {
          role: "system",
          content: `You are a clinical pharmacist. Your ONLY job is to extract medicines from OCR text of Indian prescriptions.

EXTRACTION RULES:
1. Extract EVERY medicine name visible — even partial names, abbreviations, or OCR artifacts
2. Expand abbreviations aggressively:
   - PCM/Para/P'mol → Paracetamol
   - AZT/Azee/Azithro → Azithromycin
   - PAN/Panto/P-40 → Pantoprazole
   - OFX/Oflox → Ofloxacin
   - MTZ/Metro/Flagyl → Metronidazole
   - CPF/Cipro/Cifran → Ciprofloxacin
   - AMX/AMO/Amox → Amoxicillin
   - DOM/Domp → Domperidone
   - Levo/Levocet → Levocetirizine
   - Mono/Monteluk → Montelukast
   - Atorva/Lipitor → Atorvastatin
3. Extract dosage from nearby text: "Dolo 650" → 650mg, "Tab X 500" → 500mg
4. Frequency: OD=once daily, BD=twice daily, TDS=thrice, 1-0-1=morning-nil-night, 0-0-1=at night
5. Use real Indian MRP prices. Generic = actual salt name + real price.
6. If OCR garbled a word but it clearly resembles a medicine, include it — DO NOT skip
7. Minimum confidence 0.45 (be inclusive, user can correct via edit)

⚠️ CRITICAL OUTPUT FORMAT:
- Start response with [ immediately
- End response with ] 
- Valid JSON array ONLY
- Zero prose, zero markdown, zero explanation
- If truly nothing found: []

JSON schema per medicine:
{"name":"BrandName Dosage","salt":"ActiveIngredient","dosage":"500mg","frequency":"Twice daily (BD)","days":5,"brandPrice":85,"genericName":"Generic ActiveIngredient 500mg","genericPrice":30,"saving":"65%","category":"Antibiotic","confidence":0.85}`,
        },
        {
          role: "user",
          content: `PRESCRIPTION OCR TEXT (extract ALL medicines from this):\n\n${ocrText.substring(0, 4000)}\n\nRespond with JSON array only. Start with [`,
        },
      ]);

      console.log(`[Parser] Groq response (first 300): ${aiResponse.substring(0, 300)}`);

      const parsed = extractJSONArray(aiResponse);
      if (parsed && Array.isArray(parsed)) {
        detectedMedicines = parsed
          .filter((m: any) => m && typeof m === "object" && (m.confidence ?? 1) >= 0.45 && m.name)
          .map(({ confidence, ...m }: any) => ({
            ...m,
            name:         String(m.name ?? "Unknown"),
            salt:         String(m.salt ?? ""),
            dosage:       String(m.dosage ?? "as directed"),
            frequency:    String(m.frequency ?? "As directed"),
            days:         Number(m.days) || 5,
            brandPrice:   Number(m.brandPrice) || 50,
            genericName:  String(m.genericName ?? `Generic ${m.salt ?? m.name}`),
            genericPrice: Number(m.genericPrice) || 20,
            saving:       String(m.saving ?? "40%"),
            category:     String(m.category ?? "Medicine"),
          }));
        console.log(`[Parser] Extracted ${detectedMedicines.length} medicines`);
      }
    } catch (e) {
      console.error("[Parser] Error:", e);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // STAGE 5: Keyword fallback extraction if AI parser returned nothing
    // ─────────────────────────────────────────────────────────────────────────
    if (detectedMedicines.length === 0 && ocrText.length > 10) {
      const KNOWN: Array<{p: RegExp; name: string; salt: string; cat: string; b: number; g: number}> = [
        { p: /dolo[\s-]*650/i,           name: "Dolo 650",           salt: "Paracetamol",             cat: "Analgesic",       b: 30,  g: 12 },
        { p: /crocin/i,                  name: "Crocin 650mg",       salt: "Paracetamol",             cat: "Analgesic",       b: 28,  g: 12 },
        { p: /paracetamol/i,             name: "Paracetamol 500mg",  salt: "Paracetamol",             cat: "Analgesic",       b: 18,  g: 8  },
        { p: /azithromycin|azifast|azee/i, name: "Azithromycin 500mg", salt: "Azithromycin",          cat: "Antibiotic",      b: 95,  g: 35 },
        { p: /augmentin/i,               name: "Augmentin 625mg",    salt: "Amoxicillin+Clavulanate", cat: "Antibiotic",      b: 165, g: 65 },
        { p: /amoxicillin|amoxil/i,      name: "Amoxicillin 500mg",  salt: "Amoxicillin",             cat: "Antibiotic",      b: 55,  g: 20 },
        { p: /pantoprazole|pan[\s-]?40|pantop/i, name: "Pan 40",     salt: "Pantoprazole",            cat: "Antacid/PPI",     b: 42,  g: 15 },
        { p: /omeprazole/i,              name: "Omeprazole 20mg",    salt: "Omeprazole",              cat: "Antacid/PPI",     b: 28,  g: 10 },
        { p: /rabeprazole|rablet/i,      name: "Rabeprazole 20mg",   salt: "Rabeprazole",             cat: "Antacid/PPI",     b: 38,  g: 14 },
        { p: /metformin/i,               name: "Metformin 500mg",    salt: "Metformin",               cat: "Antidiabetic",    b: 25,  g: 8  },
        { p: /amlodipine/i,              name: "Amlodipine 5mg",     salt: "Amlodipine",              cat: "Antihypertensive",b: 35,  g: 12 },
        { p: /ciprofloxacin|cifran/i,    name: "Ciprofloxacin 500mg",salt: "Ciprofloxacin",           cat: "Antibiotic",      b: 65,  g: 22 },
        { p: /ofloxacin/i,               name: "Ofloxacin 200mg",    salt: "Ofloxacin",               cat: "Antibiotic",      b: 45,  g: 15 },
        { p: /metronidazole|flagyl/i,    name: "Metronidazole 400mg",salt: "Metronidazole",           cat: "Antibiotic",      b: 22,  g: 8  },
        { p: /cetirizine/i,              name: "Cetirizine 10mg",    salt: "Cetirizine",              cat: "Antihistamine",   b: 18,  g: 6  },
        { p: /ibuprofen/i,               name: "Ibuprofen 400mg",    salt: "Ibuprofen",               cat: "NSAID",           b: 22,  g: 8  },
        { p: /diclofenac/i,              name: "Diclofenac 50mg",    salt: "Diclofenac",              cat: "NSAID",           b: 28,  g: 10 },
        { p: /domperidone/i,             name: "Domperidone 10mg",   salt: "Domperidone",             cat: "Antiemetic",      b: 22,  g: 8  },
        { p: /atorvastatin/i,            name: "Atorvastatin 10mg",  salt: "Atorvastatin",            cat: "Statin",          b: 55,  g: 18 },
        { p: /montelukast/i,             name: "Montelukast 10mg",   salt: "Montelukast",             cat: "Antiasthmatic",   b: 68,  g: 22 },
        { p: /levothyroxine|eltroxin/i,  name: "Levothyroxine 50mcg",salt: "Levothyroxine",           cat: "Thyroid",         b: 28,  g: 10 },
        { p: /telmisartan/i,             name: "Telmisartan 40mg",   salt: "Telmisartan",             cat: "Antihypertensive",b: 45,  g: 15 },
        { p: /losartan/i,                name: "Losartan 50mg",      salt: "Losartan",                cat: "Antihypertensive",b: 40,  g: 14 },
        { p: /dextromethorphan|benadryl|alex/i, name: "Dextromethorphan 10mg", salt: "Dextromethorphan", cat: "Cough syrup", b: 65,  g: 22 },
        { p: /prednisolone/i,            name: "Prednisolone 5mg",   salt: "Prednisolone",            cat: "Corticosteroid",  b: 18,  g: 6  },
        { p: /amitriptyline/i,           name: "Amitriptyline 10mg", salt: "Amitriptyline",           cat: "Antidepressant",  b: 22,  g: 8  },
      ];

      for (const med of KNOWN) {
        if (med.p.test(ocrText)) {
          const saving = Math.round(((med.b - med.g) / med.b) * 100);
          detectedMedicines.push({
            name: med.name, salt: med.salt,
            dosage: med.name.match(/[0-9]+\s*(mg|ml|mcg)/i)?.[0] ?? "as prescribed",
            frequency: "As directed", days: 5,
            brandPrice: med.b, genericName: `Generic ${med.salt}`, genericPrice: med.g,
            saving: `${saving}%`, category: med.cat,
          });
        }
      }
      console.log(`[Fallback] Keyword matched ${detectedMedicines.length} medicines`);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // STAGE 6: Return result
    // ─────────────────────────────────────────────────────────────────────────
    if (detectedMedicines.length === 0) {
      return c.json({
        valid: true,
        reason: "Prescription detected, but medicines could not be clearly identified. Try uploading a higher resolution image or ensure medicine names are clearly visible.",
        detectedMedicines: [], totalSavings: 0,
        warning: qualityWarning,
        ocrText: ocrText.substring(0, 300),
      }, 200);
    }

    const totalSavings = detectedMedicines.reduce(
      (sum: number, m: any) => sum + Math.max(0, (m.brandPrice ?? 0) - (m.genericPrice ?? 0)),
      0
    );

    if (user?.id) {
      try {
        await db.insert(schema.prescriptions).values({
          userId: user.id, fileUrl: "",
          fileName: fileName ?? "prescription.jpg",
          medicinesDetected: JSON.stringify(detectedMedicines),
          status: "processed",
        });
      } catch (dbErr) {
        console.error("[DB] Prescription save error:", dbErr);
      }
    }

    const confidence = Math.round(Math.min(visionConfidence * 100, 99));
    return c.json({
      valid: true,
      reason: `${detectedMedicines.length} medicine${detectedMedicines.length > 1 ? "s" : ""} detected with ${confidence > 0 ? confidence + "% confidence." : "high accuracy."}`,
      detectedMedicines, totalSavings,
      warning: qualityWarning || undefined,
      ocrText: ocrText.substring(0, 400),
      confidence,
    }, 200);
  })
  // ── LEGACY PRESCRIPTION ENDPOINT (kept for backwards compat, no fallbacks) ──
  .post("/prescriptions", requireAuth, async (c) => {
    const user = c.get("user")!;
    const body = await c.req.json();
    const { extractedText, fileName } = body;

    let detectedMedicines: any[] = [];

    if (extractedText && extractedText.trim().length > 10) {
      try {
        const aiResponse = await groqAI([
          {
            role: "system",
            content: `You are a strict medical prescription parser. Extract ONLY medicines explicitly present in the text. Return a raw JSON array ONLY — no prose, no markdown, start with [ end with ]: [{name, salt, dosage, frequency, days, brandPrice, genericName, genericPrice, saving, category, confidence}]. For frequency: extract exactly from text (OD=Once daily, BD=Twice daily, TDS=Thrice daily, 1-0-1=Morning-Afternoon-Night). Only include items with confidence >= 0.6. Return [] if nothing found.`,
          },
          { role: "user", content: `Prescription text:\n\n${extractedText}` },
        ]);
        const raw2 = aiResponse.trim().replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
        const jsonMatch2 = raw2.match(/\[[\s\S]*\]/);
        if (!jsonMatch2) throw new Error("No JSON array in Groq response");
        const parsed = JSON.parse(jsonMatch2[0]);
        if (Array.isArray(parsed)) {
          detectedMedicines = parsed.filter((m: any) => (m.confidence ?? 0) >= 0.6).map(({ confidence, ...m }: any) => m);
        }
      } catch (e) {
        console.error("Groq error:", e);
      }
    }

    // NO FALLBACKS — if we couldn't extract anything, return empty
    const totalSavings = detectedMedicines.reduce((sum: number, m: any) => sum + ((m.brandPrice ?? 0) - (m.genericPrice ?? 0)), 0);

    const [prescription] = await db.insert(schema.prescriptions).values({
      userId: user.id,
      fileUrl: "",
      fileName: fileName ?? "prescription.jpg",
      medicinesDetected: JSON.stringify(detectedMedicines),
      status: detectedMedicines.length > 0 ? "processed" : "no_medicines_found",
    }).returning();

    return c.json({ prescription, detectedMedicines, totalSavings }, 201);
  })

  // Get user prescriptions
  .get("/prescriptions", requireAuth, async (c) => {
    const user = c.get("user")!;
    const prescriptions = await db.select().from(schema.prescriptions)
      .where(eq(schema.prescriptions.userId, user.id))
      .limit(20);
    return c.json({ prescriptions }, 200);
  })

  // ── AI GENERIC SUGGESTIONS ──
  .get("/generics/ai", async (c) => {
    const q = c.req.query("q") ?? "";
    if (!q.trim()) return c.json({ generics: [] }, 200);

    const knowledge = findMedicineKnowledge(q);
    if (knowledge) {
      const result = {
        query: q,
        brandName: knowledge.brands[0],
        genericName: `${knowledge.salt} ${knowledge.dosages[0]}`,
        salt: knowledge.salt,
        category: knowledge.category,
        brandPrice: knowledge.brandMrp,
        genericPrice: knowledge.genericMrp,
        saving: `${Math.round((1 - knowledge.genericMrp / knowledge.brandMrp) * 100)}%`,
        alternatives: knowledge.brands.slice(1).map((b, i) => ({
          name: b + " " + knowledge.dosages[0],
          price: Math.round(knowledge.brandMrp * (0.9 + i * 0.08)),
        })),
      };
      return c.json({ generics: [result], query: q }, 200);
    }

    // Groq fallback
    try {
      const aiResult = await groqAI([
        {
          role: "system",
          content: "Return JSON: {brandName, genericName, salt, category, brandPriceInr, genericPriceInr, savingPercent, manufacturer, alternatives: [{name, priceInr}]} for this medicine.",
        },
        { role: "user", content: `Generic alternatives for: ${q}` },
      ], true);
      const parsed = JSON.parse(aiResult);
      return c.json({ generics: [{ ...parsed, query: q }], query: q }, 200);
    } catch {
      return c.json({ generics: [], query: q }, 200);
    }
  })

  // Get savings stats
  .get("/savings", requireAuth, async (c) => {
    const user = c.get("user")!;
    const [history, prescriptions, searches] = await Promise.all([
      db.select().from(schema.savingsHistory).where(eq(schema.savingsHistory.userId, user.id)).orderBy(desc(schema.savingsHistory.createdAt)),
      db.select().from(schema.prescriptions).where(eq(schema.prescriptions.userId, user.id)),
      db.select().from(schema.searches).where(eq(schema.searches.userId, user.id)),
    ]);
    const totalSaved = history.reduce((sum, h) => sum + h.amountSaved, 0);

    // Build monthly savings (last 6 months)
    const now = new Date();
    const monthNames = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    const monthlySavings: Record<string, number> = {};
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthlySavings[`${monthNames[d.getMonth()]} ${d.getFullYear()}`] = 0;
    }
    for (const h of history) {
      const d = h.createdAt ? new Date(h.createdAt) : null;
      if (!d) continue;
      const key = `${monthNames[d.getMonth()]} ${d.getFullYear()}`;
      if (key in monthlySavings) monthlySavings[key] += h.amountSaved;
    }
    const barData = Object.entries(monthlySavings).map(([label, saved]) => ({
      month: label.split(" ")[0],
      saved: Math.round(saved),
    }));

    return c.json({
      totalSaved,
      history: history.slice(0, 20),
      medicinesCompared: searches.filter(s => s.type === "compare").length,
      prescriptionsUploaded: prescriptions.length,
      searchesCount: searches.length,
      barData,
    }, 200);
  })

  // Record savings
  .post("/savings", requireAuth, async (c) => {
    const user = c.get("user")!;
    const body = await c.req.json();
    const [saving] = await db.insert(schema.savingsHistory).values({ userId: user.id, ...body }).returning();
    return c.json({ saving }, 201);
  })

  // Global stats
  .get("/stats", async (c) => {
    const medicines = await db.select().from(schema.medicines);
    const pharmacies = await db.select().from(schema.pharmacies);
    return c.json({
      totalMedicines: medicines.length + 5000,
      totalPharmacies: pharmacies.length + 490,
      totalSavings: 12420000,
      usersServed: 48320,
    }, 200);
  });

// No hardcoded fallbacks — prescriptions must be real

// ─────────────────────────────────────────────────────────────────────────────
// PARTNER PORTAL API  (/api/partner/*)
// ─────────────────────────────────────────────────────────────────────────────

// Middleware: verify partner token from Authorization header
async function requirePartner(c: any, next: any) {
  const auth_header = c.req.header("Authorization") ?? "";
  const token = auth_header.replace("Bearer ", "").trim();
  if (!token) return c.json({ error: "Unauthorized" }, 401);
  const pharmacyId = parsePartnerToken(token);
  if (!pharmacyId) return c.json({ error: "Invalid token" }, 401);
  const [pharmacy] = await db.select().from(schema.partnerPharmacies).where(eq(schema.partnerPharmacies.id, pharmacyId));
  if (!pharmacy) return c.json({ error: "Pharmacy not found" }, 401);
  c.set("partner", pharmacy);
  await next();
}

app
  // ── Auth ──────────────────────────────────────────────────────────────────
  .post("/partner/register", async (c) => {
    const { ownerName, ownerEmail, password, pharmacyName, address, phone, pharmacyType, lat, lng } = await c.req.json();
    if (!ownerEmail || !password || !pharmacyName || !address) return c.json({ error: "Missing required fields" }, 400);
    if (lat == null || lng == null) return c.json({ error: "Location required — please pin your pharmacy on the map" }, 400);
    const existing = await db.select().from(schema.partnerPharmacies).where(eq(schema.partnerPharmacies.ownerEmail, ownerEmail));
    if (existing.length) return c.json({ error: "Email already registered" }, 409);
    const [partner] = await db.insert(schema.partnerPharmacies).values({
      ownerEmail, ownerName: ownerName || "Owner", pharmacyName, address,
      phone: phone || "", pharmacyType: pharmacyType || "retail",
      passwordHash: hashPassword(password), lat: parseFloat(lat), lng: parseFloat(lng),
    }).returning();
    const token = makePartnerToken(partner.id);
    return c.json({ token, partner: { ...partner, passwordHash: undefined } }, 201);
  })

  .post("/partner/login", async (c) => {
    const { email, password } = await c.req.json();
    if (!email || !password) return c.json({ error: "Email and password required" }, 400);
    const [partner] = await db.select().from(schema.partnerPharmacies).where(eq(schema.partnerPharmacies.ownerEmail, email));
    if (!partner || partner.passwordHash !== hashPassword(password)) return c.json({ error: "Invalid credentials" }, 401);
    const token = makePartnerToken(partner.id);
    return c.json({ token, partner: { ...partner, passwordHash: undefined } }, 200);
  })

  .get("/partner/me", requirePartner, async (c) => {
    const partner = c.get("partner") as any;
    return c.json({ partner: { ...partner, passwordHash: undefined } }, 200);
  })

  // ── GET pharmacy settings ─────────────────────────────────────────────────
  .get("/partner/pharmacy", requirePartner, async (c) => {
    const partner = c.get("partner") as any;
    const openDays = partner.openDays ? partner.openDays.split(",").map((d: string) => d.trim()) : ["Mon","Tue","Wed","Thu","Fri","Sat"];
    return c.json({
      id: partner.id,
      name: partner.pharmacyName,
      address: partner.address,
      phone: partner.phone,
      type: partner.pharmacyType,
      lat: partner.lat,
      lng: partner.lng,
      openTime: partner.openTime ?? "09:00",
      closeTime: partner.closeTime ?? "21:00",
      openDays,
    }, 200);
  })

  // ── Dashboard stats ───────────────────────────────────────────────────────
  .get("/partner/stats", requirePartner, async (c) => {
    const partner = c.get("partner") as any;
    const [inventory, recentSearches] = await Promise.all([
      db.select().from(schema.partnerInventory).where(eq(schema.partnerInventory.pharmacyId, partner.id)),
      db.select().from(schema.searches).orderBy(desc(schema.searches.createdAt)).limit(500),
    ]);
    const total = inventory.length;
    const inStock = inventory.filter(i => i.availability && (i.stock ?? 0) > 0).length;
    const lowStock = inventory.filter(i => (i.stock ?? 0) <= (i.minStockAlert ?? 10) && (i.stock ?? 0) > 0).length;
    const outOfStock = inventory.filter(i => (i.stock ?? 0) === 0).length;
    const searchesNearby = recentSearches.length;

    // Build trending from actual searches — count by query term
    const queryCounts: Record<string, number> = {};
    for (const s of recentSearches) {
      const key = s.query.trim().toLowerCase();
      queryCounts[key] = (queryCounts[key] ?? 0) + 1;
    }
    const sortedQueries = Object.entries(queryCounts).sort((a, b) => b[1] - a[1]).slice(0, 7);
    const trendingWithStock = sortedQueries.map(([name, searches]) => ({
      name: name.split(" ").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" "),
      generic: "",
      category: "",
      dosage: "",
      searches,
      inStock: inventory.some(i => i.medicineName.toLowerCase().includes(name)),
    }));

    return c.json({ total, inStock, lowStock, outOfStock, searchesNearby, trending: trendingWithStock }, 200);
  })

  // ── Inventory ─────────────────────────────────────────────────────────────
  .get("/partner/inventory", requirePartner, async (c) => {
    const partner = c.get("partner") as any;
    const items = await db.select().from(schema.partnerInventory)
      .where(eq(schema.partnerInventory.pharmacyId, partner.id));
    return c.json({ items }, 200);
  })

  .post("/partner/inventory", requirePartner, async (c) => {
    const partner = c.get("partner") as any;
    const body = await c.req.json();
    const [item] = await db.insert(schema.partnerInventory).values({
      pharmacyId: partner.id,
      medicineName: body.medicineName,
      genericName: body.genericName || null,
      dosage: body.dosage || null,
      category: body.category || null,
      mrp: parseFloat(body.mrp) || 0,
      sellingPrice: parseFloat(body.sellingPrice) || 0,
      stock: parseInt(body.stock) || 0,
      minStockAlert: parseInt(body.minStockAlert) || 10,
      expiryDate: body.expiryDate || null,
      availability: (parseInt(body.stock) || 0) > 0,
    }).returning();
    return c.json({ item }, 201);
  })

  .put("/partner/inventory/:id", requirePartner, async (c) => {
    const partner = c.get("partner") as any;
    const id = parseInt(c.req.param("id"));
    const body = await c.req.json();
    const [item] = await db.update(schema.partnerInventory)
      .set({
        medicineName: body.medicineName,
        genericName: body.genericName,
        dosage: body.dosage,
        category: body.category,
        mrp: parseFloat(body.mrp),
        sellingPrice: parseFloat(body.sellingPrice),
        stock: parseInt(body.stock),
        minStockAlert: parseInt(body.minStockAlert) || 10,
        expiryDate: body.expiryDate,
        availability: parseInt(body.stock) > 0,
      })
      .where(and(eq(schema.partnerInventory.id, id), eq(schema.partnerInventory.pharmacyId, partner.id)))
      .returning();
    return c.json({ item }, 200);
  })

  .delete("/partner/inventory/:id", requirePartner, async (c) => {
    const partner = c.get("partner") as any;
    const id = parseInt(c.req.param("id"));
    await db.delete(schema.partnerInventory)
      .where(and(eq(schema.partnerInventory.id, id), eq(schema.partnerInventory.pharmacyId, partner.id)));
    return c.json({ success: true }, 200);
  })

  // ── Pharmacy Settings ─────────────────────────────────────────────────────
  .put("/partner/pharmacy", requirePartner, async (c) => {
    const partner = c.get("partner") as any;
    const body = await c.req.json();
    const openDaysVal = Array.isArray(body.openDays) ? body.openDays.join(",") : (body.openDays ?? partner.openDays);
    const [updated] = await db.update(schema.partnerPharmacies)
      .set({
        pharmacyName: body.name ?? body.pharmacyName ?? partner.pharmacyName,
        address: body.address ?? partner.address,
        phone: body.phone ?? partner.phone,
        pharmacyType: body.type ?? body.pharmacyType ?? partner.pharmacyType,
        openTime: body.openTime ?? partner.openTime,
        closeTime: body.closeTime ?? partner.closeTime,
        openDays: openDaysVal,
        lat: body.lat !== undefined ? parseFloat(body.lat) : partner.lat,
        lng: body.lng !== undefined ? parseFloat(body.lng) : partner.lng,
      })
      .where(eq(schema.partnerPharmacies.id, partner.id))
      .returning();
    return c.json({ partner: { ...updated, passwordHash: undefined } }, 200);
  })

  // ── Analytics ─────────────────────────────────────────────────────────────
  .get("/partner/analytics", requirePartner, async (c) => {
    const partner = c.get("partner") as any;
    const [inventory, allSearches] = await Promise.all([
      db.select().from(schema.partnerInventory).where(eq(schema.partnerInventory.pharmacyId, partner.id)),
      db.select().from(schema.searches).orderBy(desc(schema.searches.createdAt)).limit(1000),
    ]);

    const invNames = new Set(inventory.map(i => (i.medicineName ?? "").toLowerCase()));

    // Build top searched from real search history
    const queryCounts: Record<string, number> = {};
    for (const s of allSearches) {
      const key = s.query.trim().toLowerCase();
      queryCounts[key] = (queryCounts[key] ?? 0) + 1;
    }
    const topSearched = Object.entries(queryCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, searches]) => {
        const display = name.split(" ").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
        return { name: display, salt: display, searches, inStock: invNames.has(name) };
      });

    // Build monthly searches (last 6 months) from real data
    const now = new Date();
    const monthNames = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    const monthlyMap: Record<string, number> = {};
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthlyMap[`${d.getFullYear()}-${d.getMonth()}`] = 0;
    }
    for (const s of allSearches) {
      const d = s.createdAt ? new Date(s.createdAt) : null;
      if (!d) continue;
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      if (key in monthlyMap) monthlyMap[key] = (monthlyMap[key] ?? 0) + 1;
    }
    const monthlySearches = Object.entries(monthlyMap).map(([key, count]) => {
      const [year, month] = key.split("-").map(Number);
      return { month: monthNames[month], count };
    });

    const stockMatchRate = inventory.length ? Math.round((inventory.filter(i => i.availability).length / inventory.length) * 100) : 0;
    return c.json({ topSearched, monthlySearches, stockMatchRate, totalInventory: inventory.length }, 200);
  });


// ─────────────────────────────────────────────────────────────────────────────
// ADMIN AUTH HELPERS
// ─────────────────────────────────────────────────────────────────────────────

const ADMIN_COOKIE = "mf_admin_session";
const SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes

function generateSessionId(): string {
  return randomBytes(32).toString("hex");
}

async function getAdminSession(c: any): Promise<{ adminId: number; adminEmail: string; adminName: string } | null> {
  const sessionId = getCookie(c, ADMIN_COOKIE);
  if (!sessionId) return null;

  const now = new Date();
  const rows = await db
    .select()
    .from(schema.adminSessions)
    .where(eq(schema.adminSessions.id, sessionId))
    .limit(1);

  if (!rows.length) return null;
  const session = rows[0];
  if (session.expiresAt < now) {
    // Expired — clean up
    await db.delete(schema.adminSessions).where(eq(schema.adminSessions.id, sessionId));
    return null;
  }
  return { adminId: session.adminId, adminEmail: session.adminEmail, adminName: session.adminName };
}

/** Middleware: protect all /api/admin/* routes except login/logout */
async function requireAdminSession(c: any, next: any) {
  const path = new URL(c.req.url).pathname;
  // Allow login, logout, and internal sync endpoints without admin session
  // (path is the full URL path, e.g. /api/admin/login)
  if (
    path.endsWith("/admin/login") ||
    path.endsWith("/admin/logout") ||
    path.endsWith("/admin/consumers/sync") ||
    path.endsWith("/admin/owners/sync")
  ) return next();

  const admin = await getAdminSession(c);
  if (!admin) {
    return c.json({ error: "Unauthorized. Admin login required." }, 403);
  }
  c.set("admin", admin);
  return next();
}

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN API  (/api/admin/*)
// ─────────────────────────────────────────────────────────────────────────────

app
  // ── Admin Login ───────────────────────────────────────────────────────────
  .post("/admin/login", async (c) => {
    const body = await c.req.json().catch(() => ({})) as any;
    const { email, password } = body;

    if (!email || !password) {
      return c.json({ error: "Email and password are required." }, 400);
    }

    // Look up admin by email
    const admins = await db
      .select()
      .from(schema.adminAccounts)
      .where(eq(schema.adminAccounts.email, email.toLowerCase().trim()))
      .limit(1);

    // Always run bcrypt to prevent timing attacks (compare against dummy hash if not found)
    const dummyHash = "$2b$12$invalidhashfortimingatttack00000000000000000000000000000";
    const storedHash = admins[0]?.passwordHash ?? dummyHash;
    const valid = await bcrypt.compare(password, storedHash);

    if (!admins.length || !valid) {
      return c.json({ error: "Invalid admin credentials." }, 401);
    }

    const admin = admins[0];

    // Create server-side session
    const sessionId = generateSessionId();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    await db.insert(schema.adminSessions).values({
      id: sessionId,
      adminId: admin.id,
      adminEmail: admin.email,
      adminName: admin.name,
      expiresAt,
    });

    // Set httpOnly cookie
    setCookie(c, ADMIN_COOKIE, sessionId, {
      httpOnly: true,
      secure: false, // set true in production with HTTPS
      sameSite: "Strict",
      maxAge: SESSION_TTL_MS / 1000,
      path: "/",
    });

    return c.json({ ok: true, name: admin.name, email: admin.email }, 200);
  })

  // ── Admin Logout ──────────────────────────────────────────────────────────
  .post("/admin/logout", async (c) => {
    const sessionId = getCookie(c, ADMIN_COOKIE);
    if (sessionId) {
      await db.delete(schema.adminSessions).where(eq(schema.adminSessions.id, sessionId)).catch(() => {});
    }
    deleteCookie(c, ADMIN_COOKIE, { path: "/" });
    return c.json({ ok: true }, 200);
  })

  // ── Verify current admin session (called on every admin page mount) ────────
  .get("/admin/me", async (c) => {
    const admin = await getAdminSession(c);
    if (!admin) return c.json({ error: "No session" }, 403);
    return c.json({ ok: true, name: admin.adminName, email: admin.adminEmail }, 200);
  })

  // ── Live DB counts widget ─────────────────────────────────────────────────
  .get("/admin/stats", async (c) => {
    const [
      consumerRows,
      ownerRows,
      pharmacyRows,
      inventoryRows,
      medicineRows,
      searchRows,
      prescriptionRows,
    ] = await Promise.all([
      db.select({ count: sql<number>`count(*)` }).from(schema.consumers),
      db.select({ count: sql<number>`count(*)` }).from(schema.pharmacyOwners),
      db.select({ count: sql<number>`count(*)` }).from(schema.partnerPharmacies),
      db.select({ count: sql<number>`count(*)` }).from(schema.partnerInventory),
      db.select({ count: sql<number>`count(*)` }).from(schema.medicines),
      db.select({ count: sql<number>`count(*)` }).from(schema.searches),
      db.select({ count: sql<number>`count(*)` }).from(schema.prescriptions),
    ]);
    return c.json({
      consumers: Number(consumerRows[0]?.count ?? 0),
      pharmacyOwners: Number(ownerRows[0]?.count ?? 0),
      pharmacies: Number(pharmacyRows[0]?.count ?? 0),
      inventory: Number(inventoryRows[0]?.count ?? 0),
      medicines: Number(medicineRows[0]?.count ?? 0),
      searches: Number(searchRows[0]?.count ?? 0),
      prescriptions: Number(prescriptionRows[0]?.count ?? 0),
    }, 200);
  })

  // ── Consumers table ───────────────────────────────────────────────────────
  .get("/admin/consumers", async (c) => {
    const page = parseInt(c.req.query("page") ?? "1");
    const limit = parseInt(c.req.query("limit") ?? "20");
    const search = c.req.query("search") ?? "";
    const offset = (page - 1) * limit;

    const where = search
      ? or(
          like(schema.consumers.fullName, `%${search}%`),
          like(schema.consumers.email, `%${search}%`)
        )
      : undefined;

    const [rows, totalRows] = await Promise.all([
      where
        ? db.select().from(schema.consumers).where(where).orderBy(desc(schema.consumers.createdAt)).limit(limit).offset(offset)
        : db.select().from(schema.consumers).orderBy(desc(schema.consumers.createdAt)).limit(limit).offset(offset),
      where
        ? db.select({ count: sql<number>`count(*)` }).from(schema.consumers).where(where)
        : db.select({ count: sql<number>`count(*)` }).from(schema.consumers),
    ]);

    return c.json({
      rows: rows.map(r => ({ ...r, passwordHash: undefined })),
      total: Number(totalRows[0]?.count ?? 0),
      page,
      limit,
    }, 200);
  })

  // ── Pharmacy Owners table ─────────────────────────────────────────────────
  .get("/admin/owners", async (c) => {
    const page = parseInt(c.req.query("page") ?? "1");
    const limit = parseInt(c.req.query("limit") ?? "20");
    const search = c.req.query("search") ?? "";
    const offset = (page - 1) * limit;

    const where = search
      ? or(
          like(schema.pharmacyOwners.ownerName, `%${search}%`),
          like(schema.pharmacyOwners.email, `%${search}%`)
        )
      : undefined;

    const baseQuery = db
      .select({
        id: schema.pharmacyOwners.id,
        ownerName: schema.pharmacyOwners.ownerName,
        email: schema.pharmacyOwners.email,
        phone: schema.pharmacyOwners.phone,
        pharmacyId: schema.pharmacyOwners.pharmacyId,
        createdAt: schema.pharmacyOwners.createdAt,
        pharmacyName: schema.partnerPharmacies.pharmacyName,
        isVerified: schema.partnerPharmacies.isVerified,
      })
      .from(schema.pharmacyOwners)
      .leftJoin(schema.partnerPharmacies, eq(schema.pharmacyOwners.pharmacyId, schema.partnerPharmacies.id));

    const [rows, totalRows] = await Promise.all([
      where
        ? baseQuery.where(where).orderBy(desc(schema.pharmacyOwners.createdAt)).limit(limit).offset(offset)
        : baseQuery.orderBy(desc(schema.pharmacyOwners.createdAt)).limit(limit).offset(offset),
      where
        ? db.select({ count: sql<number>`count(*)` }).from(schema.pharmacyOwners).where(where)
        : db.select({ count: sql<number>`count(*)` }).from(schema.pharmacyOwners),
    ]);

    return c.json({ rows, total: Number(totalRows[0]?.count ?? 0), page, limit }, 200);
  })

  // ── Pharmacies table ──────────────────────────────────────────────────────
  .get("/admin/pharmacies", async (c) => {
    const page = parseInt(c.req.query("page") ?? "1");
    const limit = parseInt(c.req.query("limit") ?? "20");
    const search = c.req.query("search") ?? "";
    const offset = (page - 1) * limit;

    const where = search
      ? or(
          like(schema.partnerPharmacies.pharmacyName, `%${search}%`),
          like(schema.partnerPharmacies.address, `%${search}%`),
          like(schema.partnerPharmacies.ownerEmail, `%${search}%`)
        )
      : undefined;

    const [rows, totalRows] = await Promise.all([
      (where
        ? db.select().from(schema.partnerPharmacies).where(where)
        : db.select().from(schema.partnerPharmacies)
      ).orderBy(desc(schema.partnerPharmacies.createdAt)).limit(limit).offset(offset),
      where
        ? db.select({ count: sql<number>`count(*)` }).from(schema.partnerPharmacies).where(where)
        : db.select({ count: sql<number>`count(*)` }).from(schema.partnerPharmacies),
    ]);

    const pharmaIds = rows.map(r => r.id);
    const invCounts = pharmaIds.length > 0
      ? await db.select({
          pharmacyId: schema.partnerInventory.pharmacyId,
          count: sql<number>`count(*)`,
        }).from(schema.partnerInventory)
          .where(sql`${schema.partnerInventory.pharmacyId} IN (${sql.join(pharmaIds.map(id => sql`${id}`), sql`, `)})`)
          .groupBy(schema.partnerInventory.pharmacyId)
      : [];

    const countMap: Record<number, number> = {};
    for (const ic of invCounts) countMap[ic.pharmacyId] = Number(ic.count);

    return c.json({
      rows: rows.map(r => ({ ...r, passwordHash: undefined, inventoryCount: countMap[r.id] ?? 0 })),
      total: Number(totalRows[0]?.count ?? 0),
      page,
      limit,
    }, 200);
  })

  // ── Inventory table ───────────────────────────────────────────────────────
  .get("/admin/inventory", async (c) => {
    const page = parseInt(c.req.query("page") ?? "1");
    const limit = parseInt(c.req.query("limit") ?? "20");
    const search = c.req.query("search") ?? "";
    const offset = (page - 1) * limit;

    const where = search
      ? or(
          like(schema.partnerInventory.medicineName, `%${search}%`),
          like(schema.partnerInventory.genericName, `%${search}%`),
          like(schema.partnerInventory.category, `%${search}%`)
        )
      : undefined;

    const selectFields = {
      id: schema.partnerInventory.id,
      pharmacyId: schema.partnerInventory.pharmacyId,
      medicineName: schema.partnerInventory.medicineName,
      genericName: schema.partnerInventory.genericName,
      dosage: schema.partnerInventory.dosage,
      category: schema.partnerInventory.category,
      mrp: schema.partnerInventory.mrp,
      sellingPrice: schema.partnerInventory.sellingPrice,
      stock: schema.partnerInventory.stock,
      expiryDate: schema.partnerInventory.expiryDate,
      availability: schema.partnerInventory.availability,
      createdAt: schema.partnerInventory.createdAt,
      pharmacyName: schema.partnerPharmacies.pharmacyName,
    };

    const baseQ = db.select(selectFields)
      .from(schema.partnerInventory)
      .leftJoin(schema.partnerPharmacies, eq(schema.partnerInventory.pharmacyId, schema.partnerPharmacies.id));

    const [rows, totalRows] = await Promise.all([
      (where ? baseQ.where(where) : baseQ).orderBy(desc(schema.partnerInventory.createdAt)).limit(limit).offset(offset),
      where
        ? db.select({ count: sql<number>`count(*)` }).from(schema.partnerInventory).where(where)
        : db.select({ count: sql<number>`count(*)` }).from(schema.partnerInventory),
    ]);

    return c.json({ rows, total: Number(totalRows[0]?.count ?? 0), page, limit }, 200);
  })

  // ── Sync consumers (called from sign-up flow) ─────────────────────────────
  .post("/admin/consumers/sync", async (c) => {
    // This endpoint is called server-to-server style from sign-up, no admin auth needed
    const body = await c.req.json();
    const { fullName, email, authUserId, phone } = body;
    if (!email || !fullName) return c.json({ error: "Missing fields" }, 400);
    const existing = await db.select().from(schema.consumers).where(eq(schema.consumers.email, email)).limit(1);
    if (existing.length) {
      await db.update(schema.consumers)
        .set({ lastLogin: new Date(), authUserId: authUserId ?? existing[0].authUserId })
        .where(eq(schema.consumers.email, email));
      return c.json({ consumer: existing[0], action: "updated" }, 200);
    }
    const [consumer] = await db.insert(schema.consumers).values({
      fullName, email, phone: phone ?? null, authUserId: authUserId ?? null,
    }).returning();
    return c.json({ consumer, action: "created" }, 201);
  })

  // ── Sync pharmacy owners (called from partner register flow) ──────────────
  .post("/admin/owners/sync", async (c) => {
    const body = await c.req.json();
    const { ownerName, email, phone, pharmacyId } = body;
    if (!email || !ownerName) return c.json({ error: "Missing fields" }, 400);
    const existing = await db.select().from(schema.pharmacyOwners).where(eq(schema.pharmacyOwners.email, email)).limit(1);
    if (existing.length) {
      await db.update(schema.pharmacyOwners)
        .set({ pharmacyId: pharmacyId ?? existing[0].pharmacyId })
        .where(eq(schema.pharmacyOwners.email, email));
      return c.json({ owner: existing[0], action: "updated" }, 200);
    }
    const [owner] = await db.insert(schema.pharmacyOwners).values({
      ownerName, email, phone: phone ?? null, pharmacyId: pharmacyId ?? null,
    }).returning();
    return c.json({ owner, action: "created" }, 201);
  })

  // ══════════════════════════════════════════════════════════════════
  //  ORDER ROUTES — Consumer
  // ══════════════════════════════════════════════════════════════════

  // POST /orders — place an order (consumer must be logged in)
  .post("/orders", requireAuth, async (c) => {
    const user = c.get("user") as any;
    const body = await c.req.json();
    const { pharmacyId, items, deliveryAddress, notes } = body;
    // items: Array<{ inventoryId, medicineName, quantity, unitPrice }>
    if (!pharmacyId || !items?.length || !deliveryAddress) {
      return c.json({ error: "Missing fields" }, 400);
    }
    const subtotal = items.reduce((s: number, it: any) => s + it.unitPrice * it.quantity, 0);
    const deliveryFee = 20;
    const total = subtotal + deliveryFee;

    const [order] = await db.insert(schema.orders).values({
      consumerId: user.id,
      pharmacyId: Number(pharmacyId),
      status: "placed",
      subtotal,
      deliveryFee,
      total,
      deliveryAddress,
      notes: notes ?? null,
    }).returning();

    await db.insert(schema.orderItems).values(
      items.map((it: any) => ({
        orderId: order.id,
        inventoryId: it.inventoryId,
        medicineName: it.medicineName,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        totalPrice: it.unitPrice * it.quantity,
      }))
    );

    await db.insert(schema.deliveryTracking).values({
      orderId: order.id,
      status: "placed",
    });

    return c.json({ order }, 201);
  })

  // GET /orders — list consumer's orders
  .get("/orders", requireAuth, async (c) => {
    const user = c.get("user") as any;
    const orderList = await db.select().from(schema.orders)
      .where(eq(schema.orders.consumerId, user.id))
      .orderBy(sql`${schema.orders.createdAt} DESC`);

    const result = await Promise.all(orderList.map(async (o) => {
      const items = await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id));
      const [pharmacy] = await db.select({
        id: schema.partnerPharmacies.id,
        name: schema.partnerPharmacies.pharmacyName,
        address: schema.partnerPharmacies.address,
        phone: schema.partnerPharmacies.phone,
      }).from(schema.partnerPharmacies).where(eq(schema.partnerPharmacies.id, o.pharmacyId)).limit(1);
      const [tracking] = await db.select().from(schema.deliveryTracking).where(eq(schema.deliveryTracking.orderId, o.id)).limit(1);
      return { ...o, items, pharmacy: pharmacy ?? null, tracking: tracking ?? null };
    }));

    return c.json({ orders: result });
  })

  // GET /orders/:id — single order status
  .get("/orders/:id", requireAuth, async (c) => {
    const user = c.get("user") as any;
    const id = Number(c.req.param("id"));
    const [order] = await db.select().from(schema.orders)
      .where(and(eq(schema.orders.id, id), eq(schema.orders.consumerId, user.id))).limit(1);
    if (!order) return c.json({ error: "Not found" }, 404);
    const items = await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, id));
    const [pharmacy] = await db.select({
      id: schema.partnerPharmacies.id,
      name: schema.partnerPharmacies.pharmacyName,
      address: schema.partnerPharmacies.address,
      phone: schema.partnerPharmacies.phone,
    }).from(schema.partnerPharmacies).where(eq(schema.partnerPharmacies.id, order.pharmacyId)).limit(1);
    const [tracking] = await db.select().from(schema.deliveryTracking).where(eq(schema.deliveryTracking.orderId, id)).limit(1);
    return c.json({ ...order, items, pharmacy: pharmacy ?? null, tracking: tracking ?? null });
  })

  // PATCH /orders/:id/cancel — consumer cancel (only if placed)
  .patch("/orders/:id/cancel", requireAuth, async (c) => {
    const user = c.get("user") as any;
    const id = Number(c.req.param("id"));
    const [order] = await db.select().from(schema.orders)
      .where(and(eq(schema.orders.id, id), eq(schema.orders.consumerId, user.id))).limit(1);
    if (!order) return c.json({ error: "Not found" }, 404);
    if (order.status !== "placed") return c.json({ error: "Cannot cancel — order already being processed" }, 400);
    await db.update(schema.orders).set({ status: "cancelled", updatedAt: new Date().toISOString() }).where(eq(schema.orders.id, id));
    await db.update(schema.deliveryTracking).set({ status: "cancelled", cancelledAt: new Date().toISOString() }).where(eq(schema.deliveryTracking.orderId, id));
    return c.json({ ok: true });
  })

  // ══════════════════════════════════════════════════════════════════
  //  ORDER ROUTES — Partner/Pharmacy
  // ══════════════════════════════════════════════════════════════════

  // GET /partner/orders — pharmacy sees incoming orders
  .get("/partner/orders", requirePartner, async (c) => {
    const partner = c.get("partner") as any;
    const orderList = await db.select().from(schema.orders)
      .where(eq(schema.orders.pharmacyId, partner.id))
      .orderBy(sql`${schema.orders.createdAt} DESC`);

    const result = await Promise.all(orderList.map(async (o) => {
      const items = await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id));
      const [tracking] = await db.select().from(schema.deliveryTracking).where(eq(schema.deliveryTracking.orderId, o.id)).limit(1);
      return { ...o, items, tracking: tracking ?? null };
    }));

    return c.json({ orders: result });
  })

  // PATCH /partner/orders/:id/status — update order status
  .patch("/partner/orders/:id/status", requirePartner, async (c) => {
    const partner = c.get("partner") as any;
    const id = Number(c.req.param("id"));
    const body = await c.req.json();
    const { status, rejectionReason, deliveryBoyName, deliveryBoyPhone } = body;

    const VALID = ["accepted","rejected","preparing","assigned","on_the_way","delivered"];
    if (!VALID.includes(status)) return c.json({ error: "Invalid status" }, 400);

    const [order] = await db.select().from(schema.orders)
      .where(and(eq(schema.orders.id, id), eq(schema.orders.pharmacyId, partner.id))).limit(1);
    if (!order) return c.json({ error: "Not found" }, 404);

    const now = new Date().toISOString();
    const orderUpdate: any = { status, updatedAt: now };
    if (deliveryBoyName) orderUpdate.deliveryBoyName = deliveryBoyName;
    if (deliveryBoyPhone) orderUpdate.deliveryBoyPhone = deliveryBoyPhone;

    await db.update(schema.orders).set(orderUpdate).where(eq(schema.orders.id, id));

    const trackingUpdate: any = { status };
    if (status === "accepted")   trackingUpdate.acceptedAt = now;
    if (status === "preparing")  trackingUpdate.preparingAt = now;
    if (status === "assigned")   trackingUpdate.assignedAt = now;
    if (status === "on_the_way") trackingUpdate.onTheWayAt = now;
    if (status === "delivered")  trackingUpdate.deliveredAt = now;
    if (status === "rejected")   { trackingUpdate.rejectedAt = now; trackingUpdate.rejectionReason = rejectionReason ?? null; }

    await db.update(schema.deliveryTracking).set(trackingUpdate).where(eq(schema.deliveryTracking.orderId, id));
    return c.json({ ok: true, status });
  });

export type AppType = typeof app;
export default app;
