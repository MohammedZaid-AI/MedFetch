import { useState, useEffect, useCallback } from "react";
import { useLocation, Link } from "wouter";
import { PartnerLayout } from "../../components/partner-layout";
import { partnerFetch, getPartnerData, isPartnerAuthed } from "../../lib/partner-auth";
import { Package, TrendingUp, AlertTriangle, CheckCircle, Search, ArrowRight, Loader, XCircle, Zap, RefreshCw } from "lucide-react";

function StatCard({ label, value, sub, color, icon: Icon }: any) {
  return (
    <div style={{
      background: "#fff", border: "2.5px solid #111", padding: "22px 24px",
      boxShadow: "4px 4px 0 #111", position: "relative", overflow: "hidden",
    }}>
      <div style={{
        position: "absolute", top: 0, left: 0, width: 4, height: "100%", background: color,
      }} />
      <div style={{ paddingLeft: 8 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#888", textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</div>
          <div style={{ width: 34, height: 34, background: color + "1a", border: `2px solid ${color}44`, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Icon size={16} color={color} />
          </div>
        </div>
        <div style={{ fontSize: 34, fontWeight: 900, color: "#111", letterSpacing: "-0.03em", lineHeight: 1 }}>{value}</div>
        {sub && <div style={{ fontSize: 11, color: "#888", marginTop: 6 }}>{sub}</div>}
      </div>
    </div>
  );
}

export default function PartnerDashboardPage() {
  const [, navigate] = useLocation();
  const [stats, setStats] = useState<any>(null);
  const [inventory, setInventory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const partner = getPartnerData();

  useEffect(() => {
    if (!isPartnerAuthed()) { navigate("/partner/login"); return; }
    Promise.all([
      partnerFetch("/api/partner/stats").then(r => r.json()),
      partnerFetch("/api/partner/inventory").then(r => r.json()),
    ]).then(([s, inv]) => {
      setStats(s);
      setInventory(inv.items ?? []);
    }).finally(() => setLoading(false));
  }, []);

  const lowStock = inventory.filter(i => (i.stock ?? 0) <= (i.minStockAlert ?? 10) && (i.stock ?? 0) > 0);
  const outOfStock = inventory.filter(i => (i.stock ?? 0) === 0);

  if (loading) return (
    <PartnerLayout>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 400, flexDirection: "column", gap: 14 }}>
        <Loader size={28} style={{ animation: "spin 1s linear infinite" }} />
        <div style={{ fontSize: 14, color: "#888" }}>Loading dashboard…</div>
      </div>
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </PartnerLayout>
  );

  return (
    <PartnerLayout>
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>

      {/* Welcome */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 26, fontWeight: 900, color: "#111", letterSpacing: "-0.03em", marginBottom: 4 }}>
          Good {new Date().getHours() < 12 ? "morning" : new Date().getHours() < 17 ? "afternoon" : "evening"},{" "}
          {partner?.pharmacyName ?? "Partner"} 👋
        </h1>
        <p style={{ fontSize: 13, color: "#888" }}>
          Here's your pharmacy overview for today, {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}.
        </p>
      </div>

      {/* Alerts */}
      {(lowStock.length > 0 || outOfStock.length > 0) && (
        <div style={{ marginBottom: 24 }}>
          {outOfStock.length > 0 && (
            <div style={{ padding: "12px 16px", background: "#FEF2F2", border: "2px solid #EF4444", boxShadow: "3px 3px 0 #EF444444", display: "flex", gap: 10, alignItems: "center", marginBottom: 8 }}>
              <XCircle size={15} color="#EF4444" />
              <span style={{ fontSize: 13, fontWeight: 700, color: "#991B1B" }}>{outOfStock.length} medicine{outOfStock.length > 1 ? "s" : ""} out of stock —</span>
              <Link href="/partner/inventory" style={{ fontSize: 12, color: "#EF4444", fontWeight: 800 }}>Update inventory →</Link>
            </div>
          )}
          {lowStock.length > 0 && (
            <div style={{ padding: "12px 16px", background: "#FFFBEB", border: "2px solid #F59E0B", boxShadow: "3px 3px 0 #F59E0B44", display: "flex", gap: 10, alignItems: "center" }}>
              <AlertTriangle size={15} color="#F59E0B" />
              <span style={{ fontSize: 13, fontWeight: 700, color: "#92400E" }}>{lowStock.length} medicine{lowStock.length > 1 ? "s" : ""} running low —</span>
              <Link href="/partner/inventory" style={{ fontSize: 12, color: "#F59E0B", fontWeight: 800 }}>Restock now →</Link>
            </div>
          )}
        </div>
      )}

      {/* Stat cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, marginBottom: 28 }}>
        <StatCard label="Total Medicines" value={stats?.total ?? 0} sub="in your inventory" color="#2563EB" icon={Package} />
        <StatCard label="In Stock" value={stats?.inStock ?? 0} sub={`${stats?.total ? Math.round((stats.inStock / stats.total) * 100) : 0}% availability`} color="#22C55E" icon={CheckCircle} />
        <StatCard label="Nearby Searches" value={stats?.searchesNearby ?? 0} sub="in last 24 hours" color="#FACC15" icon={Search} />
        <StatCard label="Low Stock Alerts" value={(stats?.lowStock ?? 0) + (stats?.outOfStock ?? 0)} sub="need attention" color="#EF4444" icon={AlertTriangle} />
      </div>

      {/* Bottom row */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
        {/* Recent inventory */}
        <div style={{ background: "#fff", border: "2.5px solid #111", boxShadow: "4px 4px 0 #111" }}>
          <div style={{ padding: "16px 20px", borderBottom: "2px solid #111", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ fontSize: 14, fontWeight: 900, color: "#111" }}>Recent Inventory</div>
            <Link href="/partner/inventory" style={{ fontSize: 11, color: "#2563EB", fontWeight: 700, display: "flex", alignItems: "center", gap: 4, textDecoration: "none" }}>
              View all <ArrowRight size={11} />
            </Link>
          </div>
          {inventory.length === 0 ? (
            <div style={{ padding: "40px 20px", textAlign: "center" }}>
              <Package size={28} color="#e5e7eb" style={{ marginBottom: 10 }} />
              <div style={{ fontSize: 13, color: "#aaa", marginBottom: 12 }}>No medicines added yet</div>
              <Link href="/partner/inventory">
                <button style={{ background: "#111", color: "#fff", border: "2px solid #111", padding: "8px 16px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                  Add First Medicine
                </button>
              </Link>
            </div>
          ) : (
            <div>
              {inventory.slice(0, 6).map(item => (
                <div key={item.id} style={{ padding: "12px 20px", borderBottom: "1px solid #f0f0f0", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: "#111" }}>{item.medicineName}</div>
                    <div style={{ fontSize: 11, color: "#888" }}>{item.dosage || "—"} · Stock: {item.stock ?? 0}</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 13, fontWeight: 800, color: "#111" }}>₹{item.sellingPrice}</div>
                    <div style={{
                      display: "inline-block", fontSize: 9, fontWeight: 800, padding: "2px 6px",
                      background: (item.stock ?? 0) === 0 ? "#FEE2E2" : (item.stock ?? 0) <= (item.minStockAlert ?? 10) ? "#FFFBEB" : "#F0FDF4",
                      color: (item.stock ?? 0) === 0 ? "#EF4444" : (item.stock ?? 0) <= (item.minStockAlert ?? 10) ? "#92400E" : "#16A34A",
                      textTransform: "uppercase",
                    }}>
                      {(item.stock ?? 0) === 0 ? "Out" : (item.stock ?? 0) <= (item.minStockAlert ?? 10) ? "Low" : "OK"}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Trending searches */}
        <TrendingPanel trending={stats?.trending ?? []} inventory={inventory} navigate={navigate} />
      </div>
    </PartnerLayout>
  );
}

// ─── Trending Panel ───────────────────────────────────────────────────────────
interface TrendingItem {
  name: string;
  generic: string;
  category: string;
  dosage: string;
  searches: number;
  inStock: boolean;
}

function TrendingPanel({ trending, inventory, navigate }: {
  trending: TrendingItem[];
  inventory: any[];
  navigate: (to: string) => void;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [pressedIdx, setPressedIdx] = useState<number | null>(null);

  const handleAddNow = useCallback((item: TrendingItem) => {
    // Build prefill params
    const params = new URLSearchParams({
      prefill: "1",
      medicineName: item.name,
      genericName: item.generic,
      category: item.category,
      dosage: item.dosage,
    });
    navigate(`/partner/inventory?${params.toString()}`);
  }, [navigate]);

  const handleUpdateStock = useCallback((item: TrendingItem) => {
    // Find the existing inventory item and open edit
    const existing = inventory.find(inv =>
      inv.medicineName.toLowerCase().includes(item.name.toLowerCase())
    );
    if (existing) {
      const params = new URLSearchParams({ editId: String(existing.id) });
      navigate(`/partner/inventory?${params.toString()}`);
    }
  }, [inventory, navigate]);

  const defaultTrending: TrendingItem[] = [
    { name: "Paracetamol",  generic: "Acetaminophen",  category: "Painkiller",   dosage: "500mg",  searches: 312, inStock: false },
    { name: "Amoxicillin",  generic: "Amoxicillin",    category: "Antibiotic",   dosage: "500mg",  searches: 284, inStock: false },
    { name: "Metformin",    generic: "Metformin HCl",  category: "Antidiabetic", dosage: "500mg",  searches: 241, inStock: false },
    { name: "Atorvastatin", generic: "Atorvastatin",   category: "Cardiac",      dosage: "10mg",   searches: 198, inStock: false },
    { name: "Omeprazole",   generic: "Omeprazole",     category: "Antacid",      dosage: "20mg",   searches: 175, inStock: false },
  ];

  const list: TrendingItem[] = trending.length > 0 ? trending : defaultTrending;
  const maxSearches = Math.max(...list.map(t => t.searches), 1);

  return (
    <div style={{ background: "#fff", border: "2.5px solid #111", boxShadow: "4px 4px 0 #111" }}>
      <style>{`
        @keyframes slideIn {
          from { opacity: 0; transform: translateX(6px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        .trending-row { transition: background 0.12s; }
        .trending-row:hover { background: #fafafa !important; }
        .trend-btn {
          border: none; cursor: pointer; font-family: inherit;
          transition: transform 0.08s, box-shadow 0.08s, background 0.12s;
        }
        .trend-btn:hover { transform: translateY(-1px); }
        .trend-btn:active { transform: translateY(0) scale(0.97); }
        .trend-add-btn:hover { background: #111 !important; color: #FACC15 !important; }
        .trend-update-btn:hover { background: #2563EB !important; color: #fff !important; }
      `}</style>
      <div style={{ padding: "16px 20px", borderBottom: "2px solid #111", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Zap size={14} color="#FACC15" />
          <div style={{ fontSize: 14, fontWeight: 900, color: "#111" }}>Trending Near You</div>
        </div>
        <Link href="/partner/analytics" style={{ fontSize: 11, color: "#2563EB", fontWeight: 700, display: "flex", alignItems: "center", gap: 4, textDecoration: "none" }}>
          Full report <ArrowRight size={11} />
        </Link>
      </div>

      <div>
        {list.map((item, i) => {
          const barPct = Math.round((item.searches / maxSearches) * 100);
          return (
            <div
              key={item.name}
              className="trending-row"
              style={{
                padding: "11px 20px",
                borderBottom: i < list.length - 1 ? "1px solid #f0f0f0" : "none",
                display: "flex",
                alignItems: "center",
                gap: 12,
                animation: `slideIn 0.25s ease ${i * 0.05}s both`,
              }}
            >
              {/* Rank badge */}
              <div style={{
                width: 22, height: 22, flexShrink: 0,
                background: i === 0 ? "#FACC15" : i === 1 ? "#e5e7eb" : "#f5f5f5",
                border: "2px solid #111",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 10, fontWeight: 900, color: "#111",
              }}>{i + 1}</div>

              {/* Info */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#111", marginBottom: 2 }}>{item.name}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ fontSize: 10, color: "#888" }}>{item.generic} · {item.category}</span>
                </div>
                {/* Demand bar */}
                <div style={{ marginTop: 4, display: "flex", alignItems: "center", gap: 6 }}>
                  <div style={{ flex: 1, height: 3, background: "#f0f0f0", borderRadius: 2, overflow: "hidden", maxWidth: 70 }}>
                    <div style={{ width: `${barPct}%`, height: "100%", background: "#FACC15", borderRadius: 2, transition: "width 0.6s ease" }} />
                  </div>
                  <span style={{ fontSize: 9, color: "#aaa", fontWeight: 600 }}>{item.searches} searches</span>
                </div>
              </div>

              {/* Action button */}
              {item.inStock ? (
                <button
                  className="trend-btn trend-update-btn"
                  onClick={() => handleUpdateStock(item)}
                  style={{
                    padding: "5px 10px",
                    background: "#EFF6FF",
                    color: "#2563EB",
                    border: "1.5px solid #2563EB",
                    fontSize: 9,
                    fontWeight: 800,
                    letterSpacing: "0.04em",
                    display: "flex", alignItems: "center", gap: 4,
                    flexShrink: 0,
                  }}
                >
                  <RefreshCw size={9} />
                  UPDATE STOCK
                </button>
              ) : (
                <button
                  className="trend-btn trend-add-btn"
                  onClick={() => handleAddNow(item)}
                  style={{
                    padding: "5px 10px",
                    background: "#FEF2F2",
                    color: "#EF4444",
                    border: "1.5px solid #EF4444",
                    fontSize: 9,
                    fontWeight: 800,
                    letterSpacing: "0.04em",
                    display: "flex", alignItems: "center", gap: 4,
                    flexShrink: 0,
                  }}
                >
                  <Zap size={9} />
                  ADD NOW
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer hint */}
      <div style={{ padding: "10px 20px", borderTop: "1px solid #f0f0f0", background: "#fafafa" }}>
        <div style={{ fontSize: 10, color: "#aaa", fontWeight: 600 }}>
          Click ADD NOW to instantly pre-fill the inventory form · 1-click onboarding
        </div>
      </div>
    </div>
  );
}
