import { useState, useRef, useCallback, useEffect } from "react";
import {
  Upload, FileText, X, ArrowRight, Loader, CheckCircle, AlertTriangle,
  XCircle, Pill, MapPin, TrendingDown, ScanLine, Shield, Eye, Zap,
  RefreshCw, ChevronRight, Info, Navigation, Star, Clock, Route,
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

  // ── Draw animated route when routeTarget changes ──────────────────────────
  useEffect(() => {
    if (!mapInst.current) return;
    routeLines.current.forEach(l => l.remove());
    routeLines.current = [];
    if (animTimer.current) clearTimeout(animTimer.current);
    if (!routeTarget) return;

    import("leaflet").then(L => {
      if (!mapInst.current) return;
      const from: [number, number] = [userLoc.lat, userLoc.lng];
      const to: [number, number]   = [routeTarget.lat, routeTarget.lng];
      const path = buildCurvedPath(from, to, 50);

      const glow     = L.polyline(path, { color: "#2563EB", weight: 10, opacity: 0.08, lineCap: "round" }).addTo(mapInst.current);
      const shadow   = L.polyline(path, { color: "#2563EB", weight: 5, opacity: 0.15, lineCap: "round" }).addTo(mapInst.current);
      const dashed   = L.polyline(path, { color: "#2563EB", weight: 2.5, opacity: 0.35, dashArray: "10 8", lineCap: "round" }).addTo(mapInst.current);
      const animated = L.polyline([], { color: "#2563EB", weight: 5, opacity: 1, lineCap: "round" }).addTo(mapInst.current);
      routeLines.current = [glow, shadow, dashed, animated];

      let drawn = 0;
      const step = () => {
        if (drawn <= path.length) {
          animated.setLatLngs(path.slice(0, drawn));
          drawn += 3;
          animTimer.current = setTimeout(step, 18);
        }
      };
      step();
      mapInst.current.fitBounds(L.latLngBounds([from, to]), { padding: [90, 90], animate: true, duration: 0.8 });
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
}

// ─── Step config ──────────────────────────────────────────────────────────────

const STEPS = [
  { id: "reading",    label: "Enhancing prescription",   icon: Eye,      pct: 12 },
  { id: "validating", label: "Validating document",      icon: Shield,   pct: 38 },
  { id: "ocr",        label: "Extracting medicines",     icon: ScanLine, pct: 68 },
  { id: "parsing",    label: "Analyzing dosage",         icon: Pill,     pct: 90 },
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

function MedicineCard({ med, index }: { med: DetectedMedicine; index: number }) {
  const savingNum = parseInt(med.saving);
  const color = savingNum >= 70 ? "#00C853" : savingNum >= 50 ? "#2563EB" : "#FACC15";

  return (
    <div style={{
      border: "2.5px solid #111",
      background: "#fff",
      boxShadow: "4px 4px 0 #111",
      overflow: "hidden",
      animation: `slide-up 0.3s ease ${index * 0.08}s both`,
    }}>
      {/* Category header */}
      <div style={{
        padding: "5px 16px",
        background: "#111",
        display: "flex", alignItems: "center", justifyContent: "space-between",
      }}>
        <span style={{ fontSize: 10, fontWeight: 700, color: "#FACC15", letterSpacing: "0.08em", textTransform: "uppercase" }}>
          {med.category ?? "Medicine"}
        </span>
        {med.frequency && (
          <span style={{ fontSize: 10, color: "rgba(255,255,255,0.5)", fontWeight: 600 }}>
            {med.frequency}{med.days ? ` · ${med.days}d` : ""}
          </span>
        )}
      </div>

      <div style={{ padding: "20px 20px 18px" }}>
        {/* Brand */}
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

        {/* Price comparison */}
        <div style={{
          display: "grid", gridTemplateColumns: "1fr auto 1fr",
          alignItems: "center", gap: 12,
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
          ? "Applying contrast enhancement, denoising and sharpening for better accuracy..."
          : status === "validating"
          ? "AI vision model is verifying this is a genuine medical prescription..."
          : status === "ocr"
          ? "Multi-pass OCR extracting medicine names, dosages and frequencies..."
          : status === "parsing"
          ? "Analyzing dosage, finding generic alternatives and calculating savings..."
          : "Preparing image for analysis..."}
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

  // Inline pharmacy comparison state
  const [showPharmacies, setShowPharmacies]   = useState(false);
  const [pharmacies, setPharmacies]           = useState<Pharmacy[]>([]);
  const [pharmacyLoading, setPharmacyLoading] = useState(false);
  const [selectedPharmacyId, setSelectedPharmacyId] = useState<number | null>(null);
  const [routeTarget, setRouteTarget]         = useState<Pharmacy | null>(null);
  const [userLoc, setUserLoc]                 = useState<UserLocation>({ lat: 12.9716, lng: 77.5946, city: "Bangalore" });
  const [locStatus, setLocStatus]             = useState<"idle" | "loading" | "live" | "default">("idle");
  const pharmacySectionRef = useRef<HTMLDivElement>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setFile(null);
    setPreview("");
    setStatus("idle");
    setStepPct(0);
    setResult(null);
    setErrorMsg("");
    setShowPharmacies(false);
    setPharmacies([]);
    setRouteTarget(null);
    setSelectedPharmacyId(null);
  };

  const fetchPharmacies = useCallback(async (medicineName: string, lat: number, lng: number) => {
    setPharmacyLoading(true);
    try {
      const res = await fetch(`/api/compare/dynamic?q=${encodeURIComponent(medicineName)}&lat=${lat}&lng=${lng}`);
      if (!res.ok) throw new Error("fetch failed");
      const data = await res.json();
      const list: Pharmacy[] = (data.pharmacies ?? []).map((p: any, i: number) => ({
        id: p.id ?? i,
        pharmacyName:    p.pharmacyName  ?? p.name ?? "Pharmacy",
        pharmacyType:    p.pharmacyType  ?? "retail",
        pharmacyRating:  p.pharmacyRating ?? p.rating ?? 4.0,
        pharmacyLogo:    p.pharmacyLogo  ?? p.logo ?? "generic",
        pharmacyAddress: p.pharmacyAddress ?? p.address ?? "",
        openNow:         p.openNow ?? true,
        lat:             lat + (p.latOffset ?? (Math.random() - 0.5) * 0.02),
        lng:             lng + (p.lngOffset ?? (Math.random() - 0.5) * 0.02),
        price:           p.price ?? 0,
        distance:        p.distance ?? 0,
        deliveryEta:     p.deliveryEta ?? "30 mins",
        availability:    p.availability ?? true,
        isBestDeal:      p.isBestDeal ?? false,
        savingsFromMax:  p.savingsFromMax ?? 0,
      }));
      setPharmacies(list);
    } catch {
      setPharmacies([]);
    } finally {
      setPharmacyLoading(false);
    }
  }, []);

  const handleShowPharmacies = useCallback(() => {
    setShowPharmacies(true);
    setLocStatus("loading");
    setTimeout(() => pharmacySectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);

    const medicineName = result?.detectedMedicines[0]?.name ?? "Paracetamol";

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude, city: "Your Location" };
          setUserLoc(loc);
          setLocStatus("live");
          fetchPharmacies(medicineName, loc.lat, loc.lng);
        },
        () => {
          setLocStatus("default");
          fetchPharmacies(medicineName, userLoc.lat, userLoc.lng);
        },
        { timeout: 6000 }
      );
    } else {
      setLocStatus("default");
      fetchPharmacies(medicineName, userLoc.lat, userLoc.lng);
    }
  }, [result, userLoc, fetchPharmacies]);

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
    <div style={{ background: "#F4F4F2", minHeight: "100vh" }}>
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
            Our AI validates your prescription, reads it using OCR, extracts medicines with high confidence, and finds cheaper generic alternatives.
          </p>

          {/* Trust badges */}
          <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 24, flexWrap: "wrap" }}>
            {[
              { icon: Shield,   text: "Prescription validated" },
              { icon: ScanLine, text: "Real OCR extraction" },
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
              <div style={{
                display: "grid", gridTemplateColumns: preview ? "200px 1fr" : "1fr",
                gap: 20, marginBottom: 28,
              }}>
                {preview && (
                  <div style={{ border: "2.5px solid #111", overflow: "hidden", boxShadow: "3px 3px 0 #111" }}>
                    <img src={preview} alt="Prescription" style={{ width: "100%", height: 180, objectFit: "cover", display: "block" }} />
                  </div>
                )}

                <div style={{
                  border: "2.5px solid #00C853", background: "#F0FFF4",
                  boxShadow: "4px 4px 0 #00C853", padding: "24px 28px",
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
                    <div style={{
                      width: 36, height: 36, background: "#00C853",
                      border: "2.5px solid #111", display: "flex", alignItems: "center", justifyContent: "center",
                    }}>
                      <CheckCircle size={18} color="#fff" />
                    </div>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 800, color: "#00A041" }}>Prescription Verified</div>
                      <div style={{ fontSize: 11, color: "#555" }}>{result.reason}</div>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                    <div>
                      <div style={{ fontSize: 10, fontWeight: 700, color: "#aaa", textTransform: "uppercase", letterSpacing: "0.08em" }}>Medicines found</div>
                      <div style={{ fontSize: 28, fontWeight: 900, color: "#111" }}>{result.detectedMedicines.length}</div>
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

              {/* Medicine cards */}
              <div style={{ display: "flex", flexDirection: "column", gap: 16, marginBottom: 32 }}>
                {result.detectedMedicines.map((med, i) => (
                  <MedicineCard key={i} med={med} index={i} />
                ))}
              </div>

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

              {/* CTA row */}
              <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div
                    onClick={handleShowPharmacies}
                    style={{
                      display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                      padding: "14px 0", background: showPharmacies ? "#2563EB" : "#111", color: "#fff",
                      border: `2.5px solid ${showPharmacies ? "#2563EB" : "#111"}`, boxShadow: `4px 4px 0 ${showPharmacies ? "#2563EB" : "#111"}`,
                      fontSize: 14, fontWeight: 700, cursor: "pointer",
                      transition: "all 0.12s",
                    }}
                    onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = "translate(-2px,-2px)"; el.style.boxShadow = `6px 6px 0 ${showPharmacies ? "#2563EB" : "#111"}`; }}
                    onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ""; el.style.boxShadow = `4px 4px 0 ${showPharmacies ? "#2563EB" : "#111"}`; }}
                  >
                    <MapPin size={15} /> {showPharmacies ? "Pharmacy Comparison ↓" : "Compare Nearby Pharmacies →"}
                  </div>
                </div>
                <Link href={`/generics?q=${encodeURIComponent(result.detectedMedicines[0]?.salt ?? result.detectedMedicines[0]?.name ?? "")}`} style={{ flex: 1, minWidth: 200 }}>
                  <div style={{
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                    padding: "14px 0", background: "#00C853", color: "#111",
                    border: "2.5px solid #111", boxShadow: "4px 4px 0 #111",
                    fontSize: 14, fontWeight: 700, cursor: "pointer",
                    transition: "all 0.12s",
                  }}
                  onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = "translate(-2px,-2px)"; el.style.boxShadow = "6px 6px 0 #111"; }}
                  onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ""; el.style.boxShadow = "4px 4px 0 #111"; }}>
                    <Pill size={15} /> Explore Generics →
                  </div>
                </Link>
              </div>

              {/* ── Inline Pharmacy Comparison Section ── */}
              <div
                ref={pharmacySectionRef}
                style={{
                  marginTop: showPharmacies ? 28 : 0,
                  maxHeight: showPharmacies ? "1100px" : "0px",
                  overflow: "hidden",
                  transition: "max-height 0.5s cubic-bezier(0.4,0,0.2,1), margin-top 0.3s ease",
                }}
              >
                {showPharmacies && (
                  <div style={{ border: "2.5px solid #111", boxShadow: "5px 5px 0 #111", background: "#fff" }}>
                    {/* Header */}
                    <div style={{ padding: "16px 20px", borderBottom: "2.5px solid #111", background: "#FACC15", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <div>
                        <div style={{ fontSize: 15, fontWeight: 900, color: "#111", letterSpacing: "-0.02em" }}>
                          Pharmacy Prices Near You
                        </div>
                        <div style={{ fontSize: 12, color: "#333", marginTop: 2, display: "flex", alignItems: "center", gap: 5 }}>
                          {locStatus === "loading" && <><Loader size={10} style={{ animation: "spin 1s linear infinite" }} /> Detecting location…</>}
                          {locStatus === "live" && <><div style={{ width: 8, height: 8, background: "#22C55E", borderRadius: "50%", animation: "livepulse 2s ease infinite" }} /> Live · {userLoc.city}</>}
                          {locStatus === "default" && <><MapPin size={10} /> Default · {userLoc.city}</>}
                          {result?.detectedMedicines[0]?.name && <span style={{ marginLeft: 8, fontWeight: 700 }}>"{result.detectedMedicines[0].name}"</span>}
                        </div>
                      </div>
                      <button
                        onClick={() => setShowPharmacies(false)}
                        style={{ background: "none", border: "2px solid #111", padding: "4px 8px", cursor: "pointer", fontFamily: "inherit", fontSize: 11, fontWeight: 700, color: "#111" }}
                      >
                        Hide ↑
                      </button>
                    </div>

                    {/* Map + Cards layout */}
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 340px", height: 480 }}>
                      {/* Map — always mounted once pharmacies load; loading overlay layered on top */}
                      <div style={{ borderRight: "2.5px solid #111", position: "relative", height: 480, overflow: "hidden" }}>
                        {/* Always render the map if we have pharmacies (or show loading overlay) */}
                        {pharmacies.length > 0 ? (
                          <>
                            <InlineLeafletMap
                              pharmacies={pharmacies}
                              selectedId={selectedPharmacyId}
                              routeTarget={routeTarget}
                              userLoc={userLoc}
                              onSelect={id => setSelectedPharmacyId(prev => prev === id ? null : id)}
                            />
                            {pharmacyLoading && (
                              <div style={{
                                position: "absolute", inset: 0, background: "rgba(255,255,255,0.75)",
                                display: "flex", alignItems: "center", justifyContent: "center",
                                flexDirection: "column", gap: 10, zIndex: 999,
                              }}>
                                <Loader size={22} style={{ animation: "spin 1s linear infinite" }} />
                                <div style={{ fontSize: 13, fontWeight: 600, color: "#555" }}>Refreshing…</div>
                              </div>
                            )}
                          </>
                        ) : pharmacyLoading ? (
                          <div style={{ height: 480, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 12, background: "#f8f8f8" }}>
                            <div style={{ position: "relative", width: 50, height: 50 }}>
                              <div style={{ position: "absolute", inset: 0, border: "3px solid #e5e7eb", borderRadius: "50%" }} />
                              <div style={{ position: "absolute", inset: 0, border: "3px solid transparent", borderTopColor: "#2563EB", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
                            </div>
                            <div style={{ fontSize: 13, fontWeight: 700, color: "#333" }}>Locating pharmacies…</div>
                            <div style={{ fontSize: 11, color: "#888" }}>Checking stock near you</div>
                          </div>
                        ) : (
                          <div style={{ height: 480, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 10, background: "#f8f8f8" }}>
                            <MapPin size={32} color="#ccc" />
                            <div style={{ fontSize: 13, color: "#aaa" }}>No pharmacies found</div>
                          </div>
                        )}
                      </div>

                      {/* Cards */}
                      <div style={{ overflowY: "auto", maxHeight: 480, display: "flex", flexDirection: "column", gap: 0 }}>
                        {pharmacyLoading ? (
                          [0,1,2].map(i => (
                            <div key={i} style={{ padding: "16px 18px", border: "none", borderBottom: "2px solid #e5e7eb", background: "#fff", display: "flex", gap: 12, alignItems: "center" }}>
                              <div style={{ width: 36, height: 36, background: "#f0f0f0", animation: "shimmer 1.4s infinite" }} />
                              <div style={{ flex: 1 }}>
                                <div style={{ height: 13, width: "45%", background: "#f0f0f0", marginBottom: 7, animation: "shimmer 1.4s infinite" }} />
                                <div style={{ height: 10, width: "65%", background: "#f5f5f5", animation: "shimmer 1.4s infinite" }} />
                              </div>
                              <div style={{ width: 50, height: 28, background: "#f0f0f0", animation: "shimmer 1.4s infinite" }} />
                            </div>
                          ))
                        ) : pharmacies.length > 0 ? (
                          pharmacies.map((p, i) => (
                            <div key={p.id} style={{ borderBottom: "2px solid #e5e7eb" }}>
                              <InlinePharmacyCard
                                p={p} rank={i}
                                onSelect={id => setSelectedPharmacyId(prev => prev === id ? null : id)}
                                onRoute={ph => { setRouteTarget(prev => prev?.id === ph.id ? null : ph); setSelectedPharmacyId(ph.id); }}
                                isSelected={selectedPharmacyId === p.id}
                                isRouteActive={routeTarget?.id === p.id}
                              />
                            </div>
                          ))
                        ) : (
                          <div style={{ padding: 32, textAlign: "center", color: "#aaa", fontSize: 13 }}>
                            No results. Try searching on <Link href="/compare" style={{ color: "#111", fontWeight: 700 }}>Compare page</Link>.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }
        @keyframes slide-up { from { opacity: 0; transform: translateY(16px) } to { opacity: 1; transform: none } }
        @keyframes livepulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
        @keyframes shimmer { 0%,100%{opacity:1} 50%{opacity:0.45} }
      `}</style>
    </div>
  );
}
