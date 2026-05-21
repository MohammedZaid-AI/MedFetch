import { useState, useEffect, useCallback } from "react";
import { Search, ArrowRight, Loader, TrendingDown, Pill } from "lucide-react";
import { Link } from "wouter";

const CATEGORIES = ["All", "Pain Relief", "Antibiotics", "Antacid", "Antidiabetic", "Antilipidemic", "Antihypertensive", "Antihistamine", "NSAID"];

// Comprehensive static dataset — used when API is loading or as fallback
const GENERICS_DB = [
  { brand: "Crocin 500mg", generic: "Paracetamol 500mg", salt: "Paracetamol", category: "Pain Relief", brandPrice: 35, genericPrice: 8, manufacturer: "Cipla", savings: 77 },
  { brand: "Dolo 650mg", generic: "Paracetamol 650mg", salt: "Paracetamol", category: "Pain Relief", brandPrice: 32, genericPrice: 10, manufacturer: "Sun Pharma", savings: 69 },
  { brand: "Calpol 500mg", generic: "Paracetamol 500mg", salt: "Paracetamol", category: "Pain Relief", brandPrice: 40, genericPrice: 8, manufacturer: "Zydus", savings: 80 },
  { brand: "Augmentin 625mg", generic: "Amoxicillin+Clavulanate 625mg", salt: "Amoxicillin+Clavulanic Acid", category: "Antibiotics", brandPrice: 280, genericPrice: 85, manufacturer: "Cipla", savings: 70 },
  { brand: "Azithral 500mg", generic: "Azithromycin 500mg", salt: "Azithromycin", category: "Antibiotics", brandPrice: 160, genericPrice: 45, manufacturer: "Sun Pharma", savings: 72 },
  { brand: "Novamox 500mg", generic: "Amoxicillin 500mg", salt: "Amoxicillin", category: "Antibiotics", brandPrice: 120, genericPrice: 38, manufacturer: "Lupin", savings: 68 },
  { brand: "Pan 40mg", generic: "Pantoprazole 40mg", salt: "Pantoprazole", category: "Antacid", brandPrice: 72, genericPrice: 18, manufacturer: "Alkem", savings: 75 },
  { brand: "Omez 20mg", generic: "Omeprazole 20mg", salt: "Omeprazole", category: "Antacid", brandPrice: 55, genericPrice: 12, manufacturer: "Dr. Reddy's", savings: 78 },
  { brand: "Nexium 40mg", generic: "Esomeprazole 40mg", salt: "Esomeprazole", category: "Antacid", brandPrice: 145, genericPrice: 35, manufacturer: "AstraZeneca", savings: 76 },
  { brand: "Glycomet 500mg", generic: "Metformin 500mg", salt: "Metformin", category: "Antidiabetic", brandPrice: 28, genericPrice: 8, manufacturer: "Cipla", savings: 71 },
  { brand: "Januvia 100mg", generic: "Sitagliptin 100mg", salt: "Sitagliptin", category: "Antidiabetic", brandPrice: 220, genericPrice: 65, manufacturer: "MSD", savings: 70 },
  { brand: "Glucobay 25mg", generic: "Acarbose 25mg", salt: "Acarbose", category: "Antidiabetic", brandPrice: 175, genericPrice: 48, manufacturer: "Bayer", savings: 73 },
  { brand: "Atorva 10mg", generic: "Atorvastatin 10mg", salt: "Atorvastatin", category: "Antilipidemic", brandPrice: 85, genericPrice: 22, manufacturer: "Cipla", savings: 74 },
  { brand: "Crestor 10mg", generic: "Rosuvastatin 10mg", salt: "Rosuvastatin", category: "Antilipidemic", brandPrice: 180, genericPrice: 42, manufacturer: "Glenmark", savings: 77 },
  { brand: "Lipvas 20mg", generic: "Atorvastatin 20mg", salt: "Atorvastatin", category: "Antilipidemic", brandPrice: 140, genericPrice: 38, manufacturer: "Sun Pharma", savings: 73 },
  { brand: "Telma 40mg", generic: "Telmisartan 40mg", salt: "Telmisartan", category: "Antihypertensive", brandPrice: 120, genericPrice: 28, manufacturer: "Glenmark", savings: 77 },
  { brand: "Norvasc 5mg", generic: "Amlodipine 5mg", salt: "Amlodipine", category: "Antihypertensive", brandPrice: 95, genericPrice: 20, manufacturer: "Pfizer", savings: 79 },
  { brand: "Ramipril 5mg", generic: "Ramipril 5mg Generic", salt: "Ramipril", category: "Antihypertensive", brandPrice: 110, genericPrice: 25, manufacturer: "Cipla", savings: 77 },
  { brand: "Zyrtec 10mg", generic: "Cetirizine 10mg", salt: "Cetirizine", category: "Antihistamine", brandPrice: 28, genericPrice: 6, manufacturer: "UCB", savings: 79 },
  { brand: "Montair 10mg", generic: "Montelukast 10mg", salt: "Montelukast", category: "Antihistamine", brandPrice: 85, genericPrice: 22, manufacturer: "Cipla", savings: 74 },
  { brand: "Brufen 400mg", generic: "Ibuprofen 400mg", salt: "Ibuprofen", category: "NSAID", brandPrice: 55, genericPrice: 15, manufacturer: "Abbott", savings: 73 },
  { brand: "Voveran 50mg", generic: "Diclofenac 50mg", salt: "Diclofenac", category: "NSAID", brandPrice: 48, genericPrice: 12, manufacturer: "Novartis", savings: 75 },
];

