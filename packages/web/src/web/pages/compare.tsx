import { useState, useEffect, useRef, useCallback } from "react";
import {
  Search, Navigation, Star, Clock, TrendingDown, Pill, Loader,
  MapPin, Route, CheckCircle, XCircle, Zap, RefreshCw,
  ShoppingCart, Minus, Plus, X, ChevronDown, ChevronUp, Package,
} from "lucide-react";
import { api } from "../lib/api";
import { authClient } from "../lib/auth";

// ─── Types ────────────────────────────────────────────────────────────────────

interface UserLocation { lat: number; lng: number; city: string }

interface Pharmacy {
  id: number;
  pharmacyName: string;
  pharmacyType: string;
  pharmacyRating: number;
  pharmacyLogo: string;
  pharmacyAddress: string;
  openNow: boolean;
  lat: number;
  lng: number;
  price: number;
  distance: number;
  deliveryEta: string;
  availability: boolean;
  isBestDeal?: boolean;
  savingsFromMax?: number;
  // Partner inventory fields
  isPartner?: boolean;
  stock?: number;
  medicineName?: string;
  genericName?: string;
  dosage?: string;
  mrp?: number;
}

interface SearchResult {
  query: string;
  pharmacies: Pharmacy[];
  minPrice: number;
  maxPrice: number;
  totalSavings: number;
  knowledge: any;
}

// ─── AI Types ─────────────────────────────────────────────────────────────────

type FilterMode = "ai" | "cheapest" | "fastest" | "closest" | "rating";

interface ScoredPharmacy extends Pharmacy {
  aiScore: number;
  availabilityScore: number;
  priceScore: number;
  distanceScore: number;
  deliveryScore: number;
  trustScore: number;
  confidence: number;
  reasons: string[];
}

interface AIRecommendation {
  winner: ScoredPharmacy;
  ranked: ScoredPharmacy[];
  splitPlan?: { pharmacy: ScoredPharmacy; items: string[] }[];
}

// ─── Constants ────────────────────────────────────────────────────────────────

const LOGO_COLORS: Record<string, string> = {
  apollo: "#00B4D8", medplus: "#E63946", tata1mg: "#FF6B35",
  netmeds: "#2D6A4F", wellness: "#6A4C93", generic: "#374151",
  trust: "#B45309", local: "#059669",
  partner: "#7C3AED",
};

const SUGGESTIONS = ["Paracetamol", "Amoxicillin", "Azithromycin", "Metformin", "Atorvastatin", "Pantoprazole"];

// ─── Haversine ────────────────────────────────────────────────────────────────

function haversine(lat1: number, lng1: number, lat2: number, lng2: number) {
  const dLat = (lat2 - lat1) * 111;
  const dLng = (lng2 - lng1) * 111 * Math.cos((lat1 * Math.PI) / 180);
  return Math.round(Math.sqrt(dLat * dLat + dLng * dLng) * 10) / 10;
}

function buildCurvedPath(
  from: [number, number], to: [number, number], steps = 30
): [number, number][] {
  const pts: [number, number][] = [];
  const midLat = (from[0] + to[0]) / 2 + (to[1] - from[1]) * 0.04;
  const midLng = (from[1] + to[1]) / 2 - (to[0] - from[0]) * 0.04;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const lat = (1 - t) ** 2 * from[0] + 2 * (1 - t) * t * midLat + t ** 2 * to[0];
    const lng = (1 - t) ** 2 * from[1] + 2 * (1 - t) * t * midLng + t ** 2 * to[1];
    pts.push([lat, lng]);
  }
  return pts;
}

// ─── AI Scoring Engine ────────────────────────────────────────────────────────

function scorePharmacies(pharmacies: Pharmacy[]): AIRecommendation | null {
  if (!pharmacies.length) return null;

  // Gather ranges for normalization
  const prices    = pharmacies.map(p => p.price).filter(x => x > 0);
  const distances = pharmacies.map(p => p.distance).filter(x => x > 0);
  const maxPrice  = prices.length  ? Math.max(...prices)  : 1;
  const minPrice  = prices.length  ? Math.min(...prices)  : 0;
  const maxDist   = distances.length ? Math.max(...distances) : 1;
  const minDist   = distances.length ? Math.min(...distances) : 0;

  function etaMinutes(eta: string): number {
    if (!eta || eta === "—") return 45;
    const m = eta.match(/(\d+)/);
    return m ? parseInt(m[1]) : 45;
  }
  const etaTimes = pharmacies.map(p => etaMinutes(p.deliveryEta));
  const maxEta   = Math.max(...etaTimes, 1);
  const minEta   = Math.min(...etaTimes, 0);

  const scored: ScoredPharmacy[] = pharmacies.map((p, idx) => {
    // 1. Availability (0–1): available + isPartner bonus
    const availabilityScore = p.availability
      ? (p.isPartner ? 1.0 : 0.85)
      : 0.0;

    // 2. Price score (0–1): lower price = higher score
    const priceDenom = maxPrice - minPrice || 1;
    const priceScore = prices.length && p.price > 0
      ? 1 - (p.price - minPrice) / priceDenom
      : 0.5;

    // 3. Distance score (0–1): closer = higher
    const distDenom = maxDist - minDist || 1;
    const distanceScore = distances.length && p.distance > 0
      ? 1 - (p.distance - minDist) / distDenom
      : 0.5;

    // 4. Delivery speed (0–1): faster eta = higher
    const eta = etaMinutes(p.deliveryEta);
    const etaDenom = maxEta - minEta || 1;
    const deliveryScore = 1 - (eta - minEta) / etaDenom;

    // 5. Trust (0–1): rating/5 + partner bonus
    const rawTrust = (p.pharmacyRating / 5) * (p.isPartner ? 1.15 : 1.0);
    const trustScore = Math.min(rawTrust, 1.0);

    // Weighted composite
    const aiScore =
      availabilityScore * 0.40 +
      priceScore        * 0.25 +
      distanceScore     * 0.20 +
      deliveryScore     * 0.10 +
      trustScore        * 0.05;

    // Confidence = how far above 0.5 baseline (capped 50–99%)
    const confidence = Math.round(Math.min(50 + aiScore * 50, 99));

    // Human-readable reasons
    const reasons: string[] = [];
    if (availabilityScore >= 0.85) reasons.push("In stock & verified");
    else if (availabilityScore === 0) reasons.push("Stock unconfirmed");
    if (priceScore >= 0.8) reasons.push(`Lowest price (₹${p.price})`);
    else if (p.price > 0 && p.savingsFromMax && p.savingsFromMax > 0)
      reasons.push(`Saves ₹${p.savingsFromMax} vs highest`);
    if (distanceScore >= 0.8) reasons.push(`Closest at ${p.distance} km`);
    if (deliveryScore >= 0.8) reasons.push(`Fast delivery: ${p.deliveryEta}`);
    if (trustScore >= 0.85) reasons.push(`Highly rated (${p.pharmacyRating}★)`);
    if (p.isPartner) reasons.push("MedFetch verified partner");
    if (reasons.length === 0) reasons.push("Good overall match");

    return {
      ...p,
      aiScore,
      availabilityScore,
      priceScore,
      distanceScore,
      deliveryScore,
      trustScore,
      confidence,
      reasons,
    };
  });

  // Sort descending by AI score
  const ranked = [...scored].sort((a, b) => b.aiScore - a.aiScore);
  const winner = ranked[0];

  // Split plan: top-3 available pharmacies, each contributing
  const available = ranked.filter(p => p.availability);
  let splitPlan: AIRecommendation["splitPlan"] | undefined;
  if (available.length >= 2 && winner.availabilityScore < 0.85) {
    splitPlan = [
      { pharmacy: available[0], items: ["Primary medicines"] },
      { pharmacy: available[1], items: ["Alternatives / generics"] },
    ];
  }

  return { winner, ranked, splitPlan };
}

// ─── AI Recommendation Card ───────────────────────────────────────────────────

