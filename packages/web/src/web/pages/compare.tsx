import { useState, useEffect, useRef } from "react";
import {
  Search, Navigation, Star, Clock, TrendingDown, Pill, Loader,
  MapPin, Route, CheckCircle, XCircle, Zap, RefreshCw,
} from "lucide-react";
import { api } from "../lib/api";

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

  // Route drawing with animation
  useEffect(() => {
    if (!mapInst.current) return;
    // Clear old route
    routeLines.current.forEach(l => l.remove());
    routeLines.current = [];
    if (animTimer.current) clearTimeout(animTimer.current);
    if (!routeTarget) return;

    import("leaflet").then(L => {
      const from: [number, number] = [userLoc.lat, userLoc.lng];
      const to:   [number, number] = [routeTarget.lat, routeTarget.lng];
      const path = buildCurvedPath(from, to, 40);

      // Shadow line
      const shadow = L.polyline(path, { color: "#2563EB", weight: 6, opacity: 0.12, lineCap: "round" }).addTo(mapInst.current);
      // Dashed background
      const dashed = L.polyline(path, { color: "#2563EB", weight: 3, opacity: 0.3, dashArray: "8 8", lineCap: "round" }).addTo(mapInst.current);
      // Animated fill line
      const animated = L.polyline([], { color: "#2563EB", weight: 5, opacity: 0.9, lineCap: "round" }).addTo(mapInst.current);

      routeLines.current = [shadow, dashed, animated];

      let drawn = 0;
      function step() {
        if (drawn <= path.length) {
          animated.setLatLngs(path.slice(0, drawn));
          drawn += 2;
          animTimer.current = setTimeout(step, 22);
        }
      }
      step();

      const bounds = L.latLngBounds([from, to]);
      mapInst.current.fitBounds(bounds, { padding: [80, 80], animate: true, duration: 0.7 });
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
  p, rank, onSelect, onRoute, isSelected, isRouteActive,
}: {
  p: Pharmacy; rank: number;
  onSelect: (id: number) => void; onRoute: (p: Pharmacy) => void;
  isSelected: boolean; isRouteActive: boolean;
}) {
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
          {p.availability
            ? <span style={{ fontSize: 11, color: "#00A041", fontWeight: 700, display: "flex", alignItems: "center", gap: 3 }}><CheckCircle size={11} /> In Stock</span>
            : <span style={{ fontSize: 11, color: "#EF4444", fontWeight: 700, display: "flex", alignItems: "center", gap: 3 }}><XCircle size={11} /> Out of Stock</span>
          }
          <button
            onClick={e => { e.stopPropagation(); onRoute(p); }}
            style={{
              display: "flex", alignItems: "center", gap: 5,
              padding: "7px 14px",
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
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ComparePage() {
  const params   = new URLSearchParams(window.location.search);
  const initQ    = params.get("q") ?? "";

  // Location state
  const [userLoc,    setUserLoc]    = useState<UserLocation>({ lat: 12.9716, lng: 77.5946, city: "Bangalore" });
  const [locStatus,  setLocStatus]  = useState<"loading" | "granted" | "denied">("loading");

  // Search state
  const [inputVal,   setInputVal]   = useState(initQ);
  const [query,      setQuery]      = useState(initQ);
  const [result,     setResult]     = useState<SearchResult | null>(null);
  const [searching,  setSearching]  = useState(false);

  // Map state
  const [mapReady,   setMapReady]   = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [routeTarget,setRouteTarget]= useState<Pharmacy | null>(null);

  // ── 1. Detect location ──
  useEffect(() => {
    if (!navigator.geolocation) {
      boot(12.9716, 77.5946, "Bangalore", "denied"); return;
    }
    navigator.geolocation.getCurrentPosition(
      pos => {
        const { latitude: lat, longitude: lng } = pos.coords;
        fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`)
          .then(r => r.json())
          .then((d: any) => {
            const city = d.address?.city || d.address?.town || d.address?.suburb || "Your Location";
            boot(lat, lng, city, "granted");
          })
          .catch(() => boot(lat, lng, "Your Location", "granted"));
      },
      () => boot(12.9716, 77.5946, "Bangalore", "denied"),
      { timeout: 8000, enableHighAccuracy: true }
    );
  }, []);

  function boot(lat: number, lng: number, city: string, status: "granted" | "denied") {
    setUserLoc({ lat, lng, city });
    setLocStatus(status);
    setTimeout(() => setMapReady(true), 300);
    // Auto-search if query in URL
    if (initQ) doSearch(initQ, lat, lng);
  }

  // ── 2. Search ──
  async function doSearch(q: string, lat?: number, lng?: number) {
    if (!q.trim()) return;
    const useLat = lat ?? userLoc.lat;
    const useLng = lng ?? userLoc.lng;
    setQuery(q);
    setSearching(true);
    setResult(null);
    setRouteTarget(null);

    try {
      const dynRes = await fetch(`/api/compare/dynamic?q=${encodeURIComponent(q)}&lat=${useLat}&lng=${useLng}`);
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

  return (
    <div style={{ background: "#F4F4F2", minHeight: "100vh" }}>

      {/* ── Sticky header ── */}
      <section style={{
        position: "sticky", top: 0, zIndex: 200,
        background: "#F4F4F2", borderBottom: "2.5px solid #111",
        paddingTop: 68,
      }}>
        <div style={{ maxWidth: 1280, margin: "0 auto", padding: "18px 28px 14px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
            {/* Title + location */}
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <div style={{
                  display: "flex", alignItems: "center", gap: 6,
                  padding: "4px 10px", border: "2px solid #111",
                  background: locStatus === "granted" ? "#DCFCE7" : locStatus === "loading" ? "#FEF3C7" : "#FEE2E2",
                  fontSize: 11, fontWeight: 700, color: "#111",
                }}>
                  {locStatus === "loading" ? (
                    <><Loader size={11} style={{ animation: "spin 1s linear infinite" }} /> Detecting location…</>
                  ) : locStatus === "granted" ? (
                    <><div style={{ width: 8, height: 8, background: "#22C55E", borderRadius: "50%", animation: "livepulse 2s ease infinite" }} /> Live · {userLoc.city}</>
                  ) : (
                    <><MapPin size={11} /> Default · {userLoc.city}</>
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
              userLoc={userLoc}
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
              You are here · {userLoc.city}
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
              {result ? `Sorted by price · within ${Math.max(...(result.pharmacies.map(p => p.distance) ?? [5]))} km` : "Search a medicine to compare prices"}
            </div>
          </div>

          <div style={{ padding: "12px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
            {searching ? (
              <>
                <div style={{ padding: "12px 16px", border: "2px solid #e5e7eb", background: "#f9f9f9", fontSize: 12, color: "#777", display: "flex", alignItems: "center", gap: 8 }}>
                  <Loader size={13} style={{ animation: "spin 1s linear infinite" }} />
                  Finding nearby pharmacies…
                </div>
                {[1,2,3,4,5].map(i => <SkeletonCard key={i} />)}
              </>
            ) : result ? (
              result.pharmacies.map((p, i) => (
                <PharmacyCard
                  key={p.id}
                  p={p}
                  rank={i}
                  isSelected={selectedId === p.id}
                  isRouteActive={routeTarget?.id === p.id}
                  onSelect={id => { setSelectedId(id); setRouteTarget(null); }}
                  onRoute={handleViewRoute}
                />
              ))
            ) : (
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
        @media (max-width:768px) {
          .map-sidebar-grid { grid-template-columns:1fr!important }
        }
      `}</style>
    </div>
  );
}
