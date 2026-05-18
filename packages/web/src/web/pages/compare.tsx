import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { Search, Navigation, Star, Clock, TrendingDown, Pill, ArrowRight, Loader } from "lucide-react";
import { api } from "../lib/api";

interface PharmacyResult {
  pharmacyId?: number;
  pharmacyName?: string;
  pharmacyType?: string;
  pharmacyRating?: number;
  pharmacyAddress?: string;
  pharmacyLogo?: string;
  name?: string;
  type?: string;
  rating?: number;
  address?: string;
  logo?: string;
  price: number;
  distance?: number;
  availability?: boolean;
  deliveryEta?: string;
  isBestDeal?: boolean;
  savingsFromMax?: number;
  savingsPercent?: number;
  openNow?: boolean;
}

interface MedicineResult {
  id: number;
  name: string;
  salt: string;
  type: string;
  mrp: number;
  manufacturer?: string;
  category?: string;
  dosage?: string;
}

interface SearchState {
  query: string;
  medicines: MedicineResult[];
  branded: MedicineResult[];
  generics: MedicineResult[];
  pharmacies: PharmacyResult[];
  minPrice: number;
  maxPrice: number;
  totalSavings: number;
  knowledge: any;
}

const SUGGESTIONS = ["Paracetamol", "Amoxicillin", "Azithromycin", "Metformin", "Atorvastatin", "Pantoprazole", "Telmisartan", "Cetirizine", "Ibuprofen", "Omeprazole"];

function PharmacyCard({ p, rank }: { p: PharmacyResult; rank: number }) {
  const name = p.pharmacyName ?? p.name ?? "Pharmacy";
  const address = p.pharmacyAddress ?? p.address ?? "";
  const rating = p.pharmacyRating ?? p.rating ?? 4.2;
  const isOpen = p.openNow !== false;
  const logo = p.pharmacyLogo ?? p.logo ?? "";

  const logoColors: Record<string, string> = {
    apollo: "#00B4D8", medplus: "#E63946", tata1mg: "#FF6B35",
    netmeds: "#2D6A4F", wellness: "#6A4C93", generic: "#111",
  };
  const color = logoColors[logo] ?? "#555";

  return (
    <div style={{
      padding: "20px 24px", border: "2.5px solid #111",
      background: p.isBestDeal ? "#F0FFF4" : "#fff",
      boxShadow: p.isBestDeal ? "5px 5px 0 #111" : "3px 3px 0 #111",
      display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap",
      transition: "transform 0.12s, box-shadow 0.12s", cursor: "pointer",
    }}
    onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = "translate(-2px,-2px)"; el.style.boxShadow = "7px 7px 0 #111"; }}
    onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ""; el.style.boxShadow = p.isBestDeal ? "5px 5px 0 #111" : "3px 3px 0 #111"; }}
    >
      {/* Rank */}
      <div style={{
        width: 40, height: 40, flexShrink: 0,
        background: rank === 0 ? "#111" : "#F4F4F2",
        color: rank === 0 ? "#FACC15" : "#999",
        border: "2.5px solid #111",
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 15, fontWeight: 900,
      }}>
        {rank + 1}
      </div>

      {/* Logo circle */}
      <div style={{
        width: 38, height: 38, borderRadius: "50%",
        background: color, border: "2px solid #111",
        display: "flex", alignItems: "center", justifyContent: "center",
        color: "#fff", fontSize: 13, fontWeight: 900, flexShrink: 0,
      }}>
        {name.charAt(0)}
      </div>

      {/* Info */}
      <div style={{ flex: 1, minWidth: 140 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 5, flexWrap: "wrap" }}>
          <span style={{ fontSize: 16, fontWeight: 800, color: "#111" }}>{name}</span>
          {p.isBestDeal && (
            <span style={{ fontSize: 10, fontWeight: 800, padding: "2px 8px", background: "#00C853", color: "#111", border: "2px solid #111", letterSpacing: "0.06em", textTransform: "uppercase" }}>
              Best Deal
            </span>
          )}
          {(logo === "tata1mg" || logo === "netmeds") && (
            <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", background: "#EFF6FF", color: "#2563EB", border: "2px solid #2563EB" }}>Online</span>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          {p.distance != null && (
            <span style={{ display: "flex", alignItems: "center", gap: 3, fontSize: 12, color: "#666", fontWeight: 500 }}>
              <Navigation size={11} /> {p.distance} km
            </span>
          )}
          <span style={{ display: "flex", alignItems: "center", gap: 3, fontSize: 12, color: "#666", fontWeight: 500 }}>
            <Star size={11} fill="#FACC15" stroke="#111" strokeWidth={1} /> {rating.toFixed(1)}
          </span>
          {p.deliveryEta && (
            <span style={{ display: "flex", alignItems: "center", gap: 3, fontSize: 12, color: "#666", fontWeight: 500 }}>
              <Clock size={11} /> {p.deliveryEta}
            </span>
          )}
          <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", color: isOpen ? "#00C853" : "#EF4444", border: `2px solid ${isOpen ? "#00C853" : "#EF4444"}` }}>
            {isOpen ? "Open" : "Closed"}
          </span>
        </div>
        {address && <div style={{ fontSize: 12, color: "#999", marginTop: 4 }}>{address}</div>}
      </div>

      {/* Price + savings */}
      <div style={{ textAlign: "right" }}>
        <div style={{ fontSize: 32, fontWeight: 900, letterSpacing: "-0.03em", color: p.isBestDeal ? "#00C853" : "#111" }}>
          ₹{p.price}
        </div>
        {p.savingsFromMax != null && p.savingsFromMax > 0 && (
          <div style={{ fontSize: 11, fontWeight: 700, color: "#00C853" }}>Save ₹{p.savingsFromMax}</div>
        )}
        <div style={{ fontSize: 11, color: "#999", fontWeight: 600 }}>per strip</div>
      </div>
    </div>
  );
}