function AIRecommendationCard({
  rec, onSelect, onRoute, onBuy, query,
}: {
  rec: AIRecommendation;
  onSelect: (id: number) => void;
  onRoute:  (p: Pharmacy) => void;
  onBuy:    (p: Pharmacy, qty: number) => void;
  query:    string;
}) {
  const [expanded, setExpanded] = useState(false);
  const { winner, ranked, splitPlan } = rec;
  const top3 = ranked.slice(0, Math.min(3, ranked.length));

  const barColor = (score: number) =>
    score >= 0.75 ? "#00C853" : score >= 0.45 ? "#FACC15" : "#EF4444";

  const ScoreBar = ({ label, value }: { label: string; value: number }) => (
    <div style={{ marginBottom: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, fontWeight: 700, color: "#555", marginBottom: 2 }}>
        <span>{label}</span>
        <span style={{ color: barColor(value) }}>{Math.round(value * 100)}%</span>
      </div>
      <div style={{ height: 5, background: "#e5e7eb", borderRadius: 2 }}>
        <div style={{ height: "100%", width: `${value * 100}%`, background: barColor(value), borderRadius: 2, transition: "width 0.6s ease" }} />
      </div>
    </div>
  );

  return (
    <div style={{
      border: "2.5px solid #111", background: "#FFFBEB",
      boxShadow: "5px 5px 0 #111", marginBottom: 10,
      fontFamily: "inherit", animation: "fadein 0.4s ease",
    }}>
      {/* Header badge */}
      <div style={{
        background: "#FACC15", borderBottom: "2.5px solid #111",
        padding: "7px 14px", display: "flex", alignItems: "center", gap: 8,
      }}>
        <span style={{ fontSize: 11, fontWeight: 900, color: "#111", letterSpacing: "0.08em" }}>🤖 AI RECOMMENDATION</span>
        <span style={{ marginLeft: "auto", fontSize: 10, fontWeight: 800, background: "#111", color: "#FACC15", padding: "2px 7px" }}>
          {winner.confidence}% match
        </span>
      </div>

      {/* Winner row */}
      <div style={{ padding: "12px 14px 10px" }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
          {/* Logo */}
          <div style={{
            width: 38, height: 38, borderRadius: "50%", flexShrink: 0,
            background: LOGO_COLORS[winner.pharmacyLogo] ?? "#374151",
            display: "flex", alignItems: "center", justifyContent: "center",
            border: "2px solid #111", fontSize: 13, fontWeight: 900, color: "#fff",
          }}>
            {winner.pharmacyName[0]}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <span style={{ fontSize: 13, fontWeight: 900, color: "#111" }}>{winner.pharmacyName}</span>
              {winner.isPartner && (
                <span style={{ fontSize: 9, padding: "2px 5px", background: "#7C3AED", color: "#fff", fontWeight: 800 }}>PARTNER</span>
              )}
              {winner.isBestDeal && (
                <span style={{ fontSize: 9, padding: "2px 5px", background: "#00C853", color: "#fff", fontWeight: 800 }}>BEST DEAL</span>
              )}
            </div>
            <div style={{ fontSize: 11, color: "#555", marginTop: 2 }}>{winner.pharmacyAddress}</div>
          </div>
          <div style={{ textAlign: "right", flexShrink: 0 }}>
            <div style={{ fontSize: 18, fontWeight: 900, color: "#111" }}>₹{winner.price}</div>
            {winner.savingsFromMax != null && winner.savingsFromMax > 0 && (
              <div style={{ fontSize: 10, color: "#00C853", fontWeight: 800 }}>−₹{winner.savingsFromMax}</div>
            )}
          </div>
        </div>

        {/* Quick stats */}
        <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
          <span style={{ fontSize: 10, padding: "3px 8px", border: "1.5px solid #111", fontWeight: 700, background: "#fff" }}>
            📍 {winner.distance} km
          </span>
          <span style={{ fontSize: 10, padding: "3px 8px", border: "1.5px solid #111", fontWeight: 700, background: "#fff" }}>
            ⚡ {winner.deliveryEta}
          </span>
          <span style={{ fontSize: 10, padding: "3px 8px", border: "1.5px solid #111", fontWeight: 700, background: "#fff" }}>
            ⭐ {winner.pharmacyRating}
          </span>
          <span style={{
            fontSize: 10, padding: "3px 8px", border: "1.5px solid #111", fontWeight: 700,
            background: winner.availability ? "#DCFCE7" : "#FEE2E2",
            color: winner.availability ? "#166534" : "#991B1B",
          }}>
            {winner.availability ? "✓ In Stock" : "✗ Check stock"}
          </span>
        </div>

        {/* Why this pharmacy */}
        <div style={{ marginTop: 10, display: "flex", gap: 6, flexWrap: "wrap" }}>
          {winner.reasons.map((r, i) => (
            <span key={i} style={{
              fontSize: 10, padding: "2px 7px", background: "#F0FDF4",
              border: "1.5px solid #86EFAC", color: "#166534", fontWeight: 700,
            }}>✓ {r}</span>
          ))}
        </div>

        {/* Action buttons */}
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button
            onClick={() => onSelect(winner.id)}
            style={{
              flex: 1, padding: "9px 12px", background: "#111", color: "#FACC15",
              border: "2.5px solid #111", fontSize: 11, fontWeight: 800,
              cursor: "pointer", fontFamily: "inherit",
            }}
          >
            View on Map
          </button>
          <button
            onClick={() => onBuy(winner, 1)}
            style={{
              flex: 1, padding: "9px 12px", background: "#FACC15", color: "#111",
              border: "2.5px solid #111", fontSize: 11, fontWeight: 800,
              cursor: "pointer", fontFamily: "inherit", boxShadow: "2px 2px 0 #111",
            }}
          >
            Order Now →
          </button>
        </div>
      </div>

      {/* Expandable: Score breakdown + alternatives */}
      <div
        onClick={() => setExpanded(e => !e)}
        style={{
          padding: "8px 14px", borderTop: "2px solid #111",
          background: "#FEF9C3", cursor: "pointer",
          display: "flex", alignItems: "center", gap: 6,
          fontSize: 11, fontWeight: 800, color: "#111",
        }}
      >
        {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        {expanded ? "Hide AI analysis" : "See score breakdown & alternatives"}
      </div>

      {expanded && (
        <div style={{ padding: "14px", borderTop: "2px solid #e5e7eb", background: "#fff" }}>
          {/* Score bars */}
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 10, fontWeight: 900, color: "#111", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>
              Why #{winner.pharmacyName} won
            </div>
            <ScoreBar label="Availability (40%)" value={winner.availabilityScore} />
            <ScoreBar label="Price (25%)"        value={winner.priceScore} />
            <ScoreBar label="Distance (20%)"     value={winner.distanceScore} />
            <ScoreBar label="Delivery Speed (10%)" value={winner.deliveryScore} />
            <ScoreBar label="Trust / Rating (5%)"  value={winner.trustScore} />
          </div>

          {/* Runner-ups */}
          {top3.length > 1 && (
            <div>
              <div style={{ fontSize: 10, fontWeight: 900, color: "#111", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>
                Alternatives
              </div>
              {top3.slice(1).map((p, i) => (
                <div key={p.id} style={{
                  display: "flex", alignItems: "center", gap: 8,
                  padding: "8px 10px", border: "1.5px solid #e5e7eb",
                  marginBottom: 6, background: "#f9f9f9",
                }}>
                  <div style={{
                    width: 22, height: 22, borderRadius: "50%", flexShrink: 0,
                    background: LOGO_COLORS[p.pharmacyLogo] ?? "#374151",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 9, fontWeight: 900, color: "#fff",
                  }}>{p.pharmacyName[0]}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 11, fontWeight: 800, color: "#111" }}>{p.pharmacyName}</div>
                    <div style={{ fontSize: 10, color: "#777" }}>Score: {Math.round(p.aiScore * 100)}% · ₹{p.price} · {p.distance} km</div>
                  </div>
                  <button
                    onClick={() => onBuy(p, 1)}
                    style={{
                      padding: "4px 8px", background: "#fff", border: "1.5px solid #111",
                      fontSize: 10, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
                    }}
                  >Order</button>
                </div>
              ))}
            </div>
          )}

          {/* Split plan */}
          {splitPlan && (
            <div style={{ marginTop: 12, padding: "10px 12px", background: "#EFF6FF", border: "1.5px solid #93C5FD" }}>
              <div style={{ fontSize: 10, fontWeight: 900, color: "#1D4ED8", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                💡 Multi-pharmacy split suggestion
              </div>
              {splitPlan.map((s, i) => (
                <div key={i} style={{ fontSize: 10, color: "#1D4ED8", marginBottom: 2, fontWeight: 600 }}>
                  • {s.pharmacy.pharmacyName}: {s.items.join(", ")}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Filter Bar ───────────────────────────────────────────────────────────────

function FilterBar({
  active, onChange, pharmacyCount,
}: {
  active:        FilterMode;
  onChange:      (m: FilterMode) => void;
  pharmacyCount: number;
}) {
  const filters: { id: FilterMode; label: string; icon: string }[] = [
    { id: "ai",       label: "AI Pick",  icon: "🤖" },
    { id: "cheapest", label: "Cheapest", icon: "💰" },
    { id: "fastest",  label: "Fastest",  icon: "⚡" },
    { id: "closest",  label: "Closest",  icon: "📍" },
    { id: "rating",   label: "Top Rated",icon: "⭐" },
  ];

  return (
    <div style={{
      display: "flex", gap: 6, flexWrap: "wrap",
      padding: "10px 14px", borderBottom: "2px solid #111",
      background: "#fff",
    }}>
      {filters.map(f => (
        <button
          key={f.id}
          onClick={() => onChange(f.id)}
          style={{
            padding: "5px 10px",
            background: active === f.id ? "#111" : "#fff",
            color:      active === f.id ? "#FACC15" : "#111",
            border:     active === f.id ? "2px solid #111" : "1.5px solid #ccc",
            fontSize: 10, fontWeight: 800,
            cursor: "pointer", fontFamily: "inherit",
            boxShadow: active === f.id ? "2px 2px 0 #FACC15" : "none",
            transition: "all 0.1s",
          }}
        >
          {f.icon} {f.label}
        </button>
      ))}
      <span style={{ marginLeft: "auto", fontSize: 10, color: "#999", fontWeight: 600, alignSelf: "center" }}>
        {pharmacyCount} results
      </span>
    </div>
  );
}

// ─── Sort pharmacies by filter mode ──────────────────────────────────────────

function applySortFilter(pharmacies: Pharmacy[], scored: ScoredPharmacy[] | null, mode: FilterMode): Pharmacy[] {
  const order = (p: Pharmacy): number => {
    switch (mode) {
      case "cheapest":  return p.price;
      case "fastest": {
        const m = p.deliveryEta?.match(/(\d+)/);
        return m ? parseInt(m[1]) : 999;
      }
      case "closest":   return p.distance;
      case "rating":    return -(p.pharmacyRating ?? 0);
      case "ai": {
        const s = scored?.find(s => s.id === p.id);
        return s ? -s.aiScore : 0;
      }
      default: return 0;
    }
  };
  return [...pharmacies].sort((a, b) => order(a) - order(b));
}

// ─── Leaflet Map ──────────────────────────────────────────────────────────────

interface MapProps {
  pharmacies: Pharmacy[];
  selectedId: number | null;
  routeTarget: Pharmacy | null;
  userLoc: UserLocation;
  onSelect: (id: number) => void;
}

function LeafletMap({ pharmacies, selectedId, routeTarget, userLoc, onSelect }: MapProps) {
  const mapRef    = useRef<HTMLDivElement>(null);
  const mapInst   = useRef<any>(null);
  const markersMap = useRef<Map<number, any>>(new Map());
  const routeLines = useRef<any[]>([]);
  const animTimer  = useRef<any>(null);

  // Init map once
  useEffect(() => {
    if (!mapRef.current || mapInst.current) return;

    if (!document.getElementById("leaflet-css")) {
      const link = document.createElement("link");
      link.id = "leaflet-css"; link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
    }

    import("leaflet").then(L => {
      const map = L.map(mapRef.current!, {
        center: [userLoc.lat, userLoc.lng],
        zoom: 14,
        zoomControl: false,
        attributionControl: false,
      });
      L.control.zoom({ position: "topright" }).addTo(map);
      L.control.attribution({ position: "bottomright", prefix: "© OpenStreetMap" }).addTo(map);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, subdomains: ["a", "b", "c"],
      }).addTo(map);

      mapInst.current = map;

      // Pulsing user dot
      const pulse = L.divIcon({
        className: "",
        html: `<div style="position:relative;width:26px;height:26px;display:flex;align-items:center;justify-content:center">
          <div style="position:absolute;width:26px;height:26px;background:rgba(37,99,235,0.22);border-radius:50%;animation:locpulse 1.8s ease-out infinite"></div>
          <div style="position:absolute;width:14px;height:14px;background:#2563EB;border:3px solid #fff;border-radius:50%;box-shadow:0 2px 8px rgba(37,99,235,0.5);z-index:2"></div>
        </div>`,
        iconSize: [26, 26], iconAnchor: [13, 13],
      });
      L.marker([userLoc.lat, userLoc.lng], { icon: pulse, zIndexOffset: 1000 })
        .addTo(map)
        .bindPopup(`<b style="font-family:sans-serif">📍 You are here</b><br><span style="font-size:12px;color:#555">${userLoc.city}</span>`);
    });

    return () => {
      if (mapInst.current) { mapInst.current.remove(); mapInst.current = null; markersMap.current.clear(); }
    };
  }, []);

  // Add/update pharmacy markers whenever list changes
  useEffect(() => {
    if (!mapInst.current) return;
    import("leaflet").then(L => {
      // Remove old markers
      markersMap.current.forEach(m => m.remove());
      markersMap.current.clear();

      pharmacies.forEach(p => {
        const color = LOGO_COLORS[p.pharmacyLogo] ?? "#374151";
        const isSel = p.id === selectedId;
        const icon = L.divIcon({
          className: "",
          html: buildMarkerHtml(p.pharmacyName, color, isSel, p.isBestDeal ?? false, p.isPartner ?? false),
          iconSize: [88, 38], iconAnchor: [44, 38],
        });
        const m = L.marker([p.lat, p.lng], { icon })
          .addTo(mapInst.current)
          .on("click", () => onSelect(p.id));
        markersMap.current.set(p.id, m);
      });
    });
  }, [pharmacies]);

  // Update marker appearance on selection change
  useEffect(() => {
    if (!mapInst.current) return;
    import("leaflet").then(L => {
      markersMap.current.forEach((m, id) => {
        const p = pharmacies.find(ph => ph.id === id);
        if (!p) return;
        const color = LOGO_COLORS[p.pharmacyLogo] ?? "#374151";
        const isSel = id === selectedId;
        const icon = L.divIcon({
          className: "",
          html: buildMarkerHtml(p.pharmacyName, color, isSel, p.isBestDeal ?? false, p.isPartner ?? false),
          iconSize: [88, 38], iconAnchor: [44, 38],
        });
        m.setIcon(icon);
      });
    });
  }, [selectedId]);

  // Route drawing — real road geometry via OSRM
  useEffect(() => {
    if (!mapInst.current) return;
    // Clear old route layers
    routeLines.current.forEach(l => l.remove());
    routeLines.current = [];
    if (animTimer.current) { clearTimeout(animTimer.current); animTimer.current = null; }
    if (!routeTarget) return;

    import("leaflet").then(async (L) => {
      const from: [number, number] = [userLoc.lat, userLoc.lng];
      const to:   [number, number] = [routeTarget.lat, routeTarget.lng];

      let path: [number, number][] = [];

      try {
        // OSRM public API — real road routing, no key needed
        const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`;
        const res  = await fetch(url, { signal: AbortSignal.timeout(6000) });
        const data = await res.json() as any;
        if (data.routes?.[0]?.geometry?.coordinates) {
          // GeoJSON coords are [lng, lat] — flip to [lat, lng] for Leaflet
          path = data.routes[0].geometry.coordinates.map((c: [number, number]) => [c[1], c[0]]);
        }
      } catch {
        // OSRM unavailable — fall back to curved bezier (better than nothing)
        path = buildCurvedPath(from, to, 60);
      }

      if (!path.length) path = buildCurvedPath(from, to, 60);

      // Shadow (glow under)
      const shadow = L.polyline(path, {
        color: "#2563EB", weight: 12, opacity: 0.08, lineCap: "round", lineJoin: "round",
      }).addTo(mapInst.current);

      // Dashed casing
      const casing = L.polyline(path, {
        color: "#1d4ed8", weight: 8, opacity: 0.15, lineCap: "round", lineJoin: "round",
      }).addTo(mapInst.current);

      // Animated fill — drawn point by point
      const animated = L.polyline([], {
        color: "#2563EB", weight: 5, opacity: 0.95, lineCap: "round", lineJoin: "round",
      }).addTo(mapInst.current);

      // Pulsing dot at route head
      const headIcon = L.divIcon({
        className: "",
        html: `<div style="width:12px;height:12px;background:#2563EB;border:2.5px solid #fff;border-radius:50%;box-shadow:0 0 0 3px rgba(37,99,235,0.35);animation:routepulse 1s ease infinite"></div>`,
        iconSize: [12, 12], iconAnchor: [6, 6],
      });
      const headMarker = L.marker(path[0], { icon: headIcon, zIndexOffset: 500 }).addTo(mapInst.current);

      routeLines.current = [shadow, casing, animated, headMarker as any];

      // Animate draw
      const total = path.length;
      const stepSize = Math.max(1, Math.floor(total / 80)); // ~80 frames
      let drawn = 0;
      function step() {
        drawn = Math.min(drawn + stepSize, total);
        animated.setLatLngs(path.slice(0, drawn));
        if (drawn < total) {
          headMarker.setLatLng(path[drawn - 1]);
          animTimer.current = setTimeout(step, 18);
        } else {
          headMarker.remove();
        }
      }
      step();

      const bounds = L.latLngBounds([from, to]);
      mapInst.current.fitBounds(bounds, { padding: [80, 80], animate: true, duration: 0.8 });
    });
  }, [routeTarget]);

  return (
    <div ref={mapRef} style={{ width: "100%", height: "100%" }}>
      <style>{`
        @keyframes locpulse {
          0% { transform:scale(0.4);opacity:1 }
          100% { transform:scale(2.8);opacity:0 }
        }
        .leaflet-container { font-family:'Space Grotesk',system-ui,sans-serif }
        .leaflet-popup-content-wrapper {
          border-radius:0!important;border:2px solid #111;
          box-shadow:3px 3px 0 #111;
          font-family:'Space Grotesk',system-ui,sans-serif;
        }
        .leaflet-control-zoom a { border:2px solid #111!important;border-radius:0!important;font-weight:900!important }
      `}</style>
    </div>
  );
}

function buildMarkerHtml(name: string, color: string, selected: boolean, best: boolean, isPartner = false) {
  const bg    = selected ? color : best ? "#00C853" : isPartner ? "#7C3AED" : "#fff";
  const text  = selected || best || isPartner ? "#fff" : color;
  const border = selected ? `box-shadow:0 0 0 3px ${color}44,3px 3px 0 #111` : "box-shadow:2px 2px 0 #111";
  const short = name.split(" ")[0];
  const prefix = isPartner ? "★ " : "";
  return `
    <div style="background:${bg};border:2.5px solid ${color};padding:5px 9px;font-size:11px;font-weight:800;
      color:${text};white-space:nowrap;font-family:'Space Grotesk',sans-serif;${border};
      transform:scale(${selected ? 1.12 : 1});transform-origin:bottom center;cursor:pointer;border-radius:2px;">
      ${prefix}${short}${best ? " ★" : ""}
    </div>
    <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;
      border-top:7px solid ${color};margin:0 auto;margin-top:-1px"></div>`;
}

// ─── Skeleton Card ────────────────────────────────────────────────────────────

function SkeletonCard() {
  return (
    <div style={{ padding: "18px 20px", border: "2.5px solid #e5e7eb", background: "#fff", display: "flex", gap: 14, alignItems: "center" }}>
      <div style={{ width: 38, height: 38, background: "#f0f0f0", animation: "shimmer 1.4s infinite" }} />
      <div style={{ flex: 1 }}>
        <div style={{ height: 14, width: "45%", background: "#f0f0f0", marginBottom: 8, animation: "shimmer 1.4s infinite" }} />
        <div style={{ height: 11, width: "65%", background: "#f5f5f5", animation: "shimmer 1.4s infinite" }} />
      </div>
      <div style={{ width: 56, height: 32, background: "#f0f0f0", animation: "shimmer 1.4s infinite" }} />
      <style>{`@keyframes shimmer{0%,100%{opacity:1}50%{opacity:0.45}}`}</style>
    </div>
  );
}

// ─── Pharmacy Card ────────────────────────────────────────────────────────────

function PharmacyCard({
  p, rank, onSelect, onRoute, onBuy, isSelected, isRouteActive,
}: {
  p: Pharmacy; rank: number;
  onSelect: (id: number) => void; onRoute: (p: Pharmacy) => void;
  onBuy: (p: Pharmacy, qty: number) => void;
  isSelected: boolean; isRouteActive: boolean;
}) {
  const [qty, setQty] = useState(1);
  const color = LOGO_COLORS[p.pharmacyLogo] ?? "#374151";
  let bg = "#fff";
  if (isRouteActive) bg = "#EFF6FF";
  else if (p.isPartner) bg = "#FAF5FF";
  else if (p.isBestDeal) bg = "#F0FFF4";
  else if (isSelected) bg = "#FFFBEB";

  const borderColor = isRouteActive ? "#2563EB" : p.isPartner ? "#7C3AED" : "#111";

  return (
    <div
      onClick={() => onSelect(p.id)}
      style={{
        padding: "18px 20px",
        border: `2.5px solid ${borderColor}`,
        background: bg,
        boxShadow: isRouteActive ? "5px 5px 0 #2563EB" : p.isPartner ? "5px 5px 0 #7C3AED" : p.isBestDeal || isSelected ? "5px 5px 0 #111" : "3px 3px 0 #111",
        cursor: "pointer", transition: "all 0.13s", position: "relative",
      }}
      onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = "translate(-2px,-2px)"; el.style.boxShadow = `7px 7px 0 ${isRouteActive ? "#2563EB" : p.isPartner ? "#7C3AED" : "#111"}`; }}
      onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ""; el.style.boxShadow = isRouteActive ? "5px 5px 0 #2563EB" : p.isPartner ? "5px 5px 0 #7C3AED" : p.isBestDeal || isSelected ? "5px 5px 0 #111" : "3px 3px 0 #111"; }}
    >
      {/* Rank */}
      <div style={{
        position: "absolute", top: -1, right: -1,
        width: 26, height: 26, border: "2px solid #111",
        background: rank === 0 ? "#00C853" : isRouteActive ? "#2563EB" : p.isPartner ? "#7C3AED" : "#f0f0f0",
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 11, fontWeight: 900,
        color: rank === 0 || isRouteActive || p.isPartner ? "#fff" : "#666",
      }}>{rank + 1}</div>

      {/* Header row */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
        <div style={{
          width: 40, height: 40, background: color, border: `2.5px solid ${p.isPartner ? "#7C3AED" : "#111"}`,
          display: "flex", alignItems: "center", justifyContent: "center",
          color: "#fff", fontSize: 15, fontWeight: 900, flexShrink: 0,
          position: "relative",
        }}>
          {p.pharmacyName.charAt(0)}
          {p.isPartner && (
            <div style={{
              position: "absolute", bottom: -8, left: "50%", transform: "translateX(-50%)",
              fontSize: 8, fontWeight: 900, background: "#7C3AED", color: "#fff",
              padding: "1px 4px", whiteSpace: "nowrap", letterSpacing: "0.04em",
            }}>★</div>
          )}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: 14, fontWeight: 800, color: "#111" }}>{p.pharmacyName}</span>
            {p.isPartner && (
              <span style={{
                fontSize: 9, fontWeight: 800, padding: "2px 7px",
                background: "#7C3AED", color: "#fff",
                border: "1.5px solid #7C3AED",
                textTransform: "uppercase", letterSpacing: "0.08em",
                display: "flex", alignItems: "center", gap: 3,
              }}>
                <Zap size={8} />LIVE
              </span>
            )}
            {p.isBestDeal && (
              <span style={{ fontSize: 9, fontWeight: 800, padding: "2px 6px", background: "#00C853", color: "#111", border: "1.5px solid #111", textTransform: "uppercase", letterSpacing: "0.06em" }}>Best Deal</span>
            )}
            {isRouteActive && (
              <span style={{ fontSize: 9, fontWeight: 800, padding: "2px 6px", background: "#2563EB", color: "#fff", border: "1.5px solid #111", textTransform: "uppercase" }}>Route</span>
            )}
          </div>
          {/* Partner medicine detail */}
          {p.isPartner && (p.medicineName || p.genericName) && (
            <div style={{ fontSize: 10, color: "#7C3AED", fontWeight: 600, marginTop: 2 }}>
              {p.medicineName}{p.dosage ? ` · ${p.dosage}` : ""}{p.genericName ? ` (${p.genericName})` : ""}
            </div>
          )}
          <div style={{ display: "flex", gap: 10, marginTop: 3, flexWrap: "wrap" }}>
            <span style={{ fontSize: 11, color: "#777", display: "flex", alignItems: "center", gap: 3 }}>
              <Navigation size={10} /> {p.distance} km
            </span>
            <span style={{ fontSize: 11, color: "#777", display: "flex", alignItems: "center", gap: 3 }}>
              <Clock size={10} /> {p.deliveryEta}
            </span>
            <span style={{ fontSize: 11, color: "#777", display: "flex", alignItems: "center", gap: 3 }}>
              <Star size={10} fill="#FACC15" stroke="#999" strokeWidth={1.5} /> {p.pharmacyRating}
            </span>
            {p.isPartner && p.stock != null && (
              <span style={{ fontSize: 11, color: "#7C3AED", fontWeight: 700, display: "flex", alignItems: "center", gap: 3 }}>
                <Pill size={10} /> {p.stock} units
              </span>
            )}
          </div>
        </div>
        <div style={{
          padding: "3px 8px", background: p.openNow ? "#00C853" : "#EF4444",
          color: "#fff", border: "2px solid #111",
          fontSize: 10, fontWeight: 800, flexShrink: 0,
        }}>{p.openNow ? "OPEN" : "CLOSED"}</div>
      </div>

      {/* Price row */}
      <div style={{
        borderTop: `2px solid ${p.isPartner ? "#E9D5FF" : "#e5e7eb"}`, paddingTop: 12,
        display: "flex", alignItems: "flex-end", justifyContent: "space-between",
      }}>
        <div>
          <div style={{ fontSize: 30, fontWeight: 900, color: p.isPartner ? "#7C3AED" : p.isBestDeal ? "#00C853" : "#111", letterSpacing: "-0.04em", lineHeight: 1 }}>
            ₹{p.price}
          </div>
          {p.isPartner && p.mrp && p.mrp > p.price && (
            <div style={{ fontSize: 11, color: "#9CA3AF", textDecoration: "line-through", marginTop: 1 }}>MRP ₹{p.mrp}</div>
          )}
          {(p.savingsFromMax ?? 0) > 0 && (
            <div style={{ fontSize: 11, color: "#00A041", fontWeight: 700, marginTop: 2 }}>Save ₹{p.savingsFromMax}</div>
          )}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            {p.availability
              ? <span style={{ fontSize: 11, color: "#00A041", fontWeight: 700, display: "flex", alignItems: "center", gap: 3 }}><CheckCircle size={11} /> In Stock</span>
              : <span style={{ fontSize: 11, color: "#EF4444", fontWeight: 700, display: "flex", alignItems: "center", gap: 3 }}><XCircle size={11} /> Out of Stock</span>
            }
            <button
              onClick={e => { e.stopPropagation(); onRoute(p); }}
              style={{
                display: "flex", alignItems: "center", gap: 5,
                padding: "7px 12px",
                background: isRouteActive ? "#2563EB" : p.isPartner ? "#7C3AED" : "#111",
                color: "#fff", border: `2px solid ${isRouteActive ? "#2563EB" : p.isPartner ? "#7C3AED" : "#111"}`,
                fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
              }}
              onMouseOver={e => (e.currentTarget as HTMLElement).style.background = isRouteActive ? "#1d4ed8" : p.isPartner ? "#6D28D9" : "#333"}
              onMouseOut={e => (e.currentTarget as HTMLElement).style.background = isRouteActive ? "#2563EB" : p.isPartner ? "#7C3AED" : "#111"}
            >
              <Route size={11} />
              {isRouteActive ? "Active" : "Route"}
            </button>
          </div>
        </div>

        {/* Quantity + Buy row — only for partner pharmacies with stock */}
        {p.isPartner && p.availability && (
          <div
            onClick={e => e.stopPropagation()}
            style={{
              display: "flex", alignItems: "center", gap: 8,
              marginTop: 12, paddingTop: 10,
              borderTop: "2px solid #E9D5FF",
            }}
          >
            {/* Qty selector */}
            <div style={{ display: "flex", alignItems: "center", border: "2px solid #111" }}>
              <button
                onClick={() => setQty(q => Math.max(1, q - 1))}
                style={{
                  width: 28, height: 28, background: "#111", color: "#fff",
                  border: "none", fontSize: 16, fontWeight: 900, cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontFamily: "inherit",
                }}
              ><Minus size={11} /></button>
              <span style={{
                width: 32, textAlign: "center", fontSize: 13, fontWeight: 800, color: "#111",
              }}>{qty}</span>
              <button
                onClick={() => setQty(q => Math.min(p.stock ?? 99, q + 1))}
                style={{
                  width: 28, height: 28, background: "#111", color: "#fff",
                  border: "none", fontSize: 16, fontWeight: 900, cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontFamily: "inherit",
                }}
              ><Plus size={11} /></button>
            </div>
            {/* Buy Now */}
            <button
              onClick={() => onBuy(p, qty)}
              style={{
                flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                padding: "8px 0",
                background: "#FACC15", color: "#111",
                border: "2px solid #111", boxShadow: "3px 3px 0 #111",
                fontSize: 12, fontWeight: 900, cursor: "pointer", fontFamily: "inherit",
                letterSpacing: "0.04em",
              }}
              onMouseOver={e => { (e.currentTarget as HTMLElement).style.transform = "translate(-2px,-2px)"; (e.currentTarget as HTMLElement).style.boxShadow = "5px 5px 0 #111"; }}
              onMouseOut={e => { (e.currentTarget as HTMLElement).style.transform = ""; (e.currentTarget as HTMLElement).style.boxShadow = "3px 3px 0 #111"; }}
            >
              <ShoppingCart size={13} />
              BUY NOW · ₹{(p.price * qty).toFixed(0)}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Checkout Modal ───────────────────────────────────────────────────────────

interface CheckoutState {
  pharmacy: Pharmacy;
  qty: number;
  medicineName: string;
}

function CheckoutModal({
  state, onClose, onSuccess,
}: {
  state: CheckoutState;
  onClose: () => void;
  onSuccess: (orderId: number) => void;
}) {
  const { data: session } = authClient.useSession();
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState("");

  const subtotal = state.pharmacy.price * state.qty;
  const total = subtotal + 20;

  const handlePlace = async () => {
    if (!session?.user) { setError("Please log in to place an order."); return; }
    if (!address.trim()) { setError("Delivery address is required."); return; }
    setPlacing(true); setError("");
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pharmacyId: (state.pharmacy as any).realPharmacyId ?? state.pharmacy.id,
          deliveryAddress: address,
          notes: notes || null,
          items: [{
            inventoryId: (state.pharmacy as any).inventoryId ?? 0,
            medicineName: state.medicineName,
            quantity: state.qty,
            unitPrice: state.pharmacy.price,
          }],
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Failed to place order"); return; }
      onSuccess(data.order.id);
    } catch (e: any) {
      setError(e.message ?? "Network error");
    } finally {
      setPlacing(false);
    }
  };

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 9999,
      background: "rgba(0,0,0,0.55)",
      display: "flex", alignItems: "flex-end", justifyContent: "center",
    }}
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: "100%", maxWidth: 520,
          background: "#fff", border: "2.5px solid #111",
          borderBottom: "none",
          boxShadow: "0 -6px 0 #111",
          padding: "24px 28px 32px",
          animation: "slideup 0.2s ease-out",
        }}
      >
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 900, letterSpacing: "-0.04em" }}>Checkout</div>
            <div style={{ fontSize: 12, color: "#7C3AED", fontWeight: 700 }}>
              {state.pharmacy.pharmacyName} · LIVE delivery
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              width: 32, height: 32, background: "#111", color: "#fff",
              border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
            }}
          ><X size={14} /></button>
        </div>

        {/* Order summary */}
        <div style={{ background: "#F9FAFB", border: "2px solid #e5e7eb", padding: "12px 14px", marginBottom: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, fontSize: 13 }}>
            <span style={{ fontWeight: 700 }}>{state.medicineName}</span>
            <span style={{ color: "#777" }}>×{state.qty}</span>
            <span style={{ fontWeight: 800 }}>₹{subtotal.toFixed(0)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#777", marginBottom: 6 }}>
            <span>Delivery fee</span><span>₹20</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 16, fontWeight: 900, borderTop: "2px solid #111", paddingTop: 8 }}>
            <span>Total</span><span>₹{total.toFixed(0)}</span>
          </div>
        </div>

        {/* Address */}
        <div style={{ marginBottom: 12 }}>
          <label style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: 5 }}>
            Delivery Address *
          </label>
          <textarea
            value={address}
            onChange={e => setAddress(e.target.value)}
            placeholder="House/flat no., street, area, city"
            rows={2}
            style={{
              width: "100%", padding: "9px 12px",
              border: "2.5px solid #111", fontSize: 13,
              fontFamily: "inherit", resize: "vertical",
              boxSizing: "border-box",
            }}
          />
        </div>

        {/* Notes */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: 5 }}>
            Notes (optional)
          </label>
          <input
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder="Any special instructions…"
            style={{
              width: "100%", padding: "9px 12px",
              border: "2px solid #e5e7eb", fontSize: 13,
              fontFamily: "inherit", boxSizing: "border-box",
            }}
          />
        </div>

        {error && (
          <div style={{
            padding: "8px 12px", background: "#FEF2F2", border: "2px solid #EF4444",
            fontSize: 12, color: "#DC2626", fontWeight: 700, marginBottom: 12,
          }}>{error}</div>
        )}

        {!session?.user && (
          <div style={{
            padding: "8px 12px", background: "#FFFBEB", border: "2px solid #FACC15",
            fontSize: 12, color: "#92400E", fontWeight: 600, marginBottom: 12,
          }}>
            You need to be <a href="/login" style={{ color: "#2563EB", fontWeight: 800 }}>logged in</a> to place an order.
          </div>
        )}

        <button
          onClick={handlePlace}
          disabled={placing || !session?.user}
          style={{
            width: "100%", padding: "13px 0",
            background: "#FACC15", color: "#111",
            border: "2.5px solid #111", boxShadow: "4px 4px 0 #111",
            fontSize: 14, fontWeight: 900, cursor: "pointer",
            fontFamily: "inherit", letterSpacing: "0.04em",
            opacity: (placing || !session?.user) ? 0.6 : 1,
          }}
          onMouseOver={e => { if (!placing && session?.user) { (e.currentTarget as HTMLElement).style.transform = "translate(-2px,-2px)"; (e.currentTarget as HTMLElement).style.boxShadow = "6px 6px 0 #111"; } }}
          onMouseOut={e => { (e.currentTarget as HTMLElement).style.transform = ""; (e.currentTarget as HTMLElement).style.boxShadow = "4px 4px 0 #111"; }}
        >
          {placing ? "Placing order…" : `PLACE ORDER · ₹${total.toFixed(0)}`}
        </button>
      </div>
      <style>{`@keyframes slideup { from { transform: translateY(100%) } to { transform: translateY(0) } }`}</style>
    </div>
  );
}

// ─── Order Success Banner ─────────────────────────────────────────────────────

function OrderSuccessBanner({ orderId, onClose }: { orderId: number; onClose: () => void }) {
  return (
    <div style={{
      position: "fixed", top: 16, left: "50%", transform: "translateX(-50%)",
      zIndex: 9999,
      background: "#FACC15", border: "2.5px solid #111", boxShadow: "5px 5px 0 #111",
      padding: "14px 24px",
      display: "flex", alignItems: "center", gap: 14,
      animation: "fadein 0.2s ease-out",
      maxWidth: "92vw",
    }}>
      <CheckCircle size={20} color="#111" />
      <div>
        <div style={{ fontWeight: 900, fontSize: 14, color: "#111" }}>Order #{orderId} placed!</div>
        <div style={{ fontSize: 11, color: "#555" }}>Track it in <a href="/dashboard" style={{ color: "#2563EB", fontWeight: 800 }}>My Orders</a></div>
      </div>
      <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#111", padding: 0 }}>
        <X size={14} />
      </button>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ComparePage() {
  const params   = new URLSearchParams(window.location.search);
  const initQ    = params.get("q") ?? "";

  // Location state — NO hardcoded fallback. null = not yet known.
  const [userLoc,    setUserLoc]    = useState<UserLocation | null>(null);
  const [locStatus,  setLocStatus]  = useState<"loading" | "granted" | "denied" | "manual">("loading");
  const [showLocModal, setShowLocModal] = useState(false);
  const [manualInput,  setManualInput]  = useState("");
  const [manualError,  setManualError]  = useState("");

  // Search state
  const [inputVal,   setInputVal]   = useState(initQ);
  const [query,      setQuery]      = useState(initQ);
  const [result,     setResult]     = useState<SearchResult | null>(null);
  const [searching,  setSearching]  = useState(false);

  // Map state
  const [mapReady,   setMapReady]   = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [routeTarget,setRouteTarget]= useState<Pharmacy | null>(null);

  // Checkout state
  const [checkoutState, setCheckoutState] = useState<CheckoutState | null>(null);
  const [successOrderId, setSuccessOrderId] = useState<number | null>(null);

  // AI state
  const [aiRec,      setAiRec]      = useState<AIRecommendation | null>(null);
  const [filterMode, setFilterMode] = useState<FilterMode>("ai");

  // ── 1. Detect location ──
  useEffect(() => {
    // Try stored location first
    try {
      const stored = localStorage.getItem("medfetch_user_location");
      if (stored) {
        const loc = JSON.parse(stored) as UserLocation;
        boot(loc.lat, loc.lng, loc.city, "manual");
        return;
      }
    } catch {}

    if (!navigator.geolocation) {
      setLocStatus("denied");
      setShowLocModal(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      pos => {
        const { latitude: lat, longitude: lng } = pos.coords;
        fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`)
          .then(r => r.json())
          .then((d: any) => {
            const city = d.address?.city || d.address?.town || d.address?.suburb || d.address?.county || "Your Location";
            boot(lat, lng, city, "granted");
          })
          .catch(() => boot(lat, lng, "Your Location", "granted"));
      },
      () => {
        // Permission denied — show blocking modal, NO bangalore fallback
        setLocStatus("denied");
        setShowLocModal(true);
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  }, []);

  function boot(lat: number, lng: number, city: string, status: "granted" | "denied" | "manual") {
    const loc = { lat, lng, city };
    setUserLoc(loc);
    setLocStatus(status);
    localStorage.setItem("medfetch_user_location", JSON.stringify(loc));
    setTimeout(() => setMapReady(true), 300);
    if (initQ) doSearch(initQ, lat, lng);
  }

  async function handleManualLocation() {
    const val = manualInput.trim();
    if (!val) return;
    setManualError("");

    // Check if lat,lng pair
    const coordMatch = val.match(/^(-?\d+\.?\d*)\s*,\s*(-?\d+\.?\d*)$/);
    if (coordMatch) {
      const lat = parseFloat(coordMatch[1]);
      const lng = parseFloat(coordMatch[2]);
      try {
        const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
        const d: any = await r.json();
        const city = d.address?.city || d.address?.town || d.address?.suburb || d.address?.county || "Your Location";
        boot(lat, lng, city, "manual");
        setShowLocModal(false);
      } catch {
        boot(lat, lng, "Your Location", "manual");
        setShowLocModal(false);
      }
      return;
    }

    // City name — forward geocode
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(val)}&limit=1`);
      const results: any[] = await r.json();
      if (!results.length) { setManualError("City not found. Try a different name or enter coordinates."); return; }
      const { lat, lon, display_name } = results[0];
      const city = val; // use what user typed
      boot(parseFloat(lat), parseFloat(lon), city, "manual");
      setShowLocModal(false);
    } catch {
      setManualError("Network error. Try again.");
    }
  }

  function handleRetryGeo() {
    setLocStatus("loading");
    setShowLocModal(false);
    navigator.geolocation?.getCurrentPosition(
      pos => {
        const { latitude: lat, longitude: lng } = pos.coords;
        fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`)
          .then(r => r.json())
          .then((d: any) => {
            const city = d.address?.city || d.address?.town || d.address?.suburb || d.address?.county || "Your Location";
            boot(lat, lng, city, "granted");
          })
          .catch(() => boot(lat, lng, "Your Location", "granted"));
      },
      () => { setLocStatus("denied"); setShowLocModal(true); },
      { timeout: 8000, enableHighAccuracy: true }
    );
  }

  // ── 2. Search ──
  async function doSearch(q: string, lat?: number, lng?: number) {
    if (!q.trim()) return;
    const useLat = lat ?? userLoc?.lat;
    const useLng = lng ?? userLoc?.lng;
    if (!useLat || !useLng) { setShowLocModal(true); return; }
    setQuery(q);
    setSearching(true);
    setResult(null);
    setRouteTarget(null);

    try {
      const cityName = encodeURIComponent(userLoc?.city ?? "Nearby");
      const dynRes = await fetch(`/api/compare/dynamic?q=${encodeURIComponent(q)}&lat=${useLat}&lng=${useLng}&city=${cityName}`);
      const data: any = await dynRes.json();
      const pharmacies: Pharmacy[] = (data.pharmacies ?? []).map((p: any, i: number) => ({
        id: p.id ?? i + 1,
        pharmacyName:    p.pharmacyName  ?? p.name ?? "Pharmacy",
        pharmacyType:    p.pharmacyType  ?? "retail",
        pharmacyRating:  p.pharmacyRating ?? p.rating ?? 4.0,
        pharmacyLogo:    p.pharmacyLogo  ?? p.logo ?? "generic",
        pharmacyAddress: p.pharmacyAddress ?? p.address ?? "",
        openNow:         p.openNow !== false,
        lat:             p.lat ?? useLat,
        lng:             p.lng ?? useLng,
        price:           p.price ?? 0,
        distance:        p.distance ?? haversine(useLat, useLng, p.lat ?? useLat, p.lng ?? useLng),
        deliveryEta:     p.deliveryEta ?? "—",
        availability:    Boolean(p.availability),
        isBestDeal:      p.isBestDeal ?? false,
        savingsFromMax:  p.savingsFromMax ?? 0,
        // Partner fields
        isPartner:       p.isPartner ?? false,
        stock:           p.stock,
        medicineName:    p.medicineName,
        genericName:     p.genericName,
        dosage:          p.dosage,
        mrp:             p.mrp,
      }));

      // Run AI scoring
      const rec = scorePharmacies(pharmacies);
      setAiRec(rec);
      setFilterMode("ai");

      setResult({
        query: q,
        pharmacies,
        minPrice:     data.minPrice ?? 0,
        maxPrice:     data.maxPrice ?? 0,
        totalSavings: data.totalSavings ?? 0,
        knowledge:    data.knowledge ?? null,
      });
      if (pharmacies.length > 0) setSelectedId(pharmacies[0].id);
    } catch (e) {
      console.error(e);
    } finally {
      setSearching(false);
    }
  }

  const handleViewRoute = (p: Pharmacy) => {
    setRouteTarget(prev => prev?.id === p.id ? null : p);
    setSelectedId(p.id);
  };

  const handleBuy = (p: Pharmacy, qty: number) => {
    setCheckoutState({
      pharmacy: p,
      qty,
      medicineName: p.medicineName ?? query,
    });
  };

  return (
    <div style={{ background: "#F4F4F2", minHeight: "100vh", paddingTop: 64 }}>

      {/* ── Location modal (blocks usage when no location) ── */}
      {showLocModal && (
        <div style={{
          position: "fixed", inset: 0, zIndex: 9999,
          background: "rgba(0,0,0,0.75)", display: "flex",
          alignItems: "center", justifyContent: "center", padding: 24,
        }}>
          <div style={{
            background: "#fff", border: "2.5px solid #111",
            boxShadow: "8px 8px 0 #111", maxWidth: 440, width: "100%",
            padding: "36px 32px", fontFamily: "inherit",
          }}>
            <div style={{ fontSize: 36, marginBottom: 16 }}>📍</div>
            <h2 style={{ fontSize: 20, fontWeight: 900, color: "#111", letterSpacing: "-0.03em", marginBottom: 10 }}>
              Location access required
            </h2>
            <p style={{ fontSize: 13, color: "#555", lineHeight: 1.65, marginBottom: 24 }}>
              Location access is required to find nearby medicine stores and compare pharmacy prices around you.
            </p>

            <button
              onClick={handleRetryGeo}
              style={{
                width: "100%", padding: "13px 20px", background: "#FACC15",
                border: "2.5px solid #111", fontSize: 13, fontWeight: 800,
                cursor: "pointer", fontFamily: "inherit", color: "#111",
                boxShadow: "3px 3px 0 #111", marginBottom: 12,
                display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
              }}
            >
              <Navigation size={14} /> Allow Location Again
            </button>

            <div style={{ borderTop: "1.5px solid #eee", paddingTop: 16, marginBottom: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#999", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>
                Or enter location manually
              </div>
              <input
                value={manualInput}
                onChange={e => { setManualInput(e.target.value); setManualError(""); }}
                onKeyDown={e => e.key === "Enter" && handleManualLocation()}
                placeholder="City name or lat, lng  (e.g. Mangalore or 12.91, 74.85)"
                style={{
                  width: "100%", padding: "11px 12px", border: "2.5px solid #111",
                  fontSize: 13, fontFamily: "inherit", outline: "none",
                  boxSizing: "border-box", marginBottom: 8,
                  background: manualError ? "#FFF1F1" : "#fff",
                }}
                autoFocus
              />
              {manualError && <div style={{ fontSize: 11, color: "#EF4444", fontWeight: 600, marginBottom: 8 }}>{manualError}</div>}
              <button
                onClick={handleManualLocation}
                disabled={!manualInput.trim()}
                style={{
                  width: "100%", padding: "11px 20px", background: manualInput.trim() ? "#111" : "#eee",
                  border: "2.5px solid #111", fontSize: 13, fontWeight: 800,
                  cursor: manualInput.trim() ? "pointer" : "not-allowed", fontFamily: "inherit",
                  color: manualInput.trim() ? "#fff" : "#999",
                }}
              >
                Use This Location
              </button>
            </div>
            <div style={{ fontSize: 10, color: "#aaa", textAlign: "center" }}>
              Your location is stored locally and never shared.
            </div>
          </div>
        </div>
      )}

      {/* ── Sticky header ── */}
      <section style={{
        position: "sticky", top: 64, zIndex: 40,
        background: "#F4F4F2", borderBottom: "2.5px solid #111",
        paddingTop: 0,
      }}>
        <div style={{ maxWidth: 1280, margin: "0 auto", padding: "18px 28px 14px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
            {/* Title + location */}
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <div style={{
                  display: "flex", alignItems: "center", gap: 6,
                  padding: "4px 10px", border: "2px solid #111",
                  background: locStatus === "granted" ? "#DCFCE7" : locStatus === "loading" ? "#FEF3C7" : locStatus === "manual" ? "#EFF6FF" : "#FEE2E2",
                  fontSize: 11, fontWeight: 700, color: "#111",
                }}>
                  {locStatus === "loading" ? (
                    <><Loader size={11} style={{ animation: "spin 1s linear infinite" }} /> Detecting location…</>
                  ) : locStatus === "granted" ? (
                    <><div style={{ width: 8, height: 8, background: "#22C55E", borderRadius: "50%", animation: "livepulse 2s ease infinite" }} /> 📍 Live · {userLoc?.city}</>
                  ) : locStatus === "manual" ? (
                    <><MapPin size={11} /> 📍 {userLoc?.city} <button onClick={() => setShowLocModal(true)} style={{ marginLeft: 6, fontSize: 10, background: "none", border: "1px solid #111", cursor: "pointer", padding: "1px 5px", fontFamily: "inherit", fontWeight: 700 }}>Change</button></>
                  ) : (
                    <><MapPin size={11} /> <button onClick={() => setShowLocModal(true)} style={{ fontSize: 11, background: "none", border: "none", cursor: "pointer", fontWeight: 700, fontFamily: "inherit", color: "#B91C1C" }}>Set your location</button></>
                  )}
                </div>
              </div>
              <h1 style={{ fontSize: "clamp(20px,3vw,30px)", fontWeight: 900, color: "#111", letterSpacing: "-0.04em", lineHeight: 1.1 }}>
                Compare nearby pharmacies
              </h1>
            </div>

            {/* Search bar */}
            <div style={{ display: "flex", border: "2.5px solid #111", boxShadow: "4px 4px 0 #111", overflow: "hidden", background: "#fff" }}>
              <div style={{ padding: "0 12px", display: "flex", alignItems: "center", borderRight: "2px solid #eee" }}>
                <Search size={14} color="#999" />
              </div>
              <input
                value={inputVal}
                onChange={e => setInputVal(e.target.value)}
                onKeyDown={e => e.key === "Enter" && doSearch(inputVal)}
                placeholder="Search medicine (e.g. Paracetamol)..."
                style={{
                  flex: 1, border: "none", background: "transparent",
                  fontSize: 13, color: "#111", outline: "none",
                  padding: "11px 12px", fontFamily: "inherit", fontWeight: 500,
                  minWidth: 200,
                }}
              />
              <button
                onClick={() => doSearch(inputVal)}
                style={{
                  padding: "11px 20px", background: "#111", color: "#fff",
                  border: "none", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
                }}
                onMouseOver={e => (e.currentTarget as HTMLElement).style.background = "#333"}
                onMouseOut={e => (e.currentTarget as HTMLElement).style.background = "#111"}
              >
                {searching ? <Loader size={13} style={{ animation: "spin 1s linear infinite" }} /> : "Compare"}
              </button>
            </div>
          </div>

          {/* Suggestions */}
          {!result && !searching && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 12, flexWrap: "wrap" }}>
              <span style={{ fontSize: 10, fontWeight: 700, color: "#999", letterSpacing: "0.08em", textTransform: "uppercase" }}>Try:</span>
              {SUGGESTIONS.map(s => (
                <button key={s} onClick={() => { setInputVal(s); doSearch(s); }}
                  style={{ padding: "4px 10px", fontSize: 11, fontWeight: 600, color: "#111", background: "#fff", border: "2px solid #111", cursor: "pointer", fontFamily: "inherit" }}
                  onMouseOver={e => (e.currentTarget as HTMLElement).style.background = "#FACC15"}
                  onMouseOut={e => (e.currentTarget as HTMLElement).style.background = "#fff"}
                >{s}</button>
              ))}
            </div>
          )}

          {/* Stats bar */}
          {result && !searching && (
            <div style={{ display: "flex", gap: 10, marginTop: 12, flexWrap: "wrap" }}>
              {[
                { label: "Searching for", value: `"${result.query}"`, color: "#111" },
                { label: "Best price", value: `₹${result.minPrice}`, color: "#00C853" },
                { label: "You save up to", value: `₹${result.totalSavings}`, color: "#2563EB" },
                { label: "Pharmacies", value: `${result.pharmacies.length} nearby`, color: "#111" },
                ...(result.pharmacies.filter(p => p.isPartner).length > 0
                  ? [{ label: "Live inventory", value: `${result.pharmacies.filter(p => p.isPartner).length} partner${result.pharmacies.filter(p => p.isPartner).length > 1 ? "s" : ""}`, color: "#7C3AED" }]
                  : []),
                ...(routeTarget ? [{ label: "Route", value: `${routeTarget.pharmacyName.split(" ")[0]} · ${routeTarget.distance} km`, color: "#2563EB" }] : []),
              ].map(s => (
                <div key={s.label} style={{
                  padding: "5px 12px", border: `2px solid ${s.color === "#7C3AED" ? "#7C3AED" : "#111"}`,
                  background: s.color === "#7C3AED" ? "#F5F3FF" : "#fff",
                  boxShadow: "2px 2px 0 #111",
                  display: "flex", alignItems: "center", gap: 7,
                }}>
                  <span style={{ fontSize: 10, fontWeight: 600, color: "#777", textTransform: "uppercase", letterSpacing: "0.06em" }}>{s.label}</span>
                  <span style={{ fontSize: 13, fontWeight: 900, color: s.color }}>{s.value}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── Map + cards split ── */}
      <div style={{
        display: "grid",
        gridTemplateColumns: "1fr 400px",
        height: "calc(100vh - 200px)",
        borderBottom: "2.5px solid #111",
      }}>

        {/* Map pane */}
        <div style={{ position: "relative", borderRight: "2.5px solid #111" }}>
          {!mapReady ? (
            <div style={{
              height: "100%", display: "flex", flexDirection: "column",
              alignItems: "center", justifyContent: "center",
              background: "#EBF2FF", gap: 14,
            }}>
              <div style={{ fontSize: 44 }}>🗺️</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#2563EB", display: "flex", alignItems: "center", gap: 8 }}>
                <Loader size={15} style={{ animation: "spin 1s linear infinite" }} />
                {locStatus === "loading" ? "Detecting your location…" : "Loading map…"}
              </div>
              <div style={{ fontSize: 12, color: "#999" }}>Finding pharmacies near you</div>
            </div>
          ) : (
            <LeafletMap
              pharmacies={result?.pharmacies ?? []}
              selectedId={selectedId}
              routeTarget={routeTarget}
              userLoc={userLoc ?? { lat: 20.5937, lng: 78.9629, city: "India" }}
              onSelect={id => { setSelectedId(id); setRouteTarget(null); }}
            />
          )}

          {/* Location overlay */}
          <div style={{ position: "absolute", bottom: 16, left: 16, zIndex: 999, display: "flex", flexDirection: "column", gap: 8, pointerEvents: "none" }}>
            <div style={{
              padding: "8px 14px", background: "#fff", border: "2.5px solid #111",
              boxShadow: "3px 3px 0 #111", fontSize: 11, fontWeight: 700, color: "#111",
              display: "flex", alignItems: "center", gap: 6,
            }}>
              <div style={{ width: 10, height: 10, background: "#2563EB", borderRadius: "50%", border: "2px solid #fff", boxShadow: "0 0 0 2px #2563EB66" }} />
              You are here · {userLoc?.city ?? "—"}
              {locStatus === "granted" && <span style={{ fontSize: 9, color: "#22C55E", fontWeight: 900 }}>LIVE</span>}
            </div>
            {routeTarget && (
              <div style={{
                padding: "8px 14px", background: "#2563EB", border: "2.5px solid #111",
                boxShadow: "3px 3px 0 #111", fontSize: 11, fontWeight: 700, color: "#fff",
                display: "flex", alignItems: "center", gap: 6, animation: "fadein 0.3s ease",
              }}>
                <Route size={12} />
                {routeTarget.pharmacyName} · {routeTarget.distance} km · {routeTarget.deliveryEta}
              </div>
            )}
          </div>

          {/* Empty state overlay when no search yet */}
          {mapReady && !result && !searching && (
            <div style={{
              position: "absolute", top: "50%", left: "50%",
              transform: "translate(-50%,-50%)",
              zIndex: 500, pointerEvents: "none",
              padding: "20px 28px", background: "#fff",
              border: "2.5px solid #111", boxShadow: "5px 5px 0 #111",
              textAlign: "center",
            }}>
              <Search size={24} color="#111" style={{ marginBottom: 10 }} />
              <div style={{ fontSize: 14, fontWeight: 800, color: "#111" }}>Search a medicine above</div>
              <div style={{ fontSize: 12, color: "#777", marginTop: 4 }}>Pharmacies near you will appear on the map</div>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div style={{ overflowY: "auto", background: "#F4F4F2" }}>
          <div style={{
            padding: "14px 18px", borderBottom: "2px solid #111",
            background: "#fff", position: "sticky", top: 0, zIndex: 10,
          }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: "#111", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              {result ? `${result.pharmacies.length} Pharmacies Found` : "Nearby Pharmacies"}
            </div>
            <div style={{ fontSize: 11, color: "#777", marginTop: 2 }}>
              {result
                ? `AI-ranked · within ${Math.max(...(result.pharmacies.map(p => p.distance) ?? [5]))} km`
                : "Search a medicine to compare prices"}
            </div>
          </div>

          {/* Filter Bar — shown only when we have results */}
          {result && (
            <FilterBar
              active={filterMode}
              onChange={setFilterMode}
              pharmacyCount={result.pharmacies.length}
            />
          )}

          <div style={{ padding: "12px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
            {searching ? (
              <>
                <div style={{ padding: "12px 16px", border: "2px solid #e5e7eb", background: "#f9f9f9", fontSize: 12, color: "#777", display: "flex", alignItems: "center", gap: 8 }}>
                  <Loader size={13} style={{ animation: "spin 1s linear infinite" }} />
                  Finding nearby pharmacies…
                </div>
                {[1,2,3,4,5].map(i => <SkeletonCard key={i} />)}
              </>
            ) : result ? (() => {
              const sorted = applySortFilter(result.pharmacies, aiRec?.ranked ?? null, filterMode);
              return (
                <>
                  {/* AI Recommendation Card — only in AI mode */}
                  {filterMode === "ai" && aiRec && (
                    <AIRecommendationCard
                      rec={aiRec}
                      onSelect={id => { setSelectedId(id); setRouteTarget(null); }}
                      onRoute={handleViewRoute}
                      onBuy={handleBuy}
                      query={query}
                    />
                  )}
                  {/* All pharmacy cards */}
                  {sorted.map((p, i) => (
                    <PharmacyCard
                      key={p.id}
                      p={p}
                      rank={i}
                      isSelected={selectedId === p.id}
                      isRouteActive={routeTarget?.id === p.id}
                      onSelect={id => { setSelectedId(id); setRouteTarget(null); }}
                      onRoute={handleViewRoute}
                      onBuy={handleBuy}
                    />
                  ))}
                </>
              );
            })() : (
              <div style={{
                padding: "32px 20px", textAlign: "center",
                border: "2.5px dashed #ddd", background: "#fff",
              }}>
                <MapPin size={28} color="#ccc" style={{ marginBottom: 12 }} />
                <div style={{ fontSize: 14, fontWeight: 700, color: "#aaa" }}>
                  {locStatus === "loading" ? "Detecting location…" : "Search a medicine to see nearby pharmacy prices"}
                </div>
              </div>
            )}
          </div>

          {/* Generic vs Branded note */}
          {result?.knowledge && (
            <div style={{ padding: "0 14px 20px" }}>
              <div style={{
                padding: "14px 16px", border: "2.5px solid #111",
                background: "#FFFBEB", boxShadow: "3px 3px 0 #111",
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  <Pill size={13} color="#111" />
                  <span style={{ fontSize: 12, fontWeight: 800, color: "#111" }}>{result.knowledge.salt}</span>
                  <span style={{ fontSize: 10, padding: "2px 6px", background: "#111", color: "#FACC15", fontWeight: 700 }}>{result.knowledge.category}</span>
                </div>
                <div style={{ fontSize: 11, color: "#555", marginBottom: 6 }}>
                  Generic from <strong style={{ color: "#00C853" }}>₹{result.knowledge.genericMrp}</strong> vs branded at <strong>₹{result.knowledge.brandMrp}</strong>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {result.knowledge.brands?.slice(0, 4).map((b: string) => (
                    <span key={b} style={{ fontSize: 10, padding: "2px 7px", border: "1.5px solid #ccc", color: "#555", fontWeight: 600 }}>{b}</span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <style>{`
        @keyframes spin       { from { transform:rotate(0deg) }    to { transform:rotate(360deg) } }
        @keyframes fadein     { from { opacity:0;transform:translateY(4px) } to { opacity:1;transform:none } }
        @keyframes livepulse  { 0%,100% { opacity:1 } 50% { opacity:0.4 } }
        @keyframes routepulse { 0%,100% { box-shadow:0 0 0 3px rgba(37,99,235,0.4) } 50% { box-shadow:0 0 0 7px rgba(37,99,235,0.1) } }
        @media (max-width:768px) {
          .map-sidebar-grid { grid-template-columns:1fr!important }
        }
      `}</style>

      {/* ── Checkout modal ── */}
      {checkoutState && (
        <CheckoutModal
          state={checkoutState}
          onClose={() => setCheckoutState(null)}
          onSuccess={(id) => {
            setCheckoutState(null);
            setSuccessOrderId(id);
            setTimeout(() => setSuccessOrderId(null), 6000);
          }}
        />
      )}

      {/* ── Order success banner ── */}
      {successOrderId && (
        <OrderSuccessBanner
          orderId={successOrderId}
          onClose={() => setSuccessOrderId(null)}
        />
      )}
    </div>
  );
}
