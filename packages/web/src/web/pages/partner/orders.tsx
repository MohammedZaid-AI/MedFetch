import { useState, useEffect, useCallback } from "react";
import { PartnerLayout } from "../../components/partner-layout";
import {
  ShoppingBag, RefreshCw, CheckCircle, XCircle, ChefHat,
  Bike, Package, Clock, Phone, MapPin, ChevronDown, ChevronUp, User,
} from "lucide-react";
import { getPartnerToken } from "../../lib/partner-auth";

// ─── Types ────────────────────────────────────────────────────────────────────

interface OrderItem {
  id: number;
  medicineName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

interface Order {
  id: number;
  consumerId: string;
  pharmacyId: number;
  status: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  deliveryAddress: string;
  deliveryBoyName: string | null;
  deliveryBoyPhone: string | null;
  notes: string | null;
  createdAt: string;
  items: OrderItem[];
  tracking: any;
}

// ─── Status badge ─────────────────────────────────────────────────────────────

const STATUS_META: Record<string, { label: string; bg: string; color: string; border: string }> = {
  placed:     { label: "New Order",   bg: "#FACC15", color: "#111",   border: "#111" },
  accepted:   { label: "Accepted",    bg: "#2563EB", color: "#fff",   border: "#2563EB" },
  preparing:  { label: "Preparing",   bg: "#7C3AED", color: "#fff",   border: "#7C3AED" },
  assigned:   { label: "Assigned",    bg: "#0891B2", color: "#fff",   border: "#0891B2" },
  on_the_way: { label: "On the way",  bg: "#059669", color: "#fff",   border: "#059669" },
  delivered:  { label: "Delivered",   bg: "#16A34A", color: "#fff",   border: "#16A34A" },
  cancelled:  { label: "Cancelled",   bg: "#EF4444", color: "#fff",   border: "#EF4444" },
  rejected:   { label: "Rejected",    bg: "#DC2626", color: "#fff",   border: "#DC2626" },
};

function StatusBadge({ status }: { status: string }) {
  const m = STATUS_META[status] ?? { label: status, bg: "#ddd", color: "#111", border: "#999" };
  return (
    <span style={{
      display: "inline-block", padding: "3px 10px",
      background: m.bg, color: m.color, border: `2px solid ${m.border}`,
      fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em",
    }}>{m.label}</span>
  );
}

// ─── Next action buttons per status ──────────────────────────────────────────

function ActionButtons({
  order, onAction, loading,
}: {
  order: Order;
  onAction: (id: number, status: string, extra?: any) => void;
  loading: boolean;
}) {
  const [rejectReason, setRejectReason] = useState("");
  const [showReject, setShowReject] = useState(false);
  const [deliveryName, setDeliveryName] = useState(order.deliveryBoyName ?? "");
  const [deliveryPhone, setDeliveryPhone] = useState(order.deliveryBoyPhone ?? "");
  const [showAssign, setShowAssign] = useState(false);

  const btn = (label: string, status: string, bg: string, extra?: any) => (
    <button
      disabled={loading}
      onClick={() => onAction(order.id, status, extra)}
      style={{
        padding: "7px 14px", background: bg, color: bg === "#FACC15" ? "#111" : "#fff",
        border: `2px solid ${bg === "#FACC15" ? "#111" : bg}`,
        fontSize: 11, fontWeight: 800, cursor: "pointer", fontFamily: "inherit",
        opacity: loading ? 0.5 : 1,
      }}
    >{label}</button>
  );

  if (order.status === "placed") return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
      {btn("✓ Accept", "accepted", "#2563EB")}
      <div>
        <button
          onClick={() => setShowReject(r => !r)}
          style={{
            padding: "7px 14px", background: "#EF4444", color: "#fff",
            border: "2px solid #EF4444", fontSize: 11, fontWeight: 800,
            cursor: "pointer", fontFamily: "inherit",
          }}
        >✕ Reject</button>
        {showReject && (
          <div style={{ marginTop: 6, display: "flex", gap: 6 }}>
            <input
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
              placeholder="Reason (optional)"
              style={{
                flex: 1, padding: "6px 10px", border: "2px solid #111",
                fontSize: 12, fontFamily: "inherit",
              }}
            />
            <button
              disabled={loading}
              onClick={() => onAction(order.id, "rejected", { rejectionReason: rejectReason })}
              style={{
                padding: "6px 12px", background: "#DC2626", color: "#fff",
                border: "2px solid #DC2626", fontSize: 11, fontWeight: 800,
                cursor: "pointer", fontFamily: "inherit",
              }}
            >Confirm</button>
          </div>
        )}
      </div>
    </div>
  );