interface GenericItem {
  brand: string;
  generic: string;
  salt: string;
  category: string;
  brandPrice: number;
  genericPrice: number;
  manufacturer: string;
  savings: number;
  aiGenerated?: boolean;
}

function GenericCard({ item, index }: { item: GenericItem; index: number }) {
  const pct = item.savings;
  const saved = item.brandPrice - item.genericPrice;
  return (
    <div style={{
      border: "2.5px solid #111", background: "#fff",
      boxShadow: "4px 4px 0 #111", overflow: "hidden",
      transition: "transform 0.12s, box-shadow 0.12s",
      animation: `slide-up 0.25s ease ${(index % 6) * 0.06}s both`,
    }}
    onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = "translate(-3px,-3px)"; el.style.boxShadow = "7px 7px 0 #111"; }}
    onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ""; el.style.boxShadow = "4px 4px 0 #111"; }}
    >
      {/* Top band */}
      <div style={{ height: 4, background: pct > 75 ? "#00C853" : pct > 65 ? "#FACC15" : "#2563EB" }} />

      <div style={{ padding: "20px 22px" }}>
        {/* Category + manufacturer */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <span style={{ fontSize: 10, fontWeight: 700, color: "#666", textTransform: "uppercase", letterSpacing: "0.08em", padding: "3px 8px", border: "1.5px solid #ddd" }}>{item.category}</span>
          {item.aiGenerated && (
            <span style={{ fontSize: 9, fontWeight: 700, color: "#2563EB", padding: "2px 7px", border: "1.5px solid #2563EB", letterSpacing: "0.06em" }}>AI</span>
          )}
        </div>

        {/* Brand vs generic */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 10, marginBottom: 16 }}>
          <div style={{ padding: "14px", border: "2px solid #eee", background: "#FAFAFA" }}>
            <div style={{ fontSize: 9, fontWeight: 700, color: "#EF4444", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>Brand</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111", marginBottom: 2, lineHeight: 1.3 }}>{item.brand}</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: "#111", letterSpacing: "-0.03em" }}>₹{item.brandPrice}</div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
            <div style={{ width: 34, height: 34, background: "#111", color: "#FACC15", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 900, border: "2.5px solid #111" }}>VS</div>
            <div style={{ padding: "3px 8px", background: "#00C853", color: "#111", fontSize: 10, fontWeight: 800, border: "2px solid #111", whiteSpace: "nowrap" }}>-{pct}%</div>
          </div>

          <div style={{ padding: "14px", border: "2px solid #00C853", background: "#F0FFF4" }}>
            <div style={{ fontSize: 9, fontWeight: 700, color: "#00C853", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>Generic</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111", marginBottom: 2, lineHeight: 1.3 }}>{item.generic}</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: "#00C853", letterSpacing: "-0.03em" }}>₹{item.genericPrice}</div>
          </div>
        </div>

        {/* Footer */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: 12, borderTop: "1.5px solid #eee" }}>
          <div style={{ fontSize: 11, color: "#777", fontWeight: 500 }}>
            <Pill size={10} style={{ display: "inline", marginRight: 4 }} color="#999" />
            {item.salt}
          </div>
          <div style={{ fontSize: 12, fontWeight: 800, color: "#00C853" }}>
            Save ₹{saved}
          </div>
        </div>
      </div>
    </div>
  );
}

function SkeletonCard() {
  return (
    <div style={{ border: "2.5px solid #ddd", background: "#fff", padding: "20px", animation: "pulse 1.5s ease-in-out infinite" }}>
      <div style={{ height: 4, background: "#f0f0f0", marginBottom: 16 }} />
      <div style={{ height: 12, width: "30%", background: "#f0f0f0", marginBottom: 12 }} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: 10 }}>
        <div style={{ height: 80, background: "#f5f5f5" }} />
        <div style={{ width: 34, height: 80, background: "#f0f0f0" }} />
        <div style={{ height: 80, background: "#f5f5f5" }} />
      </div>
      <style>{`@keyframes pulse { 0%,100% { opacity:1 } 50% { opacity:0.5 } }`}</style>
    </div>
  );
}

