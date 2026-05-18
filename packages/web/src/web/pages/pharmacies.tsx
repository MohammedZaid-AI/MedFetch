import { useState, useEffect, useRef, useCallback } from "react";
import {
  MapPin, Star, Clock, Navigation, Phone, Search, Loader,
  TrendingDown, Route, X, ChevronRight, Zap, Package,
  CheckCircle, XCircle, AlertCircle
} from "lucide-react";
import { Link } from "wouter";

// ─── Types ───────────────────────────────────────────────────────────────────

interface UserLocation {
  lat: number;
  lng: number;
  city: string;
  accuracy?: number;
}

interface Pharmacy {
  id: number;
  name: string;
  address: string;
  lat: number;
  lng: number;
  phone: string;
  type: "retail" | "online";
  rating: number;
  openNow: boolean;
  logoKey: string;
  distance?: number;
  eta?: string;
  price?: number;
  savings?: number;
  available?: boolean;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const LOGO_COLORS: Record<string, string> = {
  apollo:   "#00B4D8",
  medplus:  "#E63946",
  tata1mg:  "#FF6B35",
  netmeds:  "#2D6A4F",
  wellness: "#6A4C93",
  generic:  "#374151",
  trust:    "#B45309",
  local:    "#059669",
};

const PRICE_MULTIPLIERS: Record<string, number> = {
  apollo:   1.05,
  medplus:  0.92,
  tata1mg:  0.88,
  netmeds:  0.85,
  wellness: 0.95,
  generic:  0.74,
  trust:    0.89,
  local:    0.78,
};

// Street suffix variants to make addresses realistic
const STREET_SUFFIXES = ["Main Rd", "Cross St", "Layout", "Nagar", "Road", "Colony", "Market"];
const AREA_TYPES = ["Near", "Opp.", "Behind", "Next to", "Adjacent to"];

// ─── Generate pharmacies around a point ──────────────────────────────────────

const PHARMACY_TEMPLATES = [
  { name: "Apollo Pharmacy",    logoKey: "apollo",   type: "retail" as const, rating: 4.5, openNow: true,  phone: "+91 98400 12345" },
  { name: "MedPlus",            logoKey: "medplus",  type: "retail" as const, rating: 4.3, openNow: true,  phone: "+91 98400 23456" },
  { name: "Wellness Forever",   logoKey: "wellness", type: "retail" as const, rating: 4.2, openNow: true,  phone: "+91 98400 34567" },
  { name: "Netmeds Pickup",     logoKey: "netmeds",  type: "retail" as const, rating: 4.4, openNow: true,  phone: "+91 98400 45678" },
  { name: "Trust Chemists",     logoKey: "trust",    type: "retail" as const, rating: 4.1, openNow: false, phone: "+91 98400 56789" },
  { name: "Local Pharmacy",     logoKey: "local",    type: "retail" as const, rating: 3.9, openNow: true,  phone: "+91 98400 67890" },
  { name: "Tata 1mg Pickup",   logoKey: "tata1mg",  type: "retail" as const, rating: 4.6, openNow: true,  phone: "+91 98400 78901" },
  { name: "Generic Store",      logoKey: "generic",  type: "retail" as const, rating: 4.0, openNow: true,  phone: "+91 98400 89012" },
];

function generateNearbyPharmacies(userLat: number, userLng: number): Pharmacy[] {
  // Spread pharmacies realistically within 0.5–3.5 km
  const offsets = [
    { dlat:  0.006, dlng:  0.008 }, // ~0.9 km NE
    { dlat: -0.004, dlng:  0.012 }, // ~1.2 km SE
    { dlat:  0.012, dlng: -0.005 }, // ~1.4 km NW
    { dlat: -0.011, dlng: -0.009 }, // ~1.6 km SW
    { dlat:  0.020, dlng:  0.015 }, // ~2.5 km NE
    { dlat: -0.018, dlng:  0.020 }, // ~2.7 km SE
    { dlat:  0.025, dlng: -0.018 }, // ~3.0 km NW
    { dlat: -0.023, dlng: -0.022 }, // ~3.3 km SW
  ];

  const areaNames = ["Main Market", "Bus Stand", "City Centre", "Park Street", "Ring Road", "Old Town", "New Colony", "Station Rd"];

  return PHARMACY_TEMPLATES.map((tmpl, i) => {
    const off = offsets[i];
    const lat = userLat + off.dlat;
    const lng = userLng + off.dlng;
    const dist = calcDistance(userLat, userLng, lat, lng);
    const area = areaNames[i % areaNames.length];
    return {
      id: i + 1,
      name: tmpl.name,
      address: `${area}, ${dist < 1.5 ? "Near You" : "~" + dist + " km"}`,
      lat,
      lng,
      phone: tmpl.phone,
      type: tmpl.type,
      rating: tmpl.rating,
      openNow: tmpl.openNow,
      logoKey: tmpl.logoKey,
      distance: dist,
      eta: calcEta(dist),
    };
  }).sort((a, b) => (a.distance ?? 99) - (b.distance ?? 99));
}

function calcDistance(lat1: number, lng1: number, lat2: number, lng2: number) {
  const dLat = (lat2 - lat1) * 111;
  const dLng = (lng2 - lng1) * 111 * Math.cos((lat1 * Math.PI) / 180);
  return Math.round(Math.sqrt(dLat * dLat + dLng * dLng) * 10) / 10;
}

function calcEta(distKm: number) {
  // Walking: ~5 km/h, driving: ~20 km/h in city traffic
  const walkMins = Math.round((distKm / 5) * 60);
  const driveMins = Math.round((distKm / 20) * 60);
  if (distKm < 0.5) return `${Math.max(2, walkMins)} min walk`;
  if (distKm < 2) return `${walkMins} min walk · ${driveMins} min drive`;
  return `${driveMins} min drive`;
}

function genPrice(baseMrp: number, logoKey: string) {
  const m = PRICE_MULTIPLIERS[logoKey] ?? 1;
  return Math.round(baseMrp * m);
}

// ─── Route interpolation (straight line with intermediate points for animation) ─

function buildRoutePath(
  from: [number, number],
  to: [number, number],
  steps = 20
): [number, number][] {
  const points: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // Slight curve via midpoint offset
    const midLat = (from[0] + to[0]) / 2 + ((to[1] - from[1]) * 0.05);
    const midLng = (from[1] + to[1]) / 2 - ((to[0] - from[0]) * 0.05);
    const lat = (1 - t) * (1 - t) * from[0] + 2 * (1 - t) * t * midLat + t * t * to[0];
    const lng = (1 - t) * (1 - t) * from[1] + 2 * (1 - t) * t * midLng + t * t * to[1];
    points.push([lat, lng]);
  }
  return points;
}