  if (order.status === "accepted") return (
    <div style={{ marginTop: 12 }}>{btn("Start Preparing", "preparing", "#7C3AED")}</div>
  );

  if (order.status === "preparing") return (
    <div style={{ marginTop: 12 }}>
      <button
        onClick={() => setShowAssign(s => !s)}
        style={{
          padding: "7px 14px", background: "#0891B2", color: "#fff",
          border: "2px solid #0891B2", fontSize: 11, fontWeight: 800,
          cursor: "pointer", fontFamily: "inherit",
        }}
      >Assign Delivery Boy</button>
      {showAssign && (
        <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
          <input
            value={deliveryName}
            onChange={e => setDeliveryName(e.target.value)}
            placeholder="Delivery boy name"
            style={{ padding: "7px 10px", border: "2px solid #111", fontSize: 12, fontFamily: "inherit" }}
          />
          <input
            value={deliveryPhone}
            onChange={e => setDeliveryPhone(e.target.value)}
            placeholder="Phone number"
            style={{ padding: "7px 10px", border: "2px solid #111", fontSize: 12, fontFamily: "inherit" }}
          />
          <button
            disabled={loading || !deliveryName}
            onClick={() => onAction(order.id, "assigned", { deliveryBoyName: deliveryName, deliveryBoyPhone: deliveryPhone })}
            style={{
              padding: "7px 14px", background: "#0891B2", color: "#fff",
              border: "2px solid #0891B2", fontSize: 11, fontWeight: 800,
              cursor: "pointer", fontFamily: "inherit",
              opacity: !deliveryName || loading ? 0.5 : 1,
            }}
          >Confirm Assignment</button>
        </div>
      )}
    </div>
  );

  if (order.status === "assigned") return (
    <div style={{ marginTop: 12 }}>{btn("Mark as On the Way", "on_the_way", "#059669")}</div>
  );

  if (order.status === "on_the_way") return (
    <div style={{ marginTop: 12 }}>{btn("Mark Delivered", "delivered", "#16A34A")}</div>
  );

  return null;
}

// ─── Order Card ───────────────────────────────────────────────────────────────

