import { Hono } from "hono";
import { cors } from "hono/cors";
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

function generatePharmacyPrices(baseMrp: number, userLat: number, userLng: number) {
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
      pharmacyAddress: `${AREA_NAMES[i % AREA_NAMES.length]}, ${dist < 1.5 ? "Near You" : dist + " km away"}`,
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
    const lat = parseFloat(c.req.query("lat") ?? "12.9716");
    const lng = parseFloat(c.req.query("lng") ?? "77.5946");
    const radiusKm = parseFloat(c.req.query("radius") ?? "50"); // default 50km, configurable

    if (!q.trim()) return c.json({ query: q, pharmacies: [], minPrice: 0, maxPrice: 0, totalSavings: 0 }, 200);

    const knowledge = findMedicineKnowledge(q);
    const baseMrp = knowledge?.brandMrp ?? 80;

    const seededPharmacies = generatePharmacyPrices(baseMrp, lat, lng);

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

    let isValidPrescription = false;
    let validationReason    = "";
    let ocrText             = "";
    let imageQuality        = 1.0;
    let detectedMedicines: any[] = [];

    if (!imageBase64) {
      return c.json({ valid: false, reason: "No image provided.", detectedMedicines: [], totalSavings: 0 }, 200);
    }

    // ─────────────────────────────────────────────────────────────────────
    // STAGE 1: IMAGE PREPROCESSING + MULTI-PASS TESSERACT OCR
    // Uses Python/OpenCV pipeline: adaptive threshold, CLAHE, denoising,
    // bilateral filter for handwriting, multiple PSM modes, deduplication
    // ─────────────────────────────────────────────────────────────────────
    let tesseractText = "";
    try {
      const { execSync, spawnSync } = await import("child_process");
      const { writeFileSync, unlinkSync } = await import("fs");
      const { tmpdir } = await import("os");
      const { join } = await import("path");

      // Strip data URL prefix
      const b64data = imageBase64.replace(/^data:image\/\w+;base64,/, "");
      const tmpImg = join(tmpdir(), `rx_orig_${Date.now()}.png`);
      writeFileSync(tmpImg, Buffer.from(b64data, "base64"));

      // Run Python OCR preprocessing script
      const scriptPath = new URL("../../scripts/ocr_preprocess.py", import.meta.url).pathname;
      const proc = spawnSync("python3", [scriptPath, tmpImg], { timeout: 60000, maxBuffer: 2 * 1024 * 1024 });

      try { unlinkSync(tmpImg); } catch {}

      if (proc.stdout) {
        const stdout = proc.stdout.toString().trim();
        if (stdout) {
          const ocrResult = JSON.parse(stdout);
          tesseractText = ocrResult.text ?? "";
          imageQuality  = ocrResult.quality ?? 1.0;
          console.log(`[OCR] Python pipeline: ${ocrResult.passes} passes, quality=${imageQuality}, chars=${ocrResult.char_count}`);
        }
      }
      if (proc.stderr && proc.stderr.length > 0) {
        console.warn("[OCR] Python stderr:", proc.stderr.toString().substring(0, 300));
      }
    } catch (e) {
      console.error("[OCR] Preprocessing pipeline error:", e);
    }

    // ─────────────────────────────────────────────────────────────────────
    // STAGE 2: GROQ VISION — validate prescription + extract text via LLM
    // This is the primary extraction layer (beats Tesseract on handwriting)
    // ─────────────────────────────────────────────────────────────────────
    let groqVisionText = "";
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
                  text: `You are a medical OCR expert specializing in Indian prescriptions, including handwritten doctor notes.

TASK 1 — VALIDATION:
Determine if this is a genuine medical prescription. Look for:
- Doctor name, registration number, clinic letterhead
- Patient name/age/date
- Rx section with medicine names, dosages
- Doctor signature/stamp
Accept: printed prescriptions, handwritten prescriptions, scanned/photographed prescriptions, mobile camera shots of prescriptions.
Reject ONLY: selfies, food photos, landscapes, non-medical documents, blank pages.

TASK 2 — FULL OCR EXTRACTION:
If valid prescription, transcribe EVERY visible word exactly as written:
- All medicine names (even if abbreviated: "PCM" = Paracetamol, "AZT" = Azithromycin, "PAN" = Pantoprazole)
- All dosages (mg, ml, units)
- Frequency (OD, BD, TDS, 1-0-1, etc.)
- Duration (days/weeks)
- Doctor notes, SOS, PRN, etc.

Return ONLY this JSON (no markdown):
{
  "isValidPrescription": true/false,
  "confidence": 0.0-1.0,
  "reason": "brief reason",
  "extractedText": "complete verbatim transcription of all prescription text"
}`,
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
          const clean = raw.trim().replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
          const parsed = JSON.parse(clean);

          isValidPrescription = parsed.isValidPrescription === true && (parsed.confidence ?? 0) >= 0.45;
          validationReason    = parsed.reason ?? "";
          groqVisionText      = parsed.extractedText ?? "";
          console.log(`[Vision] valid=${isValidPrescription}, confidence=${parsed.confidence}, textLen=${groqVisionText.length}`);
        } else {
          const errBody = await visionRes.text();
          console.warn(`[Vision] HTTP ${visionRes.status}: ${errBody.substring(0, 200)}`);
          // Vision call failed — fall through to Tesseract-only path
        }
      } catch (e) {
        console.error("[Vision] Call error:", e);
      }
    }

    // ─────────────────────────────────────────────────────────────────────
    // STAGE 2b: If vision failed/unavailable, use Tesseract as validator
    // Heuristic: if Tesseract found medicine keywords → treat as valid
    // ─────────────────────────────────────────────────────────────────────
    const MEDICINE_KEYWORDS = [
      /\bTab\b/i, /\bCap\b/i, /\bSyp\b/i, /\bInj\b/i,
      /\bRx\b/i, /\bMg\b/i,
      /paracetamol/i, /amoxicillin/i, /azithromycin/i, /augmentin/i,
      /omeprazole/i, /pantoprazole/i, /metformin/i, /amlodipine/i,
      /crocin/i, /dolo/i, /aspirin/i, /ibuprofen/i, /cetirizine/i,
      /metronidazole/i, /ciprofloxacin/i, /atorvastatin/i, /losartan/i,
      /domperidone/i, /ranitidine/i, /diclofenac/i, /tramadol/i,
      /salbutamol/i, /montelukast/i, /levothyroxine/i, /glimepiride/i,
      /telmisartan/i, /olmesartan/i, /rabeprazole/i, /esomeprazole/i,
      /\b[0-9]+mg\b/i, /\b[0-9]+ml\b/i,
      /1-0-1/i, /1-1-1/i, /once daily/i, /twice daily/i, /\bOD\b/i, /\bBD\b/i, /\bTDS\b/i,
    ];

    if (!isValidPrescription && tesseractText.length > 20) {
      const hits = MEDICINE_KEYWORDS.filter(kw => kw.test(tesseractText)).length;
      if (hits >= 2) {
        isValidPrescription = true;
        validationReason = "Prescription detected via OCR text analysis";
        console.log(`[Fallback] Tesseract keyword hits: ${hits}, treating as valid`);
      }
    }

    // Merge OCR sources: Groq vision text + Tesseract text
    // Vision text is more accurate for handwriting; Tesseract for printed text
    const rawLines = new Set<string>();
    const combinedParts: string[] = [];
    if (groqVisionText.trim()) combinedParts.push(groqVisionText.trim());
    if (tesseractText.trim()) {
      // Add unique lines from tesseract
      for (const line of tesseractText.split("\n")) {
        const norm = line.trim().toLowerCase().replace(/\s+/g, " ");
        if (norm.length > 3 && !rawLines.has(norm)) {
          rawLines.add(norm);
        }
      }
    }
    ocrText = combinedParts.join("\n---\n") + (rawLines.size > 0 ? "\n[OCR supplement]\n" + [...rawLines].join("\n") : "");

    // ─────────────────────────────────────────────────────────────────────
    // STAGE 3: Reject if not a valid prescription
    // ─────────────────────────────────────────────────────────────────────
    if (!isValidPrescription) {
      // Low quality image warning
      if (imageQuality < 0.15) {
        return c.json({
          valid: false,
          reason: "Prescription image quality is too low to analyze accurately. Please upload a clearer, well-lit photo.",
          detectedMedicines: [],
          totalSavings: 0,
        }, 200);
      }
      return c.json({
        valid: false,
        reason: validationReason || "This doesn't appear to be a valid medical prescription. Please upload a photo of an actual prescription.",
        detectedMedicines: [],
        totalSavings: 0,
      }, 200);
    }

    // Low quality but valid — warn but continue
    const qualityWarning = imageQuality < 0.2 ? "Image quality is low — some medicines may not be detected accurately." : "";

    if (ocrText.length < 8) {
      return c.json({
        valid: true,
        reason: "Prescription detected but text could not be extracted. Please upload a higher resolution image.",
        detectedMedicines: [],
        totalSavings: 0,
        warning: qualityWarning,
      }, 200);
    }

    // ─────────────────────────────────────────────────────────────────────
    // STAGE 4: GROQ AI MEDICINE PARSER — structured extraction
    // Takes all OCR text and extracts medicines with dosage, frequency etc.
    // ─────────────────────────────────────────────────────────────────────
    try {
      const aiResponse = await groqAI([
        {
          role: "system",
          content: `You are a senior clinical pharmacist and medical prescription parser for Indian healthcare.
Your job: extract ONLY medicines explicitly written in the OCR text below.

STRICT RULES:
1. Extract ONLY medicines literally present in the text — no hallucination
2. If text says "Crocin" — extract "Crocin 650mg" (fill in standard dosage if number present nearby)
3. Common abbreviations to expand: PCM=Paracetamol, AZT=Azithromycin, MTZ=Metronidazole, CPF=Ciprofloxacin
4. Dosage format: look for mg/ml numbers near medicine name
5. Frequency: OD=once daily, BD=twice daily, TDS=thrice daily, 1-0-1=morning-afternoon-night
6. Include confidence 0.0-1.0 — only include medicines where confidence >= 0.55
7. Use realistic Indian MRP prices (e.g. Azithromycin 500mg ~₹85, Paracetamol 650mg strip ~₹28)
8. Generic alternatives must be real salt-based equivalents

CRITICAL OUTPUT FORMAT:
- Your ENTIRE response must be a valid JSON array — nothing else
- NO prose, NO "Here is...", NO markdown, NO explanation before or after
- Start your response with [ and end with ]
- If no medicines found, output exactly: []

Format:
[
  {
    "name": "Brand name with dosage (e.g. Azithromycin 500mg)",
    "salt": "Active ingredient (e.g. Azithromycin)",
    "dosage": "dosage string (e.g. 500mg)",
    "frequency": "Extract EXACTLY from text: 1-0-1 means Morning-Afternoon-Night, OD=Once daily, BD=Twice daily, TDS=Thrice daily. Write human-readable e.g. 'Twice daily (BD)'",
    "days": number_of_days_as_integer,
    "brandPrice": integer_MRP_in_INR,
    "genericName": "Generic salt equivalent",
    "genericPrice": integer_generic_price_in_INR,
    "saving": "XX%",
    "category": "Drug class e.g. Antibiotic/Analgesic/Antacid/Antihypertensive",
    "confidence": 0.0-1.0
  }
]`,
        },
        {
          role: "user",
          content: `Parse medicines from this prescription OCR output:\n\n---\n${ocrText.substring(0, 3000)}\n---`,
        },
      ]);

      const raw = aiResponse.trim().replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
      const jsonMatch = raw.match(/\[[\s\S]*\]/);
      if (!jsonMatch) throw new Error("No JSON array in Groq response");
      const parsed = JSON.parse(jsonMatch[0]);
      if (Array.isArray(parsed)) {
        detectedMedicines = parsed
          .filter((m: any) => (m.confidence ?? 0) >= 0.55)
          .map(({ confidence, ...m }: any) => ({
            ...m,
            brandPrice: Number(m.brandPrice) || 50,
            genericPrice: Number(m.genericPrice) || 20,
            days: Number(m.days) || 5,
          }));
      }
    } catch (e) {
      console.error("[Parser] Groq medicine extraction error:", e);
    }

    // ─────────────────────────────────────────────────────────────────────
    // STAGE 5: If AI parser failed, fall back to keyword-based extraction
    // This ensures we always surface SOMETHING for recognizable medicines
    // ─────────────────────────────────────────────────────────────────────
    if (detectedMedicines.length === 0 && ocrText.length > 10) {
      const KNOWN_MEDICINES: Array<{pattern: RegExp, name: string, salt: string, category: string, brandPrice: number, genericPrice: number}> = [
        { pattern: /dolo[\s-]*650/i, name: "Dolo 650", salt: "Paracetamol", category: "Analgesic/Antipyretic", brandPrice: 30, genericPrice: 12 },
        { pattern: /crocin/i, name: "Crocin 650mg", salt: "Paracetamol", category: "Analgesic/Antipyretic", brandPrice: 28, genericPrice: 12 },
        { pattern: /paracetamol/i, name: "Paracetamol 500mg", salt: "Paracetamol", category: "Analgesic/Antipyretic", brandPrice: 18, genericPrice: 8 },
        { pattern: /azithromycin/i, name: "Azithromycin 500mg", salt: "Azithromycin", category: "Antibiotic", brandPrice: 95, genericPrice: 35 },
        { pattern: /augmentin/i, name: "Augmentin 625mg", salt: "Amoxicillin+Clavulanate", category: "Antibiotic", brandPrice: 165, genericPrice: 65 },
        { pattern: /amoxicillin/i, name: "Amoxicillin 500mg", salt: "Amoxicillin", category: "Antibiotic", brandPrice: 55, genericPrice: 20 },
        { pattern: /pan[\s-]*40|pantoprazole/i, name: "Pan 40", salt: "Pantoprazole", category: "Antacid/PPI", brandPrice: 42, genericPrice: 15 },
        { pattern: /omeprazole/i, name: "Omeprazole 20mg", salt: "Omeprazole", category: "Antacid/PPI", brandPrice: 28, genericPrice: 10 },
        { pattern: /metformin/i, name: "Metformin 500mg", salt: "Metformin", category: "Antidiabetic", brandPrice: 25, genericPrice: 8 },
        { pattern: /amlodipine/i, name: "Amlodipine 5mg", salt: "Amlodipine", category: "Antihypertensive", brandPrice: 35, genericPrice: 12 },
        { pattern: /ciprofloxacin/i, name: "Ciprofloxacin 500mg", salt: "Ciprofloxacin", category: "Antibiotic", brandPrice: 65, genericPrice: 22 },
        { pattern: /metronidazole|flagyl/i, name: "Metronidazole 400mg", salt: "Metronidazole", category: "Antibiotic", brandPrice: 22, genericPrice: 8 },
        { pattern: /cetirizine/i, name: "Cetirizine 10mg", salt: "Cetirizine", category: "Antihistamine", brandPrice: 18, genericPrice: 6 },
        { pattern: /ibuprofen/i, name: "Ibuprofen 400mg", salt: "Ibuprofen", category: "NSAID/Anti-inflammatory", brandPrice: 22, genericPrice: 8 },
        { pattern: /diclofenac/i, name: "Diclofenac 50mg", salt: "Diclofenac", category: "NSAID/Anti-inflammatory", brandPrice: 28, genericPrice: 10 },
        { pattern: /domperidone/i, name: "Domperidone 10mg", salt: "Domperidone", category: "Antiemetic", brandPrice: 22, genericPrice: 8 },
        { pattern: /atorvastatin/i, name: "Atorvastatin 10mg", salt: "Atorvastatin", category: "Statin/Cholesterol", brandPrice: 55, genericPrice: 18 },
        { pattern: /montelukast/i, name: "Montelukast 10mg", salt: "Montelukast", category: "Antiasthmatic", brandPrice: 68, genericPrice: 22 },
        { pattern: /levothyroxine|thyroxine/i, name: "Levothyroxine 50mcg", salt: "Levothyroxine", category: "Thyroid", brandPrice: 28, genericPrice: 10 },
        { pattern: /rabeprazole/i, name: "Rabeprazole 20mg", salt: "Rabeprazole", category: "Antacid/PPI", brandPrice: 38, genericPrice: 14 },
      ];

      for (const med of KNOWN_MEDICINES) {
        if (med.pattern.test(ocrText)) {
          const saving = Math.round(((med.brandPrice - med.genericPrice) / med.brandPrice) * 100);
          detectedMedicines.push({
            name: med.name,
            salt: med.salt,
            dosage: med.name.match(/[0-9]+\s*(mg|ml|mcg)/i)?.[0] ?? "as prescribed",
            frequency: "As directed",
            days: 5,
            brandPrice: med.brandPrice,
            genericName: `Generic ${med.salt}`,
            genericPrice: med.genericPrice,
            saving: `${saving}%`,
            category: med.category,
          });
        }
      }
    }

    // ─────────────────────────────────────────────────────────────────────
    // STAGE 6: Persist (authenticated users only) + return
    // ─────────────────────────────────────────────────────────────────────
    if (detectedMedicines.length === 0) {
      return c.json({
        valid: true,
        reason: "Prescription detected, but medicines could not be identified clearly. The handwriting may be unclear — try uploading a higher resolution image.",
        detectedMedicines: [],
        totalSavings: 0,
        warning: qualityWarning,
        ocrText: ocrText.substring(0, 200),
      }, 200);
    }

    const totalSavings = detectedMedicines.reduce((sum: number, m: any) => {
      return sum + ((m.brandPrice ?? 0) - (m.genericPrice ?? 0));
    }, 0);

    if (user?.id) {
      try {
        await db.insert(schema.prescriptions).values({
          userId: user.id,
          fileUrl: "",
          fileName: fileName ?? "prescription.jpg",
          medicinesDetected: JSON.stringify(detectedMedicines),
          status: "processed",
        }).returning();
      } catch (dbErr) {
        console.error("[DB] Prescription save error:", dbErr);
      }
    }

    return c.json({
      valid: true,
      reason: `Prescription analyzed. ${detectedMedicines.length} medicine${detectedMedicines.length > 1 ? "s" : ""} detected.`,
      detectedMedicines,
      totalSavings,
      warning: qualityWarning || undefined,
      ocrText: ocrText.substring(0, 400),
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
    const history = await db.select().from(schema.savingsHistory)
      .where(eq(schema.savingsHistory.userId, user.id));
    const totalSaved = history.reduce((sum, h) => sum + h.amountSaved, 0);
    return c.json({ totalSaved, history, medicinesCompared: history.length, prescriptionsUploaded: 0 }, 200);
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
    const inventory = await db.select().from(schema.partnerInventory).where(eq(schema.partnerInventory.pharmacyId, partner.id));
    const total = inventory.length;
    const inStock = inventory.filter(i => i.availability && (i.stock ?? 0) > 0).length;
    const lowStock = inventory.filter(i => (i.stock ?? 0) <= (i.minStockAlert ?? 10) && (i.stock ?? 0) > 0).length;
    const outOfStock = inventory.filter(i => (i.stock ?? 0) === 0).length;
    // Simulated search hits
    const searchesNearby = Math.floor(Math.random() * 200) + 50;
    const trending = [
      { name: "Paracetamol",   generic: "Acetaminophen",   category: "Painkiller",       dosage: "500mg",   searches: 312 },
      { name: "Amoxicillin",   generic: "Amoxicillin",     category: "Antibiotic",       dosage: "500mg",   searches: 284 },
      { name: "Metformin",     generic: "Metformin HCl",   category: "Antidiabetic",     dosage: "500mg",   searches: 241 },
      { name: "Atorvastatin",  generic: "Atorvastatin",    category: "Cardiac",          dosage: "10mg",    searches: 198 },
      { name: "Omeprazole",    generic: "Omeprazole",      category: "Antacid",          dosage: "20mg",    searches: 175 },
      { name: "Cetirizine",    generic: "Cetirizine HCl",  category: "Antiallergic",     dosage: "10mg",    searches: 143 },
      { name: "Azithromycin",  generic: "Azithromycin",    category: "Antibiotic",       dosage: "500mg",   searches: 128 },
    ];
    // Enrich each trending item with inStock status
    const trendingWithStock = trending.map(t => ({
      ...t,
      inStock: inventory.some(i => i.medicineName.toLowerCase().includes(t.name.toLowerCase())),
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
    const inventory = await db.select().from(schema.partnerInventory).where(eq(schema.partnerInventory.pharmacyId, partner.id));
    // Simulated analytics
    const topSearchedRaw = [
      { name: "Paracetamol 500mg", salt: "Paracetamol 500mg",    searches: 847 },
      { name: "Amoxicillin 250mg", salt: "Amoxicillin 250mg",    searches: 623 },
      { name: "Metformin 500mg",   salt: "Metformin 500mg",      searches: 512 },
      { name: "Atorvastatin 10mg", salt: "Atorvastatin 10mg",    searches: 489 },
      { name: "Omeprazole 20mg",   salt: "Omeprazole 20mg",      searches: 445 },
      { name: "Azithromycin 500mg",salt: "Azithromycin 500mg",   searches: 398 },
      { name: "Amlodipine 5mg",    salt: "Amlodipine Besylate",  searches: 312 },
      { name: "Ibuprofen 400mg",   salt: "Ibuprofen 400mg",      searches: 287 },
    ];
    const invNames = new Set(inventory.map(i => (i.medicineName ?? "").toLowerCase()));
    const topSearched = topSearchedRaw.map(r => ({
      ...r,
      inStock: invNames.has(r.name.toLowerCase()),
    }));
    const monthlySearches = [
      { month: "Oct", count: 1240 }, { month: "Nov", count: 1580 },
      { month: "Dec", count: 1390 }, { month: "Jan", count: 1820 },
      { month: "Feb", count: 2150 }, { month: "Mar", count: 2480 },
    ];
    const stockMatchRate = inventory.length ? Math.round((inventory.filter(i => i.availability).length / inventory.length) * 100) : 0;
    return c.json({ topSearched, monthlySearches, stockMatchRate, totalInventory: inventory.length }, 200);
  });

export type AppType = typeof app;
export default app;
