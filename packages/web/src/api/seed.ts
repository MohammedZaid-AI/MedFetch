import { db } from "./database";
import * as schema from "./database/schema";

const medicines = [
  // Painkillers
  { name: "Crocin 500mg", salt: "Paracetamol 500mg", type: "branded", manufacturer: "GSK", mrp: 35, category: "Painkiller", dosage: "500mg" },
  { name: "Dolo 650mg", salt: "Paracetamol 650mg", type: "branded", manufacturer: "Micro Labs", mrp: 32, category: "Painkiller", dosage: "650mg" },
  { name: "Paracetamol 500mg", salt: "Paracetamol 500mg", type: "generic", manufacturer: "Generic", mrp: 8, category: "Painkiller", dosage: "500mg" },
  { name: "Paracetamol 650mg", salt: "Paracetamol 650mg", type: "generic", manufacturer: "Generic", mrp: 10, category: "Painkiller", dosage: "650mg" },
  
  // Antibiotics
  { name: "Augmentin 625mg", salt: "Amoxicillin+Clavulanic Acid", type: "branded", manufacturer: "GSK", mrp: 280, category: "Antibiotic", dosage: "625mg" },
  { name: "Amoxicillin+Clavulanate 625mg", salt: "Amoxicillin+Clavulanic Acid", type: "generic", manufacturer: "Generic", mrp: 85, category: "Antibiotic", dosage: "625mg" },
  { name: "Azithromycin 500mg", salt: "Azithromycin 500mg", type: "branded", manufacturer: "Cipla", mrp: 160, category: "Antibiotic", dosage: "500mg" },
  { name: "Azithromycin Generic 500mg", salt: "Azithromycin 500mg", type: "generic", manufacturer: "Generic", mrp: 45, category: "Antibiotic", dosage: "500mg" },

  // Diabetes
  { name: "Glycomet 500mg", salt: "Metformin 500mg", type: "branded", manufacturer: "USV", mrp: 28, category: "Antidiabetic", dosage: "500mg" },
  { name: "Metformin 500mg", salt: "Metformin 500mg", type: "generic", manufacturer: "Generic", mrp: 8, category: "Antidiabetic", dosage: "500mg" },
  { name: "Januvia 100mg", salt: "Sitagliptin 100mg", type: "branded", manufacturer: "MSD", mrp: 220, category: "Antidiabetic", dosage: "100mg" },
  { name: "Sitagliptin 100mg", salt: "Sitagliptin 100mg", type: "generic", manufacturer: "Generic", mrp: 65, category: "Antidiabetic", dosage: "100mg" },

  // Cholesterol
  { name: "Atorva 10mg", salt: "Atorvastatin 10mg", type: "branded", manufacturer: "Zydus", mrp: 85, category: "Antilipidemic", dosage: "10mg" },
  { name: "Atorvastatin 10mg", salt: "Atorvastatin 10mg", type: "generic", manufacturer: "Generic", mrp: 22, category: "Antilipidemic", dosage: "10mg" },
  { name: "Crestor 10mg", salt: "Rosuvastatin 10mg", type: "branded", manufacturer: "AstraZeneca", mrp: 180, category: "Antilipidemic", dosage: "10mg" },
  { name: "Rosuvastatin 10mg", salt: "Rosuvastatin 10mg", type: "generic", manufacturer: "Generic", mrp: 42, category: "Antilipidemic", dosage: "10mg" },

  // Antacids
  { name: "Pan 40mg", salt: "Pantoprazole 40mg", type: "branded", manufacturer: "Alkem", mrp: 72, category: "Antacid", dosage: "40mg" },
  { name: "Pantoprazole 40mg", salt: "Pantoprazole 40mg", type: "generic", manufacturer: "Generic", mrp: 18, category: "Antacid", dosage: "40mg" },
  { name: "Omez 20mg", salt: "Omeprazole 20mg", type: "branded", manufacturer: "Dr. Reddy's", mrp: 55, category: "Antacid", dosage: "20mg" },
  { name: "Omeprazole 20mg", salt: "Omeprazole 20mg", type: "generic", manufacturer: "Generic", mrp: 12, category: "Antacid", dosage: "20mg" },

  // Blood Pressure
  { name: "Telma 40mg", salt: "Telmisartan 40mg", type: "branded", manufacturer: "Glenmark", mrp: 120, category: "Antihypertensive", dosage: "40mg" },
  { name: "Telmisartan 40mg", salt: "Telmisartan 40mg", type: "generic", manufacturer: "Generic", mrp: 28, category: "Antihypertensive", dosage: "40mg" },
  { name: "Amlodipine 5mg", salt: "Amlodipine 5mg", type: "branded", manufacturer: "Pfizer", mrp: 95, category: "Antihypertensive", dosage: "5mg" },
  { name: "Amlodipine Generic 5mg", salt: "Amlodipine 5mg", type: "generic", manufacturer: "Generic", mrp: 20, category: "Antihypertensive", dosage: "5mg" },
];