function OrderCard({
  order, onAction, loading,
}: {
  order: Order;
  onAction: (id: number, status: string, extra?: any) => void;
  loading: boolean;
}) {
  const [expanded, setExpanded] = useState(order.status === "placed");
  const isNew = order.status === "placed";

  return (
    <div style={{
      border: `2.5px solid ${isNew ? "#FACC15" : "#111"}`,
      background: isNew ? "#FFFBEB" : "#fff",
      boxShadow: isNew ? "5px 5px 0 #FACC15" : "3px 3px 0 #111",
      marginBottom: 12,
      animation: isNew ? "pulse-yellow 2s infinite" : "none",
    }}>
      {/* Header */}
      <div
        onClick={() => setExpanded(e => !e)}
        style={{
          padding: "14px 18px", cursor: "pointer",
          display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap",
        }}
      >
        <div style={{
          width: 36, height: 36, background: isNew ? "#FACC15" : "#111",
          color: isNew ? "#111" : "#fff",
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 14, fontWeight: 900, flexShrink: 0,
        }}>#{order.id}</div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <StatusBadge status={order.status} />
            <span style={{ fontSize: 12, color: "#777", display: "flex", alignItems: "center", gap: 4 }}>
              <Clock size={10} />
              {new Date(order.createdAt).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}
            </span>
          </div>
          <div style={{ fontSize: 11, color: "#555", marginTop: 3, display: "flex", alignItems: "center", gap: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            <MapPin size={10} />{order.deliveryAddress}
          </div>
        </div>

        <div style={{ textAlign: "right", flexShrink: 0 }}>
          <div style={{ fontSize: 20, fontWeight: 900, color: "#111", letterSpacing: "-0.04em" }}>₹{order.total}</div>
          <div style={{ fontSize: 10, color: "#777" }}>{order.items.length} item{order.items.length !== 1 ? "s" : ""}</div>
        </div>

        <div style={{ color: "#999" }}>
          {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </div>
      </div>

      {/* Expanded content */}
      {expanded && (
        <div style={{ borderTop: "2px solid #e5e7eb", padding: "14px 18px" }}>
          {/* Items */}
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: "#777", marginBottom: 6 }}>
              Items
            </div>
            {order.items.map(it => (
              <div key={it.id} style={{
                display: "flex", justifyContent: "space-between",
                padding: "6px 10px", borderBottom: "1px solid #f0f0f0",
                fontSize: 12,
              }}>
                <span style={{ fontWeight: 700 }}>{it.medicineName}</span>
                <span style={{ color: "#777" }}>×{it.quantity}</span>
                <span style={{ fontWeight: 800 }}>₹{it.totalPrice.toFixed(2)}</span>
              </div>
            ))}
            <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 10px", fontSize: 12, color: "#777" }}>
              <span>Delivery fee</span><span>₹{order.deliveryFee}</span>
            </div>
            <div style={{
              display: "flex", justifyContent: "space-between", padding: "8px 10px",
              fontSize: 14, fontWeight: 900, borderTop: "2px solid #111", background: "#f9f9f9",
            }}>
              <span>Total</span><span>₹{order.total.toFixed(2)}</span>
            </div>
          </div>

          {/* Delivery info */}
          {order.deliveryBoyName && (
            <div style={{
              display: "flex", gap: 12, alignItems: "center",
              padding: "8px 10px", background: "#EFF6FF", border: "1.5px solid #2563EB", marginBottom: 10,
              fontSize: 12,
            }}>
              <User size={13} color="#2563EB" />
              <span style={{ fontWeight: 700 }}>{order.deliveryBoyName}</span>
              {order.deliveryBoyPhone && (
                <span style={{ color: "#555", display: "flex", alignItems: "center", gap: 3 }}>
                  <Phone size={10} />{order.deliveryBoyPhone}
                </span>
              )}
            </div>
          )}

          {order.notes && (
            <div style={{ fontSize: 11, color: "#555", marginBottom: 10, padding: "6px 10px", background: "#FFF7ED", border: "1.5px solid #FDBA74" }}>
              📝 {order.notes}
            </div>
          )}

          {/* Action buttons */}
          <ActionButtons order={order} onAction={onAction} loading={loading} />
        </div>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

const STATUS_TABS = [
  { key: "active",    label: "Active" },
  { key: "placed",    label: "New" },
  { key: "delivered", label: "Delivered" },
  { key: "all",       label: "All" },
];

export default function PartnerOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [tab, setTab] = useState("active");
  const [lastFetch, setLastFetch] = useState(0);

  const fetchOrders = useCallback(async () => {
    const token = getPartnerToken();
    if (!token) return;
    const res = await fetch("/api/partner/orders", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const data = await res.json();
    setOrders(data.orders ?? []);
    setLastFetch(Date.now());
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchOrders();
    const interval = setInterval(fetchOrders, 10000);
    return () => clearInterval(interval);
  }, [fetchOrders]);

  const handleAction = async (id: number, status: string, extra?: any) => {
    setActionLoading(true);
    try {
      const token = getPartnerToken();
      const res = await fetch(`/api/partner/orders/${id}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status, ...extra }),
      });
      if (res.ok) await fetchOrders();
    } finally {
      setActionLoading(false);
    }
  };

  const ACTIVE_STATUSES = ["placed", "accepted", "preparing", "assigned", "on_the_way"];

  const filtered = orders.filter(o => {
    if (tab === "active")    return ACTIVE_STATUSES.includes(o.status);
    if (tab === "placed")    return o.status === "placed";
    if (tab === "delivered") return o.status === "delivered" || o.status === "rejected" || o.status === "cancelled";
    return true;
  });

  const newCount = orders.filter(o => o.status === "placed").length;
  const activeCount = orders.filter(o => ACTIVE_STATUSES.includes(o.status)).length;

  return (
    <PartnerLayout>
      <div style={{ padding: "24px 28px", maxWidth: 760, margin: "0 auto" }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <ShoppingBag size={20} color="#111" />
              <span style={{ fontSize: 22, fontWeight: 900, letterSpacing: "-0.04em" }}>Orders</span>
              {newCount > 0 && (
                <span style={{
                  padding: "3px 10px", background: "#FACC15", color: "#111",
                  border: "2px solid #111", fontSize: 11, fontWeight: 900,
                  animation: "pulse-yellow 1.5s infinite",
                }}>
                  {newCount} NEW
                </span>
              )}
            </div>
            <div style={{ fontSize: 12, color: "#777", marginTop: 2 }}>
              {activeCount} active · auto-refreshes every 10s
              {lastFetch > 0 && ` · last: ${new Date(lastFetch).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`}
            </div>
          </div>
          <button
            onClick={fetchOrders}
            style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "8px 14px", background: "#111", color: "#fff",
              border: "2px solid #111", fontSize: 12, fontWeight: 700,
              cursor: "pointer", fontFamily: "inherit",
            }}
            onMouseOver={e => (e.currentTarget as HTMLElement).style.background = "#333"}
            onMouseOut={e => (e.currentTarget as HTMLElement).style.background = "#111"}
          >
            <RefreshCw size={13} /> Refresh
          </button>
        </div>

        {/* Tabs */}
        <div style={{ display: "flex", gap: 0, marginBottom: 20, borderBottom: "2.5px solid #111" }}>
          {STATUS_TABS.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              style={{
                padding: "9px 18px",
                background: tab === t.key ? "#111" : "#fff",
                color: tab === t.key ? "#FACC15" : "#111",
                border: "none", borderRight: "2px solid #111",
                fontSize: 12, fontWeight: 800, cursor: "pointer",
                fontFamily: "inherit", textTransform: "uppercase",
                letterSpacing: "0.06em",
              }}
            >{t.label}</button>
          ))}
        </div>

        {/* Content */}
        {loading ? (
          <div style={{ textAlign: "center", padding: 48, color: "#777", fontSize: 14 }}>
            Loading orders…
          </div>
        ) : filtered.length === 0 ? (
          <div style={{
            textAlign: "center", padding: "48px 24px",
            border: "2.5px dashed #ddd", background: "#f9f9f9",
          }}>
            <ShoppingBag size={32} color="#ccc" style={{ marginBottom: 12 }} />
            <div style={{ fontSize: 14, fontWeight: 700, color: "#aaa" }}>
              {tab === "placed" ? "No new orders" : "No orders here"}
            </div>
          </div>
        ) : (
          filtered.map(order => (
            <OrderCard
              key={order.id}
              order={order}
              onAction={handleAction}
              loading={actionLoading}
            />
          ))
        )}
      </div>
      <style>{`
        @keyframes pulse-yellow {
          0%, 100% { box-shadow: 5px 5px 0 #FACC15; }
          50% { box-shadow: 5px 5px 0 #F59E0B, 0 0 0 4px rgba(250,204,21,0.3); }
        }
      `}</style>
    </PartnerLayout>
  );
}
