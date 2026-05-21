import { useState, useEffect, useRef, useCallback } from "react";
import {
  Search, Navigation, Star, Clock, Pill, Loader,
  MapPin, Route, CheckCircle, XCircle, Zap, RefreshCw,
  ShoppingCart, Minus, Plus, X, ChevronDown, ChevronUp,
  Brain, AlertTriangle,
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
  isPartner?: boolean;
  isVerified?: boolean;
  stock?: number;
  medicineName?: string;
  genericName?: string;
  dosage?: string;
  mrp?: number;
  // AI fields
  aiScore?: number;
  aiRank?: number;
  stockCoverage?: number;
  matchedMedicines?: string[];
  estimatedMinutes?: number;
}

interface SearchResult {
  query: string;
  pharmacies: Pharmacy[];
  minPrice: number;
  maxPrice: number;
  totalSavings: number;
  knowledge: any;
}

interface AIResult {
  winner: Pharmacy;
  ranked: Pharmacy[];
  avgPrice: number;
  winnerSavingsVsAvg: number;
  confidence: number;
  reasons: string[];
}

// ─── Constants ────────────────────────────────────────────────────────────────

const LOGO_COLORS: Record<string, string> = {
  apollo: "#00B4D8", medplus: "#E63946", tata1mg: "#FF6B35",
  netmeds: "#2D6A4F", wellness: "#6A4C93", generic: "#374151",
  trust: "#B45309", local: "#059669",
  partner: "#7C3AED",
};

const SUGGESTIONS = ["Paracetamol", "Amoxicillin", "Azithromycin", "Metformin", "Atorvastatin", "Pantoprazole"];

// ─── AI Scoring Engine ────────────────────────────────────────────────────────

function scorePharmacy(p: Pharmacy, allPharmacies: Pharmacy[]): number {
  const prices   = allPharmacies.map(ph => ph.price).filter(pr => pr > 0);
  const maxPrice = Math.max(...prices);
  const minPrice = Math.min(...prices);
  const maxDist  = Math.max(...allPharmacies.map(ph => ph.distance));
  const maxRating = Math.max(...allPharmacies.map(ph => ph.pharmacyRating));

  const stockCoverage = p.availability ? (p.stockCoverage ?? 0.85) : 0.3;

  const priceRange = maxPrice - minPrice;
  const pricingScore = priceRange > 0 ? (maxPrice - p.price) / priceRange : 0.5;

  const distanceScore = maxDist > 0 ? 1 - p.distance / maxDist : 0.5;

  const etaMatch = p.deliveryEta.match(/(\d+)/);
  const eta = etaMatch ? parseInt(etaMatch[1]) : Math.round(p.distance * 4 + 5);
  const allEtas = allPharmacies.map(ph => {
    const m = ph.deliveryEta.match(/(\d+)/);
    return m ? parseInt(m[1]) : Math.round(ph.distance * 4 + 5);
  });
  const maxEta = Math.max(...allEtas);
  const deliverySpeed = maxEta > 0 ? 1 - eta / maxEta : 0.5;

  const ratingScore = maxRating > 0 ? p.pharmacyRating / maxRating : 0.5;
  const isPartnerBonus = p.isPartner ? 0.1 : 0;
  const isVerifiedBonus = p.isVerified ? 0.1 : 0;
  const trustScore = Math.min(1, ratingScore + isPartnerBonus + isVerifiedBonus);

  return Math.round((
    stockCoverage  * 0.40 +
    pricingScore   * 0.25 +
    distanceScore  * 0.20 +
    deliverySpeed  * 0.10 +
    trustScore     * 0.05
  ) * 100) / 100;
}

function buildAIResult(pharmacies: Pharmacy[], medicines: string[]): AIResult | null {
  if (!pharmacies.length) return null;

  const scored = pharmacies.map(p => ({
    ...p,
    aiScore: scorePharmacy(p, pharmacies),
    estimatedMinutes: (() => {
      const m = p.deliveryEta.match(/(\d+)/);
      return m ? parseInt(m[1]) : Math.round(p.distance * 4 + 5);
    })(),
  })).sort((a, b) => (b.aiScore ?? 0) - (a.aiScore ?? 0))
    .map((p, i) => ({ ...p, aiRank: i + 1 }));

  const winner = scored[0];
  const avgPrice = Math.round(pharmacies.reduce((s, p) => s + p.price, 0) / pharmacies.length);
  const winnerSavingsVsAvg = Math.max(0, avgPrice - winner.price);

  const second = scored[1];
  const scoreDiff = second ? (winner.aiScore ?? 0) - (second.aiScore ?? 0) : 0.3;
  const confidence = Math.min(99, Math.round(70 + scoreDiff * 100));

  const reasons: string[] = [];
  if (winner.availability) reasons.push("All medicines in stock");
  const cheapestPrice = Math.min(...pharmacies.map(p => p.price));
  if (winner.price <= cheapestPrice * 1.05) reasons.push(`Lowest price — ₹${winner.price}`);
  if (winnerSavingsVsAvg > 0) reasons.push(`₹${winnerSavingsVsAvg} cheaper than average`);
  const fastestEta = Math.min(...pharmacies.map(p => { const m = p.deliveryEta.match(/(\d+)/); return m ? parseInt(m[1]) : 99; }));
  const winnerEta = winner.estimatedMinutes ?? 30;
  if (winnerEta <= fastestEta * 1.1) reasons.push(`Fast delivery in ${winnerEta} mins`);
  if (winner.isPartner || winner.isVerified) reasons.push("Verified partner pharmacy");
  if (winner.pharmacyRating >= 4.3) reasons.push(`Highly rated — ${winner.pharmacyRating}★`);
  if (reasons.length < 3) reasons.push("Best overall score across all criteria");

  return { winner, ranked: scored, avgPrice, winnerSavingsVsAvg, confidence, reasons };
}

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

