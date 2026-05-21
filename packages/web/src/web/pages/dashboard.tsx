import { Link } from "wouter";
import { useState, useEffect, useCallback } from "react";
import { authClient } from "../lib/auth";
import { TrendingDown, Clock, Upload, ArrowRight, ShoppingBag, MapPin, Package, CheckCircle, XCircle, Bike, ChefHat } from "lucide-react";

interface SavingsData {
  totalSaved: number;
  history: Array<{
    id: number;
    medicineName: string;
    originalPrice: number;
    savedPrice: number;
    amountSaved: number;
    pharmacyName: string | null;
    createdAt: string | null;
  }>;
  medicinesCompared: number;
  prescriptionsUploaded: number;
  searchesCount: number;
  barData: Array<{ month: string; saved: number }>;
}

function formatDate(ts: string | null): string {
  if (!ts) return "—";
  const d = new Date(ts);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return `Today, ${d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`;
  if (days === 1) return `Yesterday, ${d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

// ─── Order status display ─────────────────────────────────────────────────────

const ORDER_STATUS: Record<string, { label: string; color: string; bg: string }> = {
  placed:     { label: "New",         color: "#111",   bg: "#FACC15" },
  accepted:   { label: "Accepted",    color: "#fff",   bg: "#2563EB" },
  preparing:  { label: "Preparing",   color: "#fff",   bg: "#7C3AED" },
  assigned:   { label: "Assigned",    color: "#fff",   bg: "#0891B2" },
  on_the_way: { label: "On the way",  color: "#fff",   bg: "#059669" },
  delivered:  { label: "Delivered",   color: "#fff",   bg: "#16A34A" },
  cancelled:  { label: "Cancelled",   color: "#fff",   bg: "#EF4444" },
  rejected:   { label: "Rejected",    color: "#fff",   bg: "#DC2626" },
};

// ─── Timeline step ────────────────────────────────────────────────────────────

const STEPS = [
  { key: "placed",     label: "Order Placed" },
  { key: "accepted",   label: "Accepted" },
  { key: "preparing",  label: "Preparing" },
  { key: "on_the_way", label: "On the way" },
  { key: "delivered",  label: "Delivered" },
];

const STEP_ORDER = ["placed","accepted","preparing","assigned","on_the_way","delivered"];

function OrderTimeline({ status }: { status: string }) {
  const currentIdx = STEP_ORDER.indexOf(status);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 0, marginTop: 10, overflowX: "auto" }}>
      {STEPS.map((step, i) => {
        const stepIdx = STEP_ORDER.indexOf(step.key);
        const done = currentIdx >= stepIdx;
        const active = STEP_ORDER[currentIdx] === step.key || (step.key === "on_the_way" && (status === "on_the_way" || status === "assigned"));
        return (
          <div key={step.key} style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
            <div style={{
              display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
            }}>
              <div style={{
                width: 24, height: 24,
                background: done ? "#111" : "#e5e7eb",
                border: `2px solid ${done ? "#111" : "#ddd"}`,
                borderRadius: 0,
                display: "flex", alignItems: "center", justifyContent: "center",
              }}>
                {done ? <CheckCircle size={12} color="#FACC15" /> : <div style={{ width: 6, height: 6, background: "#ccc" }} />}
              </div>
              <span style={{ fontSize: 9, fontWeight: done ? 800 : 500, color: done ? "#111" : "#aaa", whiteSpace: "nowrap", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                {step.label}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <div style={{
                width: 28, height: 2, background: currentIdx > stepIdx ? "#111" : "#e5e7eb",
                flexShrink: 0, marginBottom: 16,
              }} />
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function DashboardPage() {
  const { data: session } = authClient.useSession();
  const [data, setData] = useState<SavingsData | null>(null);
  const [loading, setLoading] = useState(true);

  // Orders state
  const [orders, setOrders] = useState<any[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"savings" | "orders">("savings");

  const fetchOrders = useCallback(async () => {
    if (!session?.user) return;
    setOrdersLoading(true);
    try {
      const res = await fetch("/api/orders", { credentials: "include" });
      const d = await res.json();
      setOrders(d.orders ?? []);
    } finally {
      setOrdersLoading(false);
    }
  }, [session?.user]);

  useEffect(() => {
    if (activeTab !== "orders") return;
    fetchOrders();
    const interval = setInterval(fetchOrders, 10000);
    return () => clearInterval(interval);
  }, [activeTab, fetchOrders]);

  const activeOrders = orders.filter(o => !["delivered","cancelled","rejected"].includes(o.status));

  useEffect(() => {
    if (!session?.user) return;
    fetch("/api/savings", { credentials: "include" })
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, [session?.user]);

  const barData = data?.barData ?? [];
  const maxVal = barData.length ? Math.max(...barData.map(b => b.saved), 1) : 1;

  const stats = [
    { label: "Total Saved", value: loading ? "…" : `₹${(data?.totalSaved ?? 0).toLocaleString("en-IN")}`, icon: <TrendingDown size={20} />, accent: '#FACC15' },
    { label: "Searches Made", value: loading ? "…" : String(data?.searchesCount ?? 0), icon: <Clock size={20} />, accent: '#93C5FD' },
    { label: "Medicines Compared", value: loading ? "…" : String(data?.medicinesCompared ?? 0), icon: <TrendingDown size={20} />, accent: '#86EFAC' },
    { label: "Prescriptions", value: loading ? "…" : String(data?.prescriptionsUploaded ?? 0), icon: <Upload size={20} />, accent: '#FCA5A5' },
  ];

  const history = data?.history ?? [];

  return (
    <div style={{ background: '#F4F4F2', minHeight: '100vh' }}>
      {/* Header */}
      <section style={{
        paddingTop: 88, paddingBottom: 32,
        borderBottom: '2.5px solid #111',
        background: '#F4F4F2',
        backgroundImage: 'linear-gradient(rgba(0,0,0,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.06) 1px, transparent 1px)',
        backgroundSize: '40px 40px',
      }}>
        <div style={{ maxWidth: 1160, margin: '0 auto', padding: '32px 32px 0' }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#999', marginBottom: 8 }}>Your Dashboard</div>
          <h1 style={{ fontSize: 'clamp(32px, 4vw, 52px)', fontWeight: 900, color: '#111', letterSpacing: '-0.04em', lineHeight: 1.1 }}>
            Welcome back, {session?.user.name?.split(' ')[0] ?? 'there'}.
          </h1>
        </div>
      </section>

      <div style={{ maxWidth: 1160, margin: '0 auto', padding: '40px 32px 80px' }}>

        {/* Tab nav */}
        <div style={{ display: "flex", marginBottom: 28, borderBottom: "2.5px solid #111" }}>
          <button
            onClick={() => setActiveTab("savings")}
            style={{
              padding: "10px 22px",
              background: activeTab === "savings" ? "#111" : "#fff",
              color: activeTab === "savings" ? "#FACC15" : "#111",
              border: "none", borderRight: "2px solid #111",
              fontSize: 12, fontWeight: 800, cursor: "pointer",
              fontFamily: "inherit", textTransform: "uppercase", letterSpacing: "0.08em",
            }}
          >Savings</button>
          <button
            onClick={() => setActiveTab("orders")}
            style={{
              padding: "10px 22px",
              background: activeTab === "orders" ? "#111" : "#fff",
              color: activeTab === "orders" ? "#FACC15" : "#111",
              border: "none", borderRight: "2px solid #111",
              fontSize: 12, fontWeight: 800, cursor: "pointer",
              fontFamily: "inherit", textTransform: "uppercase", letterSpacing: "0.08em",
              display: "flex", alignItems: "center", gap: 7,
            }}
          >
            <ShoppingBag size={13} />
            My Orders
            {activeOrders.length > 0 && (
              <span style={{
                background: "#FACC15", color: "#111", border: activeTab === "orders" ? "1.5px solid #FACC15" : "1.5px solid #111",
                padding: "1px 7px", fontSize: 10, fontWeight: 900,
              }}>{activeOrders.length}</span>
            )}
          </button>
        </div>

        {activeTab === "orders" ? (
          <div>
            {ordersLoading && orders.length === 0 ? (
              <div style={{ padding: "40px", textAlign: "center", color: "#aaa" }}>Loading orders…</div>
            ) : orders.length === 0 ? (
              <div style={{
                padding: "60px 28px", textAlign: "center",
                border: "2.5px dashed #ddd", background: "#fff",
              }}>
                <ShoppingBag size={36} color="#ccc" style={{ marginBottom: 16 }} />
                <div style={{ fontSize: 16, fontWeight: 800, color: "#111", marginBottom: 6 }}>No orders yet</div>
                <div style={{ fontSize: 13, color: "#888", marginBottom: 20 }}>Compare medicine prices and place your first order</div>
                <a href="/compare" style={{
                  display: "inline-block", padding: "10px 24px",
                  background: "#FACC15", color: "#111",
                  border: "2.5px solid #111", boxShadow: "4px 4px 0 #111",
                  fontSize: 13, fontWeight: 800, textDecoration: "none",
                }}>Compare Prices →</a>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {orders.map(order => {
                  const sm = ORDER_STATUS[order.status] ?? { label: order.status, color: "#111", bg: "#ddd" };
                  const isActive = !["delivered","cancelled","rejected"].includes(order.status);
                  return (
                    <div key={order.id} style={{
                      border: `2.5px solid ${isActive ? "#111" : "#ddd"}`,
                      background: "#fff",
                      boxShadow: isActive ? "4px 4px 0 #111" : "none",
                    }}>
                      {/* Order header */}
                      <div style={{
                        padding: "14px 20px",
                        borderBottom: "2px solid #e5e7eb",
                        display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap",
                      }}>
                        <div style={{
                          width: 32, height: 32, background: "#111", color: "#FACC15",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          fontSize: 12, fontWeight: 900, flexShrink: 0,
                        }}>#{order.id}</div>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                            <span style={{
                              padding: "3px 10px", background: sm.bg, color: sm.color,
                              border: "2px solid #111", fontSize: 10, fontWeight: 800,
                              textTransform: "uppercase", letterSpacing: "0.08em",
                            }}>{sm.label}</span>
                            <span style={{ fontSize: 12, color: "#777" }}>
                              {order.pharmacy?.name ?? "Pharmacy"} · {new Date(order.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                            </span>
                          </div>
                          <div style={{ fontSize: 11, color: "#888", marginTop: 3, display: "flex", alignItems: "center", gap: 4 }}>
                            <MapPin size={10} />{order.deliveryAddress}
                          </div>
                        </div>
                        <div style={{ fontWeight: 900, fontSize: 18, color: "#111", letterSpacing: "-0.04em" }}>
                          ₹{order.total.toFixed(0)}
                        </div>
                      </div>
                      {/* Items */}
                      <div style={{ padding: "12px 20px" }}>
                        {order.items?.map((it: any) => (
                          <div key={it.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, padding: "4px 0", borderBottom: "1px solid #f0f0f0" }}>
                            <span style={{ fontWeight: 700 }}>{it.medicineName}</span>
                            <span style={{ color: "#777" }}>×{it.quantity}</span>
                            <span style={{ fontWeight: 800 }}>₹{it.totalPrice.toFixed(0)}</span>
                          </div>
                        ))}
                        {/* Timeline */}
                        {!["cancelled","rejected"].includes(order.status) && (
                          <OrderTimeline status={order.status} />
                        )}
                        {/* Delivery boy */}
                        {order.deliveryBoyName && (
                          <div style={{
                            marginTop: 10, padding: "8px 12px", background: "#EFF6FF",
                            border: "1.5px solid #2563EB", display: "flex", gap: 8, alignItems: "center", fontSize: 12,
                          }}>
                            <Bike size={12} color="#2563EB" />
                            <span style={{ fontWeight: 700 }}>{order.deliveryBoyName}</span>
                            {order.deliveryBoyPhone && <span style={{ color: "#555" }}>{order.deliveryBoyPhone}</span>}
                          </div>
                        )}
                        {/* Cancel button */}
                        {order.status === "placed" && (
                          <button
                            onClick={async () => {
                              if (!confirm("Cancel this order?")) return;
                              await fetch(`/api/orders/${order.id}/cancel`, { method: "PATCH", credentials: "include" });
                              fetchOrders();
                            }}
                            style={{
                              marginTop: 10, padding: "6px 14px",
                              background: "#fff", color: "#EF4444",
                              border: "2px solid #EF4444", fontSize: 11, fontWeight: 800,
                              cursor: "pointer", fontFamily: "inherit",
                            }}
                          >Cancel Order</button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div>
        {/* Stat cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 0, border: '2.5px solid #111', boxShadow: '6px 6px 0 #111', marginBottom: 32 }}>
          {stats.map((stat, i) => (
            <div key={i} style={{
              padding: '28px 24px',
              borderRight: i < stats.length - 1 ? '2.5px solid #111' : 'none',
              background: '#fff',
            }}>
              <div style={{
                width: 40, height: 40, background: stat.accent,
                border: '2.5px solid #111', boxShadow: '2px 2px 0 #111',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                marginBottom: 16,
              }}>
                {stat.icon}
              </div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 6 }}>{stat.label}</div>
              <div style={{ fontSize: 34, fontWeight: 900, color: '#111', letterSpacing: '-0.04em' }}>{stat.value}</div>
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
          {/* Savings chart */}
          <div style={{ border: '2.5px solid #111', background: '#fff', boxShadow: '4px 4px 0 #111', padding: '28px' }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#111', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 24 }}>Monthly Savings</div>
            {loading ? (
              <div style={{ height: 140, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#aaa', fontSize: 13 }}>Loading…</div>
            ) : barData.every(b => b.saved === 0) ? (
              <div style={{ height: 140, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 32 }}>📊</div>
                <div style={{ fontSize: 13, color: '#aaa', fontWeight: 600 }}>No savings recorded yet</div>
                <div style={{ fontSize: 12, color: '#bbb' }}>Start comparing to see data here</div>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, height: 140 }}>
                {barData.map((bar, i) => (
                  <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, height: '100%', justifyContent: 'flex-end' }}>
                    {bar.saved > 0 && <div style={{ fontSize: 10, fontWeight: 700, color: '#999' }}>₹{bar.saved >= 1000 ? (bar.saved/1000).toFixed(1)+'k' : bar.saved}</div>}
                    <div style={{
                      width: '100%',
                      height: bar.saved === 0 ? 8 : `${Math.max((bar.saved / maxVal) * 100, 5)}%`,
                      background: i === barData.length - 1 ? '#111' : '#F4F4F2',
                      border: '2px solid #111',
                      boxShadow: i === barData.length - 1 ? '2px 2px 0 #111' : 'none',
                      minHeight: 8,
                    }} />
                    <div style={{ fontSize: 11, fontWeight: 600, color: '#888' }}>{bar.month}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick actions */}
          <div style={{ border: '2.5px solid #111', background: '#fff', boxShadow: '4px 4px 0 #111', padding: '28px' }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#111', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 20 }}>Quick Actions</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {[
                { label: "Upload a prescription", href: "/upload", bg: '#FACC15' },
                { label: "Compare medicine prices", href: "/compare", bg: '#86EFAC' },
                { label: "Find nearby pharmacies", href: "/pharmacies", bg: '#93C5FD' },
                { label: "Browse generic alternatives", href: "/generics", bg: '#FCA5A5' },
              ].map((action, i) => (
                <Link key={i} href={action.href}>
                  <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '14px 18px',
                    border: '2.5px solid #111', background: action.bg,
                    fontSize: 14, fontWeight: 700, color: '#111', cursor: 'pointer',
                    boxShadow: '2px 2px 0 #111',
                    transition: 'transform 0.1s, box-shadow 0.1s',
                  }}
                  onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = 'translate(-2px,-2px)'; el.style.boxShadow = '5px 5px 0 #111'; }}
                  onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ''; el.style.boxShadow = '2px 2px 0 #111'; }}
                  >
                    {action.label}
                    <ArrowRight size={15} />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Savings History */}
        <div style={{ marginTop: 24, border: '2.5px solid #111', background: '#fff', boxShadow: '4px 4px 0 #111' }}>
          <div style={{
            padding: '20px 28px', borderBottom: '2.5px solid #111',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#111', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Savings History</div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#888' }}>{history.length} records</div>
          </div>
          {loading ? (
            <div style={{ padding: '40px 28px', textAlign: 'center', color: '#aaa', fontSize: 13 }}>Loading…</div>
          ) : history.length === 0 ? (
            <div style={{ padding: '48px 28px', textAlign: 'center' }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>💊</div>
              <div style={{ fontSize: 15, fontWeight: 800, color: '#111', marginBottom: 6 }}>No savings yet</div>
              <div style={{ fontSize: 13, color: '#888' }}>Compare medicines or upload a prescription to start saving</div>
            </div>
          ) : (
            history.map((item, i) => (
              <div key={item.id} style={{
                padding: '16px 28px',
                borderBottom: i < history.length - 1 ? '2px solid #E5E5E5' : 'none',
                display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap',
                transition: 'background 0.1s',
              }}
              onMouseOver={e => (e.currentTarget as HTMLElement).style.background = '#F4F4F2'}
              onMouseOut={e => (e.currentTarget as HTMLElement).style.background = '#fff'}
              >
                <div style={{
                  padding: '3px 10px', fontSize: 10, fontWeight: 800,
                  background: '#86EFAC',
                  border: '2px solid #111', color: '#111',
                  textTransform: 'uppercase', letterSpacing: '0.06em', flexShrink: 0,
                }}>Saved</div>
                <div style={{ flex: 1, minWidth: 140 }}>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#111' }}>{item.medicineName}</div>
                  <div style={{ fontSize: 12, color: '#888', fontWeight: 500 }}>{item.pharmacyName ?? "Pharmacy"}</div>
                </div>
                <div style={{ fontSize: 12, color: '#aaa', fontWeight: 500 }}>{formatDate(item.createdAt)}</div>
                <div style={{
                  fontSize: 16, fontWeight: 900, color: '#00C853',
                  border: '2.5px solid #00C853', padding: '4px 12px',
                  letterSpacing: '-0.02em',
                }}>
                  ₹{item.amountSaved.toFixed(0)}
                </div>
              </div>
            ))
          )}
        </div>
          </div>
        )}
      </div>
    </div>
  );
}