function SkeletonCard() {
  return (
    <div style={{ padding: "20px 24px", border: "2.5px solid #ddd", background: "#fff", display: "flex", gap: 16, alignItems: "center" }}>
      <div style={{ width: 40, height: 40, background: "#f0f0f0", animation: "pulse 1.4s ease-in-out infinite" }} />
      <div style={{ flex: 1 }}>
        <div style={{ height: 16, width: "40%", background: "#f0f0f0", marginBottom: 8, animation: "pulse 1.4s ease-in-out infinite" }} />
        <div style={{ height: 12, width: "60%", background: "#f5f5f5", animation: "pulse 1.4s ease-in-out infinite" }} />
      </div>
      <div style={{ width: 60, height: 36, background: "#f0f0f0", animation: "pulse 1.4s ease-in-out infinite" }} />
      <style>{`@keyframes pulse { 0%,100% { opacity:1 } 50% { opacity:0.5 } }`}</style>
    </div>
  );
}

export default function ComparePage() {
  const [loc] = useLocation();
  const params = new URLSearchParams(window.location.search);
  const initQ = params.get("q") ?? "";

  const [search, setSearch] = useState(initQ);
  const [inputVal, setInputVal] = useState(initQ);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SearchState | null>(null);
  const [userLat, setUserLat] = useState(12.9716);
  const [userLng, setUserLng] = useState(77.5946);
  const [locError, setLocError] = useState("");

  // Get user location
  useEffect(() => {
    navigator.geolocation?.getCurrentPosition(
      (pos) => { setUserLat(pos.coords.latitude); setUserLng(pos.coords.longitude); },
      () => setLocError("Using Bangalore as default location")
    );
  }, []);

  async function doSearch(q: string) {
    if (!q.trim()) return;
    setSearch(q);
    setLoading(true);
    setResult(null);

    try {
      // 1. Search medicines
      const searchRes = await api.medicines.search.$get({ query: { q } });
      const searchData = await searchRes.json() as any;

      let pharmacies: PharmacyResult[] = [];
      let minPrice = 0, maxPrice = 0, totalSavings = 0;

      // 2. Try DB compare if we have a medicine ID
      if (searchData.medicines?.length > 0 && searchData.medicines[0].id > 0) {
        const med = searchData.medicines[0];
        const compareRes = await fetch(`/api/medicines/${med.id}/compare?lat=${userLat}&lng=${userLng}`);
        if (compareRes.ok) {
          const compareData = await compareRes.json() as any;
          pharmacies = compareData.prices ?? [];
          minPrice = compareData.minPrice ?? 0;
          maxPrice = compareData.maxPrice ?? 0;
          totalSavings = compareData.totalSavings ?? 0;
        }
      }

      // 3. Fallback: dynamic generation
      if (pharmacies.length === 0) {
        const dynRes = await fetch(`/api/compare/dynamic?q=${encodeURIComponent(q)}&lat=${userLat}&lng=${userLng}`);
        if (dynRes.ok) {
          const dynData = await dynRes.json() as any;
          pharmacies = dynData.pharmacies ?? [];
          minPrice = dynData.minPrice ?? 0;
          maxPrice = dynData.maxPrice ?? 0;
          totalSavings = dynData.totalSavings ?? 0;
        }
      }

      setResult({
        query: q,
        medicines: searchData.medicines ?? [],
        branded: searchData.branded ?? [],
        generics: searchData.generics ?? [],
        pharmacies,
        minPrice,
        maxPrice,
        totalSavings,
        knowledge: searchData.knowledge ?? null,
      });
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  // Auto-search if q param exists
  useEffect(() => {
    if (initQ) doSearch(initQ);
  }, []);

  const branded = result?.branded?.[0];
  const generic = result?.generics?.[0];

  return (
    <div style={{ background: "#F4F4F2", minHeight: "100vh" }}>
      {/* Header */}
      <section style={{
        paddingTop: 100, paddingBottom: 60,
        backgroundImage: "linear-gradient(rgba(0,0,0,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.06) 1px, transparent 1px)",
        backgroundSize: "40px 40px", borderBottom: "2.5px solid #111",
      }}>
        <div style={{ maxWidth: 680, margin: "0 auto", padding: "0 24px", textAlign: "center" }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "#999", marginBottom: 12 }}>Price Comparison</div>
          <h1 style={{ fontSize: "clamp(36px, 5vw, 60px)", fontWeight: 900, color: "#111", letterSpacing: "-0.04em", lineHeight: 1.1, marginBottom: 12 }}>
            Find the best price<br />near you
          </h1>
          <p style={{ fontSize: 16, color: "#555", marginBottom: 32 }}>
            Real prices from pharmacies near you — updated dynamically.
          </p>

          {/* Search */}
          <div style={{ display: "flex", maxWidth: 560, margin: "0 auto", border: "2.5px solid #111", boxShadow: "5px 5px 0 #111", overflow: "hidden" }}>
            <div style={{ padding: "0 16px", display: "flex", alignItems: "center", background: "#fff" }}>
              <Search size={16} color="#111" />
            </div>
            <input
              value={inputVal}
              onChange={e => setInputVal(e.target.value)}
              onKeyDown={e => e.key === "Enter" && doSearch(inputVal)}
              placeholder="Search medicine name or salt..."
              style={{
                flex: 1, border: "none", background: "#fff",
                fontSize: 15, color: "#111", outline: "none", padding: "15px 0",
                fontFamily: "'Space Grotesk', Inter, system-ui, sans-serif", fontWeight: 500,
              }}
            />
            <button
              onClick={() => doSearch(inputVal)}
              style={{
                padding: "15px 24px", background: "#111", color: "#fff",
                border: "none", borderLeft: "2.5px solid #111",
                fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
              }}
              onMouseOver={e => (e.currentTarget as HTMLElement).style.background = "#333"}
              onMouseOut={e => (e.currentTarget as HTMLElement).style.background = "#111"}
            >
              {loading ? <Loader size={14} style={{ animation: "spin 1s linear infinite" }} /> : "Compare"}
            </button>
          </div>

          {/* Quick suggestions */}
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 16, flexWrap: "wrap", justifyContent: "center" }}>
            <span style={{ fontSize: 10, fontWeight: 700, color: "#999", letterSpacing: "0.08em", textTransform: "uppercase" }}>Try:</span>
            {SUGGESTIONS.slice(0, 6).map(s => (
              <button key={s} onClick={() => { setInputVal(s); doSearch(s); }}
                style={{ padding: "4px 10px", fontSize: 11, fontWeight: 600, color: "#111", background: "#fff", border: "2px solid #111", cursor: "pointer", fontFamily: "inherit", transition: "background 0.1s" }}
                onMouseOver={e => (e.currentTarget as HTMLElement).style.background = "#FACC15"}
                onMouseOut={e => (e.currentTarget as HTMLElement).style.background = "#fff"}
              >{s}</button>
            ))}
          </div>

          {locError && (
            <div style={{ marginTop: 12, fontSize: 12, color: "#999", display: "flex", alignItems: "center", gap: 4, justifyContent: "center" }}>
              <Navigation size={11} /> {locError}
            </div>
          )}
        </div>
      </section>

      {/* Loading skeletons */}
      {loading && (
        <section style={{ padding: "60px 0" }}>
          <div style={{ maxWidth: 680, margin: "0 auto", padding: "0 24px" }}>
            <div style={{ padding: "20px 28px", border: "2.5px solid #ddd", background: "#f9f9f9", marginBottom: 24, height: 80 }} />
            {[0,1,2,3,4].map(i => <div key={i} style={{ marginBottom: 12 }}><SkeletonCard /></div>)}
          </div>
        </section>
      )}

      {/* Results */}
      {!loading && result && (
        <section style={{ padding: "60px 0 80px" }}>
          <div style={{ maxWidth: 720, margin: "0 auto", padding: "0 24px" }}>

            {/* Medicine info bar */}
            {result.knowledge && (
              <div style={{
                padding: "16px 24px", border: "2.5px solid #111",
                background: "#EFF6FF", boxShadow: "4px 4px 0 #111", marginBottom: 24,
                display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap",
              }}>
                <div style={{ width: 36, height: 36, background: "#2563EB", border: "2px solid #111", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Pill size={16} color="#fff" />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 800, color: "#111" }}>{result.knowledge.salt ?? result.query}</div>
                  <div style={{ fontSize: 12, color: "#555" }}>
                    {result.knowledge.category && <span style={{ marginRight: 12 }}>{result.knowledge.category}</span>}
                    {result.knowledge.dosages?.[0] && <span>{result.knowledge.dosages[0]}</span>}
                  </div>
                </div>
                {branded && generic && (
                  <div style={{
                    padding: "6px 14px", background: "#00C853", border: "2px solid #111",
                    fontSize: 12, fontWeight: 800, color: "#111",
                  }}>
                    GENERIC: ₹{generic.mrp} vs ₹{branded.mrp}
                  </div>
                )}
              </div>
            )}

            {/* Summary */}
            <div style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              padding: "20px 28px", border: "2.5px solid #111",
              background: "#FACC15", boxShadow: "4px 4px 0 #111",
              marginBottom: 28, flexWrap: "wrap", gap: 12,
            }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#666", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 2 }}>Results for</div>
                <div style={{ fontSize: 18, fontWeight: 900, color: "#111" }}>"{result.query}"</div>
              </div>
              <div style={{ display: "flex", gap: 20, alignItems: "center" }}>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: 10, color: "#666", fontWeight: 700, marginBottom: 2, textTransform: "uppercase", letterSpacing: "0.06em" }}>Lowest</div>
                  <div style={{ fontSize: 24, fontWeight: 900, color: "#00C853", letterSpacing: "-0.03em" }}>₹{result.minPrice}</div>
                </div>
                <div style={{ width: 2, height: 32, background: "#111" }} />
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: 10, color: "#666", fontWeight: 700, marginBottom: 2, textTransform: "uppercase", letterSpacing: "0.06em" }}>Highest</div>
                  <div style={{ fontSize: 24, fontWeight: 900, color: "#111", letterSpacing: "-0.03em" }}>₹{result.maxPrice}</div>
                </div>
                <div style={{ width: 2, height: 32, background: "#111" }} />
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: 10, color: "#666", fontWeight: 700, marginBottom: 2, textTransform: "uppercase", letterSpacing: "0.06em" }}>You Save</div>
                  <div style={{ fontSize: 24, fontWeight: 900, color: "#111", letterSpacing: "-0.03em" }}>₹{result.totalSavings}</div>
                </div>
              </div>
            </div>

            {/* Pharmacy cards */}
            {result.pharmacies.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 40 }}>
                {result.pharmacies.map((p, i) => <PharmacyCard key={i} p={p} rank={i} />)}
              </div>
            ) : (
              <div style={{ padding: "40px", textAlign: "center", border: "2.5px solid #111", background: "#fff", boxShadow: "4px 4px 0 #111" }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: "#555" }}>No results found for "{result.query}"</div>
                <div style={{ fontSize: 13, color: "#999", marginTop: 8 }}>Try a different medicine name or salt</div>
              </div>
            )}

            {/* Generic comparison */}
            {branded && generic && (
              <div style={{ marginTop: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#999", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 16 }}>Generic Alternative</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 12 }}>
                  <div style={{ padding: "20px", border: "2.5px solid #111", background: "#fff", boxShadow: "4px 4px 0 #111" }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: "#EF4444", textTransform: "uppercase", marginBottom: 8 }}>Branded</div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "#111", marginBottom: 4 }}>{branded.name}</div>
                    <div style={{ fontSize: 28, fontWeight: 900, color: "#111", letterSpacing: "-0.04em" }}>₹{branded.mrp}</div>
                    <div style={{ fontSize: 11, color: "#999", marginTop: 2 }}>MRP per strip</div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                    <div style={{ width: 40, height: 40, background: "#111", color: "#FACC15", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 900, border: "2.5px solid #111" }}>VS</div>
                    <div style={{ padding: "4px 10px", background: "#00C853", color: "#111", fontSize: 10, fontWeight: 800, border: "2px solid #111", whiteSpace: "nowrap" }}>
                      SAVE {Math.round((1 - generic.mrp / branded.mrp) * 100)}%
                    </div>
                  </div>
                  <div style={{ padding: "20px", border: "2.5px solid #111", background: "#F0FFF4", boxShadow: "4px 4px 0 #111" }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: "#00C853", textTransform: "uppercase", marginBottom: 8 }}>Generic</div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "#111", marginBottom: 4 }}>{generic.name}</div>
                    <div style={{ fontSize: 28, fontWeight: 900, color: "#00C853", letterSpacing: "-0.04em" }}>₹{generic.mrp}</div>
                    <div style={{ fontSize: 11, color: "#999", marginTop: 2 }}>MRP per strip</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}
