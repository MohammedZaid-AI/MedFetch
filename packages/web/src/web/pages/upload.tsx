import { useState, useRef, useCallback, useEffect } from "react";
import {
  Upload, FileText, X, ArrowRight, Loader, CheckCircle, AlertTriangle,
  XCircle, Pill, MapPin, TrendingDown, ScanLine, Shield, Eye, Zap,
  RefreshCw, ChevronRight, Info, Navigation, Star, Clock, Route,
  Edit2, Save, ChevronDown, ChevronUp, FileSearch,
  Brain, Sparkles, Trophy, Target, Split, ShoppingCart, Package, Cpu,
  TrendingUp, Award, FlaskConical, Timer, BadgeCheck,
} from "lucide-react";
import { Link } from "wouter";
import { getToken, authClient } from "../lib/auth";

// ─── Pharmacy Types ───────────────────────────────────────────────────────────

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
  savingsPercent?: number;
  isPartner?: boolean;
  isVerified?: boolean;
  // AI scoring
  aiScore?: number;
  aiRank?: number;
  stockCoverage?: number;       // 0-1: fraction of searched medicines available
  matchedMedicines?: string[];
  missingMedicines?: string[];
  estimatedMinutes?: number;
}

// ─── AI Types ─────────────────────────────────────────────────────────────────

type AIFilterType = "best" | "cheapest" | "fastest" | "full" | "generics" | "closest";

interface AIResult {
  winner: Pharmacy;
  ranked: Pharmacy[];
  avgPrice: number;
  winnerSavingsVsAvg: number;
  confidence: number;
  reasons: string[];
  hasSplit: boolean;
  splitSuggestion?: SplitSuggestion;
  brandTotal: number;
  genericTotal: number;
  genericSavings: number;
}

interface SplitSuggestion {
  pharmacies: Array<{ pharmacy: Pharmacy; medicines: string[]; subtotal: number }>;
  total: number;
  savings: number;
}

// ─── AI Scoring Engine ────────────────────────────────────────────────────────

function scorePharmacy(
  p: Pharmacy,
  allPharmacies: Pharmacy[],
  medicines: string[],
  _userLoc: UserLocation
): number {
  const prices = allPharmacies.map(ph => ph.price).filter(pr => pr > 0);
  const maxPrice = Math.max(...prices);
  const minPrice = Math.min(...prices);
  const maxDist  = Math.max(...allPharmacies.map(ph => ph.distance));
  const maxRating = Math.max(...allPharmacies.map(ph => ph.pharmacyRating));

  // stockCoverage: seeded pharmacies don't have per-medicine data — treat availability as proxy
  const stockCoverage = p.availability ? (p.stockCoverage ?? 0.85) : 0.3;

  // pricingScore: 1 = cheapest, 0 = most expensive
  const priceRange = maxPrice - minPrice;
  const pricingScore = priceRange > 0 ? (maxPrice - p.price) / priceRange : 0.5;

  // distanceScore: 1 = closest, 0 = farthest
  const distanceScore = maxDist > 0 ? 1 - p.distance / maxDist : 0.5;

  // deliverySpeed: parse from deliveryEta or estimate from distance
  const etaMatch = p.deliveryEta.match(/(\d+)/);
  const eta = etaMatch ? parseInt(etaMatch[1]) : Math.round(p.distance * 4 + 5);
  const allEtas = allPharmacies.map(ph => {
    const m = ph.deliveryEta.match(/(\d+)/);
    return m ? parseInt(m[1]) : Math.round(ph.distance * 4 + 5);
  });
  const maxEta = Math.max(...allEtas);
  const deliverySpeed = maxEta > 0 ? 1 - eta / maxEta : 0.5;

  // trustScore
  const ratingScore = maxRating > 0 ? p.pharmacyRating / maxRating : 0.5;
  const isPartnerBonus = p.isPartner ? 0.1 : 0;
  const isVerifiedBonus = p.isVerified ? 0.1 : 0;
  const trustScore = Math.min(1, ratingScore + isPartnerBonus + isVerifiedBonus);

  // Final weighted score
  const score =
    stockCoverage  * 0.40 +
    pricingScore   * 0.25 +
    distanceScore  * 0.20 +
    deliverySpeed  * 0.10 +
    trustScore     * 0.05;

  return Math.round(score * 100) / 100;
}

function buildAIResult(
  pharmacies: Pharmacy[],
  medicines: string[],
  userLoc: UserLocation,
  brandTotal: number,
  genericTotal: number
): AIResult | null {
  if (pharmacies.length === 0) return null;

  const scored = pharmacies.map((p, _i) => ({
    ...p,
    aiScore: scorePharmacy(p, pharmacies, medicines, userLoc),
    estimatedMinutes: (() => {
      const m = p.deliveryEta.match(/(\d+)/);
      return m ? parseInt(m[1]) : Math.round(p.distance * 4 + 5);
    })(),
  })).sort((a, b) => (b.aiScore ?? 0) - (a.aiScore ?? 0))
    .map((p, i) => ({ ...p, aiRank: i + 1 }));

  const winner = scored[0];
  const avgPrice = Math.round(pharmacies.reduce((s, p) => s + p.price, 0) / pharmacies.length);
  const winnerSavingsVsAvg = Math.max(0, avgPrice - winner.price);

  // confidence: based on how much winner leads second place
  const second = scored[1];
  const scoreDiff = second ? (winner.aiScore ?? 0) - (second.aiScore ?? 0) : 0.3;
  const confidence = Math.min(99, Math.round(70 + scoreDiff * 100));

  // Reasons
  const reasons: string[] = [];
  const allInStock = pharmacies.filter(p => p.availability);
  if (winner.availability) reasons.push(`All medicines in stock`);
  const cheapestPrice = Math.min(...pharmacies.map(p => p.price));
  if (winner.price <= cheapestPrice * 1.05) reasons.push(`Lowest price — ₹${winner.price}`);
  if (winnerSavingsVsAvg > 0) reasons.push(`₹${winnerSavingsVsAvg} cheaper than average`);
  const fastestEta = Math.min(...pharmacies.map(p => { const m = p.deliveryEta.match(/(\d+)/); return m ? parseInt(m[1]) : 99; }));
  const winnerEta = winner.estimatedMinutes ?? 30;
  if (winnerEta <= fastestEta * 1.1) reasons.push(`Fast delivery in ${winnerEta} mins`);
  if (winner.isPartner || winner.isVerified) reasons.push(`Verified partner pharmacy`);
  if (winner.pharmacyRating >= 4.3) reasons.push(`Highly rated — ${winner.pharmacyRating}★`);
  if (reasons.length < 3) reasons.push(`Best overall score across all criteria`);

  // Split suggestion: check if any pharmacy has <80% coverage
  const hasSplit = medicines.length > 1 && pharmacies.every(p => !p.availability);

  let splitSuggestion: SplitSuggestion | undefined;
  if (hasSplit && scored.length >= 2) {
    const half = Math.ceil(medicines.length / 2);
    splitSuggestion = {
      pharmacies: [
        { pharmacy: scored[0], medicines: medicines.slice(0, half), subtotal: Math.round(scored[0].price * 0.6) },
        { pharmacy: scored[1], medicines: medicines.slice(half), subtotal: Math.round(scored[1].price * 0.4) },
      ],
      total: Math.round(scored[0].price * 0.6 + scored[1].price * 0.4),
      savings: Math.round((scored[0].price + scored[1].price) * 0.15),
    };
  }

  return {
    winner,
    ranked: scored,
    avgPrice,
    winnerSavingsVsAvg,
    confidence,
    reasons,
    hasSplit,
    splitSuggestion,
    brandTotal,
    genericTotal,
    genericSavings: brandTotal - genericTotal,
  };
}

// ─── Pharmacy Helpers ─────────────────────────────────────────────────────────

const LOGO_COLORS: Record<string, string> = {
  apollo: "#00B4D8", medplus: "#E63946", tata1mg: "#FF6B35",
  netmeds: "#2D6A4F", wellness: "#6A4C93", generic: "#374151",
  trust: "#B45309", local: "#059669",
};