export default function GenericsPage() {
  const [activeCategory, setActiveCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [inputVal, setInputVal] = useState("");
  const [aiResult, setAiResult] = useState<GenericItem | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Static filtered list
  const filtered = GENERICS_DB.filter(g =>
    (activeCategory === "All" || g.category === activeCategory) &&
    (!search || g.brand.toLowerCase().includes(search.toLowerCase()) ||
      g.generic.toLowerCase().includes(search.toLowerCase()) ||
      g.salt.toLowerCase().includes(search.toLowerCase()))
  );

  const notFoundInDB = search && filtered.length === 0;

  // AI lookup for unknown medicines
  const fetchAI = useCallback(async (q: string) => {
    if (!q.trim()) return;
    setAiLoading(true);
    setAiResult(null);
    try {
      const res = await fetch(`/api/generics/ai?q=${encodeURIComponent(q)}`);
      const data = await res.json() as any;
      if (data.generics?.length > 0) {
        const g = data.generics[0];
        setAiResult({
          brand: g.brandName ?? q,
          generic: g.genericName ?? `${q} Generic`,
          salt: g.salt ?? q,
          category: g.category ?? "General",
          brandPrice: g.brandPriceInr ?? g.brandPrice ?? 100,
          genericPrice: g.genericPriceInr ?? g.genericPrice ?? 30,
          manufacturer: g.manufacturer ?? "Generic",
          savings: g.savingPercent ?? Math.round((1 - (g.genericPriceInr ?? 30) / (g.brandPriceInr ?? 100)) * 100),
          aiGenerated: true,
        });
      }
    } catch {}
    setAiLoading(false);
  }, []);

  useEffect(() => {
    if (notFoundInDB && search.length > 2) {
      const t = setTimeout(() => fetchAI(search), 600);
      return () => clearTimeout(t);
    }
  }, [search, notFoundInDB]);

  const handleSearch = (val: string) => {
    setSearch(val);
    setAiResult(null);
    if (val !== activeCategory) setActiveCategory("All");
  };

  const totalSaved = GENERICS_DB.reduce((s, g) => s + (g.brandPrice - g.genericPrice), 0);
  const avgSaving = Math.round(GENERICS_DB.reduce((s, g) => s + g.savings, 0) / GENERICS_DB.length);

  return (
    <div style={{ background: "#F4F4F2", minHeight: "100vh" }}>
      {/* Header */}
      <section style={{
        paddingTop: 100, paddingBottom: 48,
        backgroundImage: "linear-gradient(rgba(0,0,0,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.06) 1px, transparent 1px)",
        backgroundSize: "40px 40px", borderBottom: "2.5px solid #111",
      }}>
        <div style={{ maxWidth: 1160, margin: "0 auto", padding: "0 32px" }}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", gap: 32, marginBottom: 32 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "#999", marginBottom: 12 }}>Generic Alternatives</div>
              <h1 style={{ fontSize: "clamp(36px, 5vw, 60px)", fontWeight: 900, color: "#111", letterSpacing: "-0.04em", lineHeight: 1.1, marginBottom: 0 }}>
                Same medicine.<br />
                <span style={{ fontStyle: "italic", color: "#00C853" }}>Way cheaper.</span>
              </h1>
            </div>
            {/* Stats */}
            <div style={{ display: "flex", gap: 0, border: "2.5px solid #111", boxShadow: "4px 4px 0 #111" }}>
              <div style={{ padding: "20px 28px", borderRight: "2.5px solid #111", background: "#fff", textAlign: "center" }}>
                <div style={{ fontSize: 28, fontWeight: 900, color: "#00C853", letterSpacing: "-0.04em" }}>{avgSaving}%</div>
                <div style={{ fontSize: 10, fontWeight: 700, color: "#999", textTransform: "uppercase", letterSpacing: "0.06em" }}>Avg Savings</div>
              </div>
              <div style={{ padding: "20px 28px", background: "#fff", textAlign: "center" }}>
                <div style={{ fontSize: 28, fontWeight: 900, color: "#111", letterSpacing: "-0.04em" }}>{GENERICS_DB.length}+</div>
                <div style={{ fontSize: 10, fontWeight: 700, color: "#999", textTransform: "uppercase", letterSpacing: "0.06em" }}>Generics Listed</div>
              </div>
            </div>
          </div>

          {/* Search */}
          <div style={{ display: "flex", maxWidth: 520, border: "2.5px solid #111", boxShadow: "4px 4px 0 #111", overflow: "hidden", background: "#fff" }}>
            <div style={{ padding: "0 16px", display: "flex", alignItems: "center" }}>
              {aiLoading ? <Loader size={15} color="#111" style={{ animation: "spin 1s linear infinite" }} /> : <Search size={15} color="#111" />}
            </div>
            <input
              value={inputVal}
              onChange={e => { setInputVal(e.target.value); handleSearch(e.target.value); }}
              placeholder="Search brand, generic or salt name..."
              style={{
                flex: 1, border: "none", background: "transparent",
                fontSize: 15, color: "#111", outline: "none", padding: "14px 0",
                fontFamily: "'Space Grotesk', Inter, system-ui, sans-serif", fontWeight: 500,
              }}
            />
            {inputVal && (
              <button onClick={() => { setInputVal(""); handleSearch(""); setAiResult(null); }}
                style={{ padding: "0 16px", background: "none", border: "none", cursor: "pointer", fontSize: 16, color: "#999" }}>×</button>
            )}
          </div>
        </div>
      </section>

      <section style={{ padding: "36px 0 80px" }}>
        <div style={{ maxWidth: 1160, margin: "0 auto", padding: "0 32px" }}>
          {/* Category filters */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 32 }}>
            {CATEGORIES.map(cat => (
              <button key={cat} onClick={() => setActiveCategory(cat)}
                style={{
                  padding: "8px 16px", fontSize: 12, fontWeight: 700, cursor: "pointer",
                  background: activeCategory === cat ? "#111" : "#fff",
                  color: activeCategory === cat ? "#fff" : "#111",
                  border: "2.5px solid #111",
                  boxShadow: activeCategory === cat ? "3px 3px 0 #111" : "none",
                  fontFamily: "inherit", transition: "background 0.1s, color 0.1s, box-shadow 0.1s",
                }}
                onMouseOver={e => { if (activeCategory !== cat) { (e.currentTarget as HTMLElement).style.background = "#FACC15"; } }}
                onMouseOut={e => { if (activeCategory !== cat) { (e.currentTarget as HTMLElement).style.background = "#fff"; } }}
              >{cat}</button>
            ))}
          </div>

          {/* AI result for unknown medicine */}
          {aiLoading && (
            <div style={{ padding: "24px", border: "2.5px solid #111", background: "#EFF6FF", boxShadow: "4px 4px 0 #111", marginBottom: 24, display: "flex", alignItems: "center", gap: 12 }}>
              <Loader size={18} color="#2563EB" style={{ animation: "spin 1s linear infinite" }} />
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: "#111" }}>Looking up "{search}" with AI...</div>
                <div style={{ fontSize: 12, color: "#555" }}>Finding generic alternatives</div>
              </div>
            </div>
          )}

          {aiResult && (
            <div style={{ marginBottom: 28 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#2563EB", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 12, display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ padding: "2px 8px", background: "#EFF6FF", border: "1.5px solid #2563EB" }}>AI Result</span>
                AI found this for "{search}"
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 16 }}>
                <GenericCard item={aiResult} index={0} />
              </div>
            </div>
          )}

          {/* Not found */}
          {notFoundInDB && !aiLoading && !aiResult && (
            <div style={{ padding: "32px", border: "2.5px solid #ddd", background: "#fff", textAlign: "center", marginBottom: 24 }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: "#555" }}>No results for "{search}"</div>
              <div style={{ fontSize: 13, color: "#999", marginTop: 6 }}>Try searching by salt name (e.g. Paracetamol, Azithromycin)</div>
            </div>
          )}

          {/* Grid */}
          {filtered.length > 0 && (
            <>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#777", marginBottom: 16 }}>
                {filtered.length} {filtered.length === 1 ? "result" : "results"}{search ? ` for "${search}"` : ""}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 16 }}>
                {filtered.map((g, i) => <GenericCard key={i} item={g} index={i} />)}
              </div>
            </>
          )}

          {/* CTA */}
          <div style={{
            marginTop: 60, padding: "48px 40px",
            background: "#111", border: "2.5px solid #111", boxShadow: "6px 6px 0 #111",
            display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 24,
          }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.5)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>Compare nearby</div>
              <h3 style={{ fontSize: "clamp(22px, 3vw, 36px)", fontWeight: 900, color: "#fff", letterSpacing: "-0.03em", lineHeight: 1.1 }}>
                Find where to buy<br />generic medicines
              </h3>
            </div>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <Link href="/pharmacies">
                <div style={{
                  display: "flex", alignItems: "center", gap: 8,
                  padding: "14px 24px", background: "#FACC15", color: "#111",
                  border: "2.5px solid #FACC15", boxShadow: "4px 4px 0 rgba(255,255,255,0.3)",
                  fontSize: 14, fontWeight: 800, cursor: "pointer",
                  transition: "transform 0.12s, box-shadow 0.12s",
                }}
                onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = "translate(-3px,-3px)"; el.style.boxShadow = "7px 7px 0 rgba(255,255,255,0.5)"; }}
                onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ""; el.style.boxShadow = "4px 4px 0 rgba(255,255,255,0.3)"; }}
                onMouseDown={e => { const el = e.currentTarget as HTMLElement; el.style.transform = "translate(1px,1px)"; el.style.boxShadow = "2px 2px 0 rgba(255,255,255,0.3)"; }}
                onMouseUp={e => { const el = e.currentTarget as HTMLElement; el.style.transform = "translate(-3px,-3px)"; el.style.boxShadow = "7px 7px 0 rgba(255,255,255,0.5)"; }}>
                  <ArrowRight size={15} /> Find Pharmacies
                </div>
              </Link>
              <Link href="/compare">
                <div style={{
                  display: "flex", alignItems: "center", gap: 8,
                  padding: "14px 24px", background: "#111", color: "#fff",
                  border: "2.5px solid #fff",
                  boxShadow: "4px 4px 0 rgba(255,255,255,0.3)",
                  fontSize: 14, fontWeight: 800, cursor: "pointer",
                  transition: "transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease, color 0.2s ease",
                }}
                onMouseOver={e => {
                  const el = e.currentTarget as HTMLElement;
                  el.style.transform = "translate(-3px,-3px)";
                  el.style.background = "#FACC15";
                  el.style.color = "#111";
                  el.style.boxShadow = "7px 7px 0 rgba(255,255,255,0.5)";
                  el.style.borderColor = "#FACC15";
                }}
                onMouseOut={e => {
                  const el = e.currentTarget as HTMLElement;
                  el.style.transform = "";
                  el.style.background = "#111";
                  el.style.color = "#fff";
                  el.style.boxShadow = "4px 4px 0 rgba(255,255,255,0.3)";
                  el.style.borderColor = "#fff";
                }}
                onMouseDown={e => {
                  const el = e.currentTarget as HTMLElement;
                  el.style.transform = "translate(1px,1px)";
                  el.style.boxShadow = "2px 2px 0 rgba(255,255,255,0.3)";
                }}
                onMouseUp={e => {
                  const el = e.currentTarget as HTMLElement;
                  el.style.transform = "translate(-3px,-3px)";
                  el.style.boxShadow = "7px 7px 0 rgba(255,255,255,0.5)";
                }}>
                  Compare prices
                </div>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <style>{`
        @keyframes slide-up { from { opacity:0;transform:translateY(12px) } to { opacity:1;transform:translateY(0) } }
        @keyframes spin { from { transform:rotate(0deg) } to { transform:rotate(360deg) } }
      `}</style>
    </div>
  );
}
