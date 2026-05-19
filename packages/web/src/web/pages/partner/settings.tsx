import { useState, useEffect, useRef, useCallback } from "react";
import { PartnerLayout } from "../../components/partner-layout";
import { getPartnerToken } from "../../lib/partner-auth";
import { Save, MapPin, Clock, Phone, Store, CheckCircle, Loader, AlertTriangle } from "lucide-react";

interface PharmacyData {
  id: number;
  name: string;
  address: string;
  phone: string;
  type: string;
  lat: number | null;
  lng: number | null;
  openTime: string;
  closeTime: string;
  openDays: string[];
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TYPES = ["retail", "online", "hospital", "clinic"];

// ─── Light-theme base styles (matches Inventory/Dashboard) ───────────────────
const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 14px",
  background: "#fff",
  border: "2px solid #e5e7eb",
  color: "#111",
  fontSize: 13,
  fontWeight: 500,
  outline: "none",
  boxSizing: "border-box",
  fontFamily: "inherit",
  transition: "border-color 0.12s",
};

const labelStyle: React.CSSProperties = {
  fontSize: 10,
  fontWeight: 700,
  color: "#888",
  letterSpacing: "0.06em",
  textTransform: "uppercase",
  marginBottom: 6,
  display: "block",
};

// Section card — light themed
function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div style={{
      background: "#fff",
      border: "2.5px solid #111",
      boxShadow: "4px 4px 0 #111",
    }}>
      <div style={{
        display: "flex", alignItems: "center", gap: 10,
        padding: "16px 20px",
        borderBottom: "2px solid #111",
        background: "#fafafa",
      }}>
        <div style={{ color: "#111" }}>{icon}</div>
        <span style={{ fontSize: 14, fontWeight: 900, color: "#111" }}>{title}</span>
      </div>
      <div style={{ padding: "20px 24px" }}>
        {children}
      </div>
    </div>
  );
}