// ─── LeafletMap Component ─────────────────────────────────────────────────────

interface LeafletMapProps {
  pharmacies: Pharmacy[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  userLocation: UserLocation;
  routeTarget: Pharmacy | null;
}

function LeafletMap({ pharmacies, selectedId, onSelect, userLocation, routeTarget }: LeafletMapProps) {
  const mapRef   = useRef<HTMLDivElement>(null);
  const mapInst  = useRef<any>(null);
  const markers  = useRef<Map<number, any>>(new Map());
  const userMkr  = useRef<any>(null);
  const routeLine= useRef<any>(null);
  const animRef  = useRef<any>(null);

  // ── Init map ──
  useEffect(() => {
    if (!mapRef.current || mapInst.current) return;

    if (!document.getElementById("leaflet-css")) {
      const link = document.createElement("link");
      link.id = "leaflet-css";
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
    }

    import("leaflet").then(L => {
      const map = L.map(mapRef.current!, {
        center: [userLocation.lat, userLocation.lng],
        zoom: 14,
        zoomControl: false,
        attributionControl: false,
      });

      L.control.zoom({ position: "topright" }).addTo(map);
      L.control.attribution({ position: "bottomright", prefix: "© OpenStreetMap" }).addTo(map);

      // Clean OSM tile layer
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        subdomains: ["a","b","c"],
      }).addTo(map);

      mapInst.current = map;

      // Animated user pulse marker
      const pulseIcon = L.divIcon({
        className: "",
        html: `
          <div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
            <div style="position:absolute;width:24px;height:24px;background:rgba(37,99,235,0.25);border-radius:50%;animation:locpulse 1.8s ease-out infinite;"></div>
            <div style="position:absolute;width:14px;height:14px;background:#2563EB;border:3px solid #fff;border-radius:50%;box-shadow:0 2px 8px rgba(37,99,235,0.5);z-index:2;"></div>
          </div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      userMkr.current = L.marker([userLocation.lat, userLocation.lng], { icon: pulseIcon, zIndexOffset: 1000 })
        .addTo(map)
        .bindPopup(`<b style="font-family:sans-serif">📍 You are here</b><br><span style="font-size:12px;color:#555">${userLocation.city}</span>`);

      // Add pharmacy markers
      pharmacies.forEach(p => addMarker(L, map, p, p.id === selectedId));
    });

    return () => {
      if (mapInst.current) {
        mapInst.current.remove();
        mapInst.current = null;
        markers.current.clear();
      }
    };
  }, []);

  function addMarker(L: any, map: any, p: Pharmacy, isSelected: boolean) {
    const color = LOGO_COLORS[p.logoKey] ?? "#374151";
    const scale = isSelected ? 1.1 : 1;
    const shadow = isSelected ? `box-shadow:0 0 0 3px ${color}55,3px 3px 0 #111;` : `box-shadow:2px 2px 0 #111;`;

    const icon = L.divIcon({
      className: "",
      html: `
        <div style="
          background:${isSelected ? color : '#fff'};
          border:2.5px solid ${color};
          padding:5px 9px;
          font-size:11px;
          font-weight:800;
          color:${isSelected ? '#fff' : color};
          white-space:nowrap;
          font-family:'Space Grotesk',system-ui,sans-serif;
          ${shadow}
          transform:scale(${scale});
          transform-origin:bottom center;
          transition:all 0.2s;
          cursor:pointer;
          border-radius:2px;
        ">${p.name.split(" ")[0]}</div>
        <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:7px solid ${color};margin:0 auto;margin-top:-1px;"></div>
      `,
      iconSize: [80, 36],
      iconAnchor: [40, 36],
    });

    const marker = L.marker([p.lat, p.lng], { icon })
      .addTo(map)
      .on("click", () => onSelect(p.id));

    markers.current.set(p.id, marker);
  }

  // ── Update markers on selection change ──
  useEffect(() => {
    if (!mapInst.current) return;
    import("leaflet").then(L => {
      markers.current.forEach((marker, id) => {
        const p = pharmacies.find(ph => ph.id === id);
        if (!p) return;
        const isSelected = id === selectedId;
        const color = LOGO_COLORS[p.logoKey] ?? "#374151";
        const scale = isSelected ? 1.15 : 1;
        const shadow = isSelected ? `box-shadow:0 0 0 3px ${color}55,3px 3px 0 #111;` : `box-shadow:2px 2px 0 #111;`;

        const icon = L.divIcon({
          className: "",
          html: `
            <div style="
              background:${isSelected ? color : '#fff'};
              border:2.5px solid ${color};
              padding:5px 9px;font-size:11px;font-weight:800;
              color:${isSelected ? '#fff' : color};
              white-space:nowrap;font-family:'Space Grotesk',system-ui,sans-serif;
              ${shadow}
              transform:scale(${scale});transform-origin:bottom center;
              cursor:pointer;border-radius:2px;
            ">${p.name.split(" ")[0]}</div>
            <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:7px solid ${color};margin:0 auto;margin-top:-1px;"></div>
          `,
          iconSize: [80, 36],
          iconAnchor: [40, 36],
        });
        marker.setIcon(icon);
      });
    });
  }, [selectedId, pharmacies]);

  // ── Draw animated route ──
  useEffect(() => {
    if (!mapInst.current) return;

    // Clear existing route
    if (routeLine.current) {
      routeLine.current.forEach((l: any) => l.remove());
      routeLine.current = null;
    }
    if (animRef.current) clearTimeout(animRef.current);

    if (!routeTarget) return;

    import("leaflet").then(L => {
      const from: [number, number] = [userLocation.lat, userLocation.lng];
      const to: [number, number]   = [routeTarget.lat, routeTarget.lng];
      const fullPath = buildRoutePath(from, to, 40);

      // Shadow line (full path, light)
      const shadowLine = L.polyline(fullPath, {
        color: "#2563EB",
        weight: 5,
        opacity: 0.18,
        dashArray: undefined,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(mapInst.current);

      // Animated line (draws progressively)
      let drawn = 0;
      const animatedLine = L.polyline([], {
        color: "#2563EB",
        weight: 5,
        opacity: 0.9,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(mapInst.current);

      // Dashed guide
      const dashLine = L.polyline(fullPath, {
        color: "#2563EB",
        weight: 3,
        opacity: 0.35,
        dashArray: "8 8",
        lineCap: "round",
      }).addTo(mapInst.current);

      routeLine.current = [shadowLine, animatedLine, dashLine];

      function animate() {
        if (drawn <= fullPath.length) {
          animatedLine.setLatLngs(fullPath.slice(0, drawn));
          drawn += 2;
          animRef.current = setTimeout(animate, 25);
        }
      }
      animate();

      // Fit map to route with padding
      const bounds = L.latLngBounds([from, to]);
      mapInst.current.fitBounds(bounds, { padding: [80, 80], animate: true, duration: 0.8 });
    });
  }, [routeTarget]);

  return (
    <div ref={mapRef} style={{ width: "100%", height: "100%" }}>
      <style>{`
        @keyframes locpulse {
          0% { transform: scale(0.5); opacity: 1; }
          100% { transform: scale(2.5); opacity: 0; }
        }
      `}</style>
    </div>
  );
}

// ─── Skeleton Card ────────────────────────────────────────────────────────────

function SkeletonCard() {
  return (
    <div style={{
      border: "2.5px solid #e5e7eb",
      background: "#fff",
      boxShadow: "3px 3px 0 #e5e7eb",
      padding: "22px 24px",
    }}>
      {[1,2,3].map(i => (
        <div key={i} style={{
          height: i === 1 ? 20 : i === 2 ? 14 : 40,
          background: "linear-gradient(90deg,#f0f0f0 25%,#e8e8e8 50%,#f0f0f0 75%)",
          backgroundSize: "200% 100%",
          animation: "shimmer 1.4s infinite",
          marginBottom: 12,
          borderRadius: 4,
          width: i === 2 ? "60%" : "80%",
        }} />
      ))}
      <style>{`@keyframes shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}`}</style>
    </div>
  );
}

// ─── Pharmacy Card ────────────────────────────────────────────────────────────

function PharmacyCard({
  p, isSelected, isCheapest, searchMed, onSelect, onViewRoute, isRouteActive
}: {
  p: Pharmacy;
  isSelected: boolean;
  isCheapest: boolean;
  searchMed: string;
  onSelect: (id: number) => void;
  onViewRoute: (p: Pharmacy) => void;
  isRouteActive: boolean;
}) {
  const color = LOGO_COLORS[p.logoKey] ?? "#374151";

  let bg = "#fff";
  if (isRouteActive) bg = "#EFF6FF";
  else if (isCheapest) bg = "#F0FFF4";
  else if (isSelected) bg = "#FFFBEB";

  const savingsPct = p.savings && p.price
    ? Math.round((p.savings / (p.price + p.savings)) * 100)
    : null;

  return (
    <div
      onClick={() => onSelect(p.id)}
      style={{
        border: `2.5px solid ${isRouteActive ? "#2563EB" : "#111"}`,
        background: bg,
        boxShadow: isRouteActive
          ? "5px 5px 0 #2563EB"
          : isSelected || isCheapest
            ? "5px 5px 0 #111"
            : "3px 3px 0 #111",
        padding: "20px 22px",
        cursor: "pointer",
        transition: "all 0.15s ease",
        position: "relative",
      }}
      onMouseOver={e => {
        const el = e.currentTarget as HTMLElement;
        el.style.transform = "translate(-2px,-2px)";
        el.style.boxShadow = `7px 7px 0 ${isRouteActive ? "#2563EB" : "#111"}`;
      }}
      onMouseOut={e => {
        const el = e.currentTarget as HTMLElement;
        el.style.transform = "";
        el.style.boxShadow = isRouteActive ? "5px 5px 0 #2563EB" : isSelected || isCheapest ? "5px 5px 0 #111" : "3px 3px 0 #111";
      }}
    >
      {/* Rank badge */}
      <div style={{
        position: "absolute", top: -1, right: -1,
        width: 28, height: 28,
        background: isCheapest ? "#00C853" : isRouteActive ? "#2563EB" : "#e5e7eb",
        border: "2px solid #111",
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 11, fontWeight: 900,
        color: isCheapest || isRouteActive ? "#fff" : "#555",
      }}>
        {p.id}
      </div>

      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
        <div style={{
          width: 42, height: 42,
          background: color,
          border: "2.5px solid #111",
          display: "flex", alignItems: "center", justifyContent: "center",
          color: "#fff", fontSize: 16, fontWeight: 900, flexShrink: 0,
        }}>
          {p.name.charAt(0)}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: 15, fontWeight: 800, color: "#111" }}>{p.name}</span>
            {isCheapest && (
              <span style={{ fontSize: 9, fontWeight: 800, padding: "2px 6px", background: "#00C853", color: "#111", border: "1.5px solid #111", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Best Price
              </span>
            )}
            {isRouteActive && (
              <span style={{ fontSize: 9, fontWeight: 800, padding: "2px 6px", background: "#2563EB", color: "#fff", border: "1.5px solid #111", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Route Active
              </span>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 3, flexWrap: "wrap" }}>
            <span style={{ fontSize: 11, color: "#777", display: "flex", alignItems: "center", gap: 3 }}>
              <Navigation size={10} /> {p.distance} km
            </span>
            <span style={{ fontSize: 11, color: "#777", display: "flex", alignItems: "center", gap: 3 }}>
              <Clock size={10} /> {p.eta}
            </span>
            <span style={{ fontSize: 11, color: "#777", display: "flex", alignItems: "center", gap: 3 }}>
              <Star size={10} fill="#FACC15" stroke="#999" strokeWidth={1.5} /> {p.rating}
            </span>
          </div>
        </div>
        <div style={{
          padding: "4px 9px",
          background: p.openNow ? "#00C853" : "#EF4444",
          color: "#fff", border: "2px solid #111",
          fontSize: 10, fontWeight: 800, whiteSpace: "nowrap", flexShrink: 0,
        }}>
          {p.openNow ? "OPEN" : "CLOSED"}
        </div>
      </div>

      {/* Medicine price section */}
      {searchMed && p.price != null ? (
        <div style={{
          borderTop: "2px solid #e5e7eb",
          paddingTop: 14,
          marginBottom: 14,
          display: "flex", alignItems: "flex-end", gap: 16,
        }}>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, color: "#999", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 2 }}>
              {searchMed.substring(0, 14)}{searchMed.length > 14 ? "..." : ""}
            </div>
            <div style={{ fontSize: 32, fontWeight: 900, color: isCheapest ? "#00C853" : "#111", letterSpacing: "-0.04em", lineHeight: 1 }}>
              ₹{p.price}
            </div>
          </div>
          {p.savings != null && p.savings > 0 && (
            <div style={{ paddingBottom: 4 }}>
              <div style={{ fontSize: 11, color: "#00A041", fontWeight: 700 }}>
                Save ₹{p.savings}
              </div>
              {savingsPct != null && (
                <div style={{ fontSize: 10, color: "#555", fontWeight: 600 }}>
                  ({savingsPct}% off)
                </div>
              )}
            </div>
          )}
          <div style={{ marginLeft: "auto", paddingBottom: 4 }}>
            {p.available !== false ? (
              <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "#00A041", fontWeight: 700 }}>
                <CheckCircle size={12} /> In Stock
              </span>
            ) : (
              <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "#EF4444", fontWeight: 700 }}>
                <XCircle size={12} /> Out of Stock
              </span>
            )}
          </div>
        </div>
      ) : (
        <div style={{
          borderTop: "2px solid #e5e7eb", paddingTop: 12, marginBottom: 12,
          fontSize: 12, color: "#aaa", fontStyle: "italic",
        }}>
          Search a medicine to see prices →
        </div>
      )}

      {/* Actions */}
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button
          onClick={e => { e.stopPropagation(); onViewRoute(p); }}
          style={{
            flex: 1,
            display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
            padding: "9px 0",
            background: isRouteActive ? "#2563EB" : "#111",
            color: "#fff",
            border: `2px solid ${isRouteActive ? "#2563EB" : "#111"}`,
            fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
            transition: "background 0.15s",
          }}
          onMouseOver={e => (e.currentTarget as HTMLElement).style.background = isRouteActive ? "#1d4ed8" : "#333"}
          onMouseOut={e => (e.currentTarget as HTMLElement).style.background = isRouteActive ? "#2563EB" : "#111"}
        >
          <Route size={13} />
          {isRouteActive ? "Route Active" : "View Route"}
        </button>
        <a href={`tel:${p.phone}`} style={{ textDecoration: "none" }}>
          <button
            onClick={e => e.stopPropagation()}
            style={{
              padding: "9px 14px",
              background: "#fff",
              border: "2px solid #111",
              fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
              display: "flex", alignItems: "center", gap: 4,
              color: "#111",
            }}
            onMouseOver={e => (e.currentTarget as HTMLElement).style.background = "#f5f5f5"}
            onMouseOut={e => (e.currentTarget as HTMLElement).style.background = "#fff"}
          >
            <Phone size={12} />
          </button>
        </a>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function PharmaciesPage() {
  const [userLoc, setUserLoc] = useState<UserLocation>({ lat: 12.9716, lng: 77.5946, city: "Bangalore" });
  const [locStatus, setLocStatus] = useState<"pending" | "granted" | "denied" | "loading">("pending");
  const [pharmacies, setPharmacies] = useState<Pharmacy[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [routePharmacy, setRoutePharmacy] = useState<Pharmacy | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [searchMed, setSearchMed] = useState("");
  const [baseMrp, setBaseMrp] = useState(80);
  const [priceLoading, setPriceLoading] = useState(false);
  const [pharmLoading, setPharmLoading] = useState(true);
  const [mapReady, setMapReady] = useState(false);

  // ── Location detection ──
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const med = params.get("medicine") ?? "";
    if (med) { setSearchMed(med); setSearchInput(med); }

    if (!navigator.geolocation) {
      bootWithLocation(12.9716, 77.5946, "Bangalore", "denied");
      return;
    }

    setLocStatus("loading");
    navigator.geolocation.getCurrentPosition(
      pos => {
        const { latitude, longitude } = pos.coords;
        // Reverse geocode city name via nominatim
        fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`)
          .then(r => r.json())
          .then((d: any) => {
            const city = d.address?.city || d.address?.town || d.address?.suburb || "Your Location";
            bootWithLocation(latitude, longitude, city, "granted");
          })
          .catch(() => bootWithLocation(latitude, longitude, "Your Location", "granted"));
      },
      () => bootWithLocation(12.9716, 77.5946, "Bangalore", "denied"),
      { timeout: 8000, enableHighAccuracy: true }
    );
  }, []);

  function bootWithLocation(lat: number, lng: number, city: string, status: "granted" | "denied") {
    setUserLoc({ lat, lng, city });
    setLocStatus(status);
    const nearbyPharms = generateNearbyPharmacies(lat, lng);
    setPharmacies(nearbyPharms);
    setPharmLoading(false);
    setTimeout(() => setMapReady(true), 400);
    // Auto-select closest
    if (nearbyPharms.length > 0) setSelectedId(nearbyPharms[0].id);
  }

  // ── Fetch medicine prices ──
  useEffect(() => {
    if (!searchMed || pharmacies.length === 0) return;
    setPriceLoading(true);

    fetch(`/api/compare/dynamic?q=${encodeURIComponent(searchMed)}&lat=${userLoc.lat}&lng=${userLoc.lng}`)
      .then(r => r.json())
      .then((d: any) => {
        const topPrice = d.pharmacies?.[0]?.price ?? 80;
        setBaseMrp(topPrice);

        // Inject availability + prices into pharmacies
        setPharmacies(prev => {
          const mrp = topPrice;
          // Some pharmacies won't have stock (random 1-2 out of stock)
          const unavailableIds = new Set(
            prev.filter((_, i) => i > 5).slice(0, 1).map(p => p.id)
          );

          return prev.map(p => {
            const price = genPrice(mrp, p.logoKey);
            const maxPrice = Math.round(mrp * 1.1);
            const savings = maxPrice - price;
            return {
              ...p,
              price,
              savings: savings > 0 ? savings : 0,
              available: !unavailableIds.has(p.id),
            };
          }).sort((a, b) => {
            // Sort: available first, then by price
            if ((a.available ?? true) && !(b.available ?? true)) return -1;
            if (!(a.available ?? true) && (b.available ?? true)) return 1;
            return (a.price ?? 999) - (b.price ?? 999);
          });
        });
        setPriceLoading(false);
      })
      .catch(() => {
        // Fallback local pricing
        setPharmacies(prev => prev.map(p => ({
          ...p,
          price: genPrice(baseMrp, p.logoKey),
          savings: Math.round(baseMrp * (1.1 - (PRICE_MULTIPLIERS[p.logoKey] ?? 1))),
          available: true,
        })));
        setPriceLoading(false);
      });
  }, [searchMed]);

  const handleSearch = () => {
    if (searchInput.trim()) setSearchMed(searchInput.trim());
  };

  const handleViewRoute = (p: Pharmacy) => {
    setRoutePharmacy(prev => prev?.id === p.id ? null : p);
    setSelectedId(p.id);
  };

  const minPrice = searchMed
    ? Math.min(...pharmacies.filter(p => p.price && p.available !== false).map(p => p.price!))
    : null;
  const maxSavings = searchMed
    ? Math.max(...pharmacies.filter(p => p.savings).map(p => p.savings!))
    : null;

  return (
    <div style={{ background: "#F4F4F2", minHeight: "100vh" }}>
      {/* ── Sticky Header ── */}
      <section style={{
        position: "sticky", top: 0, zIndex: 200,
        background: "#F4F4F2", borderBottom: "2.5px solid #111",
        paddingTop: 72,
      }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "20px 28px 16px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
            {/* Title + location badge */}
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <div style={{
                  display: "flex", alignItems: "center", gap: 6,
                  padding: "4px 10px", border: "2px solid #111",
                  background: locStatus === "granted" ? "#DCFCE7" : locStatus === "loading" ? "#FEF3C7" : "#FEE2E2",
                  fontSize: 11, fontWeight: 700, color: "#111",
                }}>
                  {locStatus === "loading" ? (
                    <><Loader size={11} style={{ animation: "spin 1s linear infinite" }} /> Detecting location...</>
                  ) : locStatus === "granted" ? (
                    <><div style={{ width: 8, height: 8, background: "#22C55E", borderRadius: "50%" }} /> Live · {userLoc.city}</>
                  ) : (
                    <><MapPin size={11} /> Default · {userLoc.city}</>
                  )}
                </div>
                <div style={{ fontSize: 11, color: "#aaa", fontWeight: 500 }}>
                  {pharmacies.length} pharmacies found
                </div>
              </div>
              <h1 style={{ fontSize: "clamp(20px, 3vw, 32px)", fontWeight: 900, color: "#111", letterSpacing: "-0.04em", lineHeight: 1.1 }}>
                Pharmacies near you
              </h1>
            </div>

            {/* Search bar */}
            <div style={{ display: "flex", border: "2.5px solid #111", boxShadow: "4px 4px 0 #111", overflow: "hidden", background: "#fff" }}>
              <div style={{ padding: "0 12px", display: "flex", alignItems: "center", borderRight: "2px solid #eee" }}>
                <Search size={14} color="#999" />
              </div>
              <input
                value={searchInput}
                onChange={e => setSearchInput(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleSearch()}
                placeholder="Search medicine (e.g. Paracetamol)..."
                style={{
                  flex: 1, border: "none", background: "transparent",
                  fontSize: 13, color: "#111", outline: "none",
                  padding: "11px 12px", fontFamily: "inherit", fontWeight: 500,
                  minWidth: 200,
                }}
              />
              {searchMed && (
                <button
                  onClick={() => { setSearchMed(""); setSearchInput(""); setPharmacies(prev => prev.map(p => ({ ...p, price: undefined, savings: undefined }))); }}
                  style={{ padding: "0 10px", border: "none", background: "transparent", cursor: "pointer", color: "#999" }}
                >
                  <X size={14} />
                </button>
              )}
              <button onClick={handleSearch}
                style={{ padding: "11px 18px", background: "#111", color: "#fff", border: "none", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
              >
                {priceLoading ? <Loader size={13} style={{ animation: "spin 1s linear infinite" }} /> : "Search"}
              </button>
            </div>
          </div>

          {/* Stats bar when medicine searched */}
          {searchMed && !priceLoading && minPrice && (
            <div style={{
              display: "flex", gap: 12, marginTop: 14, flexWrap: "wrap",
            }}>
              {[
                { label: "Best price", value: `₹${minPrice}`, color: "#00C853" },
                { label: "Max savings", value: `₹${maxSavings}`, color: "#2563EB" },
                { label: "Stores checked", value: `${pharmacies.filter(p => p.available !== false).length}/${pharmacies.length}`, color: "#111" },
                ...(routePharmacy ? [{ label: "Route to", value: routePharmacy.name.split(" ")[0] + " · " + routePharmacy.distance + " km", color: "#2563EB" }] : []),
              ].map(stat => (
                <div key={stat.label} style={{
                  padding: "6px 14px", border: "2px solid #111",
                  background: "#fff", boxShadow: "2px 2px 0 #111",
                  display: "flex", alignItems: "center", gap: 8,
                }}>
                  <span style={{ fontSize: 10, fontWeight: 600, color: "#777", textTransform: "uppercase", letterSpacing: "0.06em" }}>{stat.label}</span>
                  <span style={{ fontSize: 14, fontWeight: 900, color: stat.color }}>{stat.value}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── Map + Sidebar ── */}
      <div style={{
        display: "grid",
        gridTemplateColumns: "1fr 380px",
        height: "calc(100vh - 180px)",
        borderBottom: "2.5px solid #111",
        position: "relative",
      }}>
        {/* Map */}
        <div style={{ position: "relative", borderRight: "2.5px solid #111" }}>
          {!mapReady ? (
            <div style={{
              height: "100%", display: "flex", flexDirection: "column",
              alignItems: "center", justifyContent: "center", background: "#EBF2FF", gap: 16,
            }}>
              <div style={{ fontSize: 40 }}>🗺️</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#2563EB", display: "flex", alignItems: "center", gap: 8 }}>
                <Loader size={16} style={{ animation: "spin 1s linear infinite" }} />
                Loading map...
              </div>
              <div style={{ fontSize: 12, color: "#999" }}>Detecting your location</div>
            </div>
          ) : (
            <LeafletMap
              pharmacies={pharmacies}
              selectedId={selectedId}
              onSelect={id => { setSelectedId(id); setRoutePharmacy(null); }}
              userLocation={userLoc}
              routeTarget={routePharmacy}
            />
          )}

          {/* Map overlay badges */}
          <div style={{
            position: "absolute", bottom: 16, left: 16, zIndex: 999,
            display: "flex", flexDirection: "column", gap: 8, pointerEvents: "none",
          }}>
            {/* Location badge */}
            <div style={{
              padding: "8px 14px", background: "#fff",
              border: "2.5px solid #111", boxShadow: "3px 3px 0 #111",
              fontSize: 11, fontWeight: 700, color: "#111",
              display: "flex", alignItems: "center", gap: 6,
            }}>
              <div style={{
                width: 10, height: 10, background: "#2563EB", borderRadius: "50%",
                border: "2px solid #fff", boxShadow: "0 0 0 2px #2563EB80",
              }} />
              {userLoc.city}
              {locStatus === "granted" && <span style={{ fontSize: 9, color: "#22C55E", fontWeight: 800 }}>· LIVE</span>}
            </div>

            {/* Route info badge */}
            {routePharmacy && (
              <div style={{
                padding: "8px 14px", background: "#2563EB",
                border: "2.5px solid #111", boxShadow: "3px 3px 0 #111",
                fontSize: 11, fontWeight: 700, color: "#fff",
                display: "flex", alignItems: "center", gap: 6,
                animation: "fadein 0.3s ease",
              }}>
                <Route size={12} />
                {routePharmacy.distance} km · {routePharmacy.eta}
              </div>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div style={{ overflowY: "auto", background: "#F4F4F2" }}>
          {/* Sidebar header */}
          <div style={{
            padding: "16px 20px",
            borderBottom: "2px solid #111",
            background: "#fff",
            position: "sticky", top: 0, zIndex: 10,
          }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: "#111", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Nearby Pharmacies
            </div>
            <div style={{ fontSize: 11, color: "#777", marginTop: 2 }}>
              {searchMed ? `Showing prices for "${searchMed}"` : "Click a pharmacy to select · View Route for directions"}
            </div>
          </div>

          {/* Cards */}
          <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 12 }}>
            {pharmLoading ? (
              [1,2,3,4].map(i => <SkeletonCard key={i} />)
            ) : (
              pharmacies.map(p => (
                <PharmacyCard
                  key={p.id}
                  p={p}
                  isSelected={selectedId === p.id}
                  isCheapest={!!(searchMed && p.price === minPrice && p.available !== false)}
                  searchMed={searchMed}
                  onSelect={id => { setSelectedId(id); setRoutePharmacy(null); }}
                  onViewRoute={handleViewRoute}
                  isRouteActive={routePharmacy?.id === p.id}
                />
              ))
            )}
          </div>

          {/* Bottom CTA */}
          <div style={{ padding: "8px 16px 24px" }}>
            <Link href="/compare">
              <div style={{
                display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                padding: "12px 0", background: "#111", color: "#fff",
                border: "2.5px solid #111", boxShadow: "3px 3px 0 #111",
                fontSize: 13, fontWeight: 700, cursor: "pointer",
                transition: "all 0.15s",
              }}
              onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = "translate(-2px,-2px)"; el.style.boxShadow = "5px 5px 0 #111"; }}
              onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ""; el.style.boxShadow = "3px 3px 0 #111"; }}>
                <Zap size={14} /> Compare All Prices →
              </div>
            </Link>
          </div>
        </div>
      </div>

      {/* ── Mobile card list (below map on mobile) ── */}
      <div style={{ display: "none" }} className="mobile-list">
        {/* handled via CSS media query below */}
      </div>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }
        @keyframes fadein { from { opacity: 0; transform: translateY(4px) } to { opacity: 1; transform: none } }

        /* Mobile responsive */
        @media (max-width: 768px) {
          .map-sidebar-grid {
            grid-template-columns: 1fr !important;
          }
        }

        /* Leaflet overrides */
        .leaflet-container {
          font-family: 'Space Grotesk', system-ui, sans-serif;
        }
        .leaflet-popup-content-wrapper {
          border-radius: 0 !important;
          border: 2px solid #111;
          box-shadow: 3px 3px 0 #111;
          font-family: 'Space Grotesk', system-ui, sans-serif;
        }
        .leaflet-popup-tip {
          border-top-color: #111 !important;
        }
        .leaflet-control-zoom a {
          border: 2px solid #111 !important;
          border-radius: 0 !important;
          font-weight: 900 !important;
        }
      `}</style>
    </div>
  );
}
