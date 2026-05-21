import { useLocation, Link } from "wouter";
import { useState, useEffect } from "react";
import {
  LayoutDashboard, Package, Settings, BarChart3,
  LogOut, ChevronRight, Menu, X, Bell, AlertTriangle, ShoppingBag,
} from "lucide-react";
import { getPartnerData, clearPartner } from "../lib/partner-auth";

const NAV = [
  { href: "/partner/dashboard",  label: "Overview",   icon: LayoutDashboard },
  { href: "/partner/inventory",  label: "Inventory",  icon: Package },
  { href: "/partner/orders",     label: "Orders",     icon: ShoppingBag },
  { href: "/partner/analytics",  label: "Analytics",  icon: BarChart3 },
  { href: "/partner/settings",   label: "Settings",   icon: Settings },
];

export function PartnerLayout({ children }: { children: React.ReactNode }) {
  const [loc, navigate] = useLocation();
  const [sideOpen, setSideOpen] = useState(false);
  const partner = getPartnerData();

  const handleLogout = () => {
    clearPartner();
    navigate("/partner");
  };

  return (
    <div style={{ display: "flex", minHeight: "100vh", fontFamily: "'Space Grotesk', system-ui, sans-serif", background: "#F4F4F2" }}>
      {/* ── Sidebar ─────────────────────────────────────────────────────── */}
      <aside style={{
        width: 240, background: "#111", color: "#fff", display: "flex",
        flexDirection: "column", flexShrink: 0, position: "sticky", top: 0, height: "100vh",
        borderRight: "3px solid #111", transition: "transform 0.2s",
        // mobile: slide in
        ...(sideOpen ? {} : {}),
      }}>
        {/* Logo */}
        <div style={{ padding: "24px 20px", borderBottom: "2px solid #333" }}>
          <Link href="/partner/dashboard" style={{ textDecoration: "none" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{
                width: 34, height: 34, background: "#FACC15", border: "2.5px solid #FACC15",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 15, fontWeight: 900, color: "#111", flexShrink: 0,
              }}>M</div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 900, color: "#fff", letterSpacing: "-0.02em" }}>MedFetch</div>
                <div style={{ fontSize: 10, color: "#FACC15", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase" }}>Partner Portal</div>
              </div>
            </div>
          </Link>
        </div>

        {/* Pharmacy info */}
        {partner && (
          <div style={{ padding: "16px 20px", borderBottom: "2px solid #222", background: "#1a1a1a" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{
                width: 36, height: 36, background: "#FACC15", border: "2px solid #333",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 14, fontWeight: 900, color: "#111", flexShrink: 0,
              }}>{(partner.pharmacyName || "P").charAt(0)}</div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{partner.pharmacyName}</div>
                <div style={{ fontSize: 10, color: "#888", marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{partner.ownerEmail}</div>
              </div>
            </div>
            {!partner.isVerified && (
              <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 6, padding: "6px 8px", background: "#2a1f00", border: "1.5px solid #92400E" }}>
                <AlertTriangle size={10} color="#FACC15" />
                <span style={{ fontSize: 10, color: "#FACC15", fontWeight: 700 }}>Verification pending</span>
              </div>
            )}
          </div>
        )}

        {/* Nav links */}
        <nav style={{ flex: 1, padding: "12px 0" }}>
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = loc === href || loc.startsWith(href);
            return (
              <Link key={href} href={href}>
                <div style={{
                  display: "flex", alignItems: "center", gap: 12, padding: "12px 20px",
                  cursor: "pointer", transition: "background 0.12s",
                  background: active ? "#FACC15" : "transparent",
                  color: active ? "#111" : "#aaa",
                  borderLeft: active ? "3px solid #FACC15" : "3px solid transparent",
                  fontWeight: active ? 800 : 500, fontSize: 13,
                }}
                onMouseOver={e => { if (!active) (e.currentTarget as HTMLElement).style.background = "#1a1a1a"; (e.currentTarget as HTMLElement).style.color = "#fff"; }}
                onMouseOut={e => { if (!active) { (e.currentTarget as HTMLElement).style.background = "transparent"; (e.currentTarget as HTMLElement).style.color = "#aaa"; } }}
                >
                  <Icon size={16} />
                  {label}
                  {active && <ChevronRight size={12} style={{ marginLeft: "auto" }} />}
                </div>
              </Link>
            );
          })}
        </nav>

        {/* Footer */}
        <div style={{ padding: "16px 20px", borderTop: "2px solid #222" }}>
          <div
            onClick={handleLogout}
            style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", color: "#888", fontSize: 13, fontWeight: 600, transition: "color 0.1s" }}
            onMouseOver={e => (e.currentTarget as HTMLElement).style.color = "#EF4444"}
            onMouseOut={e => (e.currentTarget as HTMLElement).style.color = "#888"}
          >
            <LogOut size={14} />
            Sign out
          </div>
          <div style={{ marginTop: 12, fontSize: 10, color: "#444" }}>
            MedFetch Partner Portal v1.0
          </div>
        </div>
      </aside>

      {/* ── Main content ─────────────────────────────────────────────────── */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        {/* Top bar */}
        <header style={{
          height: 56, borderBottom: "2.5px solid #111", background: "#fff",
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "0 28px", position: "sticky", top: 0, zIndex: 100, flexShrink: 0,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ fontSize: 11, color: "#888" }}>Partner Portal</div>
            <ChevronRight size={12} color="#ccc" />
            <div style={{ fontSize: 12, fontWeight: 700, color: "#111" }}>
              {NAV.find(n => loc.startsWith(n.href))?.label ?? "Dashboard"}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{ position: "relative", cursor: "pointer" }}>
              <Bell size={17} color="#555" />
              <div style={{ position: "absolute", top: -2, right: -2, width: 7, height: 7, background: "#EF4444", borderRadius: "50%", border: "1.5px solid #fff" }} />
            </div>
          </div>
        </header>

        <main style={{ flex: 1, padding: "28px", overflowY: "auto" }}>
          {children}
        </main>
      </div>
    </div>
  );
}