export default function PartnerSettingsPage() {
  const [form, setForm] = useState<PharmacyData>({
    id: 0,
    name: "",
    address: "",
    phone: "",
    type: "retail",
    lat: null,
    lng: null,
    openTime: "09:00",
    closeTime: "21:00",
    openDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const mapRef = useRef<HTMLDivElement>(null);
  const leafletRef = useRef<any>(null);
  const markerRef = useRef<any>(null);

  useEffect(() => {
    (async () => {
      try {
        const token = getPartnerToken();
        const res = await fetch("/api/partner/pharmacy", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error("Failed to load pharmacy data");
        const data = await res.json();
        setForm({
          ...data,
          openDays: data.openDays || ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
          openTime: data.openTime || "09:00",
          closeTime: data.closeTime || "21:00",
        });
      } catch (e: any) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Init Leaflet map — only runs once after loading
  useEffect(() => {
    if (loading || !mapRef.current) return;
    const initMap = async () => {
      const L = await import("leaflet" as any);
      await import("leaflet/dist/leaflet.css" as any);
      if (leafletRef.current) return;
      const lat = form.lat ?? 28.6139;
      const lng = form.lng ?? 77.209;
      const map = L.map(mapRef.current!, { zoomControl: true }).setView([lat, lng], 13);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap",
      }).addTo(map);
      const icon = L.divIcon({
        html: `<div style="width:24px;height:24px;background:#FACC15;border:3px solid #111;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,0.3)"></div>`,
        iconSize: [24, 24], iconAnchor: [12, 12], className: "",
      });
      const marker = L.marker([lat, lng], { icon, draggable: true }).addTo(map);
      markerRef.current = marker;
      marker.on("dragend", (e: any) => {
        const pos = e.target.getLatLng();
        setForm((f) => ({ ...f, lat: Math.round(pos.lat * 1e6) / 1e6, lng: Math.round(pos.lng * 1e6) / 1e6 }));
      });
      map.on("click", (e: any) => {
        marker.setLatLng(e.latlng);
        setForm((f) => ({ ...f, lat: Math.round(e.latlng.lat * 1e6) / 1e6, lng: Math.round(e.latlng.lng * 1e6) / 1e6 }));
      });
      leafletRef.current = map;
    };
    initMap();
  }, [loading]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const token = getPartnerToken();
      const res = await fetch("/api/partner/pharmacy", {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Save failed");
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }, [form]);

  const handleName    = useCallback((e: React.ChangeEvent<HTMLInputElement>)   => setForm((f) => ({ ...f, name: e.target.value })), []);
  const handleType    = useCallback((e: React.ChangeEvent<HTMLSelectElement>)  => setForm((f) => ({ ...f, type: e.target.value })), []);
  const handleAddress = useCallback((e: React.ChangeEvent<HTMLInputElement>)   => setForm((f) => ({ ...f, address: e.target.value })), []);
  const handlePhone   = useCallback((e: React.ChangeEvent<HTMLInputElement>)   => setForm((f) => ({ ...f, phone: e.target.value })), []);
  const handleOpenTime  = useCallback((e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, openTime: e.target.value })), []);
  const handleCloseTime = useCallback((e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, closeTime: e.target.value })), []);
  const toggleDay = useCallback((day: string) => {
    setForm((f) => ({
      ...f,
      openDays: f.openDays.includes(day)
        ? f.openDays.filter((d) => d !== day)
        : [...f.openDays, day],
    }));
  }, []);

  if (loading) {
    return (
      <PartnerLayout>
        <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 400, flexDirection: "column", gap: 14 }}>
          <Loader size={28} color="#111" style={{ animation: "spin 1s linear infinite" }} />
          <div style={{ fontSize: 14, color: "#888" }}>Loading settings…</div>
        </div>
      </PartnerLayout>
    );
  }

  return (
    <PartnerLayout>
      <style>{`
        @keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
        .settings-input:focus { border-color: #111 !important; box-shadow: 2px 2px 0 #111; }
        .settings-select:focus { border-color: #111 !important; }
      `}</style>

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 28 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 900, color: "#111", letterSpacing: "-0.03em", marginBottom: 4 }}>
            Pharmacy Settings
          </h1>
          <p style={{ fontSize: 13, color: "#888" }}>
            Keep your info accurate to rank higher in searches
          </p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          style={{
            display: "flex", alignItems: "center", gap: 8,
            padding: "11px 22px",
            background: saved ? "#22C55E" : "#111",
            color: saved ? "#fff" : "#FACC15",
            border: "2.5px solid #111",
            fontSize: 13, fontWeight: 800,
            cursor: saving ? "not-allowed" : "pointer",
            fontFamily: "inherit",
            transition: "background 0.18s, color 0.18s",
            boxShadow: "3px 3px 0 #FACC1566",
          }}
        >
          {saving
            ? <><Loader size={14} style={{ animation: "spin 1s linear infinite" }} /> Saving…</>
            : saved
            ? <><CheckCircle size={14} /> Saved!</>
            : <><Save size={14} /> Save Changes</>
          }
        </button>
      </div>

      {/* ── Error ──────────────────────────────────────────────────────── */}
      {error && (
        <div style={{
          display: "flex", alignItems: "center", gap: 10,
          padding: "12px 16px", marginBottom: 20,
          background: "#FEF2F2", border: "2px solid #EF4444",
          boxShadow: "3px 3px 0 #EF444433",
          fontSize: 13, color: "#991B1B", fontWeight: 600,
        }}>
          <AlertTriangle size={14} color="#EF4444" />
          {error}
        </div>
      )}

      {/* ── Saved toast ─────────────────────────────────────────────────── */}
      {saved && (
        <div style={{
          position: "fixed", bottom: 28, right: 28, zIndex: 9999,
          background: "#111", color: "#FACC15",
          padding: "12px 18px", border: "2.5px solid #111",
          boxShadow: "4px 4px 0 #11133",
          display: "flex", alignItems: "center", gap: 10,
          fontSize: 13, fontWeight: 700,
          animation: "toastIn 0.25s ease",
        }}>
          <CheckCircle size={15} />
          Settings saved successfully.
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 24, maxWidth: 820 }}>
        {/* ── Basic Information ──────────────────────────────────────────── */}
        <Section icon={<Store size={15} />} title="Basic Information">
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px 20px" }}>
            <div>
              <label style={labelStyle}>Pharmacy Name</label>
              <input
                className="settings-input"
                style={inputStyle}
                value={form.name}
                onChange={handleName}
                placeholder="e.g. Apollo Pharmacy"
              />
            </div>
            <div>
              <label style={labelStyle}>Type</label>
              <select
                className="settings-select"
                style={{ ...inputStyle, cursor: "pointer" }}
                value={form.type}
                onChange={handleType}
              >
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ gridColumn: "1 / -1" }}>
              <label style={labelStyle}>Address</label>
              <input
                className="settings-input"
                style={inputStyle}
                value={form.address}
                onChange={handleAddress}
                placeholder="Full pharmacy address"
              />
            </div>
            <div>
              <label style={labelStyle}>Phone Number</label>
              <div style={{ position: "relative" }}>
                <Phone size={13} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "#aaa" }} />
                <input
                  className="settings-input"
                  style={{ ...inputStyle, paddingLeft: 34 }}
                  value={form.phone}
                  onChange={handlePhone}
                  placeholder="+91-XXXXXXXXXX"
                />
              </div>
            </div>
          </div>
        </Section>

        {/* ── Opening Hours ──────────────────────────────────────────────── */}
        <Section icon={<Clock size={15} />} title="Opening Hours">
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px 20px", marginBottom: 20 }}>
            <div>
              <label style={labelStyle}>Opening Time</label>
              <input
                type="time"
                className="settings-input"
                style={inputStyle}
                value={form.openTime}
                onChange={handleOpenTime}
              />
            </div>
            <div>
              <label style={labelStyle}>Closing Time</label>
              <input
                type="time"
                className="settings-input"
                style={inputStyle}
                value={form.closeTime}
                onChange={handleCloseTime}
              />
            </div>
          </div>
          <div>
            <label style={labelStyle}>Open Days</label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {DAYS.map((day) => (
                <DayButton
                  key={day}
                  day={day}
                  active={form.openDays.includes(day)}
                  onToggle={toggleDay}
                />
              ))}
            </div>
          </div>
        </Section>

        {/* ── Location ───────────────────────────────────────────────────── */}
        <Section icon={<MapPin size={15} />} title="Location on Map">
          <p style={{ fontSize: 13, color: "#666", marginBottom: 14 }}>
            Click on the map or drag the marker to set your exact location.
            {form.lat && form.lng && (
              <span style={{ marginLeft: 8, color: "#2563EB", fontWeight: 700, fontSize: 12 }}>
                {form.lat}, {form.lng}
              </span>
            )}
          </p>
          <div
            ref={mapRef}
            style={{
              width: "100%",
              height: 320,
              overflow: "hidden",
              border: "2px solid #e5e7eb",
              background: "#f0f0f0",
            }}
          />
        </Section>
      </div>
    </PartnerLayout>
  );
}

// ─── Day toggle button — light themed ─────────────────────────────────────────
function DayButton({ day, active, onToggle }: { day: string; active: boolean; onToggle: (day: string) => void }) {
  const handleClick = useCallback(() => onToggle(day), [day, onToggle]);
  return (
    <button
      onClick={handleClick}
      style={{
        padding: "7px 14px",
        border: "2px solid",
        fontSize: 12,
        fontWeight: 800,
        cursor: "pointer",
        transition: "all 0.12s",
        fontFamily: "inherit",
        background: active ? "#111" : "#fff",
        borderColor: active ? "#111" : "#e5e7eb",
        color: active ? "#FACC15" : "#888",
        boxShadow: active ? "2px 2px 0 #FACC1566" : "none",
      }}
    >
      {day}
    </button>
  );
}