function buildCurvedPath(from: [number, number], to: [number, number], steps = 30): [number, number][] {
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

function buildMarkerHtml(name: string, color: string, selected: boolean, best: boolean) {
  const bg   = selected ? color : "#fff";
  const text = selected ? "#fff" : color;
  const ring = selected ? `outline:3px solid ${color};outline-offset:2px;` : "";
  const shadow = selected
    ? `box-shadow:0 4px 18px ${color}55, 2px 2px 0 #111`
    : best
    ? `box-shadow:0 3px 12px #00C85355, 2px 2px 0 #111`
    : `box-shadow:2px 2px 0 #111`;
  const scale = selected ? "scale(1.18)" : "scale(1)";
  const short = name.length > 11 ? name.split(" ")[0] : name;
  const initial = name.charAt(0);
  return `
    <div class="phm-tag" style="position:relative;display:inline-flex;align-items:center;gap:5px;
      background:${bg};border:2.5px solid ${color};padding:5px 9px 5px 6px;
      font-size:11px;font-weight:800;color:${text};white-space:nowrap;
      font-family:'Space Grotesk',sans-serif;${shadow};${ring}
      transform:${scale};transform-origin:bottom center;cursor:pointer;border-radius:3px;
      transition:transform 0.15s,box-shadow 0.15s;">
      <span style="display:inline-flex;align-items:center;justify-content:center;
        width:18px;height:18px;background:${color};color:#fff;font-size:9px;font-weight:900;
        border-radius:2px;flex-shrink:0;">${initial}</span>
      <span>${short}${best ? " ★" : ""}</span>
    </div>
    <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;
      border-top:8px solid ${color};margin:0 auto;margin-top:-1px;display:block;"></div>`;
}

// ─── Inline LeafletMap ────────────────────────────────────────────────────────

function renderPharmacyMarkers(L: any, map: any, pharmacies: Pharmacy[], selectedId: number | null, markersMap: Map<number, any>, onSelect: (id: number) => void) {
  markersMap.forEach(m => m.remove());
  markersMap.clear();
  if (!pharmacies.length) return;

  const bounds: [number, number][] = [];
  pharmacies.forEach(p => {
    const color = LOGO_COLORS[p.pharmacyLogo] ?? "#374151";
    const isSel = p.id === selectedId;
    const icon = L.divIcon({
      className: "",
      html: buildMarkerHtml(p.pharmacyName, color, isSel, p.isBestDeal ?? false),
      iconSize: [100, 44],
      iconAnchor: [50, 44],
    });
    const m = L.marker([p.lat, p.lng], { icon, zIndexOffset: isSel ? 500 : 0 })
      .addTo(map)
      .on("click", () => onSelect(p.id))
      .bindPopup(`
        <div style="font-family:'Space Grotesk',sans-serif;min-width:160px">
          <div style="font-weight:800;font-size:13px;color:#111;margin-bottom:4px">${p.pharmacyName}</div>
          <div style="font-size:11px;color:#555;margin-bottom:6px">${p.pharmacyAddress || "Nearby"}</div>
          <div style="display:flex;gap:8px;align-items:center">
            <span style="font-weight:700;font-size:12px;color:#111">${p.price ? `₹${p.price}` : "Check price"}</span>
            <span style="font-size:10px;color:#22C55E;font-weight:700">${p.deliveryEta || ""}</span>
          </div>
          <div style="font-size:10px;color:#777;margin-top:3px">${p.distance ? `${p.distance} km away` : ""}</div>
        </div>
      `);
    markersMap.set(p.id, m);
    bounds.push([p.lat, p.lng]);
  });
  return bounds;
}

function InlineLeafletMap({ pharmacies, selectedId, routeTarget, userLoc, onSelect }: {
  pharmacies: Pharmacy[]; selectedId: number | null; routeTarget: Pharmacy | null;
  userLoc: UserLocation; onSelect: (id: number) => void;
}) {
  const wrapRef  = useRef<HTMLDivElement>(null);   // outer wrapper — never touched by Leaflet
  const mapRef   = useRef<HTMLDivElement>(null);   // clean div Leaflet owns
  const mapInst  = useRef<any>(null);
  const markersMap = useRef<Map<number, any>>(new Map());
  const routeLines = useRef<any[]>([]);
  const animTimer  = useRef<any>(null);
  const pharmaciesRef = useRef<Pharmacy[]>(pharmacies);
  const selectedRef   = useRef<number | null>(selectedId);

  // Keep refs in sync so the init callback can read latest values
  useEffect(() => { pharmaciesRef.current = pharmacies; }, [pharmacies]);
  useEffect(() => { selectedRef.current = selectedId; }, [selectedId]);

  // ── Init map once ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!mapRef.current || mapInst.current) return;

    // Inject Leaflet CSS if missing
    if (!document.getElementById("leaflet-css")) {
      const link = document.createElement("link");
      link.id = "leaflet-css"; link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
    }
    // Inject map style overrides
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
        maxZoom: 19,
        subdomains: ["a", "b", "c"],
      }).addTo(map);
      mapInst.current = map;

      // User location — glowing blue dot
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
        .bindPopup(`<div style="font-family:'Space Grotesk',sans-serif"><b style="font-size:13px">📍 You are here</b><br><span style="font-size:11px;color:#555">${userLoc.city}</span></div>`)
        .openPopup();

      // Render pharmacy markers if already loaded
      const ph = pharmaciesRef.current;
      if (ph.length > 0) {
        const bounds = renderPharmacyMarkers(L, map, ph, selectedRef.current, markersMap.current, onSelect);
        if (bounds && bounds.length) {
          const allBounds: [number, number][] = [[userLoc.lat, userLoc.lng], ...bounds];
          setTimeout(() => {
            map.fitBounds(L.latLngBounds(allBounds), { padding: [60, 60], maxZoom: 15, animate: true });
          }, 300);
        }
      }
    });

    return () => {
      if (mapInst.current) {
        mapInst.current.remove();
        mapInst.current = null;
        markersMap.current.clear();
      }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Re-render markers when pharmacies change ───────────────────────────────
  useEffect(() => {
    if (!mapInst.current || !pharmacies.length) return;
    import("leaflet").then(L => {
      if (!mapInst.current) return;
      const bounds = renderPharmacyMarkers(L, mapInst.current, pharmacies, selectedId, markersMap.current, onSelect);
      if (bounds && bounds.length) {
        const allBounds: [number, number][] = [[userLoc.lat, userLoc.lng], ...bounds];
        setTimeout(() => {
          mapInst.current?.fitBounds(L.latLngBounds(allBounds), { padding: [60, 60], maxZoom: 15, animate: true });
        }, 150);
      }
    });
  }, [pharmacies]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Update marker styles when selection changes ────────────────────────────
  useEffect(() => {
    if (!mapInst.current) return;
    import("leaflet").then(L => {
      markersMap.current.forEach((m, id) => {
        const p = pharmacies.find(ph => ph.id === id);
        if (!p) return;
        const color = LOGO_COLORS[p.pharmacyLogo] ?? "#374151";
        const icon = L.divIcon({
          className: "",
          html: buildMarkerHtml(p.pharmacyName, color, id === selectedId, p.isBestDeal ?? false),
          iconSize: [100, 44], iconAnchor: [50, 44],
        });
        m.setIcon(icon);
        if (id === selectedId) {
          m.openPopup();
          mapInst.current?.panTo(m.getLatLng(), { animate: true, duration: 0.4 });
        }
      });
    });
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Draw road route via OSRM when routeTarget changes ─────────────────────
  useEffect(() => {
    if (!mapInst.current) return;
    routeLines.current.forEach(l => l.remove());
    routeLines.current = [];
    if (animTimer.current) { clearTimeout(animTimer.current); animTimer.current = null; }
    if (!routeTarget) return;

    import("leaflet").then(async (L) => {
      if (!mapInst.current) return;
      const from: [number, number] = [userLoc.lat, userLoc.lng];
      const to: [number, number]   = [routeTarget.lat, routeTarget.lng];

      let path: [number, number][] = [];

      try {
        // Real road routing via OSRM public API
        const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`;
        const res  = await fetch(url, { signal: AbortSignal.timeout(6000) });
        const data = await res.json() as any;
        if (data.routes?.[0]?.geometry?.coordinates) {
          // GeoJSON is [lng, lat] — flip to [lat, lng] for Leaflet
          path = data.routes[0].geometry.coordinates.map((c: [number, number]) => [c[1], c[0]]);
        }
      } catch {
        // OSRM unavailable — fall back to curved bezier
        path = buildCurvedPath(from, to, 60);
      }

      if (!path.length) path = buildCurvedPath(from, to, 60);

      // Shadow glow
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

      const bounds = L.latLngBounds([from, to]);
      mapInst.current.fitBounds(bounds, { padding: [80, 80], animate: true, duration: 0.8 });
    });
  }, [routeTarget]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={wrapRef} style={{ width: "100%", height: "100%", position: "relative", minHeight: 420 }}>
      <div ref={mapRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
    </div>
  );
}

// ─── Inline Pharmacy Card ─────────────────────────────────────────────────────

function InlinePharmacyCard({ p, rank, onSelect, onRoute, isSelected, isRouteActive }: {
  p: Pharmacy; rank: number;
  onSelect: (id: number) => void; onRoute: (p: Pharmacy) => void;
  isSelected: boolean; isRouteActive: boolean;
}) {
  const color = LOGO_COLORS[p.pharmacyLogo] ?? "#374151";
  let bg = "#fff";
  if (isRouteActive) bg = "#EFF6FF";
  else if (p.isBestDeal) bg = "#F0FFF4";
  else if (isSelected) bg = "#FFFBEB";

  return (
    <div
      onClick={() => onSelect(p.id)}
      style={{
        padding: "16px 18px", border: `2.5px solid ${isRouteActive ? "#2563EB" : "#111"}`,
        background: bg, boxShadow: isRouteActive ? "4px 4px 0 #2563EB" : p.isBestDeal || isSelected ? "4px 4px 0 #111" : "3px 3px 0 #111",
        cursor: "pointer", transition: "all 0.13s", position: "relative",
      }}
      onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = "translate(-2px,-2px)"; el.style.boxShadow = `6px 6px 0 ${isRouteActive ? "#2563EB" : "#111"}`; }}
      onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ""; el.style.boxShadow = isRouteActive ? "4px 4px 0 #2563EB" : p.isBestDeal || isSelected ? "4px 4px 0 #111" : "3px 3px 0 #111"; }}
    >
      <div style={{ position: "absolute", top: -1, right: -1, width: 24, height: 24, border: "2px solid #111", background: rank === 0 ? "#00C853" : isRouteActive ? "#2563EB" : "#f0f0f0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 900, color: rank === 0 || isRouteActive ? "#fff" : "#666" }}>{rank + 1}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
        <div style={{ width: 36, height: 36, background: color, border: "2.5px solid #111", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 13, fontWeight: 900, flexShrink: 0 }}>{p.pharmacyName.charAt(0)}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
            <span style={{ fontSize: 13, fontWeight: 800, color: "#111" }}>{p.pharmacyName}</span>
            {p.isBestDeal && <span style={{ fontSize: 9, fontWeight: 800, padding: "2px 5px", background: "#00C853", color: "#111", border: "1.5px solid #111", textTransform: "uppercase" }}>Best</span>}
            {isRouteActive && <span style={{ fontSize: 9, fontWeight: 800, padding: "2px 5px", background: "#2563EB", color: "#fff", border: "1.5px solid #111", textTransform: "uppercase" }}>Route</span>}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 2, flexWrap: "wrap" }}>
            <span style={{ fontSize: 11, color: "#777", display: "flex", alignItems: "center", gap: 2 }}><Navigation size={9} /> {p.distance} km</span>
            <span style={{ fontSize: 11, color: "#777", display: "flex", alignItems: "center", gap: 2 }}><Clock size={9} /> {p.deliveryEta}</span>
            <span style={{ fontSize: 11, color: "#777", display: "flex", alignItems: "center", gap: 2 }}><Star size={9} fill="#FACC15" stroke="#999" strokeWidth={1.5} /> {p.pharmacyRating}</span>
          </div>
        </div>
        <div style={{ padding: "2px 7px", background: p.openNow ? "#00C853" : "#EF4444", color: "#fff", border: "2px solid #111", fontSize: 9, fontWeight: 800, flexShrink: 0 }}>{p.openNow ? "OPEN" : "CLOSED"}</div>
      </div>
      <div style={{ borderTop: "2px solid #e5e7eb", paddingTop: 10, display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
        <div>
          <div style={{ fontSize: 26, fontWeight: 900, color: p.isBestDeal ? "#00C853" : "#111", letterSpacing: "-0.04em", lineHeight: 1 }}>₹{p.price}</div>
          {(p.savingsFromMax ?? 0) > 0 && <div style={{ fontSize: 11, color: "#00A041", fontWeight: 700, marginTop: 2 }}>Save ₹{p.savingsFromMax}</div>}
        </div>
        <div style={{ display: "flex", gap: 7, alignItems: "center" }}>
          {p.availability
            ? <span style={{ fontSize: 11, color: "#00A041", fontWeight: 700, display: "flex", alignItems: "center", gap: 3 }}><CheckCircle size={10} /> In Stock</span>
            : <span style={{ fontSize: 11, color: "#EF4444", fontWeight: 700, display: "flex", alignItems: "center", gap: 3 }}><XCircle size={10} /> Out of Stock</span>
          }
          <button
            onClick={e => { e.stopPropagation(); onRoute(p); }}
            style={{ display: "flex", alignItems: "center", gap: 4, padding: "6px 12px", background: isRouteActive ? "#2563EB" : "#111", color: "#fff", border: `2px solid ${isRouteActive ? "#2563EB" : "#111"}`, fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
            onMouseOver={e => (e.currentTarget as HTMLElement).style.background = isRouteActive ? "#1d4ed8" : "#333"}
            onMouseOut={e => (e.currentTarget as HTMLElement).style.background = isRouteActive ? "#2563EB" : "#111"}
          >
            <Route size={10} /> {isRouteActive ? "Active" : "Route"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface DetectedMedicine {
  name: string;
  salt: string;
  dosage: string;
  frequency?: string;
  days?: number;
  brandPrice: number;
  genericName: string;
  genericPrice: number;
  saving: string;
  category?: string;
}

type AnalysisStatus =
  | "idle"
  | "reading"        // Reading file
  | "validating"     // Groq vision — is this a prescription?
  | "ocr"            // Extracting text
  | "parsing"        // AI medicine extraction
  | "done"           // Success
  | "invalid"        // Not a prescription
  | "no_medicines"   // Valid Rx but nothing readable
  | "error";         // Unexpected error

interface AnalysisResult {
  valid: boolean;
  reason: string;
  detectedMedicines: DetectedMedicine[];
  totalSavings: number;
  ocrText?: string;
  warning?: string;
  confidence?: number; // 0–99
}

// ─── Step config ──────────────────────────────────────────────────────────────

const STEPS = [
  { id: "reading",    label: "Preprocessing image",      icon: Eye,      pct: 12 },
  { id: "validating", label: "Validating prescription",  icon: Shield,   pct: 38 },
  { id: "ocr",        label: "EasyOCR scanning",         icon: ScanLine, pct: 68 },
  { id: "parsing",    label: "Extracting medicines",     icon: Pill,     pct: 90 },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ─── MedicineCard ─────────────────────────────────────────────────────────────

function MedicineCard({ med: initialMed, index, onUpdate }: {
  med: DetectedMedicine;
  index: number;
  onUpdate?: (idx: number, updated: DetectedMedicine) => void;
}) {
  const [med, setMed]     = useState<DetectedMedicine>(initialMed);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<DetectedMedicine>(initialMed);

  const savingNum = parseInt(med.saving);
  const color = savingNum >= 70 ? "#00C853" : savingNum >= 50 ? "#2563EB" : "#FACC15";

  const startEdit = () => {
    setDraft({ ...med });
    setEditing(true);
  };
  const saveEdit = () => {
    setMed(draft);
    setEditing(false);
    onUpdate?.(index, draft);
  };
  const cancelEdit = () => setEditing(false);

  const inputStyle: React.CSSProperties = {
    width: "100%", padding: "6px 10px",
    border: "2px solid #2563EB", background: "#fff",
    fontSize: 13, fontWeight: 700, color: "#111",
    fontFamily: "inherit", outline: "none",
    boxSizing: "border-box",
  };

  return (
    <div style={{
      border: `2.5px solid ${editing ? "#2563EB" : "#111"}`,
      background: "#fff",
      boxShadow: `4px 4px 0 ${editing ? "#2563EB" : "#111"}`,
      overflow: "hidden",
      animation: `slide-up 0.3s ease ${index * 0.08}s both`,
      transition: "border-color 0.15s, box-shadow 0.15s",
    }}>
      {/* Category header */}
      <div style={{
        padding: "5px 16px",
        background: editing ? "#2563EB" : "#111",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        transition: "background 0.15s",
      }}>
        <span style={{ fontSize: 10, fontWeight: 700, color: "#FACC15", letterSpacing: "0.08em", textTransform: "uppercase" }}>
          {med.category ?? "Medicine"}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {med.frequency && (
            <span style={{ fontSize: 10, color: "rgba(255,255,255,0.5)", fontWeight: 600 }}>
              {med.frequency}{med.days ? ` · ${med.days}d` : ""}
            </span>
          )}
          {!editing ? (
            <button
              onClick={startEdit}
              title="Edit medicine details"
              style={{
                display: "flex", alignItems: "center", gap: 4,
                padding: "2px 8px", background: "rgba(255,255,255,0.15)",
                border: "1.5px solid rgba(255,255,255,0.3)", cursor: "pointer",
                fontSize: 10, fontWeight: 700, color: "#fff", fontFamily: "inherit",
              }}
              onMouseOver={e => (e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.25)"}
              onMouseOut={e => (e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.15)"}
            >
              <Edit2 size={9} /> Edit
            </button>
          ) : (
            <div style={{ display: "flex", gap: 5 }}>
              <button
                onClick={saveEdit}
                style={{
                  display: "flex", alignItems: "center", gap: 3,
                  padding: "2px 8px", background: "#00C853",
                  border: "1.5px solid #fff", cursor: "pointer",
                  fontSize: 10, fontWeight: 800, color: "#111", fontFamily: "inherit",
                }}
              >
                <Save size={9} /> Save
              </button>
              <button
                onClick={cancelEdit}
                style={{
                  display: "flex", alignItems: "center", gap: 3,
                  padding: "2px 7px", background: "transparent",
                  border: "1.5px solid rgba(255,255,255,0.4)", cursor: "pointer",
                  fontSize: 10, fontWeight: 700, color: "#fff", fontFamily: "inherit",
                }}
              >
                <X size={9} />
              </button>
            </div>
          )}
        </div>
      </div>

      <div style={{ padding: "20px 20px 18px" }}>
        {editing ? (
          /* ── Edit Mode ── */
          <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 16 }}>
            <div className="form-grid-2">
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>Brand name</div>
                <input style={inputStyle} value={draft.name}
                  onChange={e => setDraft(d => ({ ...d, name: e.target.value }))} />
              </div>
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>Dosage</div>
                <input style={inputStyle} value={draft.dosage}
                  onChange={e => setDraft(d => ({ ...d, dosage: e.target.value }))} />
              </div>
            </div>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>Salt / Active ingredient</div>
              <input style={inputStyle} value={draft.salt}
                onChange={e => setDraft(d => ({ ...d, salt: e.target.value }))} />
            </div>
            <div className="form-grid-3">
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>Frequency</div>
                <input style={inputStyle} value={draft.frequency ?? ""}
                  onChange={e => setDraft(d => ({ ...d, frequency: e.target.value }))} />
              </div>
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>Days</div>
                <input style={inputStyle} type="number" value={draft.days ?? ""}
                  onChange={e => setDraft(d => ({ ...d, days: parseInt(e.target.value) || undefined }))} />
              </div>
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>Generic name</div>
                <input style={inputStyle} value={draft.genericName}
                  onChange={e => setDraft(d => ({ ...d, genericName: e.target.value }))} />
              </div>
            </div>
            <div style={{ padding: "8px 12px", background: "#EFF6FF", border: "1.5px solid #93C5FD", fontSize: 11, color: "#1E40AF" }}>
              <strong>Tip:</strong> Correct OCR mistakes here. Changes apply locally.
            </div>
          </div>
        ) : (
          /* ── View Mode ── */
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: "#999", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>
              Prescribed Brand
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <span style={{ fontSize: 18, fontWeight: 900, color: "#111" }}>{med.name}</span>
              <span style={{ fontSize: 12, color: "#777", fontWeight: 500 }}>{med.dosage}</span>
            </div>
            <div style={{ fontSize: 12, color: "#777", marginTop: 2 }}>{med.salt}</div>
          </div>
        )}

        {/* Price comparison */}
        <div className="generic-vs-grid" style={{
          borderTop: "2px solid #f0f0f0", paddingTop: 14,
        }}>
          {/* Brand price */}
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 10, fontWeight: 600, color: "#aaa", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>Brand MRP</div>
            <div style={{ fontSize: 26, fontWeight: 900, color: "#555", letterSpacing: "-0.03em", textDecoration: "line-through" }}>
              ₹{med.brandPrice}
            </div>
          </div>

          {/* Arrow + saving */}
          <div style={{ textAlign: "center" }}>
            <div style={{
              padding: "4px 10px",
              background: color,
              border: "2.5px solid #111",
              boxShadow: "2px 2px 0 #111",
              fontSize: 12, fontWeight: 900, color: "#111",
              whiteSpace: "nowrap",
            }}>
              {med.saving} OFF
            </div>
            <ArrowRight size={14} color="#999" style={{ margin: "4px auto 0", display: "block" }} />
          </div>

          {/* Generic price */}
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 10, fontWeight: 600, color: "#00A041", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>Generic Price</div>
            <div style={{ fontSize: 26, fontWeight: 900, color: "#00C853", letterSpacing: "-0.03em" }}>
              ₹{med.genericPrice}
            </div>
          </div>
        </div>

        {/* Generic name */}
        <div style={{
          marginTop: 14, padding: "10px 14px",
          background: "#F0FFF4", border: "2px solid #00C853",
          display: "flex", alignItems: "center", justifyContent: "space-between",
        }}>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, color: "#00A041", textTransform: "uppercase", letterSpacing: "0.06em" }}>Generic Alternative</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111", marginTop: 2 }}>{med.genericName}</div>
          </div>
          <Link href={`/generics?q=${encodeURIComponent(med.salt ?? med.name)}`}>
            <button style={{
              display: "flex", alignItems: "center", gap: 4,
              padding: "6px 12px", background: "#00C853", color: "#111",
              border: "2px solid #111", fontSize: 11, fontWeight: 700,
              cursor: "pointer", fontFamily: "inherit",
            }}>
              Details <ChevronRight size={11} />
            </button>
          </Link>
        </div>
      </div>
    </div>
  );
}

// ─── Scan progress overlay ────────────────────────────────────────────────────

function ScanProgress({ status, fileName, stepPct }: { status: AnalysisStatus; fileName: string; stepPct: number }) {
  const step = STEPS.find(s => s.id === status) ?? STEPS[0];
  const Icon = step.icon;

  return (
    <div style={{
      border: "2.5px solid #111",
      background: "#fff",
      boxShadow: "4px 4px 0 #111",
      padding: "56px 40px",
      textAlign: "center",
    }}>
      {/* Animated icon */}
      <div style={{ position: "relative", width: 80, height: 80, margin: "0 auto 28px" }}>
        <div style={{
          width: 80, height: 80,
          background: "#F4F4F2",
          border: "2.5px solid #111",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          <Icon size={30} color="#111" />
        </div>
        {/* Scan line animation */}
        <div style={{
          position: "absolute", top: 0, left: 0, right: 0,
          height: 3, background: "#00C853",
          animation: "scan-line 1.4s ease-in-out infinite",
        }} />
      </div>

      <h3 style={{ fontSize: 20, fontWeight: 800, color: "#111", marginBottom: 6 }}>
        {step.label}
      </h3>
      <p style={{ fontSize: 13, color: "#888", marginBottom: 28, maxWidth: 340, margin: "0 auto 28px" }}>
        {status === "reading"
          ? "Grayscale, denoise, CLAHE contrast — preparing 5 image variants for EasyOCR..."
          : status === "validating"
          ? "AI vision model verifying this is a genuine medical prescription..."
          : status === "ocr"
          ? "EasyOCR deep learning scanner running across 5 preprocessed image variants..."
          : status === "parsing"
          ? "AI pharmacist extracting medicines, matching generics and calculating savings..."
          : "Preparing image for EasyOCR analysis..."}
      </p>

      {/* Progress bar */}
      <div style={{
        height: 8, background: "#f0f0f0",
        border: "2.5px solid #111",
        overflow: "hidden", marginBottom: 20,
        maxWidth: 360, margin: "0 auto 20px",
      }}>
        <div style={{
          height: "100%",
          background: "linear-gradient(90deg, #00C853, #111)",
          width: `${stepPct}%`,
          transition: "width 0.8s ease",
        }} />
      </div>

      {/* Step pills */}
      <div style={{ display: "flex", gap: 6, justifyContent: "center", flexWrap: "wrap" }}>
        {STEPS.map((s, i) => {
          const currentIdx = STEPS.findIndex(st => st.id === status);
          const done  = i < currentIdx;
          const active = i === currentIdx;
          return (
            <div key={s.id} style={{
              fontSize: 10, fontWeight: 700, padding: "4px 11px",
              background: done ? "#00C853" : active ? "#111" : "#f0f0f0",
              color: done ? "#111" : active ? "#FACC15" : "#aaa",
              border: `2px solid ${done ? "#00C853" : active ? "#111" : "#ddd"}`,
              display: "flex", alignItems: "center", gap: 4,
            }}>
              {done && <CheckCircle size={10} />}
              {active && <Loader size={10} style={{ animation: "spin 1s linear infinite" }} />}
              {s.label}
            </div>
          );
        })}
      </div>

      <p style={{ fontSize: 11, color: "#bbb", marginTop: 24 }}>{fileName}</p>

      <style>{`
        @keyframes scan-line {
          0%   { top: 0; opacity: 1; }
          100% { top: 78px; opacity: 0.3; }
        }
      `}</style>
    </div>
  );
}

// ─── AI Pharmacy Search Animated Loader ──────────────────────────────────────

const AI_STEPS = [
  { label: "Analyzing prescription…",        icon: Brain,      color: "#8B5CF6" },
  { label: "Matching medicines…",            icon: Pill,       color: "#00B4D8" },
  { label: "Comparing nearby pharmacies…",   icon: MapPin,     color: "#F97316" },
  { label: "Finding best prices…",           icon: TrendingDown, color: "#00C853" },
  { label: "Calculating delivery estimates…",icon: Timer,      color: "#FACC15" },
  { label: "Running AI scoring engine…",     icon: Cpu,        color: "#111" },
];

function AISearchLoader({ currentStep }: { currentStep: number }) {
  return (
    <div style={{
      border: "2.5px solid #111", background: "#fff",
      boxShadow: "5px 5px 0 #111", padding: "36px 32px", marginTop: 28,
    }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 28 }}>
        <div style={{
          width: 44, height: 44, background: "#111",
          border: "2.5px solid #111", display: "flex", alignItems: "center", justifyContent: "center",
          animation: "aiPulse 1.5s ease-in-out infinite",
        }}>
          <Brain size={22} color="#FACC15" />
        </div>
        <div>
          <div style={{ fontSize: 16, fontWeight: 900, color: "#111", letterSpacing: "-0.02em" }}>
            AI Pharmacy Finder
          </div>
          <div style={{ fontSize: 12, color: "#666", marginTop: 2 }}>
            Scanning all nearby pharmacies for your prescription…
          </div>
        </div>
      </div>

      {/* Steps */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {AI_STEPS.map((step, i) => {
          const Icon = step.icon;
          const isDone = i < currentStep;
          const isActive = i === currentStep;
          return (
            <div key={i} style={{
              display: "flex", alignItems: "center", gap: 12,
              padding: "10px 16px",
              background: isDone ? "#F0FFF4" : isActive ? "#FFFBEB" : "#F9FAFB",
              border: `2px solid ${isDone ? "#00C853" : isActive ? "#FACC15" : "#E5E7EB"}`,
              transition: "all 0.3s ease",
              opacity: i > currentStep + 1 ? 0.4 : 1,
            }}>
              <div style={{
                width: 28, height: 28, flexShrink: 0,
                background: isDone ? "#00C853" : isActive ? step.color : "#E5E7EB",
                border: "2px solid #111", display: "flex", alignItems: "center", justifyContent: "center",
                transition: "all 0.3s",
              }}>
                {isDone
                  ? <CheckCircle size={14} color="#fff" />
                  : isActive
                  ? <div style={{ animation: "spin 0.8s linear infinite", display: "flex" }}><Loader size={14} color="#fff" /></div>
                  : <Icon size={14} color="#aaa" />
                }
              </div>
              <span style={{
                fontSize: 13, fontWeight: isDone || isActive ? 700 : 500,
                color: isDone ? "#00A041" : isActive ? "#111" : "#999",
              }}>
                {step.label}
              </span>
              {isDone && <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 800, color: "#00A041" }}>Done</span>}
              {isActive && (
                <div style={{ marginLeft: "auto", display: "flex", gap: 3 }}>
                  {[0,1,2].map(d => (
                    <div key={d} style={{
                      width: 5, height: 5, background: step.color, borderRadius: "50%",
                      animation: `bounce 0.8s ease infinite`,
                      animationDelay: `${d * 0.15}s`,
                    }} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Progress bar */}
      <div style={{ marginTop: 20, height: 6, background: "#E5E7EB", border: "2px solid #111", overflow: "hidden" }}>
        <div style={{
          height: "100%",
          width: `${Math.round((currentStep / AI_STEPS.length) * 100)}%`,
          background: "linear-gradient(90deg, #FACC15, #00C853)",
          transition: "width 0.6s ease",
        }} />
      </div>
      <div style={{ textAlign: "right", fontSize: 10, fontWeight: 700, color: "#888", marginTop: 4 }}>
        {Math.round((currentStep / AI_STEPS.length) * 100)}% complete
      </div>
    </div>
  );
}

// ─── AI Recommendation Card ───────────────────────────────────────────────────

function AIRecommendationCard({
  ai, medicines, onOrder, onCompare, filter, onFilterChange,
}: {
  ai: AIResult;
  medicines: string[];
  onOrder: () => void;
  onCompare: () => void;
  filter: AIFilterType;
  onFilterChange: (f: AIFilterType) => void;
}) {
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [showAllPharmacies, setShowAllPharmacies] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const { winner } = ai;
  const color = LOGO_COLORS[winner.pharmacyLogo] ?? "#374151";
  const winnerEta = winner.estimatedMinutes ?? 30;

  const filters: Array<{ id: AIFilterType; label: string; icon: any }> = [
    { id: "best",     label: "AI Best",         icon: Trophy },
    { id: "cheapest", label: "Cheapest",         icon: TrendingDown },
    { id: "fastest",  label: "Fastest",          icon: Timer },
    { id: "full",     label: "Full Prescription",icon: Package },
    { id: "closest",  label: "Closest",          icon: Navigation },
    { id: "generics", label: "Generic Focus",    icon: FlaskConical },
  ];

  return (
    <div style={{ marginTop: 28 }}>
      {/* ── AI Badge header ── */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        marginBottom: 12, flexWrap: "wrap", gap: 8,
      }}>
        <div style={{
          display: "inline-flex", alignItems: "center", gap: 7,
          padding: "5px 14px", background: "#111", border: "2.5px solid #111",
          boxShadow: "3px 3px 0 #FACC15",
          fontSize: 11, fontWeight: 900, color: "#FACC15",
          textTransform: "uppercase", letterSpacing: "0.1em",
        }}>
          <Brain size={12} color="#FACC15" style={{ animation: "aiPulse 2s ease-in-out infinite" }} />
          🤖 AI Found the Best Pharmacy
        </div>
        <div style={{ fontSize: 11, color: "#888", fontWeight: 600 }}>
          Analyzed {ai.ranked.length} pharmacies nearby
        </div>
      </div>

      {/* ── Winner Card ── */}
      <div style={{
        border: "3px solid #111",
        background: "#fff",
        boxShadow: "6px 6px 0 #FACC15",
        position: "relative",
        overflow: "visible",
        animation: "slideUp 0.4s ease",
      }}>
        {/* Pulse glow behind card */}
        <div style={{
          position: "absolute", inset: -6, zIndex: -1,
          background: "rgba(250,204,21,0.15)",
          animation: "glowPulse 2.5s ease-in-out infinite",
          pointerEvents: "none",
        }} />

        {/* Top ribbon */}
        <div style={{
          background: "#FACC15", borderBottom: "2.5px solid #111",
          padding: "12px 20px",
          display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Trophy size={18} color="#111" />
            <span style={{ fontSize: 13, fontWeight: 900, color: "#111", letterSpacing: "-0.02em" }}>
              #1 AI Recommendation
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{
              padding: "3px 10px", background: "#111", border: "2px solid #111",
              fontSize: 11, fontWeight: 900, color: "#FACC15",
            }}>
              {ai.confidence}% Confidence
            </div>
            {(winner.isPartner || winner.isVerified) && (
              <div style={{
                padding: "3px 10px", background: "#00C853", border: "2px solid #111",
                fontSize: 11, fontWeight: 800, color: "#111",
                display: "flex", alignItems: "center", gap: 4,
              }}>
                <BadgeCheck size={10} /> Verified
              </div>
            )}
          </div>
        </div>

        {/* Pharmacy info */}
        <div style={{ padding: "20px 24px" }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 16, marginBottom: 16 }}>
            {/* Logo */}
            <div style={{
              width: 52, height: 52, background: color,
              border: "2.5px solid #111", boxShadow: "3px 3px 0 #111",
              display: "flex", alignItems: "center", justifyContent: "center",
              color: "#fff", fontSize: 22, fontWeight: 900, flexShrink: 0,
            }}>
              {winner.pharmacyName.charAt(0)}
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <h3 style={{ fontSize: 22, fontWeight: 900, color: "#111", margin: 0, letterSpacing: "-0.03em" }}>
                  {winner.pharmacyName}
                </h3>
                <div style={{
                  padding: "2px 8px", background: winner.openNow ? "#00C853" : "#EF4444",
                  border: "2px solid #111", fontSize: 10, fontWeight: 800, color: "#fff",
                }}>
                  {winner.openNow ? "OPEN NOW" : "CLOSED"}
                </div>
              </div>
              {winner.pharmacyAddress && (
                <div style={{ fontSize: 12, color: "#666", marginTop: 3, display: "flex", alignItems: "center", gap: 4 }}>
                  <MapPin size={11} color="#aaa" /> {winner.pharmacyAddress}
                </div>
              )}
              <div style={{ display: "flex", gap: 12, marginTop: 6, flexWrap: "wrap" }}>
                <span style={{ fontSize: 11, color: "#555", display: "flex", alignItems: "center", gap: 3, fontWeight: 600 }}>
                  <Navigation size={10} /> {winner.distance} km
                </span>
                <span style={{ fontSize: 11, color: "#555", display: "flex", alignItems: "center", gap: 3, fontWeight: 600 }}>
                  <Clock size={10} /> {winnerEta} mins delivery
                </span>
                <span style={{ fontSize: 11, color: "#555", display: "flex", alignItems: "center", gap: 3, fontWeight: 600 }}>
                  <Star size={10} fill="#FACC15" stroke="#ccc" strokeWidth={1.5} /> {winner.pharmacyRating}
                </span>
              </div>
            </div>

            {/* Price */}
            <div style={{ textAlign: "right", flexShrink: 0 }}>
              <div style={{ fontSize: 36, fontWeight: 900, color: "#00C853", letterSpacing: "-0.04em", lineHeight: 1 }}>
                ₹{winner.price}
              </div>
              {ai.winnerSavingsVsAvg > 0 && (
                <div style={{ fontSize: 12, color: "#00A041", fontWeight: 700, marginTop: 4 }}>
                  ₹{ai.winnerSavingsVsAvg} below avg
                </div>
              )}
              <div style={{ fontSize: 10, color: "#aaa", marginTop: 2 }}>per prescription</div>
            </div>
          </div>

          {/* AI Checkmarks */}
          <div className="form-grid-2" style={{ gap: 6, marginBottom: 16 }}>
            {ai.reasons.slice(0, 4).map((r, i) => (
              <div key={i} style={{
                display: "flex", alignItems: "center", gap: 6,
                padding: "7px 10px", background: "#F0FFF4",
                border: "2px solid #00C853",
                fontSize: 11, fontWeight: 700, color: "#00A041",
              }}>
                <CheckCircle size={11} color="#00C853" />
                {r}
              </div>
            ))}
          </div>

          {/* CTAs */}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button
              onClick={() => { setOrderPlaced(true); onOrder(); }}
              style={{
                flex: "2 1 160px", minWidth: 0, padding: "14px 20px",
                background: orderPlaced ? "#00C853" : "#111",
                color: "#fff", border: "2.5px solid #111",
                boxShadow: orderPlaced ? "4px 4px 0 #00C853" : "4px 4px 0 #111",
                fontSize: 14, fontWeight: 800, cursor: "pointer",
                fontFamily: "inherit", display: "flex", alignItems: "center",
                justifyContent: "center", gap: 8,
                transition: "all 0.15s",
              }}
              onMouseOver={e => { if (!orderPlaced) { const el = e.currentTarget; el.style.transform = "translate(-2px,-2px)"; el.style.boxShadow = "6px 6px 0 #111"; } }}
              onMouseOut={e => { const el = e.currentTarget; el.style.transform = ""; el.style.boxShadow = orderPlaced ? "4px 4px 0 #00C853" : "4px 4px 0 #111"; }}
            >
              {orderPlaced
                ? <><CheckCircle size={16} /> Prescription Sent!</>
                : <><ShoppingCart size={16} /> Order Entire Prescription</>
              }
            </button>
            <button
              onClick={() => setShowBreakdown(v => !v)}
              style={{
                flex: 1, minWidth: 130, padding: "14px 16px",
                background: "#FACC15", color: "#111",
                border: "2.5px solid #111", boxShadow: "4px 4px 0 #111",
                fontSize: 13, fontWeight: 700, cursor: "pointer",
                fontFamily: "inherit", display: "flex", alignItems: "center",
                justifyContent: "center", gap: 6,
              }}
            >
              <TrendingUp size={14} /> Price Breakdown
            </button>
            <button
              onClick={onCompare}
              style={{
                flex: 1, minWidth: 130, padding: "14px 16px",
                background: "#fff", color: "#111",
                border: "2.5px solid #111", boxShadow: "4px 4px 0 #111",
                fontSize: 13, fontWeight: 700, cursor: "pointer",
                fontFamily: "inherit", display: "flex", alignItems: "center",
                justifyContent: "center", gap: 6,
              }}
            >
              <Target size={14} /> Compare All
            </button>
          </div>
        </div>

        {/* Price Breakdown */}
        {showBreakdown && (
          <div style={{
            borderTop: "2.5px solid #111", padding: "20px 24px",
            background: "#FAFAFA",
            animation: "slideUp 0.25s ease",
          }}>
            <div style={{ fontSize: 12, fontWeight: 900, color: "#111", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 14 }}>
              Prescription Price Breakdown
            </div>
            <div className="form-grid-3" style={{ marginBottom: 14 }}>
              <div style={{ padding: "14px 16px", border: "2.5px solid #E5E7EB", background: "#fff", textAlign: "center" }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: "#aaa", textTransform: "uppercase", marginBottom: 6 }}>Brand Total</div>
                <div style={{ fontSize: 22, fontWeight: 900, color: "#111", letterSpacing: "-0.03em" }}>₹{ai.brandTotal}</div>
              </div>
              <div style={{ padding: "14px 16px", border: "2.5px solid #00C853", background: "#F0FFF4", textAlign: "center" }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: "#aaa", textTransform: "uppercase", marginBottom: 6 }}>Generic Total</div>
                <div style={{ fontSize: 22, fontWeight: 900, color: "#00C853", letterSpacing: "-0.03em" }}>₹{ai.genericTotal}</div>
              </div>
              <div style={{ padding: "14px 16px", border: "2.5px solid #FACC15", background: "#FFFBEB", textAlign: "center" }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: "#aaa", textTransform: "uppercase", marginBottom: 6 }}>You Save</div>
                <div style={{ fontSize: 22, fontWeight: 900, color: "#F59E0B", letterSpacing: "-0.03em" }}>₹{ai.genericSavings}</div>
              </div>
            </div>
            {medicines.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {medicines.map((m, i) => (
                  <div key={i} style={{
                    padding: "4px 10px", border: "2px solid #111",
                    background: "#fff", fontSize: 11, fontWeight: 700, color: "#111",
                    display: "flex", alignItems: "center", gap: 5,
                  }}>
                    <Pill size={10} color="#00C853" /> {m}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Filter bar ── */}
      <div style={{ marginTop: 20 }}>
        <div style={{ fontSize: 10, fontWeight: 800, color: "#888", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>
          Sort by
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {filters.map(f => {
            const Ic = f.icon;
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                onClick={() => onFilterChange(f.id)}
                style={{
                  display: "flex", alignItems: "center", gap: 6,
                  padding: "7px 14px",
                  background: active ? "#111" : "#fff",
                  color: active ? "#FACC15" : "#111",
                  border: `2px solid ${active ? "#111" : "#ddd"}`,
                  boxShadow: active ? "3px 3px 0 #FACC15" : "2px 2px 0 #ddd",
                  fontSize: 11, fontWeight: 700, cursor: "pointer",
                  fontFamily: "inherit",
                  transition: "all 0.12s",
                }}
              >
                <Ic size={11} /> {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── All pharmacies ranked ── */}
      <div style={{ marginTop: 16 }}>
        <button
          onClick={() => setShowAllPharmacies(v => !v)}
          style={{
            width: "100%", padding: "11px 16px",
            background: "#F9FAFB", border: "2px solid #E5E7EB",
            fontSize: 12, fontWeight: 700, color: "#555",
            cursor: "pointer", fontFamily: "inherit",
            display: "flex", alignItems: "center", justifyContent: "space-between",
          }}
        >
          <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
            <Award size={13} /> View All {ai.ranked.length} Pharmacy Comparisons
          </span>
          {showAllPharmacies ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
        {showAllPharmacies && (
          <div style={{
            border: "2.5px solid #111", borderTop: "none",
            background: "#fff", boxShadow: "4px 4px 0 #111",
            animation: "slideUp 0.2s ease",
          }}>
            {ai.ranked.map((p, i) => (
              <div key={p.id} style={{
                padding: "14px 18px",
                borderBottom: i < ai.ranked.length - 1 ? "2px solid #E5E7EB" : "none",
                background: i === 0 ? "#FFFBEB" : "#fff",
                display: "flex", alignItems: "center", gap: 12,
              }}>
                <div style={{
                  width: 26, height: 26, flexShrink: 0, background: i === 0 ? "#FACC15" : "#F3F4F6",
                  border: "2px solid #111", display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 11, fontWeight: 900, color: "#111",
                }}>
                  {i + 1}
                </div>
                <div style={{
                  width: 32, height: 32, background: LOGO_COLORS[p.pharmacyLogo] ?? "#374151",
                  border: "2px solid #111", display: "flex", alignItems: "center",
                  justifyContent: "center", color: "#fff", fontSize: 12, fontWeight: 900, flexShrink: 0,
                }}>
                  {p.pharmacyName.charAt(0)}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: "#111" }}>{p.pharmacyName}</div>
                  <div style={{ fontSize: 11, color: "#888" }}>
                    {p.distance} km · {p.estimatedMinutes ?? p.deliveryEta} mins · ★{p.pharmacyRating}
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 18, fontWeight: 900, color: i === 0 ? "#00C853" : "#111", letterSpacing: "-0.03em" }}>₹{p.price}</div>
                  <div style={{ fontSize: 10, fontWeight: 700, color: "#888" }}>
                    Score: {Math.round((p.aiScore ?? 0) * 100)}
                  </div>
                </div>
                <div style={{
                  padding: "3px 8px", background: p.availability ? "#F0FFF4" : "#FEF2F2",
                  border: `2px solid ${p.availability ? "#00C853" : "#EF4444"}`,
                  fontSize: 10, fontWeight: 800,
                  color: p.availability ? "#00A041" : "#EF4444", flexShrink: 0,
                }}>
                  {p.availability ? "✓ In Stock" : "Out of Stock"}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Order Delivery Timeline (shown after order) ── */}
      {orderPlaced && (
        <div style={{
          marginTop: 20, border: "2.5px solid #00C853",
          background: "#F0FFF4", boxShadow: "4px 4px 0 #00C853",
          padding: "20px 24px", animation: "slideUp 0.4s ease",
        }}>
          <div style={{ fontSize: 13, fontWeight: 900, color: "#00A041", marginBottom: 14, display: "flex", alignItems: "center", gap: 8 }}>
            <CheckCircle size={16} color="#00C853" /> Prescription Order Placed!
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {[
              { label: "Prescription received",         done: true },
              { label: "Pharmacy confirming stock",     done: true },
              { label: "Packing medicines",             done: false, active: true },
              { label: "Delivery partner assigned",     done: false },
              { label: "On the way",                    done: false },
              { label: "Delivered",                     done: false },
            ].map((step, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{
                  width: 20, height: 20, flexShrink: 0,
                  background: step.done ? "#00C853" : step.active ? "#FACC15" : "#E5E7EB",
                  border: "2px solid #111", borderRadius: "50%",
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  {step.done ? <CheckCircle size={10} color="#fff" /> : step.active ? <div style={{ width: 6, height: 6, background: "#111", borderRadius: "50%" }} /> : null}
                </div>
                <span style={{ fontSize: 12, fontWeight: step.done || step.active ? 700 : 500, color: step.done ? "#00A041" : step.active ? "#111" : "#aaa" }}>
                  {step.label}
                </span>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 14, padding: "10px 14px", background: "#FACC15", border: "2px solid #111", fontSize: 12, fontWeight: 700, color: "#111" }}>
            🚀 Estimated delivery: {winnerEta} mins from {winner.pharmacyName}
          </div>
        </div>
      )}

      {/* ── Multi-pharmacy split (when no single pharmacy stocks everything) ── */}
      {ai.hasSplit && ai.splitSuggestion && (
        <div style={{
          marginTop: 20, border: "2.5px solid #8B5CF6",
          background: "#FAF5FF", boxShadow: "4px 4px 0 #8B5CF6",
          padding: "20px 24px",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
            <Split size={16} color="#8B5CF6" />
            <span style={{ fontSize: 13, fontWeight: 900, color: "#7C3AED" }}>Best Combination Mode</span>
            <div style={{ padding: "2px 8px", background: "#8B5CF6", border: "2px solid #111", fontSize: 10, fontWeight: 800, color: "#fff" }}>AI SPLIT</div>
          </div>
          <p style={{ fontSize: 12, color: "#555", margin: "0 0 14px", lineHeight: 1.5 }}>
            No single pharmacy has all your medicines. AI suggests splitting across 2 pharmacies for best coverage and price.
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {ai.splitSuggestion.pharmacies.map((sp, i) => (
              <div key={i} style={{
                padding: "12px 16px", border: "2.5px solid #111", background: "#fff",
                display: "flex", alignItems: "flex-start", gap: 12,
              }}>
                <div style={{
                  width: 32, height: 32, background: LOGO_COLORS[sp.pharmacy.pharmacyLogo] ?? "#374151",
                  border: "2px solid #111", display: "flex", alignItems: "center",
                  justifyContent: "center", color: "#fff", fontSize: 13, fontWeight: 900, flexShrink: 0,
                }}>
                  {sp.pharmacy.pharmacyName.charAt(0)}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: "#111" }}>{sp.pharmacy.pharmacyName}</div>
                  <div style={{ display: "flex", gap: 6, marginTop: 4, flexWrap: "wrap" }}>
                    {sp.medicines.map((m, j) => (
                      <span key={j} style={{ padding: "2px 7px", border: "2px solid #E5E7EB", fontSize: 10, fontWeight: 700, background: "#F9FAFB" }}>{m}</span>
                    ))}
                  </div>
                </div>
                <div style={{ fontSize: 18, fontWeight: 900, color: "#8B5CF6", letterSpacing: "-0.02em" }}>₹{sp.subtotal}</div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 12, padding: "10px 14px", background: "#111", border: "2px solid #111", display: "flex", justifyContent: "space-between" }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "#fff" }}>Combined Total</span>
            <span style={{ fontSize: 16, fontWeight: 900, color: "#FACC15" }}>₹{ai.splitSuggestion.total}</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Rejection State ──────────────────────────────────────────────────────────

function RejectionCard({ status, reason, onReset }: { status: AnalysisStatus; reason: string; onReset: () => void }) {
  const isInvalid      = status === "invalid";
  const isNoMedicines  = status === "no_medicines";

  return (
    <div style={{
      border: `2.5px solid ${isInvalid ? "#EF4444" : "#F59E0B"}`,
      background: isInvalid ? "#FEF2F2" : "#FFFBEB",
      boxShadow: `4px 4px 0 ${isInvalid ? "#EF4444" : "#F59E0B"}`,
      padding: "40px 36px",
      textAlign: "center",
    }}>
      <div style={{
        width: 64, height: 64,
        background: isInvalid ? "#EF4444" : "#F59E0B",
        border: "2.5px solid #111",
        display: "flex", alignItems: "center", justifyContent: "center",
        margin: "0 auto 20px",
        boxShadow: "3px 3px 0 #111",
      }}>
        {isInvalid ? <XCircle size={28} color="#fff" /> : <AlertTriangle size={28} color="#111" />}
      </div>

      <h3 style={{ fontSize: 20, fontWeight: 900, color: "#111", marginBottom: 10 }}>
        {isInvalid ? "Not a valid prescription" : "Prescription detected — no medicines found"}
      </h3>

      <p style={{
        fontSize: 14, color: "#555", maxWidth: 420,
        margin: "0 auto 24px", lineHeight: 1.6,
      }}>
        {reason}
      </p>

      {isInvalid && (
        <div style={{
          background: "#fff", border: "2px solid #ddd",
          padding: "16px 20px", marginBottom: 24, textAlign: "left",
          maxWidth: 400, margin: "0 auto 24px",
        }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: "#555", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>
            What we accept
          </div>
          {[
            "Doctor-written prescription (handwritten or printed)",
            "Hospital/clinic prescription on letterhead",
            "Medical store bill with medicine names",
            "Digital prescription from app or email",
          ].map(item => (
            <div key={item} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 7, fontSize: 13, color: "#444" }}>
              <CheckCircle size={13} color="#00C853" />
              {item}
            </div>
          ))}
        </div>
      )}

      {isNoMedicines && (
        <div style={{
          background: "#fff", border: "2px solid #ddd",
          padding: "14px 18px", marginBottom: 24, textAlign: "left",
          maxWidth: 400, margin: "0 auto 24px",
        }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#555", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
            <Info size={13} /> Tips for better results
          </div>
          {[
            "Use good lighting when photographing",
            "Ensure medicine names are clearly visible",
            "Hold camera steady to avoid blur",
            "Capture the full prescription in frame",
          ].map(tip => (
            <div key={tip} style={{ fontSize: 12, color: "#666", marginBottom: 5, paddingLeft: 8 }}>• {tip}</div>
          ))}
        </div>
      )}

      <button
        onClick={onReset}
        style={{
          display: "inline-flex", alignItems: "center", gap: 8,
          padding: "12px 24px", background: "#111", color: "#fff",
          border: "2.5px solid #111", boxShadow: "3px 3px 0 #111",
          fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
        }}
        onMouseOver={e => (e.currentTarget as HTMLElement).style.background = "#333"}
        onMouseOut={e => (e.currentTarget as HTMLElement).style.background = "#111"}
      >
        <RefreshCw size={14} /> Upload Different Image
      </button>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function UploadPage() {


  const [file, setFile]         = useState<File | null>(null);
  const [preview, setPreview]   = useState<string>("");
  const [status, setStatus]     = useState<AnalysisStatus>("idle");
  const [stepPct, setStepPct]   = useState(0);
  const [result, setResult]     = useState<AnalysisResult | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [dragOver, setDragOver] = useState(false);
  // Editable local medicines list (user can correct OCR mistakes)
  const [editedMedicines, setEditedMedicines] = useState<DetectedMedicine[]>([]);
  const [showOcrText, setShowOcrText]         = useState(false);

  // Sync editedMedicines when result arrives
  useEffect(() => {
    if (result?.detectedMedicines) setEditedMedicines(result.detectedMedicines);
  }, [result]);

  const handleMedicineUpdate = useCallback((idx: number, updated: DetectedMedicine) => {
    setEditedMedicines(prev => prev.map((m, i) => i === idx ? updated : m));
  }, []);

  // ── Unified pharmacy state (all medicines together) ────────────────────────
  const [allPharmacies,   setAllPharmacies]   = useState<Pharmacy[]>([]);
  const [pharmLoading,    setPharmLoading]    = useState(false);
  const [pharmFetched,    setPharmFetched]    = useState(false);
  const [selectedPharmId, setSelectedPharmId] = useState<number | null>(null);
  const [routeTarget,     setRouteTarget]     = useState<Pharmacy | null>(null);
  const [showOtherPharm,  setShowOtherPharm]  = useState(false);
  const [orderPlacing,    setOrderPlacing]    = useState(false);
  const [orderDone,       setOrderDone]       = useState(false);
  const pharmSectionRef = useRef<HTMLDivElement>(null);

  const [userLoc, setUserLoc]   = useState<UserLocation>({ lat: 12.9716, lng: 77.5946, city: "Bangalore" });
  const [locStatus, setLocStatus] = useState<"idle" | "loading" | "live" | "default">("idle");
  const locResolvedRef = useRef<UserLocation | null>(null);

  // AI Recommendation state
  const [aiSearchStep, setAiSearchStep]       = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setFile(null);
    setPreview("");
    setStatus("idle");
    setStepPct(0);
    setResult(null);
    setErrorMsg("");
    setAllPharmacies([]);
    setPharmLoading(false);
    setPharmFetched(false);
    setSelectedPharmId(null);
    setRouteTarget(null);
    setShowOtherPharm(false);
    setOrderPlacing(false);
    setOrderDone(false);
    setEditedMedicines([]);
    setShowOcrText(false);
    locResolvedRef.current = null;
  };

  // Resolve geolocation once, then run callback with resolved loc
  const resolveLocThen = useCallback((cb: (loc: UserLocation) => void) => {
    if (locResolvedRef.current) { cb(locResolvedRef.current); return; }
    setLocStatus("loading");
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude, city: "Your Location" };
          setUserLoc(loc); setLocStatus("live"); locResolvedRef.current = loc; cb(loc);
        },
        () => { setLocStatus("default"); locResolvedRef.current = userLoc; cb(userLoc); },
        { timeout: 6000 }
      );
    } else { setLocStatus("default"); locResolvedRef.current = userLoc; cb(userLoc); }
  }, [userLoc]);

  // Fetch ALL medicines from ONE query (use first medicine as primary search, merge results)
  const fetchAllPharmacies = useCallback(async (medicines: DetectedMedicine[], loc: UserLocation) => {
    if (pharmFetched) return;
    setPharmLoading(true);
    setAiSearchStep(0);
    // Animate AI steps while fetching
    const stepTimer = setInterval(() => {
      setAiSearchStep(s => Math.min(s + 1, 5));
    }, 600);
    try {
      // Fetch for the primary medicine (first one) — pharmacies carry all medicines
      const primaryQ = medicines[0]?.name ?? "";
      const res = await fetch(`/api/compare/dynamic?q=${encodeURIComponent(primaryQ)}&lat=${loc.lat}&lng=${loc.lng}`);
      if (!res.ok) throw new Error("fetch failed");
      const data = await res.json();
      const raw: Pharmacy[] = (data.pharmacies ?? []).map((p: any, i: number) => ({
        id: p.id ?? i + 1,
        pharmacyName:    p.pharmacyName  ?? p.name ?? "Pharmacy",
        pharmacyType:    p.pharmacyType  ?? "retail",
        pharmacyRating:  p.pharmacyRating ?? p.rating ?? 4.0,
        pharmacyLogo:    p.pharmacyLogo  ?? p.logo ?? "generic",
        pharmacyAddress: p.pharmacyAddress ?? p.address ?? "",
        openNow:         p.openNow ?? true,
        lat:             loc.lat + (p.latOffset ?? (Math.random() - 0.5) * 0.02),
        lng:             loc.lng + (p.lngOffset ?? (Math.random() - 0.5) * 0.02),
        price:           p.price ?? 0,
        distance:        p.distance ?? 0,
        deliveryEta:     p.deliveryEta ?? "30 mins",
        availability:    p.availability ?? true,
        isBestDeal:      p.isBestDeal ?? false,
        savingsFromMax:  p.savingsFromMax ?? 0,
        savingsPercent:  p.savingsPercent ?? 0,
        isPartner:       p.isPartner ?? false,
        isVerified:      p.isVerified ?? false,
        // Simulate stock coverage for demo (real API would return per-medicine data)
        stockCoverage:   p.stockCoverage ?? (0.6 + Math.random() * 0.4),
        matchedMedicines: medicines.slice(0, Math.ceil(medicines.length * (p.stockCoverage ?? 0.8))).map(m => m.name),
      }));

      // Compute max price for savings
      const maxPrice = Math.max(...raw.map(p => p.price));
      const withSavings = raw.map(p => ({
        ...p,
        savingsFromMax: Math.max(0, maxPrice - p.price),
        isBestDeal: false,
      }));
      if (withSavings.length > 0) withSavings[0].isBestDeal = true;

      setAllPharmacies(withSavings);
      setPharmFetched(true);
    } catch {
      setAllPharmacies([]);
      setPharmFetched(true);
    } finally {
      clearInterval(stepTimer);
      setAiSearchStep(6);
      setPharmLoading(false);
    }
  }, [pharmFetched]);

  // "Find Best Pharmacy" CTA
  const handleFindBest = useCallback(() => {
    setTimeout(() => pharmSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    resolveLocThen(loc => fetchAllPharmacies(editedMedicines, loc));
  }, [editedMedicines, resolveLocThen, fetchAllPharmacies]);

  // Place order (demo)
  const handlePlaceOrder = useCallback(async (winner: Pharmacy) => {
    setOrderPlacing(true);
    await new Promise(r => setTimeout(r, 1800));
    setOrderPlacing(false);
    setOrderDone(true);
  }, []);

  const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

  const runAnalysis = useCallback(async (f: File) => {
    setFile(f);
    setErrorMsg("");

    // Generate preview
    const previewUrl = URL.createObjectURL(f);
    setPreview(previewUrl);

    try {
      // ── Step 1: Read + preprocess (client side) ──
      setStatus("reading");
      setStepPct(8);
      const base64 = await readFileAsBase64(f);
      await sleep(900); // simulate preprocessing

      setStepPct(12);
      await sleep(500);

      // ── Step 2: Send to server + animate pipeline stages ──
      setStatus("validating");
      setStepPct(25);

      const token = getToken(); // null for guests — that's fine
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const analysisPromise = fetch("/api/prescriptions/analyze", {
        method: "POST",
        headers,
        body: JSON.stringify({
          imageBase64: base64,
          fileName: f.name,
        }),
      });

      // ── Animate through pipeline stages while server processes ──
      await sleep(1800);
      setStepPct(38);
      await sleep(1200);

      setStatus("ocr");
      setStepPct(55);
      await sleep(1500);
      setStepPct(68);
      await sleep(1500);

      setStatus("parsing");
      setStepPct(82);
      await sleep(1200);
      setStepPct(90);

      const res = await analysisPromise;

      if (!res.ok) {
        throw new Error(`Server error: ${res.status}`);
      }

      const data: AnalysisResult = await res.json() as AnalysisResult;
      setStepPct(100);
      await sleep(400);

      setResult(data);

      if (!data.valid) {
        setStatus("invalid");
      } else if (data.detectedMedicines.length === 0) {
        setStatus("no_medicines");
      } else {
        setStatus("done");
      }
    } catch (e) {
      console.error("Analysis error:", e);
      setErrorMsg((e as Error).message ?? "Unexpected error. Please try again.");
      setStatus("error");
    }
  }, []);

  const handleFile = (f: File) => {
    // Basic client-side file validation
    const validTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/heic", "application/pdf"];
    if (!validTypes.includes(f.type) && !f.name.endsWith(".pdf")) {
      setStatus("invalid");
      setResult({
        valid: false,
        reason: `File type "${f.type || f.name.split(".").pop()}" is not supported. Please upload a JPG, PNG, WEBP, or PDF prescription.`,
        detectedMedicines: [],
        totalSavings: 0,
      });
      return;
    }
    if (f.size > 20 * 1024 * 1024) {
      setStatus("invalid");
      setResult({
        valid: false,
        reason: "File is too large (max 20MB). Please compress the image or use a smaller file.",
        detectedMedicines: [],
        totalSavings: 0,
      });
      return;
    }
    runAnalysis(f);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  };

  const isScanning = ["reading","validating","ocr","parsing"].includes(status);
  const totalSaved = result?.totalSavings ?? 0;

  // Reactive auth state — use authClient.useSession() so it updates correctly
  // after login/logout/navigation without relying on a one-shot localStorage read
  const { data: session, isPending: authLoading } = authClient.useSession();
  const isLoggedIn = !!session?.user;
  const isGuest    = !authLoading && !isLoggedIn;

  return (
    <div className="" style={{ background: "#F4F4F2", minHeight: "100vh" }}>
      {/* ── Header ── */}
      <section style={{
        paddingTop: 100, paddingBottom: 56,
        backgroundImage: "linear-gradient(rgba(0,0,0,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.06) 1px, transparent 1px)",
        backgroundSize: "40px 40px",
        borderBottom: "2.5px solid #111",
        textAlign: "center",
      }}>
        <div style={{ maxWidth: 680, margin: "0 auto", padding: "0 24px" }}>
          <div style={{
            display: "inline-flex", alignItems: "center", gap: 8,
            padding: "4px 14px", border: "2px solid #111",
            background: "#FACC15", boxShadow: "2px 2px 0 #111",
            fontSize: 11, fontWeight: 800, color: "#111",
            textTransform: "uppercase", letterSpacing: "0.08em",
            marginBottom: 20,
          }}>
            <Shield size={12} /> AI Prescription Validator
          </div>

          <h1 style={{
            fontSize: "clamp(32px, 5vw, 56px)", fontWeight: 900,
            color: "#111", letterSpacing: "-0.04em", lineHeight: 1.1, marginBottom: 16,
          }}>
            Upload a real prescription.<br />
            <span style={{ fontStyle: "italic", color: "#00C853" }}>AI finds you savings.</span>
          </h1>

          <p style={{ fontSize: 15, color: "#666", maxWidth: 440, margin: "0 auto 0", lineHeight: 1.6 }}>
            EasyOCR deep learning + AI vision validates your prescription, reads every medicine name with high accuracy, and finds cheaper generic alternatives.
          </p>

          {/* Trust badges */}
          <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 24, flexWrap: "wrap" }}>
            {[
              { icon: Shield,   text: "Prescription validated" },
              { icon: ScanLine, text: "EasyOCR powered" },
              { icon: Zap,      text: "No fake results" },
            ].map(({ icon: Icon, text }) => (
              <div key={text} style={{
                display: "flex", alignItems: "center", gap: 6,
                padding: "5px 12px", border: "2px solid #ddd",
                background: "#fff", fontSize: 11, fontWeight: 600, color: "#555",
              }}>
                <Icon size={11} color="#00C853" /> {text}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Main content ── */}
      <section style={{ padding: "60px 0 100px" }}>
        <div style={{ maxWidth: 720, margin: "0 auto", padding: "0 24px" }}>

          {/* DROP ZONE */}
          {status === "idle" && (
            <div
              onDragOver={e => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => inputRef.current?.click()}
              style={{
                border: `2.5px dashed ${dragOver ? "#00C853" : "#111"}`,
                padding: "80px 40px",
                textAlign: "center",
                cursor: "pointer",
                background: dragOver ? "rgba(0,200,83,0.04)" : "#fff",
                boxShadow: dragOver ? "6px 6px 0 #111" : "4px 4px 0 #111",
                transition: "all 0.15s",
              }}
            >
              <input
                ref={inputRef}
                type="file"
                accept="image/*,.pdf"
                style={{ display: "none" }}
                onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
              />

              <div style={{
                width: 80, height: 80, background: "#FACC15",
                border: "2.5px solid #111", boxShadow: "3px 3px 0 #111",
                display: "flex", alignItems: "center", justifyContent: "center",
                margin: "0 auto 28px",
              }}>
                <Upload size={32} color="#111" />
              </div>

              <h3 style={{ fontSize: 22, fontWeight: 800, color: "#111", marginBottom: 10 }}>
                Drop your prescription here
              </h3>
              <p style={{ fontSize: 14, color: "#777", marginBottom: 8, lineHeight: 1.5 }}>
                JPG · PNG · PDF · WEBP — up to 20MB
              </p>
              <p style={{ fontSize: 12, color: "#aaa", marginBottom: 28 }}>
                Only real prescriptions are accepted. Our AI validates before extracting.
              </p>

              <div style={{
                display: "inline-flex", alignItems: "center", gap: 8,
                padding: "13px 28px", background: "#111", color: "#fff",
                border: "2.5px solid #111", boxShadow: "3px 3px 0 #111",
                fontSize: 14, fontWeight: 700, cursor: "pointer",
              }}>
                <FileText size={16} /> Choose File
              </div>

              {/* What not to upload */}
              <div style={{ marginTop: 32, display: "flex", gap: 6, justifyContent: "center", flexWrap: "wrap" }}>
                {["No selfies", "No screenshots", "No random images"].map(tag => (
                  <span key={tag} style={{
                    padding: "3px 10px", border: "2px solid #EF4444",
                    fontSize: 10, fontWeight: 700, color: "#EF4444",
                    background: "#FEF2F2",
                  }}>
                    ✗ {tag}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* SCANNING */}
          {isScanning && (
            <ScanProgress status={status} fileName={file?.name ?? ""} stepPct={stepPct} />
          )}

          {/* INVALID / REJECTED */}
          {(status === "invalid" || status === "no_medicines") && result && (
            <RejectionCard status={status} reason={result.reason} onReset={reset} />
          )}

          {/* ERROR */}
          {status === "error" && (
            <div style={{
              border: "2.5px solid #EF4444", background: "#FEF2F2",
              boxShadow: "4px 4px 0 #EF4444", padding: "40px 36px", textAlign: "center",
            }}>
              <XCircle size={40} color="#EF4444" style={{ margin: "0 auto 16px", display: "block" }} />
              <h3 style={{ fontSize: 18, fontWeight: 800, color: "#111", marginBottom: 8 }}>Analysis failed</h3>
              <p style={{ fontSize: 13, color: "#555", marginBottom: 24 }}>{errorMsg}</p>
              <button onClick={reset} style={{
                padding: "11px 24px", background: "#111", color: "#fff",
                border: "2.5px solid #111", fontSize: 13, fontWeight: 700,
                cursor: "pointer", fontFamily: "inherit",
                display: "inline-flex", alignItems: "center", gap: 8,
              }}>
                <RefreshCw size={13} /> Try Again
              </button>
            </div>
          )}

          {/* SUCCESS */}
          {status === "done" && result && result.detectedMedicines.length > 0 && (
            <div>
              {/* Preview + summary */}
              <div className={preview ? "rx-summary-grid" : ""} style={{ marginBottom: 28 }}>
                {preview && (
                  <div style={{ border: "2.5px solid #111", overflow: "hidden", boxShadow: "3px 3px 0 #111" }}>
                    <img src={preview} alt="Prescription" style={{ width: "100%", height: 180, objectFit: "cover", display: "block" }} />
                  </div>
                )}

                <div style={{
                  border: "2.5px solid #00C853", background: "#F0FFF4",
                  boxShadow: "4px 4px 0 #00C853", padding: "24px 28px",
                }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 14 }}>
                    <div style={{
                      width: 36, height: 36, background: "#00C853",
                      border: "2.5px solid #111", display: "flex", alignItems: "center", justifyContent: "center",
                      flexShrink: 0,
                    }}>
                      <CheckCircle size={18} color="#fff" />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <div style={{ fontSize: 13, fontWeight: 800, color: "#00A041" }}>Prescription Verified</div>
                        {(result.confidence ?? 0) > 0 && (
                          <div style={{
                            display: "inline-flex", alignItems: "center", gap: 4,
                            padding: "2px 8px",
                            background: (result.confidence ?? 0) >= 75 ? "#00C853" : (result.confidence ?? 0) >= 50 ? "#FACC15" : "#F59E0B",
                            border: "1.5px solid #111",
                            fontSize: 10, fontWeight: 800, color: "#111",
                          }}>
                            <Shield size={9} /> {result.confidence}% confidence
                          </div>
                        )}
                      </div>
                      <div style={{ fontSize: 11, color: "#555", marginTop: 2 }}>{result.reason}</div>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                    <div>
                      <div style={{ fontSize: 10, fontWeight: 700, color: "#aaa", textTransform: "uppercase", letterSpacing: "0.08em" }}>Medicines found</div>
                      <div style={{ fontSize: 28, fontWeight: 900, color: "#111" }}>{editedMedicines.length}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 10, fontWeight: 700, color: "#aaa", textTransform: "uppercase", letterSpacing: "0.08em" }}>Potential savings</div>
                      <div style={{ fontSize: 28, fontWeight: 900, color: "#00C853" }}>₹{totalSaved}</div>
                    </div>
                    <div style={{ marginLeft: "auto", display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
                      <button onClick={reset} style={{
                        display: "flex", alignItems: "center", gap: 6,
                        padding: "7px 14px", background: "transparent",
                        border: "2px solid #111", fontSize: 11, fontWeight: 700,
                        cursor: "pointer", fontFamily: "inherit", color: "#111",
                      }}>
                        <RefreshCw size={11} /> New Upload
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Savings banner */}
              {totalSaved > 0 && (
                <div style={{
                  padding: "16px 24px",
                  background: "#FACC15",
                  border: "2.5px solid #111",
                  boxShadow: "4px 4px 0 #111",
                  display: "flex", alignItems: "center", gap: 16, marginBottom: 24,
                  flexWrap: "wrap",
                }}>
                  <TrendingDown size={20} color="#111" />
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 900, color: "#111" }}>
                      Switch to generics and save <span style={{ fontSize: 22 }}>₹{totalSaved}</span> on this prescription
                    </div>
                    <div style={{ fontSize: 12, color: "#555" }}>
                      Generic medicines contain the same active ingredients at a fraction of the cost
                    </div>
                  </div>
                </div>
              )}

              {/* Medicine cards section header */}
              <div style={{
                display: "flex", alignItems: "center", justifyContent: "space-between",
                marginBottom: 12,
              }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: "#555", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  {editedMedicines.length} Medicine{editedMedicines.length !== 1 ? "s" : ""} Detected
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 10, fontWeight: 600, color: "#888" }}>
                  <Edit2 size={9} /> Click &quot;Edit&quot; on any card to correct OCR errors
                </div>
              </div>

              {/* Medicine cards */}
              <div style={{ display: "flex", flexDirection: "column", gap: 16, marginBottom: 24 }}>
                {editedMedicines.map((med, i) => (
                  <MedicineCard key={i} med={med} index={i} onUpdate={handleMedicineUpdate} />
                ))}
              </div>

              {/* OCR Raw Text — collapsible debug view */}
              {result.ocrText && (
                <div style={{ marginBottom: 20 }}>
                  <button
                    onClick={() => setShowOcrText(v => !v)}
                    style={{
                      display: "flex", alignItems: "center", gap: 7, width: "100%",
                      padding: "10px 16px", background: "#F9FAFB",
                      border: "2px solid #E5E7EB", cursor: "pointer",
                      fontSize: 11, fontWeight: 700, color: "#555",
                      fontFamily: "inherit", justifyContent: "space-between",
                    }}
                    onMouseOver={e => (e.currentTarget as HTMLElement).style.background = "#F3F4F6"}
                    onMouseOut={e => (e.currentTarget as HTMLElement).style.background = "#F9FAFB"}
                  >
                    <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <FileSearch size={12} /> Raw OCR Text ({result.ocrText.length} chars)
                    </span>
                    {showOcrText ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>
                  {showOcrText && (
                    <div style={{
                      padding: "14px 16px",
                      background: "#111", color: "#A3E635",
                      border: "2px solid #E5E7EB", borderTop: "none",
                      fontFamily: "'Courier New', monospace", fontSize: 11,
                      lineHeight: 1.7, whiteSpace: "pre-wrap", wordBreak: "break-word",
                      maxHeight: 220, overflowY: "auto",
                    }}>
                      {result.ocrText}
                    </div>
                  )}
                </div>
              )}

              {/* Warning banner for low quality images */}
              {result?.warning && (
                <div style={{
                  padding: "12px 20px", marginBottom: 18,
                  background: "#FFFBEB", border: "2px solid #F59E0B",
                  boxShadow: "3px 3px 0 #F59E0B",
                  display: "flex", alignItems: "center", gap: 10, fontSize: 12, color: "#92400E",
                }}>
                  <AlertTriangle size={15} color="#F59E0B" />
                  {result.warning}
                </div>
              )}

              {/* Auth-state banner: skeleton while loading, correct state after */}
              {authLoading ? (
                <div style={{
                  padding: "12px 20px", marginBottom: 18,
                  background: "#F3F4F6", border: "2px solid #E5E7EB",
                  display: "flex", alignItems: "center", gap: 10,
                }}>
                  <div style={{ width: 14, height: 14, background: "#E5E7EB", borderRadius: "50%" }} />
                  <div style={{ height: 12, width: 220, background: "#E5E7EB", borderRadius: 4 }} />
                </div>
              ) : isLoggedIn ? (
                <div style={{
                  padding: "12px 20px", marginBottom: 18,
                  background: "#F0FDF4", border: "2px solid #22C55E",
                  boxShadow: "3px 3px 0 #22C55E",
                  display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap",
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "#14532D" }}>
                    <CheckCircle size={14} color="#22C55E" />
                    Prescription saved to your history.
                  </div>
                  <Link href="/dashboard" style={{ textDecoration: "none" }}>
                    <div style={{
                      padding: "6px 14px", background: "#22C55E", color: "#fff",
                      border: "2px solid #15803D", fontSize: 11, fontWeight: 700, cursor: "pointer",
                    }}>View Dashboard →</div>
                  </Link>
                </div>
              ) : (
                <div style={{
                  padding: "12px 20px", marginBottom: 18,
                  background: "#EFF6FF", border: "2px solid #3B82F6",
                  boxShadow: "3px 3px 0 #3B82F6",
                  display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap",
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "#1E40AF" }}>
                    <Info size={14} color="#3B82F6" />
                    Sign in to save this prescription to your history and track savings over time.
                  </div>
                  <Link href="/sign-in" style={{ textDecoration: "none" }}>
                    <div style={{
                      padding: "6px 14px", background: "#3B82F6", color: "#fff",
                      border: "2px solid #1E40AF", fontSize: 11, fontWeight: 700, cursor: "pointer",
                    }}>Sign In →</div>
                  </Link>
                </div>
              )}

              {/* ── CTA row ── */}
              <div className="cta-flex" style={{ marginBottom: 4 }}>
                <div style={{ flex: "1 1 160px", minWidth: 0 }}>
                  <button
                    onClick={handleFindBest}
                    disabled={pharmLoading}
                    style={{
                      width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                      padding: "14px 0",
                      background: pharmFetched ? "#2563EB" : "#111", color: "#fff",
                      border: `2.5px solid ${pharmFetched ? "#2563EB" : "#111"}`,
                      boxShadow: `4px 4px 0 ${pharmFetched ? "#2563EB" : "#111"}`,
                      fontSize: 14, fontWeight: 700, cursor: pharmLoading ? "wait" : "pointer",
                      fontFamily: "inherit", transition: "all 0.12s",
                    }}
                    onMouseOver={e => { if (!pharmLoading) { const el = e.currentTarget as HTMLElement; el.style.transform = "translate(-2px,-2px)"; el.style.boxShadow = "6px 6px 0 #111"; } }}
                    onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ""; el.style.boxShadow = `4px 4px 0 ${pharmFetched ? "#2563EB" : "#111"}`; }}
                  >
                    {pharmLoading
                      ? <><Loader size={15} style={{ animation: "spin 1s linear infinite" }} /> Finding best pharmacy…</>
                      : pharmFetched
                      ? <><Brain size={15} /> AI Result Below ↓</>
                      : <><Brain size={15} /> Find Best Pharmacy →</>
                    }
                  </button>
                </div>
                <Link href={`/generics?q=${encodeURIComponent(result.detectedMedicines[0]?.salt ?? result.detectedMedicines[0]?.name ?? "")}`} style={{ flex: "1 1 160px", minWidth: 0 }}>
                  <div style={{
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                    padding: "14px 0", background: "#00C853", color: "#111",
                    border: "2.5px solid #111", boxShadow: "4px 4px 0 #111",
                    fontSize: 14, fontWeight: 700, cursor: "pointer", transition: "all 0.12s",
                  }}
                  onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = "translate(-2px,-2px)"; el.style.boxShadow = "6px 6px 0 #111"; }}
                  onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ""; el.style.boxShadow = "4px 4px 0 #111"; }}>
                    <Pill size={15} /> Explore Generics →
                  </div>
                </Link>
              </div>

              {/* ── AI Pharmacy Recommendation ── */}
              <div ref={pharmSectionRef} style={{ marginTop: 28 }}>
                {/* Loading state */}
                {pharmLoading && (
                  <AISearchLoader currentStep={aiSearchStep} />
                )}

                {/* Result */}
                {!pharmLoading && pharmFetched && (() => {
                  const medicines = editedMedicines.map(m => m.name);
                  const brandTotal = editedMedicines.reduce((s, m) => s + (m.brandPrice ?? 0), 0);
                  const genericTotal = editedMedicines.reduce((s, m) => s + (m.genericPrice ?? 0), 0);
                  const ai = buildAIResult(allPharmacies, medicines, userLoc, brandTotal, genericTotal);
                  if (!ai) return (
                    <div style={{ padding: "32px 24px", border: "2.5px solid #111", background: "#fff", boxShadow: "4px 4px 0 #111", textAlign: "center" }}>
                      <MapPin size={32} color="#ccc" style={{ marginBottom: 12, display: "block", margin: "0 auto 12px" }} />
                      <div style={{ fontSize: 14, fontWeight: 700, color: "#555" }}>No pharmacies found nearby.</div>
                      <Link href="/compare" style={{ fontSize: 12, color: "#2563EB", fontWeight: 700 }}>Try manual search →</Link>
                    </div>
                  );

                  const { winner, ranked } = ai;
                  const winnerColor = LOGO_COLORS[winner.pharmacyLogo] ?? "#374151";
                  const winnerEta = winner.estimatedMinutes ?? 30;
                  const matchCount = winner.matchedMedicines?.length ?? medicines.length;
                  const missingCount = medicines.length - matchCount;
                  const otherPharm = ranked.slice(1);

                  return (
                    <div>
                      {/* ── AI header badge ── */}
                      <div style={{
                        display: "flex", alignItems: "center", justifyContent: "space-between",
                        marginBottom: 16, flexWrap: "wrap", gap: 8,
                      }}>
                        <div style={{
                          display: "inline-flex", alignItems: "center", gap: 8,
                          padding: "6px 16px", background: "#111",
                          border: "2.5px solid #111", boxShadow: "3px 3px 0 #FACC15",
                          fontSize: 12, fontWeight: 900, color: "#FACC15",
                          letterSpacing: "0.08em", textTransform: "uppercase",
                        }}>
                          <Brain size={13} color="#FACC15" style={{ animation: "aiPulse 2s ease-in-out infinite" }} />
                          🤖 AI Pharmacy Recommendation
                        </div>
                        <div style={{ fontSize: 11, color: "#888", fontWeight: 600 }}>
                          Analyzed {ranked.length} pharmacies nearby
                        </div>
                      </div>

                      {/* ── Winner card ── */}
                      <div style={{
                        border: "3px solid #111", background: "#fff",
                        boxShadow: "6px 6px 0 #FACC15",
                        position: "relative", overflow: "hidden",
                        animation: "slideUp 0.4s ease",
                        marginBottom: 16,
                      }}>
                        {/* Glow */}
                        <div style={{
                          position: "absolute", inset: -6, zIndex: 0,
                          background: "rgba(250,204,21,0.12)",
                          animation: "glowPulse 2.5s ease-in-out infinite",
                          pointerEvents: "none",
                        }} />

                        {/* Ribbon */}
                        <div style={{
                          background: "#FACC15", borderBottom: "2.5px solid #111",
                          padding: "12px 20px",
                          display: "flex", alignItems: "center", justifyContent: "space-between",
                          flexWrap: "wrap", gap: 8, position: "relative", zIndex: 1,
                        }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <Trophy size={18} color="#111" />
                            <span style={{ fontSize: 14, fontWeight: 900, color: "#111" }}>#1 Best Pharmacy for Your Prescription</span>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <div style={{
                              padding: "3px 10px", background: "#111", color: "#FACC15",
                              border: "1.5px solid #111", fontSize: 11, fontWeight: 800,
                              display: "flex", alignItems: "center", gap: 4,
                            }}>
                              <Sparkles size={10} /> {ai.confidence}% confidence
                            </div>
                            <div style={{
                              padding: "3px 10px", background: "#00C853", color: "#111",
                              border: "1.5px solid #111", fontSize: 11, fontWeight: 800,
                            }}>
                              AI Score: {Math.round((winner.aiScore ?? 0) * 100)}/100
                            </div>
                          </div>
                        </div>

                        <div style={{ padding: "24px 24px 20px", position: "relative", zIndex: 1 }}>
                          {/* Pharmacy identity */}
                          <div style={{ display: "flex", alignItems: "flex-start", gap: 16, marginBottom: 20 }}>
                            <div style={{
                              width: 56, height: 56, background: winnerColor,
                              border: "3px solid #111", display: "flex", alignItems: "center",
                              justifyContent: "center", color: "#fff", fontSize: 20, fontWeight: 900,
                              flexShrink: 0, boxShadow: "3px 3px 0 #111",
                            }}>
                              {winner.pharmacyName.charAt(0)}
                            </div>
                            <div style={{ flex: 1 }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                <span style={{ fontSize: 22, fontWeight: 900, color: "#111", letterSpacing: "-0.03em" }}>
                                  {winner.pharmacyName}
                                </span>
                                {winner.isVerified && (
                                  <span style={{ display: "flex", alignItems: "center", gap: 3, padding: "2px 7px", background: "#EFF6FF", border: "1.5px solid #3B82F6", fontSize: 10, fontWeight: 800, color: "#1D4ED8" }}>
                                    <BadgeCheck size={10} /> Verified
                                  </span>
                                )}
                                {winner.isPartner && (
                                  <span style={{ padding: "2px 7px", background: "#F0FFF4", border: "1.5px solid #00C853", fontSize: 10, fontWeight: 800, color: "#00A041" }}>Partner</span>
                                )}
                              </div>
                              <div style={{ fontSize: 12, color: "#777", marginTop: 3 }}>
                                {winner.pharmacyAddress || `${winner.distance} km from you`}
                              </div>
                              <div style={{ display: "flex", gap: 10, marginTop: 6, flexWrap: "wrap" }}>
                                <span style={{ fontSize: 11, color: "#555", display: "flex", alignItems: "center", gap: 3, fontWeight: 600 }}>
                                  <Navigation size={10} /> {winner.distance} km
                                </span>
                                <span style={{ fontSize: 11, color: "#555", display: "flex", alignItems: "center", gap: 3, fontWeight: 600 }}>
                                  <Clock size={10} /> {winnerEta} mins delivery
                                </span>
                                <span style={{ fontSize: 11, color: "#555", display: "flex", alignItems: "center", gap: 3, fontWeight: 600 }}>
                                  <Star size={10} fill="#FACC15" stroke="#999" strokeWidth={1.5} /> {winner.pharmacyRating}
                                </span>
                                <span style={{ fontSize: 11, padding: "1px 7px", background: winner.openNow ? "#F0FFF4" : "#FEF2F2", color: winner.openNow ? "#00A041" : "#DC2626", border: `1.5px solid ${winner.openNow ? "#00C853" : "#EF4444"}`, fontWeight: 700 }}>
                                  {winner.openNow ? "OPEN" : "CLOSED"}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Key metrics grid */}
                          <div style={{
                            display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
                            gap: 12, marginBottom: 20,
                          }}>
                            {/* Medicines available */}
                            <div style={{ padding: "14px 16px", background: "#F0FFF4", border: "2px solid #00C853", textAlign: "center" }}>
                              <div style={{ fontSize: 10, fontWeight: 700, color: "#00A041", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>Medicines</div>
                              <div style={{ fontSize: 22, fontWeight: 900, color: "#111", lineHeight: 1 }}>
                                {matchCount}<span style={{ fontSize: 13, color: "#555" }}>/{medicines.length}</span>
                              </div>
                              <div style={{ fontSize: 10, color: "#00A041", fontWeight: 700, marginTop: 3 }}>
                                {missingCount === 0 ? "✔ All available" : `${missingCount} missing`}
                              </div>
                            </div>

                            {/* Total price */}
                            <div style={{ padding: "14px 16px", background: "#FFFBEB", border: "2px solid #FACC15", textAlign: "center" }}>
                              <div style={{ fontSize: 10, fontWeight: 700, color: "#92400E", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>Total Price</div>
                              <div style={{ fontSize: 22, fontWeight: 900, color: "#111", lineHeight: 1 }}>₹{winner.price}</div>
                              {(winner.savingsFromMax ?? 0) > 0 && (
                                <div style={{ fontSize: 10, color: "#00A041", fontWeight: 700, marginTop: 3 }}>Save ₹{winner.savingsFromMax}</div>
                              )}
                            </div>

                            {/* Delivery */}
                            <div style={{ padding: "14px 16px", background: "#EFF6FF", border: "2px solid #3B82F6", textAlign: "center" }}>
                              <div style={{ fontSize: 10, fontWeight: 700, color: "#1D4ED8", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>Delivery</div>
                              <div style={{ fontSize: 22, fontWeight: 900, color: "#111", lineHeight: 1 }}>{winnerEta}<span style={{ fontSize: 12, color: "#555" }}>m</span></div>
                              <div style={{ fontSize: 10, color: "#1D4ED8", fontWeight: 700, marginTop: 3 }}>mins ETA</div>
                            </div>

                            {/* Generic savings */}
                            {ai.genericSavings > 0 && (
                              <div style={{ padding: "14px 16px", background: "#F0FFF4", border: "2px solid #00C853", textAlign: "center" }}>
                                <div style={{ fontSize: 10, fontWeight: 700, color: "#00A041", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>Extra Savings</div>
                                <div style={{ fontSize: 22, fontWeight: 900, color: "#00C853", lineHeight: 1 }}>₹{ai.genericSavings}</div>
                                <div style={{ fontSize: 10, color: "#00A041", fontWeight: 700, marginTop: 3 }}>with generics</div>
                              </div>
                            )}
                          </div>

                          {/* Why AI picked this */}
                          <div style={{
                            padding: "14px 16px", background: "#111",
                            border: "2px solid #111", marginBottom: 20,
                          }}>
                            <div style={{ fontSize: 10, fontWeight: 800, color: "#FACC15", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 8 }}>
                              Why AI selected this pharmacy
                            </div>
                            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                              {ai.reasons.slice(0, 4).map((r, i) => (
                                <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "#fff", fontWeight: 600 }}>
                                  <CheckCircle size={12} color="#00C853" /> {r}
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Missing medicines alert */}
                          {missingCount > 0 && (
                            <div style={{
                              padding: "12px 16px", background: "#FFFBEB",
                              border: "2px solid #F59E0B", marginBottom: 20,
                              display: "flex", alignItems: "flex-start", gap: 10,
                            }}>
                              <AlertTriangle size={14} color="#F59E0B" style={{ flexShrink: 0, marginTop: 1 }} />
                              <div>
                                <div style={{ fontSize: 12, fontWeight: 800, color: "#92400E", marginBottom: 4 }}>
                                  {missingCount} medicine{missingCount > 1 ? "s" : ""} may need to be sourced separately
                                </div>
                                <div style={{ fontSize: 11, color: "#92400E" }}>
                                  Check "Other Options" below for a pharmacy that carries the full set.
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Map — winner + user + route */}
                          <div style={{
                            border: "2.5px solid #111", overflow: "hidden",
                            height: 300, position: "relative", marginBottom: 20,
                          }}>
                            <InlineLeafletMap
                              pharmacies={[winner]}
                              selectedId={winner.id}
                              routeTarget={routeTarget ?? winner}
                              userLoc={userLoc}
                              onSelect={() => {}}
                            />
                            {/* View other pharmacies toggle on map */}
                            <button
                              onClick={() => setShowOtherPharm(v => !v)}
                              style={{
                                position: "absolute", bottom: 12, left: 12, zIndex: 1000,
                                display: "flex", alignItems: "center", gap: 5,
                                padding: "7px 14px", background: "#fff", color: "#111",
                                border: "2px solid #111", boxShadow: "3px 3px 0 #111",
                                fontSize: 11, fontWeight: 700, fontFamily: "inherit", cursor: "pointer",
                              }}
                            >
                              <MapPin size={11} /> View Other Pharmacies
                            </button>
                          </div>

                          {/* Order Done state */}
                          {orderDone ? (
                            <div style={{
                              padding: "20px 24px", background: "#F0FFF4",
                              border: "2.5px solid #00C853", boxShadow: "4px 4px 0 #00C853",
                              textAlign: "center",
                            }}>
                              <CheckCircle size={32} color="#00C853" style={{ display: "block", margin: "0 auto 10px" }} />
                              <div style={{ fontSize: 16, fontWeight: 900, color: "#111", marginBottom: 4 }}>Order Placed!</div>
                              <div style={{ fontSize: 12, color: "#555" }}>
                                {winner.pharmacyName} has received your prescription. Delivery in ~{winnerEta} mins.
                              </div>
                            </div>
                          ) : (
                            /* Buy CTA */
                            <button
                              onClick={() => handlePlaceOrder(winner)}
                              disabled={orderPlacing}
                              style={{
                                width: "100%", padding: "16px 0",
                                background: orderPlacing ? "#555" : "#00C853", color: "#111",
                                border: "2.5px solid #111", boxShadow: "5px 5px 0 #111",
                                fontSize: 16, fontWeight: 900, cursor: orderPlacing ? "wait" : "pointer",
                                fontFamily: "inherit", display: "flex", alignItems: "center",
                                justifyContent: "center", gap: 10, transition: "all 0.13s",
                                letterSpacing: "-0.01em",
                              }}
                              onMouseOver={e => { if (!orderPlacing) { const el = e.currentTarget as HTMLElement; el.style.transform = "translate(-2px,-2px)"; el.style.boxShadow = "7px 7px 0 #111"; } }}
                              onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ""; el.style.boxShadow = "5px 5px 0 #111"; }}
                            >
                              {orderPlacing
                                ? <><Loader size={16} style={{ animation: "spin 1s linear infinite" }} /> Placing Order…</>
                                : <><ShoppingCart size={18} /> Buy Complete Prescription · ₹{winner.price}</>
                              }
                            </button>
                          )}
                        </div>
                      </div>

                      {/* ── Other Options ── */}
                      {otherPharm.length > 0 && (
                        <div style={{ border: "2.5px solid #111", boxShadow: "4px 4px 0 #111", background: "#fff" }}>
                          <button
                            onClick={() => setShowOtherPharm(v => !v)}
                            style={{
                              width: "100%", padding: "14px 18px",
                              background: showOtherPharm ? "#111" : "#F9FAFB",
                              border: "none", cursor: "pointer", fontFamily: "inherit",
                              display: "flex", alignItems: "center", justifyContent: "space-between",
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <MapPin size={14} color={showOtherPharm ? "#FACC15" : "#111"} />
                              <span style={{ fontSize: 13, fontWeight: 800, color: showOtherPharm ? "#fff" : "#111" }}>
                                Other Options Nearby
                              </span>
                              <span style={{
                                fontSize: 10, fontWeight: 800, padding: "2px 7px",
                                background: showOtherPharm ? "#FACC15" : "#E5E7EB",
                                color: "#111", border: "1.5px solid #111",
                              }}>
                                {otherPharm.length}
                              </span>
                            </div>
                            {showOtherPharm ? <ChevronUp size={16} color="#fff" /> : <ChevronDown size={16} color="#111" />}
                          </button>

                          {showOtherPharm && (
                            <div>
                              {/* Map showing all pharmacies */}
                              <div style={{ height: 280, border: "none", borderBottom: "2px solid #111", position: "relative" }}>
                                <InlineLeafletMap
                                  pharmacies={ranked}
                                  selectedId={selectedPharmId}
                                  routeTarget={routeTarget}
                                  userLoc={userLoc}
                                  onSelect={id => setSelectedPharmId(prev => prev === id ? null : id)}
                                />
                                {routeTarget && (
                                  <button
                                    onClick={() => setRouteTarget(null)}
                                    style={{
                                      position: "absolute", top: 10, right: 10, zIndex: 1000,
                                      display: "flex", alignItems: "center", gap: 5,
                                      padding: "7px 12px", background: "#111", color: "#fff",
                                      border: "2px solid #111", boxShadow: "3px 3px 0 rgba(0,0,0,0.3)",
                                      fontSize: 11, fontWeight: 700, fontFamily: "inherit", cursor: "pointer",
                                    }}
                                    onMouseOver={e => { (e.currentTarget as HTMLButtonElement).style.background = "#333"; }}
                                    onMouseOut={e => { (e.currentTarget as HTMLButtonElement).style.background = "#111"; }}
                                  >
                                    <X size={12} /> Unroute
                                  </button>
                                )}
                              </div>
                              {/* Pharmacy cards */}
                              <div style={{ display: "flex", flexDirection: "column" }}>
                                {otherPharm.map((p, i) => (
                                  <div key={p.id} style={{ borderBottom: i < otherPharm.length - 1 ? "2px solid #e5e7eb" : "none" }}>
                                    <InlinePharmacyCard
                                      p={p} rank={i + 1}
                                      onSelect={id => setSelectedPharmId(prev => prev === id ? null : id)}
                                      onRoute={ph => {
                                        setRouteTarget(prev => prev?.id === ph.id ? null : ph);
                                        setSelectedPharmId(ph.id);
                                      }}
                                      isSelected={selectedPharmId === p.id}
                                      isRouteActive={routeTarget?.id === p.id}
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      </section>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }
        @keyframes slide-up { from { opacity: 0; transform: translateY(16px) } to { opacity: 1; transform: none } }
        @keyframes slideUp { from { opacity: 0; transform: translateY(20px) } to { opacity: 1; transform: none } }
        @keyframes livepulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
        @keyframes shimmer { 0%,100%{opacity:1} 50%{opacity:0.45} }
        @keyframes glowPulse { 0%,100%{opacity:0.5} 50%{opacity:1} }
        @keyframes aiPulse { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:0.7;transform:scale(1.1)} }
        @keyframes bounce { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-4px)} }
      `}</style>
    </div>
  );
}
