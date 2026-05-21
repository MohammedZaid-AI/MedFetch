import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { Users, Store, Building2, Pill, BarChart2, Database } from "lucide-react";

interface Stats {
  consumers: number;
  pharmacyOwners: number;
  pharmacies: number;
  inventory: number;
  medicines: number;
  searches: number;
  prescriptions: number;
}

const NAV = [
  { path: "/admin", label: "Overview", icon: BarChart2 },
  { path: "/admin/consumers", label: "Consumers", icon: Users },
  { path: "/admin/owners", label: "Pharmacy Owners", icon: Store },
  { path: "/admin/pharmacies", label: "Pharmacies", icon: Building2 },
  { path: "/admin/inventory", label: "Inventory", icon: Pill },
];

export function AdminLayout({ children }: { children: React.ReactNode }) {
  const [loc] = useLocation();
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    fetch("/api/admin/stats").then(r => r.json()).then(setStats).catch(() => {});
    const t = setInterval(() => {
      fetch("/api/admin/stats").then(r => r.json()).then(setStats).catch(() => {});
    }, 10000);
    return () => clearInterval(t);
  }, []);

  return (
    <div style={{
      minHeight: "100vh", display: "flex",
      fontFamily: "'Space Grotesk', system-ui, sans-serif",
      background: "#0A0A0A",
    }}>
      {/* Sidebar */}
      <div style={{
        width: 220, background: "#0D0D0D", borderRight: "1px solid #1A1A1A",
        display: "flex", flexDirection: "column", flexShrink: 0,
        position: "fixed", top: 0, left: 0, height: "100vh", zIndex: 100,
      }}>
        {/* Logo */}
        <div style={{ padding: "22px 20px 18px", borderBottom: "1px solid #1A1A1A" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <div style={{
              width: 28, height: 28, background: "#FACC15",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 13, fontWeight: 900, color: "#111", borderRadius: 4,
            }}>M</div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: "#fff", letterSpacing: "-0.02em" }}>MedFetch</div>
              <div style={{ fontSize: 10, color: "#555", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase" }}>Admin Panel</div>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav style={{ padding: "12px 10px", flex: 1 }}>
          {NAV.map(({ path, label, icon: Icon }) => {
            const active = path === "/admin" ? loc === "/admin" : loc.startsWith(path);
            return (
              <Link key={path} href={path}>
                <div style={{
                  display: "flex", alignItems: "center", gap: 10,
                  padding: "9px 12px", borderRadius: 6, marginBottom: 2,
                  background: active ? "#1A1A1A" : "transparent",
                  color: active ? "#FACC15" : "#666",
                  fontWeight: active ? 700 : 500,
                  fontSize: 13, cursor: "pointer",
                  transition: "all 0.15s",
                  border: active ? "1px solid #2A2A2A" : "1px solid transparent",
                }}
                  onMouseEnter={e => { if (!active) e.currentTarget.style.color = "#AAA"; }}
                  onMouseLeave={e => { if (!active) e.currentTarget.style.color = "#666"; }}
                >
                  <Icon size={15} />
                  {label}
                </div>
              </Link>
            );
          })}
        </nav>

        {/* Live DB Counts */}
        {stats && (
          <div style={{ padding: "14px 16px", borderTop: "1px solid #1A1A1A", margin: "0 10px 16px" }}>
            <div style={{
              background: "#111", border: "1px solid #1E1E1E", borderRadius: 8, padding: "12px 14px",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
                <Database size={11} color="#4ADE80" />
                <span style={{ fontSize: 10, fontWeight: 700, color: "#4ADE80", letterSpacing: "0.08em", textTransform: "uppercase" }}>
                  Live DB
                </span>
                <span style={{
                  width: 6, height: 6, background: "#4ADE80", borderRadius: "50%",
                  display: "inline-block", marginLeft: "auto",
                  boxShadow: "0 0 6px #4ADE80",
                  animation: "pulse 2s infinite",
                }} />
              </div>
              {[
                { label: "Consumers", val: stats.consumers },
                { label: "Pharmacies", val: stats.pharmacies },
                { label: "Medicines", val: stats.inventory },
                { label: "Searches", val: stats.searches },
              ].map(({ label, val }) => (
                <div key={label} style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
                  <span style={{ fontSize: 11, color: "#555" }}>{label}</span>
                  <span style={{ fontSize: 11, fontWeight: 800, color: "#CCC" }}>{val.toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Main content */}
      <div style={{ marginLeft: 220, flex: 1, minHeight: "100vh" }}>
        {children}
      </div>

      <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }`}</style>
    </div>
  );
}
