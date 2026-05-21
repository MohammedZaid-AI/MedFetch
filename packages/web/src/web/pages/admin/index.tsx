import { useState, useEffect } from "react";
import { Link } from "wouter";
import { AdminLayout } from "./layout";
import { Users, Store, Building2, Pill, Search, FileText, ArrowRight, TrendingUp } from "lucide-react";

interface Stats {
  consumers: number;
  pharmacyOwners: number;
  pharmacies: number;
  inventory: number;
  medicines: number;
  searches: number;
  prescriptions: number;
}

const TILES = [
  { key: "consumers",     label: "Consumers",       icon: Users,     color: "#60A5FA", href: "/admin/consumers",  desc: "Registered users" },
  { key: "pharmacyOwners",label: "Pharmacy Owners", icon: Store,     color: "#A78BFA", href: "/admin/owners",     desc: "Partner accounts" },
  { key: "pharmacies",    label: "Pharmacies",      icon: Building2, color: "#34D399", href: "/admin/pharmacies", desc: "Active listings" },
  { key: "inventory",     label: "Inventory Items", icon: Pill,      color: "#FACC15", href: "/admin/inventory",  desc: "Medicine listings" },
  { key: "searches",      label: "Total Searches",  icon: Search,    color: "#F97316", href: "/admin/consumers",  desc: "All-time searches" },
  { key: "prescriptions", label: "Prescriptions",   icon: FileText,  color: "#EC4899", href: "/admin/consumers",  desc: "Uploaded & analyzed" },
];

export default function AdminOverviewPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/stats")
      .then(r => r.json())
      .then(d => { setStats(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  return (
    <AdminLayout>
      <div style={{ minHeight: "100vh", background: "#0A0A0A", padding: "36px" }}>
        {/* Header */}
        <div style={{ marginBottom: 36 }}>
          <h1 style={{ fontSize: 30, fontWeight: 900, color: "#fff", letterSpacing: "-0.04em", marginBottom: 6 }}>
            Database Overview
          </h1>
          <p style={{ fontSize: 14, color: "#555" }}>
            Real-time view of all data persisted in Turso.
          </p>
        </div>

        {/* Stat tiles */}
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
          gap: 16, marginBottom: 40,
        }}>
          {TILES.map(({ key, label, icon: Icon, color, href, desc }) => (
            <Link key={key} href={href}>
              <div style={{
                background: "#111", border: "1px solid #1E1E1E", borderRadius: 10,
                padding: "22px 22px", cursor: "pointer",
                transition: "border-color 0.15s, transform 0.15s",
              }}
                onMouseEnter={e => {
                  e.currentTarget.style.borderColor = color + "55";
                  e.currentTarget.style.transform = "translateY(-2px)";
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.borderColor = "#1E1E1E";
                  e.currentTarget.style.transform = "";
                }}
              >
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 16 }}>
                  <div style={{
                    width: 40, height: 40, borderRadius: 8,
                    background: color + "18", display: "flex", alignItems: "center", justifyContent: "center",
                    border: `1px solid ${color}33`,
                  }}>
                    <Icon size={18} color={color} />
                  </div>
                  <ArrowRight size={14} color="#333" />
                </div>
                <div style={{ fontSize: 32, fontWeight: 900, color: "#fff", letterSpacing: "-0.04em", marginBottom: 4 }}>
                  {loading ? (
                    <div style={{ width: 60, height: 32, background: "#1A1A1A", borderRadius: 4, animation: "pulse 1.5s infinite" }} />
                  ) : (
                    (stats?.[key as keyof Stats] ?? 0).toLocaleString()
                  )}
                </div>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#AAA", marginBottom: 2 }}>{label}</div>
                <div style={{ fontSize: 11, color: "#555" }}>{desc}</div>
              </div>
            </Link>
          ))}
        </div>

        {/* Quick links */}
        <div style={{ background: "#111", border: "1px solid #1E1E1E", borderRadius: 10, padding: "24px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 18 }}>
            <TrendingUp size={16} color="#FACC15" />
            <span style={{ fontSize: 14, fontWeight: 800, color: "#fff" }}>Quick Access</span>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {[
              { label: "View all consumers", href: "/admin/consumers", color: "#60A5FA" },
              { label: "View all owners", href: "/admin/owners", color: "#A78BFA" },
              { label: "View all pharmacies", href: "/admin/pharmacies", color: "#34D399" },
              { label: "View all inventory", href: "/admin/inventory", color: "#FACC15" },
            ].map(({ label, href, color }) => (
              <Link key={href} href={href}>
                <div style={{
                  padding: "8px 16px", background: color + "15",
                  border: `1px solid ${color}33`, borderRadius: 6,
                  fontSize: 12, fontWeight: 700, color, cursor: "pointer",
                  display: "flex", alignItems: "center", gap: 6,
                  transition: "background 0.15s",
                }}
                  onMouseEnter={e => e.currentTarget.style.background = color + "25"}
                  onMouseLeave={e => e.currentTarget.style.background = color + "15"}
                >
                  {label} <ArrowRight size={11} />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
      <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }`}</style>
    </AdminLayout>
  );
}
