import { useState, useEffect } from "react";
import { PartnerLayout } from "../../components/partner-layout";
import { getPartnerToken } from "../../lib/partner-auth";
import { TrendingUp, Package, Search, BarChart2, Loader, AlertTriangle, Zap } from "lucide-react";

interface AnalyticsData {
  totalInventory: number;
  stockMatchRate: number;
  monthlySearches: { month: string; count: number }[];
  topSearched: { name: string; salt: string; searches: number; inStock: boolean }[];
}

export default function PartnerAnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const token = getPartnerToken();
        const res = await fetch("/api/partner/analytics", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error("Failed to load analytics");
        setData(await res.json());
      } catch (e: any) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const maxSearches = data ? Math.max(...data.monthlySearches.map((m) => m.count), 1) : 1;

  if (loading) {
    return (
      <PartnerLayout>
        <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 400, flexDirection: "column", gap: 14 }}>
          <Loader size={28} color="#111" style={{ animation: "spin 1s linear infinite" }} />
          <div style={{ fontSize: 14, color: "#888" }}>Loading analytics…</div>
        </div>
      </PartnerLayout>
    );
  }

  return (
    <PartnerLayout>
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 26, fontWeight: 900, color: "#111", letterSpacing: "-0.03em", marginBottom: 4 }}>
          Analytics
        </h1>
        <p style={{ fontSize: 13, color: "#888" }}>
          How your pharmacy performs on MedFetch
        </p>
      </div>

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

      {data && (
        <>
          {/* ── Stat Cards ────────────────────────────────────────────── */}
          <div className="analytics-grid" style={{ marginBottom: 24 }}>
            <StatCard
              icon={<Package size={18} />}
              label="Total Inventory"
              value={data.totalInventory.toLocaleString()}
              sub="medicines listed"
              color="#2563EB"
            />
            <StatCard
              icon={<TrendingUp size={18} />}
              label="Stock Match Rate"
              value={`${data.stockMatchRate}%`}
              sub="searches fulfilled"
              color="#22C55E"
            />
            <StatCard
              icon={<Search size={18} />}
              label="Monthly Searches"
              value={(data.monthlySearches.at(-1)?.count ?? 0).toLocaleString()}
              sub="this month"
              color="#FACC15"
            />
          </div>

          {/* ── Charts Row ────────────────────────────────────────────── */}
          <div className="dashboard-grid" style={{ marginBottom: 20 }}>
            {/* Bar Chart */}
            <div style={{
              background: "#fff",
              border: "2.5px solid #111",
              boxShadow: "4px 4px 0 #111",
            }}>
              <div style={{ padding: "16px 20px", borderBottom: "2px solid #111", background: "#fafafa", display: "flex", alignItems: "center", gap: 8 }}>
                <BarChart2 size={15} color="#111" />
                <span style={{ fontSize: 14, fontWeight: 900, color: "#111" }}>Search Volume — Last 6 Months</span>
              </div>
              <div style={{ padding: "24px 28px" }}>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 12, height: 160 }}>
                  {data.monthlySearches.map((m) => {
                    const pct = Math.max(Math.round((m.count / maxSearches) * 100), 4);
                    return (
                      <div key={m.month} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 6, height: "100%" }}>
                        <span style={{ fontSize: 11, color: "#888", fontWeight: 700 }}>{m.count}</span>
                        <div style={{ width: "100%", flex: 1, display: "flex", alignItems: "flex-end" }}>
                          <div
                            style={{
                              width: "100%",
                              height: `${pct}%`,
                              minHeight: 4,
                              background: "#FACC15",
                              border: "2px solid #111",
                              borderRadius: 0,
                              transition: "height 0.6s ease",
                            }}
                          />
                        </div>
                        <span style={{ fontSize: 11, color: "#888", fontWeight: 700 }}>{m.month}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Ring — Stock Match Rate */}
            <div style={{
              background: "#fff",
              border: "2.5px solid #111",
              boxShadow: "4px 4px 0 #111",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 14,
              padding: "24px 20px",
            }}>
              <span style={{ fontSize: 14, fontWeight: 900, color: "#111" }}>Stock Match Rate</span>
              <RingChart pct={data.stockMatchRate} />
              <span style={{ fontSize: 12, color: "#888", textAlign: "center", lineHeight: 1.4 }}>
                of searches find your medicine in stock
              </span>
            </div>
          </div>

          {/* ── Top Searched Table ─────────────────────────────────────── */}
          <div style={{
            background: "#fff",
            border: "2.5px solid #111",
            boxShadow: "4px 4px 0 #111",
            overflow: "hidden",
          }}>
            <div style={{ padding: "16px 20px", borderBottom: "2px solid #111", background: "#fafafa", display: "flex", alignItems: "center", gap: 8 }}>
              <Zap size={14} color="#FACC15" />
              <span style={{ fontSize: 14, fontWeight: 900, color: "#111" }}>Top Searched Medicines Near You</span>
            </div>
            <div className="resp-table-wrap"><table style={{ width: "100%", borderCollapse: "collapse", minWidth: 500 }}>
              <thead>
                <tr style={{ borderBottom: "2px solid #111", background: "#fafafa" }}>
                  {["#", "Medicine", "Salt / Generic", "Searches", "In Your Stock"].map((h) => (
                    <th key={h} style={{
                      padding: "10px 16px", textAlign: "left",
                      fontSize: 10, fontWeight: 700, color: "#888",
                      letterSpacing: "0.06em", textTransform: "uppercase",
                    }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.topSearched.map((row, i) => (
                  <tr
                    key={row.name}
                    style={{ borderBottom: i < data.topSearched.length - 1 ? "1px solid #f0f0f0" : "none" }}
                  >
                    <td style={{ padding: "13px 16px", fontSize: 12, color: "#aaa", fontWeight: 800 }}>{i + 1}</td>
                    <td style={{ padding: "13px 16px", fontSize: 13, fontWeight: 800, color: "#111" }}>{row.name}</td>
                    <td style={{ padding: "13px 16px", fontSize: 13, color: "#666" }}>{row.salt}</td>
                    <td style={{ padding: "13px 16px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div style={{ flex: 1, height: 6, background: "#f0f0f0", borderRadius: 0, overflow: "hidden", maxWidth: 80, border: "1px solid #e5e7eb" }}>
                          <div style={{
                            width: `${Math.round((row.searches / (data.topSearched[0]?.searches || 1)) * 100)}%`,
                            height: "100%",
                            background: "#FACC15",
                          }} />
                        </div>
                        <span style={{ fontSize: 13, fontWeight: 700, color: "#111" }}>{row.searches}</span>
                      </div>
                    </td>
                    <td style={{ padding: "13px 16px" }}>
                      <span style={{
                        display: "inline-block",
                        padding: "3px 9px",
                        fontSize: 10,
                        fontWeight: 800,
                        textTransform: "uppercase",
                        background: row.inStock ? "#F0FDF4" : "#FEF2F2",
                        color: row.inStock ? "#16A34A" : "#EF4444",
                        border: `1.5px solid ${row.inStock ? "#22C55E" : "#EF4444"}`,
                      }}>
                        {row.inStock ? "✓ In Stock" : "✗ Not Listed"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>{/* end resp-table-wrap */}
          </div>
        </>
      )}
    </PartnerLayout>
  );
}

// ─── Stat Card — light themed (matches Dashboard) ─────────────────────────────
function StatCard({ icon, label, value, sub, color }: {
  icon: React.ReactNode; label: string; value: string; sub: string; color: string;
}) {
  return (
    <div style={{
      background: "#fff",
      border: "2.5px solid #111",
      padding: "20px 24px",
      boxShadow: "4px 4px 0 #111",
      position: "relative",
      overflow: "hidden",
    }}>
      {/* color strip */}
      <div style={{ position: "absolute", top: 0, left: 0, width: 4, height: "100%", background: color }} />
      <div style={{ paddingLeft: 8 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</div>
          <div style={{
            width: 32, height: 32,
            background: color + "1a",
            border: `2px solid ${color}44`,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <div style={{ color }}>{icon}</div>
          </div>
        </div>
        <div style={{ fontSize: 32, fontWeight: 900, color: "#111", letterSpacing: "-0.03em", lineHeight: 1 }}>{value}</div>
        <div style={{ fontSize: 11, color: "#888", marginTop: 6 }}>{sub}</div>
      </div>
    </div>
  );
}

// ─── Ring chart — updated stroke color to match light theme ───────────────────
function RingChart({ pct }: { pct: number }) {
  const radius = 60;
  const stroke = 10;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;
  return (
    <svg width={148} height={148} viewBox="0 0 148 148">
      <circle cx={74} cy={74} r={radius} fill="none" stroke="#f0f0f0" strokeWidth={stroke} />
      <circle
        cx={74} cy={74} r={radius}
        fill="none"
        stroke="#22C55E"
        strokeWidth={stroke}
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform="rotate(-90 74 74)"
        style={{ transition: "stroke-dashoffset 1s ease" }}
      />
      <text x={74} y={74} textAnchor="middle" dominantBaseline="central" fill="#111" fontSize={22} fontWeight={900} fontFamily="'Space Grotesk', system-ui, sans-serif">
        {pct}%
      </text>
    </svg>
  );
}