const pharmacies = [
  { name: "Apollo Pharmacy", lat: 28.6139, lng: 77.2090, address: "Connaught Place, New Delhi", phone: "+91-9876543210", type: "retail", rating: 4.5, openNow: true, logo: "apollo" },
  { name: "MedPlus", lat: 28.6200, lng: 77.2150, address: "Karol Bagh, New Delhi", phone: "+91-9876543211", type: "retail", rating: 4.3, openNow: true, logo: "medplus" },
  { name: "Netmeds", lat: 28.6050, lng: 77.2200, address: "Online / Pan India", phone: "+91-9876543212", type: "online", rating: 4.4, openNow: true, logo: "netmeds" },
  { name: "Tata 1mg", lat: 28.6300, lng: 77.2100, address: "Online / Pan India", phone: "+91-9876543213", type: "online", rating: 4.6, openNow: true, logo: "tata1mg" },
  { name: "Local Pharmacy", lat: 28.6150, lng: 77.2080, address: "Near You, New Delhi", phone: "+91-9876543214", type: "retail", rating: 4.0, openNow: true, logo: "local" },
];

export async function seedDatabase() {
  try {
    const existingMeds = await db.select().from(schema.medicines).limit(1);
    if (existingMeds.length > 0) return;

    const insertedMeds = await db.insert(schema.medicines).values(medicines).returning();
    const insertedPharmacies = await db.insert(schema.pharmacies).values(pharmacies).returning();

    // Create pharmacy-medicine pricing with realistic variations
    const priceMultipliers: Record<string, number[]> = {
      apollo: [1.0, 0.95, 0.98, 1.02, 1.05],
      medplus: [0.92, 0.88, 0.90, 0.94, 0.96],
      netmeds: [0.85, 0.82, 0.84, 0.88, 0.90],
      tata1mg: [0.90, 0.87, 0.89, 0.92, 0.95],
      local: [0.80, 0.75, 0.78, 0.82, 0.85],
    };
    const etas: Record<string, string> = {
      apollo: "30 mins",
      medplus: "45 mins",
      netmeds: "2 hours",
      tata1mg: "2 hours",
      local: "10 mins",
    };

    const pharmacyMedEntries = [];
    for (const pharmacy of insertedPharmacies) {
      const multiplierArr = priceMultipliers[pharmacy.logo ?? "local"];
      for (const med of insertedMeds) {
        const mult = multiplierArr[Math.floor(Math.random() * multiplierArr.length)];
        pharmacyMedEntries.push({
          pharmacyId: pharmacy.id,
          medicineId: med.id,
          price: Math.round(med.mrp * mult * 10) / 10,
          availability: Math.random() > 0.1,
          deliveryEta: etas[pharmacy.logo ?? "local"],
          stock: Math.floor(Math.random() * 200) + 10,
        });
      }
    }

    await db.insert(schema.pharmacyMedicines).values(pharmacyMedEntries);
    console.log("✅ Database seeded");
  } catch (e) {
    console.error("Seed error:", e);
  }
}
