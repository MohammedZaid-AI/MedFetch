import { AdminLayout } from "./layout";
import { AdminDataTable } from "../../components/admin-datatable";

interface InventoryItem {
  id: number;
  medicineName: string;
  genericName: string | null;
  dosage: string | null;
  category: string | null;
  mrp: number;
  sellingPrice: number;
  stock: number | null;
  expiryDate: string | null;
  availability: boolean | null;
  pharmacyId: number;
  pharmacyName: string | null;
  createdAt: number | null;
}

function fmtDate(ts: number | null | string) {
  if (!ts) return "—";
  const d = new Date(typeof ts === "number" ? ts * 1000 : ts);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function stockColor(stock: number | null): string {
  if (stock === null) return "#555";
  if (stock === 0) return "#EF4444";
  if (stock <= 10) return "#F59E0B";
  return "#4ADE80";
}

export default function AdminInventoryPage() {
  return (
    <AdminLayout>
      <AdminDataTable<InventoryItem>
        title="Inventory"
        subtitle="All medicine listings across all partner pharmacies — live from Turso"
        fetchUrl="/api/admin/inventory"
        rowKey="id"
        badge={{ label: "TURSO LIVE", color: "#4ADE80" }}
        columns={[
          {
            key: "medicineName", label: "Medicine", sortable: true, width: "200px",
            render: row => (
              <div>
                <div style={{ fontWeight: 700, color: "#E5E5E5", fontSize: 13 }}>{row.medicineName}</div>
                {row.dosage && <div style={{ fontSize: 11, color: "#555" }}>{row.dosage}</div>}
              </div>
            ),
          },
          {
            key: "genericName", label: "Generic",
            render: row => row.genericName
              ? <span style={{ color: "#A78BFA", fontSize: 12 }}>{row.genericName}</span>
              : <span style={{ color: "#333" }}>—</span>,
          },
          {
            key: "category", label: "Category",
            render: row => row.category
              ? (
                <span style={{
                  background: "#1A1A1A", border: "1px solid #2A2A2A",
                  borderRadius: 4, padding: "2px 8px", fontSize: 11, color: "#AAA",
                }}>
                  {row.category}
                </span>
              )
              : <span style={{ color: "#333" }}>—</span>,
          },
          {
            key: "sellingPrice", label: "Price", sortable: true,
            render: row => (
              <div>
                <div style={{ fontWeight: 800, color: "#FACC15", fontSize: 14 }}>₹{row.sellingPrice}</div>
                {row.mrp !== row.sellingPrice && (
                  <div style={{ fontSize: 11, color: "#555", textDecoration: "line-through" }}>MRP ₹{row.mrp}</div>
                )}
              </div>
            ),
          },
          {
            key: "stock", label: "Stock", sortable: true,
            render: row => (
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{
                  width: 8, height: 8, borderRadius: "50%",
                  background: stockColor(row.stock), flexShrink: 0,
                  boxShadow: row.stock === 0 ? "0 0 6px #EF4444" : "",
                }} />
                <span style={{ fontWeight: 700, color: stockColor(row.stock), fontSize: 13 }}>
                  {row.stock ?? "—"}
                </span>
              </div>
            ),
          },
          {
            key: "pharmacyName", label: "Pharmacy", sortable: true,
            render: row => (
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <div style={{
                  width: 22, height: 22, borderRadius: 4,
                  background: "#1A1A1A", border: "1px solid #2A2A2A",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 10, fontWeight: 800, color: "#34D399",
                }}>
                  {(row.pharmacyName ?? "?")[0]?.toUpperCase()}
                </div>
                <span style={{ color: "#888", fontSize: 12 }}>{row.pharmacyName ?? `ID ${row.pharmacyId}`}</span>
              </div>
            ),
          },
          {
            key: "expiryDate", label: "Expiry",
            render: row => {
              if (!row.expiryDate) return <span style={{ color: "#333" }}>—</span>;
              const exp = new Date(row.expiryDate);
              const now = new Date();
              const monthsLeft = (exp.getFullYear() - now.getFullYear()) * 12 + exp.getMonth() - now.getMonth();
              const color = monthsLeft < 0 ? "#EF4444" : monthsLeft < 3 ? "#F59E0B" : "#4ADE80";
              return (
                <span style={{ color, fontSize: 12, fontWeight: 600 }}>
                  {row.expiryDate}
                  {monthsLeft < 0 && " ⚠️"}
                </span>
              );
            },
          },
          {
            key: "createdAt", label: "Added", sortable: true,
            render: row => <span style={{ color: "#555", fontSize: 12 }}>{fmtDate(row.createdAt)}</span>,
          },
        ]}
      />
    </AdminLayout>
  );
}
