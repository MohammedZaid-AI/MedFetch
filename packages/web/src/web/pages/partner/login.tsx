import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation, Link, useRoute } from "wouter";
import { savePartner } from "../../lib/partner-auth";
import {
  Eye, EyeOff, ArrowRight, Building2, Mail, Lock, User, Phone,
  MapPin, CheckCircle, Copy, Navigation,
} from "lucide-react";

type Mode = "login" | "register";

// ─── Field ────────────────────────────────────────────────────────────────────
function Field({ icon: Icon, type = "text", placeholder, value, onChange, label, error }: {
  icon: React.ElementType; type?: string; placeholder: string;
  value: string; onChange: (v: string) => void; label?: string; error?: string;
}) {
  return (
    <div style={{ marginBottom: 16 }}>
      {label && (
        <label style={{ fontSize: 11, fontWeight: 700, color: "#555", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: 6 }}>
          {label}
        </label>
      )}
      <div style={{ position: "relative" }}>
        <div style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", zIndex: 1 }}>
          <Icon size={14} color="#aaa" />
        </div>
        <input
          className="partner-input"
          type={type}
          placeholder={placeholder}
          value={value}
          onChange={e => onChange(e.target.value)}
          autoComplete="off"
          data-lpignore="true"
          data-form-type="other"
          style={{ paddingLeft: 36, borderColor: error ? "#EF4444" : undefined }}
        />
      </div>
      {error && <div style={{ fontSize: 10, color: "#EF4444", fontWeight: 600, marginTop: 3 }}>{error}</div>}
    </div>
  );
}

// ─── PasswordField ────────────────────────────────────────────────────────────
function PasswordField({ value, onChange, label = "Password *", placeholder = "Min. 6 characters" }: {
  value: string; onChange: (v: string) => void; label?: string; placeholder?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={{ fontSize: 11, fontWeight: 700, color: "#555", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: 6 }}>
        {label}
      </label>
      <div style={{ position: "relative" }}>
        <div style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", zIndex: 1 }}>
          <Lock size={14} color="#aaa" />
        </div>
        <input className="partner-input" type={show ? "text" : "password"} placeholder={placeholder}
          value={value} onChange={e => onChange(e.target.value)}
          autoComplete="new-password"
          data-lpignore="true"
          data-form-type="other"
          style={{ paddingLeft: 36, paddingRight: 40 }} />
        <button type="button" onClick={() => setShow(v => !v)}
          style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", padding: 2, display: "flex" }}
          tabIndex={-1}>
          {show ? <EyeOff size={14} color="#aaa" /> : <Eye size={14} color="#aaa" />}
        </button>
      </div>
    </div>
  );
}