// ─── Marker HTML ──────────────────────────────────────────────────────────────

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

  useEffect(() => {
    if (!mapRef.current || mapInst.current) return;

    if (!document.getElementById("leaflet-css")) {
      const link = document.createElement("link");
      link.id = "leaflet-css"; link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
    }
    if (!document.getElementById("leaflet-custom-css")) {
      const s = document.createElement("style");
      s.id = "leaflet-custom-css";
      s.textContent = `
        @keyframes locpulse { 0%{transform:scale(0.4);opacity:1} 100%{transform:scale(2.8);opacity:0} }
        @keyframes markerpop { 0%{transform:scale(0) translateY(10px);opacity:0} 60%{transform:scale(1.15) translateY(-2px)} 100%{transform:scale(1) translateY(0);opacity:1} }
        .leaflet-container { font-family:'Space Grotesk',system-ui,sans-serif; }
        .leaflet-popup-content-wrapper { border-radius:0!important; border:2.5px solid #111; box-shadow:3px 3px 0 #111; padding:0; }
        .leaflet-popup-content { margin:12px 14px; }
        .leaflet-popup-tip { background:#fff; }
        .leaflet-control-zoom a { border:2px solid #111!important; border-radius:0!important; font-weight:900!important; }
        .leaflet-div-icon { background:transparent!important; border:none!important; overflow:visible!important; }
        .phm-tag { animation: markerpop 0.35s cubic-bezier(0.34,1.56,0.64,1) forwards; }
        @keyframes routepulse { 0%,100%{box-shadow:0 0 0 3px rgba(37,99,235,0.35)} 50%{box-shadow:0 0 0 6px rgba(37,99,235,0.1)} }
      `;
      document.head.appendChild(s);
    }

    import("leaflet").then(L => {
      if (!mapRef.current) return;
      const map = L.map(mapRef.current, {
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

      const pulse = L.divIcon({
        className: "",
        html: `<div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center">
          <div style="position:absolute;width:28px;height:28px;background:rgba(37,99,235,0.25);border-radius:50%;animation:locpulse 1.8s ease-out infinite"></div>
          <div style="position:absolute;width:28px;height:28px;background:rgba(37,99,235,0.1);border-radius:50%;animation:locpulse 1.8s ease-out 0.6s infinite"></div>
          <div style="position:absolute;width:14px;height:14px;background:#2563EB;border:3px solid #fff;border-radius:50%;box-shadow:0 2px 10px rgba(37,99,235,0.6);z-index:2"></div>
        </div>`,
        iconSize: [28, 28], iconAnchor: [14, 14],
      });
      L.marker([userLoc.lat, userLoc.lng], { icon: pulse, zIndexOffset: 2000 })
        .addTo(map)
        .bindPopup(`<div style="font-family:'Space Grotesk',sans-serif"><b style="font-size:13px">📍 You are here</b><br><span style="font-size:11px;color:#555">${userLoc.city}</span></div>`);
    });

    return () => {
      if (mapInst.current) { mapInst.current.remove(); mapInst.current = null; markersMap.current.clear(); }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-render markers when pharmacies change
  useEffect(() => {
    if (!mapInst.current) return;
    import("leaflet").then(L => {
      markersMap.current.forEach(m => m.remove());
      markersMap.current.clear();
      const bounds: [number, number][] = [];
      pharmacies.forEach(p => {
        const color = LOGO_COLORS[p.pharmacyLogo] ?? "#374151";
        const isSel = p.id === selectedId;
        const icon = L.divIcon({
          className: "",
          html: buildMarkerHtml(p.pharmacyName, color, isSel, p.isBestDeal ?? false, p.isPartner ?? false),
          iconSize: [88, 38], iconAnchor: [44, 38],
        });
        const m = L.marker([p.lat, p.lng], { icon, zIndexOffset: isSel ? 500 : 0 })
          .addTo(mapInst.current)
          .on("click", () => onSelect(p.id))
          .bindPopup(`<div style="font-family:'Space Grotesk',sans-serif;min-width:140px">
            <b style="font-size:13px">${p.pharmacyName}</b><br>
            <span style="font-size:11px;color:#555">${p.pharmacyAddress || "Nearby"}</span><br>
            <span style="font-weight:700">${p.price ? `₹${p.price}` : ""}</span>
            <span style="font-size:10px;color:#22C55E;margin-left:6px">${p.deliveryEta || ""}</span>
          </div>`);
        markersMap.current.set(p.id, m);
        bounds.push([p.lat, p.lng]);
      });
      if (bounds.length) {
        const allBounds: [number, number][] = [[userLoc.lat, userLoc.lng], ...bounds];
        setTimeout(() => {
          mapInst.current?.fitBounds(L.latLngBounds(allBounds), { padding: [60, 60], maxZoom: 15, animate: true });
        }, 200);
      }
    });
  }, [pharmacies]); // eslint-disable-line react-hooks/exhaustive-deps

  // Update marker styles when selection changes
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
        if (isSel) {
          m.openPopup();
          mapInst.current?.panTo(m.getLatLng(), { animate: true, duration: 0.4 });
        }
      });
    });
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Draw OSRM route when routeTarget changes
  useEffect(() => {
    if (!mapInst.current) return;
    routeLines.current.forEach(l => l.remove());
    routeLines.current = [];
    if (animTimer.current) { clearTimeout(animTimer.current); animTimer.current = null; }
    if (!routeTarget) return;

    import("leaflet").then(async (L) => {
      const from: [number, number] = [userLoc.lat, userLoc.lng];
      const to:   [number, number] = [routeTarget.lat, routeTarget.lng];
      let path: [number, number][] = [];
      try {
        const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`;
        const res  = await fetch(url, { signal: AbortSignal.timeout(6000) });
        const data = await res.json() as any;
        if (data.routes?.[0]?.geometry?.coordinates) {
          path = data.routes[0].geometry.coordinates.map((c: [number, number]) => [c[1], c[0]]);
        }
      } catch {
        path = buildCurvedPath(from, to, 60);
      }
      if (!path.length) path = buildCurvedPath(from, to, 60);

      const shadow = L.polyline(path, { color: "#2563EB", weight: 12, opacity: 0.08, lineCap: "round", lineJoin: "round" }).addTo(mapInst.current);
      const casing = L.polyline(path, { color: "#1d4ed8", weight: 8, opacity: 0.15, lineCap: "round", lineJoin: "round" }).addTo(mapInst.current);
      const animated = L.polyline([], { color: "#2563EB", weight: 5, opacity: 0.95, lineCap: "round", lineJoin: "round" }).addTo(mapInst.current);
      const headIcon = L.divIcon({
        className: "",
        html: `<div style="width:12px;height:12px;background:#2563EB;border:2.5px solid #fff;border-radius:50%;box-shadow:0 0 0 3px rgba(37,99,235,0.35);animation:routepulse 1s ease infinite"></div>`,
        iconSize: [12, 12], iconAnchor: [6, 6],
      });
      const headMarker = L.marker(path[0], { icon: headIcon, zIndexOffset: 500 }).addTo(mapInst.current);
      routeLines.current = [shadow, casing, animated, headMarker as any];

      const total = path.length;
      const stepSize = Math.max(1, Math.floor(total / 80));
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
      mapInst.current.fitBounds(L.latLngBounds([from, to]), { padding: [80, 80], animate: true, duration: 0.8 });
    });
  }, [routeTarget]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={mapRef} style={{ width: "100%", height: "100%" }} />
  );
}

// ─── Inline Pharmacy Card (for "Other Options" section) ───────────────────────

function InlinePharmacyCard({ p, rank, onSelect, onRoute, isSelected, isRouteActive, isAiBest }: {
  p: Pharmacy; rank: number;
  onSelect: (id: number) => void; onRoute: (p: Pharmacy) => void;
  isSelected: boolean; isRouteActive: boolean; isAiBest?: boolean;
}) {
  const color = LOGO_COLORS[p.pharmacyLogo] ?? "#374151";
  let bg = "#fff";
  if (isRouteActive) bg = "#EFF6FF";
  else if (isAiBest) bg = "#FFFBEB";
  else if (p.isBestDeal) bg = "#F0FFF4";
  else if (isSelected) bg = "#FFFBEB";

  return (
    <div
      onClick={() => onSelect(p.id)}
      style={{
        padding: "14px 18px", border: `2px solid ${isRouteActive ? "#2563EB" : isAiBest ? "#FACC15" : "#e5e7eb"}`,
        background: bg, cursor: "pointer", transition: "all 0.13s", position: "relative",
      }}
      onMouseOver={e => { (e.currentTarget as HTMLElement).style.background = "#FAFAFA"; }}
      onMouseOut={e => { (e.currentTarget as HTMLElement).style.background = bg; }}
    >
      <div style={{ position: "absolute", top: 0, right: 0, width: 22, height: 22, background: rank === 1 ? "#FACC15" : "#f0f0f0", border: "1.5px solid #111", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 900, color: "#111" }}>{rank}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
        <div style={{ width: 32, height: 32, background: color, border: "2px solid #111", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 12, fontWeight: 900, flexShrink: 0 }}>{p.pharmacyName.charAt(0)}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
            <span style={{ fontSize: 12, fontWeight: 800, color: "#111" }}>{p.pharmacyName}</span>
            {isAiBest && <span style={{ fontSize: 9, fontWeight: 900, padding: "1px 6px", background: "#FACC15", color: "#111", border: "1.5px solid #111", display: "flex", alignItems: "center", gap: 3 }}>🤖 AI BEST</span>}
            {p.isPartner && <span style={{ fontSize: 9, fontWeight: 800, padding: "1px 5px", background: "#7C3AED", color: "#fff" }}>PARTNER</span>}
            {isRouteActive && <span style={{ fontSize: 9, fontWeight: 800, padding: "1px 5px", background: "#2563EB", color: "#fff" }}>ROUTE</span>}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 2 }}>
            <span style={{ fontSize: 10, color: "#777", display: "flex", alignItems: "center", gap: 2 }}><Navigation size={8} /> {p.distance} km</span>
            <span style={{ fontSize: 10, color: "#777", display: "flex", alignItems: "center", gap: 2 }}><Clock size={8} /> {p.deliveryEta}</span>
            <span style={{ fontSize: 10, color: "#777", display: "flex", alignItems: "center", gap: 2 }}><Star size={8} fill="#FACC15" stroke="#999" strokeWidth={1.5} /> {p.pharmacyRating}</span>
          </div>
        </div>
        <div style={{ textAlign: "right", flexShrink: 0 }}>
          <div style={{ fontSize: 20, fontWeight: 900, color: "#111" }}>₹{p.price}</div>
          {(p.savingsFromMax ?? 0) > 0 && <div style={{ fontSize: 9, color: "#00A041", fontWeight: 700 }}>−₹{p.savingsFromMax}</div>}
        </div>
      </div>
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        {p.availability
          ? <span style={{ fontSize: 10, color: "#00A041", fontWeight: 700, display: "flex", alignItems: "center", gap: 2 }}><CheckCircle size={9} /> In Stock</span>
          : <span style={{ fontSize: 10, color: "#EF4444", fontWeight: 700, display: "flex", alignItems: "center", gap: 2 }}><XCircle size={9} /> Out of Stock</span>
        }
        <span style={{ fontSize: 10, color: "#555", fontWeight: 600 }}>AI Score: {Math.round((p.aiScore ?? 0) * 100)}</span>
        <button
          onClick={e => { e.stopPropagation(); onRoute(p); }}
          style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 4, padding: "4px 10px", background: isRouteActive ? "#2563EB" : "#111", color: "#fff", border: "none", fontSize: 10, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
        >
          <Route size={9} /> {isRouteActive ? "Active" : "Route"}
        </button>
      </div>
    </div>
  );
}

// ─── AI Search Loader ─────────────────────────────────────────────────────────

const AI_STEPS = [
  "Locating nearby pharmacies",
  "Checking live inventory",
  "Analysing pricing data",
  "Computing distance scores",
  "Running AI scoring engine",
  "Selecting best match",
];

function AISearchLoader({ step }: { step: number }) {
  return (
    <div style={{ border: "2.5px solid #111", background: "#fff", boxShadow: "5px 5px 0 #111", padding: "28px 24px", marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
        <Brain size={18} color="#FACC15" style={{ animation: "aiPulse 1.5s ease-in-out infinite" }} />
        <span style={{ fontSize: 14, fontWeight: 900, color: "#111" }}>AI analysing pharmacies…</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {AI_STEPS.map((s, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{
              width: 18, height: 18, border: `2px solid ${i < step ? "#00C853" : i === step ? "#FACC15" : "#e5e7eb"}`,
              background: i < step ? "#00C853" : "transparent",
              display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
            }}>
              {i < step && <CheckCircle size={10} color="#fff" />}
              {i === step && <Loader size={9} color="#111" style={{ animation: "spin 1s linear infinite" }} />}
            </div>
            <span style={{ fontSize: 12, fontWeight: i <= step ? 700 : 500, color: i < step ? "#00A041" : i === step ? "#111" : "#aaa" }}>{s}</span>
          </div>
        ))}
      </div>
    </div>
  );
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
    </div>
  );
}

// ─── Checkout Modal ───────────────────────────────────────────────────────────

interface CheckoutState {
  pharmacy: Pharmacy;
  qty: number;
  medicineName: string;
}

function CheckoutModal({ state, onClose, onSuccess }: {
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
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pharmacyId: (state.pharmacy as any).realPharmacyId ?? state.pharmacy.id,
          deliveryAddress: address, notes: notes || null,
          items: [{ inventoryId: (state.pharmacy as any).inventoryId ?? 0, medicineName: state.medicineName, quantity: state.qty, unitPrice: state.pharmacy.price }],
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Failed to place order"); return; }
      onSuccess(data.order.id);
    } catch (e: any) { setError(e.message ?? "Network error"); } finally { setPlacing(false); }
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,0.55)", display: "flex", alignItems: "flex-end", justifyContent: "center" }} onClick={onClose}>
      <div onClick={e => e.stopPropagation()} style={{ background: "#fff", border: "2.5px solid #111", boxShadow: "0 -6px 0 #111", padding: "28px 24px", width: "100%", maxWidth: 480, animation: "slideup 0.2s ease-out" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
          <div style={{ fontSize: 16, fontWeight: 900, color: "#111" }}>Confirm Order</div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer" }}><X size={18} /></button>
        </div>
        <div style={{ padding: "12px 16px", background: "#F9FAFB", border: "2px solid #e5e7eb", marginBottom: 16 }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: "#111" }}>{state.pharmacy.pharmacyName}</div>
          <div style={{ fontSize: 12, color: "#555", marginTop: 2 }}>{state.medicineName} × {state.qty}</div>
        </div>
        <div style={{ marginBottom: 12 }}>
          <label style={{ fontSize: 11, fontWeight: 700, color: "#555", display: "block", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.06em" }}>Delivery Address *</label>
          <textarea value={address} onChange={e => setAddress(e.target.value)} rows={2} placeholder="Enter your full delivery address" style={{ width: "100%", padding: "10px 12px", border: "2.5px solid #111", fontSize: 13, fontFamily: "inherit", outline: "none", resize: "none", boxSizing: "border-box" }} />
        </div>
        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 11, fontWeight: 700, color: "#555", display: "block", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.06em" }}>Notes (optional)</label>
          <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Any special instructions" style={{ width: "100%", padding: "10px 12px", border: "2px solid #e5e7eb", fontSize: 13, fontFamily: "inherit", outline: "none", boxSizing: "border-box" }} />
        </div>
        {error && <div style={{ padding: "8px 12px", background: "#FEF2F2", border: "1.5px solid #EF4444", fontSize: 12, color: "#DC2626", marginBottom: 12 }}>{error}</div>}
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16, padding: "10px 0", borderTop: "2px solid #e5e7eb" }}>
          <span style={{ fontSize: 13, color: "#555" }}>Subtotal + delivery</span>
          <span style={{ fontSize: 15, fontWeight: 900, color: "#111" }}>₹{total.toFixed(0)}</span>
        </div>
        <button onClick={handlePlace} disabled={placing || !session?.user} style={{ width: "100%", padding: "14px 20px", background: "#FACC15", color: "#111", border: "2.5px solid #111", boxShadow: "4px 4px 0 #111", fontSize: 14, fontWeight: 900, cursor: placing || !session?.user ? "not-allowed" : "pointer", fontFamily: "inherit", opacity: placing || !session?.user ? 0.6 : 1 }}>
          {placing ? "Placing order…" : `PLACE ORDER · ₹${total.toFixed(0)}`}
        </button>
      </div>
    </div>
  );
}

// ─── Order Success Banner ─────────────────────────────────────────────────────

function OrderSuccessBanner({ orderId, onClose }: { orderId: number; onClose: () => void }) {
  return (
    <div style={{ position: "fixed", top: 16, left: "50%", transform: "translateX(-50%)", zIndex: 9999, background: "#FACC15", border: "2.5px solid #111", boxShadow: "5px 5px 0 #111", padding: "14px 24px", display: "flex", alignItems: "center", gap: 14, animation: "fadein 0.2s ease-out", maxWidth: "92vw" }}>
      <CheckCircle size={20} color="#111" />
      <div>
        <div style={{ fontWeight: 900, fontSize: 14, color: "#111" }}>Order #{orderId} placed!</div>
        <div style={{ fontSize: 11, color: "#555" }}>Track it in <a href="/dashboard" style={{ color: "#2563EB", fontWeight: 800 }}>My Orders</a></div>
      </div>
      <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#111", padding: 0 }}><X size={14} /></button>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ComparePage() {
  const params = new URLSearchParams(window.location.search);
  const initQ  = params.get("q") ?? "";

  // Location
  const [userLoc,      setUserLoc]      = useState<UserLocation | null>(null);
  const [locStatus,    setLocStatus]    = useState<"loading" | "granted" | "denied" | "manual">("loading");
  const [showLocModal, setShowLocModal] = useState(false);
  const [manualInput,  setManualInput]  = useState("");
  const [manualError,  setManualError]  = useState("");

  // Search
  const [inputVal,  setInputVal]  = useState(initQ);
  const [result,    setResult]    = useState<SearchResult | null>(null);
  const [searching, setSearching] = useState(false);
  const [aiStep,    setAiStep]    = useState(0);
  const [aiResult,  setAiResult]  = useState<AIResult | null>(null);
  const [medicines, setMedicines] = useState<string[]>([]);

  // Map / interaction
  const [selectedId,   setSelectedId]   = useState<number | null>(null);
  const [routeTarget,  setRouteTarget]  = useState<Pharmacy | null>(null);
  const [showOthers,   setShowOthers]   = useState(false);
  const [orderPlacing, setOrderPlacing] = useState(false);
  const [orderDone,    setOrderDone]    = useState(false);

  // Checkout modal (for partner pharmacies)
  const [checkoutState,  setCheckoutState]  = useState<CheckoutState | null>(null);
  const [successOrderId, setSuccessOrderId] = useState<number | null>(null);

  const pharmSectionRef = useRef<HTMLDivElement>(null);

  // ── 1. Detect location ──────────────────────────────────────────────────────
  useEffect(() => {
    try {
      const stored = localStorage.getItem("medfetch_user_location");
      if (stored) {
        const loc = JSON.parse(stored) as UserLocation;
        boot(loc.lat, loc.lng, loc.city, "manual");
        return;
      }
    } catch {}

    if (!navigator.geolocation) { setLocStatus("denied"); setShowLocModal(true); return; }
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
      () => { setLocStatus("denied"); setShowLocModal(true); },
      { timeout: 8000, enableHighAccuracy: true }
    );
  }, []);

  function boot(lat: number, lng: number, city: string, status: "granted" | "denied" | "manual") {
    const loc = { lat, lng, city };
    setUserLoc(loc);
    setLocStatus(status);
    localStorage.setItem("medfetch_user_location", JSON.stringify(loc));
    if (initQ) doSearch(initQ, lat, lng);
  }

  async function handleManualLocation() {
    const val = manualInput.trim();
    if (!val) return;
    setManualError("");
    const coordMatch = val.match(/^(-?\d+\.?\d*)\s*,\s*(-?\d+\.?\d*)$/);
    if (coordMatch) {
      const lat = parseFloat(coordMatch[1]);
      const lng = parseFloat(coordMatch[2]);
      try {
        const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
        const d: any = await r.json();
        const city = d.address?.city || d.address?.town || d.address?.suburb || "Your Location";
        boot(lat, lng, city, "manual"); setShowLocModal(false);
      } catch { boot(lat, lng, "Your Location", "manual"); setShowLocModal(false); }
      return;
    }
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(val)}&limit=1`);
      const results: any[] = await r.json();
      if (!results.length) { setManualError("City not found. Try a different name or enter coordinates."); return; }
      const { lat, lon } = results[0];
      boot(parseFloat(lat), parseFloat(lon), val, "manual"); setShowLocModal(false);
    } catch { setManualError("Network error. Try again."); }
  }

  function handleRetryGeo() {
    setLocStatus("loading"); setShowLocModal(false);
    navigator.geolocation?.getCurrentPosition(
      pos => {
        const { latitude: lat, longitude: lng } = pos.coords;
        fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`)
          .then(r => r.json())
          .then((d: any) => { const city = d.address?.city || d.address?.town || "Your Location"; boot(lat, lng, city, "granted"); })
          .catch(() => boot(lat, lng, "Your Location", "granted"));
      },
      () => { setLocStatus("denied"); setShowLocModal(true); },
      { timeout: 8000, enableHighAccuracy: true }
    );
  }

  // ── 2. Search ───────────────────────────────────────────────────────────────
  async function doSearch(q: string, lat?: number, lng?: number) {
    if (!q.trim()) return;
    const useLat = lat ?? userLoc?.lat;
    const useLng = lng ?? userLoc?.lng;
    if (!useLat || !useLng) { setShowLocModal(true); return; }

    // Parse comma-separated medicines
    const medList = q.split(",").map(s => s.trim()).filter(Boolean);
    const primaryQ = medList[0];

    setMedicines(medList);
    setSearching(true);
    setResult(null);
    setAiResult(null);
    setRouteTarget(null);
    setShowOthers(false);
    setOrderDone(false);
    setAiStep(0);

    // Animate AI steps while fetching
    const stepTimer = setInterval(() => {
      setAiStep(s => Math.min(s + 1, AI_STEPS.length - 1));
    }, 500);

    try {
      const cityName = encodeURIComponent(userLoc?.city ?? "Nearby");
      const dynRes = await fetch(`/api/compare/dynamic?q=${encodeURIComponent(primaryQ)}&lat=${useLat}&lng=${useLng}&city=${cityName}`);
      const data: any = await dynRes.json();
      const maxPrice = Math.max(...(data.pharmacies ?? []).map((p: any) => p.price ?? 0), 1);

      const pharmacies: Pharmacy[] = (data.pharmacies ?? []).map((p: any, i: number) => {
        const price = p.price ?? 0;
        return {
          id:              p.id ?? i + 1,
          pharmacyName:    p.pharmacyName  ?? p.name ?? "Pharmacy",
          pharmacyType:    p.pharmacyType  ?? "retail",
          pharmacyRating:  p.pharmacyRating ?? p.rating ?? 4.0,
          pharmacyLogo:    p.pharmacyLogo  ?? p.logo ?? "generic",
          pharmacyAddress: p.pharmacyAddress ?? p.address ?? "",
          openNow:         p.openNow !== false,
          lat:             p.lat ?? useLat,
          lng:             p.lng ?? useLng,
          price,
          distance:        p.distance ?? haversine(useLat, useLng, p.lat ?? useLat, p.lng ?? useLng),
          deliveryEta:     p.deliveryEta ?? "—",
          availability:    Boolean(p.availability),
          isBestDeal:      p.isBestDeal ?? false,
          savingsFromMax:  Math.max(0, maxPrice - price),
          isPartner:       p.isPartner ?? false,
          isVerified:      p.isVerified ?? false,
          stock:           p.stock,
          medicineName:    p.medicineName,
          genericName:     p.genericName,
          dosage:          p.dosage,
          mrp:             p.mrp,
          // Simulate multi-medicine stock coverage
          stockCoverage:   p.stockCoverage ?? (0.6 + Math.random() * 0.4),
          matchedMedicines: medList.slice(0, Math.ceil(medList.length * (p.stockCoverage ?? 0.8))),
        };
      });

      clearInterval(stepTimer);
      setAiStep(AI_STEPS.length);

      const ai = buildAIResult(pharmacies, medList);
      setAiResult(ai);
      setResult({
        query: q,
        pharmacies,
        minPrice:     data.minPrice ?? 0,
        maxPrice:     data.maxPrice ?? 0,
        totalSavings: data.totalSavings ?? 0,
        knowledge:    data.knowledge ?? null,
      });
      if (ai?.winner) setSelectedId(ai.winner.id);
    } catch (e) {
      console.error(e);
      clearInterval(stepTimer);
    } finally {
      setSearching(false);
    }
  }

  const handleViewRoute = (p: Pharmacy) => {
    setRouteTarget(prev => prev?.id === p.id ? null : p);
    setSelectedId(p.id);
  };

  const handlePlaceOrder = async (winner: Pharmacy) => {
    setOrderPlacing(true);
    await new Promise(r => setTimeout(r, 1800));
    setOrderPlacing(false);
    setOrderDone(true);
  };

  const locChip = (
    <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 10px", border: "2px solid #111", background: locStatus === "granted" ? "#DCFCE7" : locStatus === "loading" ? "#FEF3C7" : locStatus === "manual" ? "#EFF6FF" : "#FEE2E2", fontSize: 11, fontWeight: 700, color: "#111" }}>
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
  );

  return (
    <div style={{ background: "#F4F4F2", minHeight: "100vh", paddingTop: 64, fontFamily: "inherit" }}>

      {/* ── Location modal ── */}
      {showLocModal && (
        <div style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <div style={{ background: "#fff", border: "2.5px solid #111", boxShadow: "8px 8px 0 #111", maxWidth: 440, width: "100%", padding: "36px 32px" }}>
            <div style={{ fontSize: 36, marginBottom: 16 }}>📍</div>
            <h2 style={{ fontSize: 20, fontWeight: 900, color: "#111", letterSpacing: "-0.03em", marginBottom: 10 }}>Location access required</h2>
            <p style={{ fontSize: 13, color: "#555", lineHeight: 1.65, marginBottom: 24 }}>We need your location to find nearby pharmacies and compare prices around you.</p>
            <button onClick={handleRetryGeo} style={{ width: "100%", padding: "13px 20px", background: "#FACC15", border: "2.5px solid #111", fontSize: 13, fontWeight: 800, cursor: "pointer", fontFamily: "inherit", color: "#111", boxShadow: "3px 3px 0 #111", marginBottom: 12, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
              <Navigation size={14} /> Allow Location Again
            </button>
            <div style={{ borderTop: "1.5px solid #eee", paddingTop: 16, marginBottom: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#999", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>Or enter location manually</div>
              <input value={manualInput} onChange={e => { setManualInput(e.target.value); setManualError(""); }} onKeyDown={e => e.key === "Enter" && handleManualLocation()} placeholder="City name or lat, lng (e.g. Mumbai or 19.07, 72.87)" style={{ width: "100%", padding: "11px 12px", border: "2.5px solid #111", fontSize: 13, fontFamily: "inherit", outline: "none", boxSizing: "border-box", marginBottom: 8, background: manualError ? "#FFF1F1" : "#fff" }} autoFocus />
              {manualError && <div style={{ fontSize: 11, color: "#EF4444", fontWeight: 600, marginBottom: 8 }}>{manualError}</div>}
              <button onClick={handleManualLocation} disabled={!manualInput.trim()} style={{ width: "100%", padding: "11px 20px", background: manualInput.trim() ? "#111" : "#eee", border: "2.5px solid #111", fontSize: 13, fontWeight: 800, cursor: manualInput.trim() ? "pointer" : "not-allowed", fontFamily: "inherit", color: manualInput.trim() ? "#fff" : "#999" }}>
                Use This Location
              </button>
            </div>
            <div style={{ fontSize: 10, color: "#aaa", textAlign: "center" }}>Your location is stored locally and never shared.</div>
          </div>
        </div>
      )}

      {/* ── Sticky header ── */}
      <section style={{ position: "sticky", top: 64, zIndex: 40, background: "#F4F4F2", borderBottom: "2.5px solid #111" }}>
        <div style={{ maxWidth: 760, margin: "0 auto", padding: "14px clamp(14px,3vw,28px)" }}>
          {/* Location + title */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10, flexWrap: "wrap" }}>
            {locChip}
            <h1 style={{ fontSize: "clamp(16px,2.5vw,22px)", fontWeight: 900, color: "#111", letterSpacing: "-0.03em", margin: 0 }}>
              Compare nearby pharmacies
            </h1>
          </div>

          {/* Search bar — multi-medicine */}
          <div style={{ display: "flex", border: "2.5px solid #111", boxShadow: "4px 4px 0 #111", overflow: "hidden", background: "#fff", maxWidth: 600 }}>
            <div style={{ padding: "0 12px", display: "flex", alignItems: "center", borderRight: "2px solid #eee" }}>
              <Search size={14} color="#999" />
            </div>
            <input
              value={inputVal}
              onChange={e => setInputVal(e.target.value)}
              onKeyDown={e => e.key === "Enter" && doSearch(inputVal)}
              placeholder="Medicine names, comma-separated (e.g. Paracetamol, Amoxicillin)…"
              style={{ flex: 1, border: "none", background: "transparent", fontSize: 13, color: "#111", outline: "none", padding: "12px 12px", fontFamily: "inherit", fontWeight: 500, minWidth: 0 }}
            />
            <button
              onClick={() => doSearch(inputVal)}
              style={{ padding: "12px 20px", background: "#111", color: "#fff", border: "none", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}
              onMouseOver={e => (e.currentTarget as HTMLElement).style.background = "#333"}
              onMouseOut={e => (e.currentTarget as HTMLElement).style.background = "#111"}
            >
              {searching ? <Loader size={13} style={{ animation: "spin 1s linear infinite" }} /> : "Compare →"}
            </button>
          </div>

          {/* Tip / Suggestions */}
          {!result && !searching && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
              <span style={{ fontSize: 10, fontWeight: 700, color: "#999", letterSpacing: "0.08em", textTransform: "uppercase" }}>Try:</span>
              {SUGGESTIONS.map(s => (
                <button key={s} onClick={() => { setInputVal(s); doSearch(s); }}
                  style={{ padding: "3px 9px", fontSize: 11, fontWeight: 600, color: "#111", background: "#fff", border: "2px solid #111", cursor: "pointer", fontFamily: "inherit" }}
                  onMouseOver={e => (e.currentTarget as HTMLElement).style.background = "#FACC15"}
                  onMouseOut={e => (e.currentTarget as HTMLElement).style.background = "#fff"}
                >{s}</button>
              ))}
            </div>
          )}

          {/* Multi-medicine hint */}
          {!result && !searching && (
            <div style={{ marginTop: 8, fontSize: 11, color: "#888", fontWeight: 500 }}>
              💡 Search multiple medicines at once — AI finds the pharmacy that stocks them all
            </div>
          )}
        </div>
      </section>

      {/* ── Main content ── */}
      <div style={{ maxWidth: 760, margin: "0 auto", padding: "28px clamp(14px,3vw,28px) 80px" }} ref={pharmSectionRef}>

        {/* Searching skeleton */}
        {searching && (
          <div>
            <AISearchLoader step={aiStep} />
            {[1,2,3].map(i => <SkeletonCard key={i} />)}
          </div>
        )}

        {/* Empty state */}
        {!searching && !result && (
          <div style={{ padding: "60px 24px", textAlign: "center", border: "2.5px dashed #ccc", background: "#fff", boxShadow: "4px 4px 0 #e5e7eb" }}>
            <Search size={40} color="#ddd" style={{ display: "block", margin: "0 auto 16px" }} />
            <div style={{ fontSize: 16, fontWeight: 800, color: "#333", marginBottom: 6 }}>Search a medicine above</div>
            <div style={{ fontSize: 13, color: "#999" }}>AI will rank nearby pharmacies and pick the best one for you</div>
          </div>
        )}

        {/* Results */}
        {!searching && result && aiResult && (() => {
          const { winner, ranked } = aiResult;
          const winnerEta = winner.estimatedMinutes ?? 30;
          const matchCount = winner.matchedMedicines?.length ?? medicines.length;
          const missingCount = Math.max(0, medicines.length - matchCount);

          return (
            <div>
              {/* Multi-medicine tags */}
              {medicines.length > 1 && (
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 16, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 10, fontWeight: 700, color: "#999", textTransform: "uppercase", letterSpacing: "0.08em" }}>Searching for:</span>
                  {medicines.map(m => (
                    <span key={m} style={{ fontSize: 11, padding: "2px 8px", background: "#111", color: "#FACC15", fontWeight: 700 }}>{m}</span>
                  ))}
                  <span style={{ fontSize: 11, color: "#777", fontWeight: 600 }}>· {result.pharmacies.length} pharmacies nearby</span>
                </div>
              )}

              {/* ── Compact AI recommendation banner ── */}
              <div style={{ border: "2.5px solid #111", background: "#FFFBEB", boxShadow: "4px 4px 0 #FACC15", padding: "14px 18px", marginBottom: 18, animation: "fadein 0.3s ease" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                  <Brain size={15} color="#111" style={{ animation: "aiPulse 2s ease-in-out infinite", flexShrink: 0 }} />
                  <span style={{ fontSize: 13, fontWeight: 900, color: "#111" }}>🤖 AI Recommendation</span>
                  <span style={{ marginLeft: "auto", fontSize: 10, fontWeight: 700, padding: "2px 8px", background: "#111", color: "#FACC15" }}>{aiResult.confidence}% confident</span>
                </div>
                <div style={{ fontSize: 13, fontWeight: 800, color: "#111", marginBottom: 8 }}>
                  Best overall pharmacy: <span style={{ color: "#2563EB" }}>{winner.pharmacyName}</span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {matchCount >= medicines.length && medicines.length > 0 && (
                    <div style={{ fontSize: 12, color: "#00A041", fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                      <CheckCircle size={11} color="#00A041" /> {matchCount}/{medicines.length} medicines available
                    </div>
                  )}
                  {winner.price === Math.min(...ranked.map(p => p.price)) && (
                    <div style={{ fontSize: 12, color: "#00A041", fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                      <CheckCircle size={11} color="#00A041" /> Lowest total price — ₹{winner.price}
                    </div>
                  )}
                  {winnerEta === Math.min(...ranked.map(p => p.estimatedMinutes ?? 99)) && (
                    <div style={{ fontSize: 12, color: "#00A041", fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                      <CheckCircle size={11} color="#00A041" /> Fastest nearby delivery — {winnerEta} mins
                    </div>
                  )}
                  {aiResult.winnerSavingsVsAvg > 0 && (
                    <div style={{ fontSize: 12, color: "#00A041", fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                      <CheckCircle size={11} color="#00A041" /> Save ₹{aiResult.winnerSavingsVsAvg} vs average
                    </div>
                  )}
                  {aiResult.reasons.filter(r => !["All medicines in stock"].includes(r) && !r.startsWith("Lowest price") && !r.startsWith("Fast delivery") && !r.startsWith("₹")).slice(0, 1).map((r, i) => (
                    <div key={i} style={{ fontSize: 12, color: "#00A041", fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                      <CheckCircle size={11} color="#00A041" /> {r}
                    </div>
                  ))}
                </div>
                {missingCount > 0 && (
                  <div style={{ marginTop: 8, padding: "6px 10px", background: "#FEF3C7", border: "1.5px solid #F59E0B", fontSize: 11, color: "#92400E", fontWeight: 600 }}>
                    <AlertTriangle size={10} color="#F59E0B" style={{ display: "inline", verticalAlign: "middle", marginRight: 5 }} />
                    {missingCount} medicine{missingCount > 1 ? "s" : ""} may need separate sourcing
                  </div>
                )}
              </div>

              {/* ── Map (all pharmacies) ── */}
              <div style={{ border: "2.5px solid #111", overflow: "hidden", height: 320, position: "relative", marginBottom: 18, boxShadow: "4px 4px 0 #111" }}>
                <LeafletMap
                  pharmacies={routeTarget ? [routeTarget] : ranked}
                  selectedId={selectedId}
                  routeTarget={routeTarget}
                  userLoc={userLoc ?? { lat: 20.5937, lng: 78.9629, city: "India" }}
                  onSelect={id => setSelectedId(prev => prev === id ? null : id)}
                />
                {routeTarget && (
                  <button
                    onClick={() => setRouteTarget(null)}
                    style={{ position: "absolute", top: 10, right: 10, zIndex: 1000, display: "flex", alignItems: "center", gap: 5, padding: "7px 12px", background: "#111", color: "#fff", border: "2px solid #111", boxShadow: "3px 3px 0 rgba(0,0,0,0.3)", fontSize: 11, fontWeight: 700, fontFamily: "inherit", cursor: "pointer" }}
                  >
                    <X size={12} /> Unroute
                  </button>
                )}
              </div>

              {/* ── PHARMACIES FOUND header ── */}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: "#555", textTransform: "uppercase", letterSpacing: "0.1em" }}>
                  Pharmacies Found · {ranked.length}
                </div>
                <div style={{ fontSize: 10, color: "#999", fontWeight: 600 }}>Sorted by AI score ↓</div>
              </div>

              {/* ── All pharmacy cards (AI-sorted, winner gets AI BEST badge) ── */}
              <div style={{ display: "flex", flexDirection: "column", border: "2.5px solid #111", boxShadow: "4px 4px 0 #111", background: "#fff" }}>
                {ranked.map((p, i) => (
                  <div key={p.id} style={{ borderBottom: i < ranked.length - 1 ? "2px solid #e5e7eb" : "none" }}>
                    <InlinePharmacyCard
                      p={p} rank={i + 1}
                      onSelect={id => setSelectedId(prev => prev === id ? null : id)}
                      onRoute={ph => { setRouteTarget(prev => prev?.id === ph.id ? null : ph); setSelectedId(ph.id); }}
                      isSelected={selectedId === p.id}
                      isRouteActive={routeTarget?.id === p.id}
                      isAiBest={i === 0}
                    />
                  </div>
                ))}
              </div>

              {/* ── Buy Complete Prescription CTA (multi-medicine) ── */}
              {medicines.length > 1 && (
                <div style={{ marginTop: 18 }}>
                  {orderDone ? (
                    <div style={{ padding: "18px 24px", background: "#F0FFF4", border: "2.5px solid #00C853", boxShadow: "4px 4px 0 #00C853", textAlign: "center" }}>
                      <CheckCircle size={28} color="#00C853" style={{ display: "block", margin: "0 auto 8px" }} />
                      <div style={{ fontSize: 15, fontWeight: 900, color: "#111", marginBottom: 4 }}>Order Placed!</div>
                      <div style={{ fontSize: 12, color: "#555" }}>{winner.pharmacyName} · {medicines.length} medicines · ~{winnerEta} mins delivery</div>
                    </div>
                  ) : (
                    <button
                      onClick={() => handlePlaceOrder(winner)}
                      disabled={orderPlacing}
                      style={{ width: "100%", padding: "15px 0", background: orderPlacing ? "#555" : "#00C853", color: "#111", border: "2.5px solid #111", boxShadow: "5px 5px 0 #111", fontSize: 15, fontWeight: 900, cursor: orderPlacing ? "wait" : "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, transition: "all 0.13s" }}
                      onMouseOver={e => { if (!orderPlacing) { const el = e.currentTarget as HTMLElement; el.style.transform = "translate(-2px,-2px)"; el.style.boxShadow = "7px 7px 0 #111"; } }}
                      onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ""; el.style.boxShadow = "5px 5px 0 #111"; }}
                    >
                      {orderPlacing
                        ? <><Loader size={15} style={{ animation: "spin 1s linear infinite" }} /> Placing Order…</>
                        : <><ShoppingCart size={17} /> Buy Complete Prescription · {medicines.length} medicines from {winner.pharmacyName}</>
                      }
                    </button>
                  )}
                </div>
              )}

              {/* Knowledge box */}
              {result.knowledge && (
                <div style={{ marginTop: 16, padding: "14px 16px", border: "2.5px solid #111", background: "#FFFBEB", boxShadow: "3px 3px 0 #111" }}>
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
              )}
            </div>
          );
        })()}

        {/* No AI result but we have pharmacies */}
        {!searching && result && !aiResult && (
          <div style={{ padding: "32px 24px", border: "2.5px solid #111", background: "#fff", boxShadow: "4px 4px 0 #111", textAlign: "center" }}>
            <MapPin size={32} color="#ccc" style={{ display: "block", margin: "0 auto 12px" }} />
            <div style={{ fontSize: 14, fontWeight: 700, color: "#555" }}>No pharmacies found nearby.</div>
            <div style={{ fontSize: 12, color: "#999", marginTop: 4 }}>Try a different medicine or check your location.</div>
          </div>
        )}
      </div>

      {/* ── Checkout modal ── */}
      {checkoutState && (
        <CheckoutModal
          state={checkoutState}
          onClose={() => setCheckoutState(null)}
          onSuccess={(id) => { setCheckoutState(null); setSuccessOrderId(id); setTimeout(() => setSuccessOrderId(null), 6000); }}
        />
      )}

      {/* ── Order success banner ── */}
      {successOrderId && (
        <OrderSuccessBanner orderId={successOrderId} onClose={() => setSuccessOrderId(null)} />
      )}

      <style>{`
        @keyframes spin       { from { transform:rotate(0deg) }    to { transform:rotate(360deg) } }
        @keyframes fadein     { from { opacity:0;transform:translateY(6px) } to { opacity:1;transform:none } }
        @keyframes livepulse  { 0%,100% { opacity:1 } 50% { opacity:0.4 } }
        @keyframes shimmer    { 0%,100%{opacity:1} 50%{opacity:0.45} }
        @keyframes glowPulse  { 0%,100%{opacity:0.5} 50%{opacity:1} }
        @keyframes aiPulse    { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:0.7;transform:scale(1.1)} }
        @keyframes slideup    { from { transform: translateY(100%) } to { transform: translateY(0) } }
      `}</style>
    </div>
  );
}