// ─── MapCanvas — stable, defined outside so never remounts ───────────────────
function MapCanvas({
  lat, lng, onPick,
}: {
  lat: number | null;
  lng: number | null;
  onPick: (lat: number, lng: number) => void;
}) {
  const mapDiv = useRef<HTMLDivElement>(null);
  const mapObj = useRef<any>(null);
  const markerObj = useRef<any>(null);
  const iconRef = useRef<any>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  // Init map once
  useEffect(() => {
    if (!mapDiv.current || mapObj.current) return;

    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    document.head.appendChild(link);

    const script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.onload = () => {
      const L = (window as any).L;
      const map = L.map(mapDiv.current!, { zoomControl: true }).setView([12.9716, 77.5946], 12);
      mapObj.current = map;

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap contributors",
      }).addTo(map);

      iconRef.current = L.divIcon({
        html: `<div style="width:26px;height:26px;background:#111;border:3px solid #FACC15;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 3px 8px rgba(0,0,0,0.5)"></div>`,
        iconSize: [26, 26], iconAnchor: [13, 26], className: "",
      });

      map.on("click", (e: any) => {
        const la = Math.round(e.latlng.lat * 1e6) / 1e6;
        const lo = Math.round(e.latlng.lng * 1e6) / 1e6;
        if (markerObj.current) {
          markerObj.current.setLatLng([la, lo]);
        } else {
          markerObj.current = L.marker([la, lo], { icon: iconRef.current, draggable: true }).addTo(map);
          markerObj.current.on("dragend", (ev: any) => {
            const { lat: dla, lng: dlo } = ev.target.getLatLng();
            onPickRef.current(Math.round(dla * 1e6) / 1e6, Math.round(dlo * 1e6) / 1e6);
          });
        }
        onPickRef.current(la, lo);
      });
    };
    document.head.appendChild(script);

    return () => {
      if (mapObj.current) {
        mapObj.current.remove();
        mapObj.current = null;
        markerObj.current = null;
      }
    };
  }, []);

  // Sync marker when lat/lng change (from typing in inputs)
  useEffect(() => {
    if (lat == null || lng == null) return;
    const L = (window as any).L;
    if (!L || !mapObj.current) return;

    if (markerObj.current) {
      markerObj.current.setLatLng([lat, lng]);
    } else {
      markerObj.current = L.marker([lat, lng], { icon: iconRef.current, draggable: true }).addTo(mapObj.current);
      markerObj.current.on("dragend", (ev: any) => {
        const { lat: dla, lng: dlo } = ev.target.getLatLng();
        onPickRef.current(Math.round(dla * 1e6) / 1e6, Math.round(dlo * 1e6) / 1e6);
      });
    }
    mapObj.current.setView([lat, lng], Math.max(mapObj.current.getZoom(), 15), { animate: true });
  }, [lat, lng]);

  return (
    <div
      ref={mapDiv}
      style={{
        height: 240,
        width: "100%",
        border: (lat != null && lng != null) ? "2px solid #16a34a" : "2px solid #ddd",
        cursor: "crosshair",
        transition: "border-color 0.2s",
      }}
    />
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function PartnerLoginPage() {
  const [, navigate] = useLocation();
  const [isRegisterRoute] = useRoute("/partner/register");
  const [mode, setMode] = useState<Mode>(isRegisterRoute ? "register" : "login");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Login fields
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Register fields
  const [reg, setReg] = useState({
    ownerName: "", email: "", password: "",
    pharmacyName: "", address: "", phone: "",
  });
  const setRegF = (k: keyof typeof reg) => (v: string) => setReg(p => ({ ...p, [k]: v }));

  // Coordinate strings — user types freely, we parse separately
  const [latStr, setLatStr] = useState("");
  const [lngStr, setLngStr] = useState("");
  const [latErr, setLatErr] = useState("");
  const [lngErr, setLngErr] = useState("");
  const [gpsLoading, setGpsLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [geoAddr, setGeoAddr] = useState("");

  // Parsed — null when empty/invalid
  const parsedLat: number | null = (() => {
    const n = parseFloat(latStr);
    return (!isNaN(n) && n >= -90 && n <= 90) ? n : null;
  })();
  const parsedLng: number | null = (() => {
    const n = parseFloat(lngStr);
    return (!isNaN(n) && n >= -180 && n <= 180) ? n : null;
  })();
  const hasCoords = parsedLat !== null && parsedLng !== null;

  // Reverse geocode
  const reverseGeocode = useCallback(async (la: number, lo: number) => {
    setGeocoding(true);
    try {
      const r = await fetch(
        `https://nominatim.openstreetmap.org/reverse?lat=${la}&lon=${lo}&format=json`,
        { headers: { "Accept-Language": "en" } }
      );
      const d = await r.json();
      if (d?.display_name) {
        setGeoAddr(d.display_name as string);
        const a = d.address ?? {};
        const short = [a.road, a.suburb, a.city || a.town || a.village, a.state]
          .filter(Boolean).join(", ");
        setReg(prev => ({
          ...prev,
          address: prev.address || short || (d.display_name as string).split(",").slice(0, 3).join(",").trim(),
        }));
      }
    } catch { /* silent */ } finally { setGeocoding(false); }
  }, []);

  // Lat input change
  const onLatChange = (val: string) => {
    setLatStr(val);
    if (!val || val === "-") { setLatErr(""); return; }
    const n = parseFloat(val);
    if (isNaN(n)) { setLatErr("Invalid number"); return; }
    if (n < -90 || n > 90) { setLatErr("−90 to 90"); return; }
    setLatErr("");
    const lo = parseFloat(lngStr);
    if (!isNaN(lo) && lo >= -180 && lo <= 180) {
      reverseGeocode(Math.round(n * 1e6) / 1e6, Math.round(lo * 1e6) / 1e6);
    }
  };

  // Lng input change
  const onLngChange = (val: string) => {
    setLngStr(val);
    if (!val || val === "-") { setLngErr(""); return; }
    const n = parseFloat(val);
    if (isNaN(n)) { setLngErr("Invalid number"); return; }
    if (n < -180 || n > 180) { setLngErr("−180 to 180"); return; }
    setLngErr("");
    const la = parseFloat(latStr);
    if (!isNaN(la) && la >= -90 && la <= 90) {
      reverseGeocode(Math.round(la * 1e6) / 1e6, Math.round(n * 1e6) / 1e6);
    }
  };

  // Map click / drag → update input fields
  const onMapPick = useCallback((la: number, lo: number) => {
    setLatStr(String(la));
    setLngStr(String(lo));
    setLatErr(""); setLngErr("");
    reverseGeocode(la, lo);
  }, [reverseGeocode]);

  // GPS
  const useCurrentLocation = () => {
    if (!navigator.geolocation) { alert("Geolocation not supported."); return; }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        const la = Math.round(pos.coords.latitude * 1e6) / 1e6;
        const lo = Math.round(pos.coords.longitude * 1e6) / 1e6;
        setLatStr(String(la));
        setLngStr(String(lo));
        setLatErr(""); setLngErr("");
        reverseGeocode(la, lo);
        setGpsLoading(false);
      },
      () => {
        alert("Location access denied. Enter coordinates manually.");
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Copy coords
  const copyCoords = () => {
    if (!hasCoords) return;
    navigator.clipboard.writeText(`${parsedLat}, ${parsedLng}`)
      .then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };

  // Login submit
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError("");
    try {
      const res = await fetch("/api/partner/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Login failed"); return; }
      savePartner(data.token, data.partner);
      navigate("/partner/dashboard");
    } catch { setError("Network error."); } finally { setLoading(false); }
  };

  // Register submit
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reg.ownerName || !reg.email || !reg.password || !reg.pharmacyName || !reg.address) {
      setError("Please fill all required fields."); return;
    }
    if (!hasCoords) {
      setError("Please enter valid coordinates or pick a location on the map."); return;
    }
    setLoading(true); setError("");
    try {
      const res = await fetch("/api/partner/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerName: reg.ownerName,
          ownerEmail: reg.email,
          password: reg.password,
          pharmacyName: reg.pharmacyName,
          address: reg.address,
          phone: reg.phone,
          lat: parsedLat,
          lng: parsedLng,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Registration failed"); return; }
      savePartner(data.token, data.partner);
      // Sync to pharmacy_owners table for admin visibility
      try {
        await fetch("/api/admin/owners/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ownerName: reg.ownerName,
            email: reg.email,
            phone: reg.phone,
            pharmacyId: data.partner?.id ?? null,
          }),
        });
      } catch {}
      navigate("/partner/dashboard");
    } catch { setError("Network error."); } finally { setLoading(false); }
  };

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div style={{
      minHeight: "100vh",
      background: "#111",
      backgroundImage: "linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)",
      backgroundSize: "44px 44px",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "40px 24px",
      fontFamily: "'Space Grotesk', system-ui, sans-serif",
    }}>
      <div style={{ width: "100%", maxWidth: mode === "register" ? 960 : 440 }}>

        <Link href="/partner" style={{
          display: "inline-flex", alignItems: "center", gap: 6,
          fontSize: 12, color: "#888", textDecoration: "none",
          marginBottom: 24, fontWeight: 600,
        }}>
          ← Partner Portal
        </Link>

        <div style={{ background: "#fff", border: "2.5px solid #333", boxShadow: "8px 8px 0 #FACC1544" }}>

          {/* Header */}
          <div style={{ padding: "28px 32px 24px", borderBottom: "2px solid #f0f0f0" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
              <div style={{ width: 34, height: 34, background: "#111", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 900, color: "#FACC15" }}>M</div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 900, color: "#111" }}>MedFetch</div>
                <div style={{ fontSize: 9, color: "#FACC15", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase" }}>Partner Portal</div>
              </div>
            </div>
            <h1 style={{ fontSize: 26, fontWeight: 900, color: "#111", letterSpacing: "-0.03em", margin: "0 0 4px" }}>
              {mode === "login" ? "Welcome back, partner" : "Register your pharmacy"}
            </h1>
            <p style={{ fontSize: 13, color: "#888", margin: 0 }}>
              {mode === "login"
                ? "Sign in to your pharmacy management dashboard."
                : "Create your partner account and start managing inventory."}
            </p>
          </div>

          {/* Tabs */}
          <div style={{ display: "flex", borderBottom: "2px solid #f0f0f0" }}>
            {(["login", "register"] as Mode[]).map(m => (
              <button key={m} onClick={() => { setMode(m); setError(""); }} style={{
                flex: 1, padding: "12px", border: "none", cursor: "pointer",
                fontFamily: "inherit", fontSize: 12, fontWeight: 800,
                textTransform: "capitalize",
                background: mode === m ? "#111" : "#fff",
                color: mode === m ? "#FACC15" : "#888",
                letterSpacing: "0.02em", transition: "all 0.12s",
              }}>
                {m === "login" ? "Partner Login" : "Register Pharmacy"}
              </button>
            ))}
          </div>

          <div style={{ padding: "28px 32px" }}>

            {error && (
              <div style={{
                padding: "10px 14px", background: "#FEF2F2",
                border: "2px solid #EF4444", marginBottom: 20,
                fontSize: 12, color: "#991B1B", fontWeight: 600,
              }}>
                {error}
              </div>
            )}

            {/* ══════════ LOGIN ══════════ */}
            {mode === "login" ? (
              <form onSubmit={handleLogin} noValidate autoComplete="off">
                <Field icon={Mail} type="email" placeholder="partner@pharmacy.com"
                  value={loginEmail} onChange={setLoginEmail} label="Email Address" />
                <PasswordField value={loginPassword} onChange={setLoginPassword}
                  label="Password" placeholder="Your password" />
                <button type="submit" disabled={loading} style={{
                  width: "100%", padding: "14px",
                  background: loading ? "#555" : "#111",
                  color: "#FACC15", border: "2.5px solid #111",
                  fontSize: 14, fontWeight: 800,
                  cursor: loading ? "default" : "pointer",
                  fontFamily: "inherit",
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                  boxShadow: "4px 4px 0 #FACC1544",
                }}>
                  {loading ? "Signing in…" : <><span>Sign In to Dashboard</span><ArrowRight size={15} /></>}
                </button>
                <div style={{
                  marginTop: 16, padding: "10px 14px",
                  background: "#FFFBEB", border: "1.5px solid #FACC15",
                  fontSize: 11, color: "#92400E",
                }}>
                  <strong>Demo:</strong> demo@pharmacy.com / demo123
                </div>
              </form>

            ) : (
              /* ══════════ REGISTER ══════════ */
              <form onSubmit={handleRegister} noValidate autoComplete="off">
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 36px" }}>

                  {/* ── LEFT: Pharmacy details ── */}
                  <div>
                    <div style={{
                      fontSize: 10, fontWeight: 700, color: "#aaa",
                      textTransform: "uppercase", letterSpacing: "0.07em",
                      marginBottom: 14, paddingBottom: 8, borderBottom: "1.5px solid #f0f0f0",
                    }}>
                      Pharmacy Details
                    </div>

                    <Field icon={User} placeholder="Owner full name"
                      value={reg.ownerName} onChange={setRegF("ownerName")} label="Owner Name *" />
                    <Field icon={Mail} type="email" placeholder="owner@pharmacy.com"
                      value={reg.email} onChange={setRegF("email")} label="Email Address *" />
                    <Field icon={Building2} placeholder="Apollo Pharmacy, MG Road"
                      value={reg.pharmacyName} onChange={setRegF("pharmacyName")} label="Pharmacy Name *" />
                    <Field icon={MapPin} placeholder="123 Main St, Bangalore"
                      value={reg.address} onChange={setRegF("address")} label="Street Address *" />
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 12px" }}>
                      <Field icon={Phone} placeholder="+91 98765 43210"
                        value={reg.phone} onChange={setRegF("phone")} label="Phone Number" />
                      <PasswordField value={reg.password} onChange={setRegF("password")} />
                    </div>
                  </div>

                  {/* ── RIGHT: Location ── */}
                  <div>
                    <div style={{
                      fontSize: 10, fontWeight: 700, color: "#aaa",
                      textTransform: "uppercase", letterSpacing: "0.07em",
                      marginBottom: 14, paddingBottom: 8, borderBottom: "1.5px solid #f0f0f0",
                    }}>
                      Location on Map
                    </div>

                    {/* ═══════════════════════════════════════════════
                        COORDINATE INPUT SECTION — always visible
                    ════════════════════════════════════════════════ */}
                    <div style={{
                      marginBottom: 16,
                      padding: 14,
                      background: "#F8F8F8",
                      border: "2px solid #D0D0D0",
                    }}>

                      {/* Section label */}
                      <div style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        marginBottom: 12,
                      }}>
                        <MapPin size={13} color="#111" />
                        <span style={{
                          fontSize: 11,
                          fontWeight: 800,
                          color: "#111",
                          textTransform: "uppercase",
                          letterSpacing: "0.05em",
                        }}>
                          📍 Manual Coordinates
                        </span>
                      </div>

                      {/* TWO INPUTS SIDE BY SIDE */}
                      <div style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: "0 12px",
                        marginBottom: 10,
                      }}>

                        {/* --- LATITUDE INPUT --- */}
                        <div>
                          <label style={{
                            display: "block",
                            marginBottom: 6,
                            fontSize: 11,
                            fontWeight: 700,
                            color: "#333",
                            textTransform: "uppercase",
                            letterSpacing: "0.04em",
                          }}>
                            Latitude
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="12.9716"
                            value={latStr}
                            onChange={e => onLatChange(e.target.value)}
                            style={{
                              display: "block",
                              width: "100%",
                              boxSizing: "border-box",
                              height: 44,
                              padding: "0 12px",
                              fontSize: 15,
                              fontWeight: 600,
                              fontFamily: "inherit",
                              color: "#111",
                              background: "#FFFFFF",
                              border: `2px solid ${latErr ? "#EF4444" : "#999999"}`,
                              borderRadius: 0,
                              outline: "none",
                              appearance: "none",
                            }}
                          />
                          {latErr ? (
                            <div style={{ fontSize: 10, color: "#EF4444", fontWeight: 600, marginTop: 3 }}>{latErr}</div>
                          ) : (
                            <div style={{ fontSize: 9, color: "#888", marginTop: 3 }}>Range: −90 to 90</div>
                          )}
                        </div>

                        {/* --- LONGITUDE INPUT --- */}
                        <div>
                          <label style={{
                            display: "block",
                            marginBottom: 6,
                            fontSize: 11,
                            fontWeight: 700,
                            color: "#333",
                            textTransform: "uppercase",
                            letterSpacing: "0.04em",
                          }}>
                            Longitude
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="77.5946"
                            value={lngStr}
                            onChange={e => onLngChange(e.target.value)}
                            style={{
                              display: "block",
                              width: "100%",
                              boxSizing: "border-box",
                              height: 44,
                              padding: "0 12px",
                              fontSize: 15,
                              fontWeight: 600,
                              fontFamily: "inherit",
                              color: "#111",
                              background: "#FFFFFF",
                              border: `2px solid ${lngErr ? "#EF4444" : "#999999"}`,
                              borderRadius: 0,
                              outline: "none",
                              appearance: "none",
                            }}
                          />
                          {lngErr ? (
                            <div style={{ fontSize: 10, color: "#EF4444", fontWeight: 600, marginTop: 3 }}>{lngErr}</div>
                          ) : (
                            <div style={{ fontSize: 9, color: "#888", marginTop: 3 }}>Range: −180 to 180</div>
                          )}
                        </div>
                      </div>

                      {/* GPS Button */}
                      <button
                        type="button"
                        onClick={useCurrentLocation}
                        disabled={gpsLoading}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 6,
                          width: "100%",
                          height: 36,
                          background: gpsLoading ? "#eee" : "#111",
                          color: gpsLoading ? "#999" : "#FACC15",
                          border: "none",
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: gpsLoading ? "not-allowed" : "pointer",
                          fontFamily: "inherit",
                          letterSpacing: "0.03em",
                          textTransform: "uppercase",
                        }}
                      >
                        <Navigation size={12} />
                        {gpsLoading ? "Detecting location…" : "Use Current Location"}
                      </button>

                      {/* Confirmed coords badge */}
                      {hasCoords && (
                        <div style={{
                          marginTop: 10,
                          padding: "8px 10px",
                          background: "#F0FDF4",
                          border: "1.5px solid #16a34a",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                        }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <CheckCircle size={12} color="#16a34a" />
                            <div>
                              <div style={{ fontSize: 11, fontWeight: 800, color: "#15803d" }}>
                                {parsedLat!.toFixed(6)}, {parsedLng!.toFixed(6)}
                              </div>
                              {geocoding
                                ? <div style={{ fontSize: 9, color: "#888", marginTop: 1 }}>Fetching address…</div>
                                : geoAddr && (
                                  <div style={{ fontSize: 9, color: "#555", marginTop: 1, maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                    {geoAddr.split(",").slice(0, 3).join(",")}
                                  </div>
                                )
                              }
                            </div>
                          </div>
                          <button type="button" onClick={copyCoords} style={{
                            display: "flex", alignItems: "center", gap: 4,
                            padding: "3px 8px",
                            background: copied ? "#16a34a" : "#fff",
                            color: copied ? "#fff" : "#555",
                            border: "1.5px solid #ccc",
                            fontSize: 10, fontWeight: 700,
                            cursor: "pointer", fontFamily: "inherit",
                          }}>
                            <Copy size={9} /> {copied ? "Copied!" : "Copy"}
                          </button>
                        </div>
                      )}
                    </div>
                    {/* ═══════════════ END COORDINATE SECTION ═══════════════ */}

                    {/* Map hint */}
                    <div style={{ fontSize: 10, color: "#888", marginBottom: 8 }}>
                      Or click the map / drag the pin — inputs update automatically.
                    </div>

                    {/* Leaflet map */}
                    <MapCanvas lat={parsedLat} lng={parsedLng} onPick={onMapPick} />

                    <div style={{ fontSize: 10, color: "#aaa", marginTop: 5, display: "flex", alignItems: "center", gap: 4 }}>
                      <span style={{ display: "inline-block", width: 8, height: 8, background: "#FACC15", border: "1.5px solid #111", borderRadius: "50% 50% 50% 0", transform: "rotate(-45deg)" }} />
                      Draggable pharmacy pin
                    </div>
                  </div>
                  {/* ── end RIGHT column ── */}

                </div>
                {/* ── end grid ── */}

                {/* Submit button */}
                <button
                  type="submit"
                  disabled={loading || !hasCoords}
                  style={{
                    width: "100%",
                    padding: "15px",
                    marginTop: 20,
                    background: loading ? "#333" : !hasCoords ? "#e5e5e5" : "#FACC15",
                    color: loading ? "#fff" : !hasCoords ? "#999" : "#111",
                    border: "2.5px solid #111",
                    fontSize: 14,
                    fontWeight: 800,
                    cursor: (loading || !hasCoords) ? "not-allowed" : "pointer",
                    fontFamily: "inherit",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    boxShadow: (loading || !hasCoords) ? "2px 2px 0 #111" : "6px 6px 0 #111",
                    transition: "transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease",
                    userSelect: "none",
                  }}
                  onMouseOver={e => {
                    if (loading || !hasCoords) return;
                    const el = e.currentTarget as HTMLElement;
                    el.style.transform = "translate(-2px,-2px)";
                    el.style.boxShadow = "8px 8px 0 #111";
                    const arrow = el.querySelector(".btn-arrow") as HTMLElement;
                    if (arrow) arrow.style.transform = "translateX(4px)";
                  }}
                  onMouseOut={e => {
                    if (loading || !hasCoords) return;
                    const el = e.currentTarget as HTMLElement;
                    el.style.transform = "";
                    el.style.boxShadow = "6px 6px 0 #111";
                    const arrow = el.querySelector(".btn-arrow") as HTMLElement;
                    if (arrow) arrow.style.transform = "";
                  }}
                  onMouseDown={e => {
                    if (loading || !hasCoords) return;
                    const el = e.currentTarget as HTMLElement;
                    el.style.transform = "translate(4px,4px)";
                    el.style.boxShadow = "2px 2px 0 #111";
                  }}
                  onMouseUp={e => {
                    if (loading || !hasCoords) return;
                    const el = e.currentTarget as HTMLElement;
                    el.style.transform = "translate(-2px,-2px)";
                    el.style.boxShadow = "8px 8px 0 #111";
                  }}
                >
                  {loading ? (
                    <>
                      <span style={{ width: 14, height: 14, border: "2px solid rgba(255,255,255,0.3)", borderTopColor: "#fff", borderRadius: "50%", display: "inline-block", animation: "spin 0.7s linear infinite", flexShrink: 0 }} />
                      Creating account…
                    </>
                  ) : !hasCoords ? (
                    <><MapPin size={15} /><span>Enter coordinates to continue</span></>
                  ) : (
                    <>
                      <span>Create Partner Account</span>
                      <span className="btn-arrow" style={{ display: "inline-flex", transition: "transform 0.15s ease" }}>
                        <ArrowRight size={15} />
                      </span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
