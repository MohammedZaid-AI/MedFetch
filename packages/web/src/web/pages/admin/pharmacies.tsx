import { AdminLayout } from "./layout";
import { AdminDataTable } from "../../components/admin-datatable";

interface Pharmacy {
  id: number;
  pharmacyName: string;
  ownerEmail: string;
  address: string;
  lat: number | null;
  lng: number | null;
  pharmacyType: string | null;
  isVerified: boolean | null;
  isActive: boolean | null;
  rating: number | null;
  inventoryCount: number;
  openTime: string | null;
  closeTime: string | null;
  createdAt: number | null;
}

function fmtDate(ts: number | null | string) {
  if (!ts) return "—";
  const d = new Date(typeof ts === "number" ? ts * 1000 : ts);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export default function AdminPharmaciesPage() {
  return (
    <AdminLayout>
      <AdminDataTable<Pharmacy>
        title="Pharmacies"
        subtitle="All registered pharmacies from partner portal"
        fetchUrl="/api/admin/pharmacies"
        rowKey="id"
        badge={{ label: "TURSO LIVE", color: "#4ADE80" }}
        columns={[
          {
            key: "pharmacyName", label: "Pharmacy Name", sortable: true, width: "200px",
            render: row => (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{
                  width: 32, height: 32, borderRadius: 6,
                  background: "#1A1A1A", border: "1px solid #2A2A2A",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 13, fontWeight: 800, color: "#34D399", flexShrink: 0,
                }}>
                  {(row.pharmacyName ?? "?")[0].toUpperCase()}
                </div>
                <div>
                  <div style={{ fontWeight: 700, color: "#E5E5E5", fontSize: 13 }}>{row.pharmacyName}</div>
                  <div style={{ fontSize: 11, color: "#555" }}>{row.pharmacyType ?? "retail"}</div>
                </div>
              </div>
            ),
          },
          {
            key: "address", label: "Address",
            render: row => (
              <span style={{ color: "#888", fontSize: 12, maxWidth: 200, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {row.address || "—"}
              </span>
            ),
          },
          {
            key: "lat", label: "Coordinates",
            render: row => row.lat && row.lng
              ? <span style={{ fontFamily: "monospace", fontSize: 11, color: "#555" }}>{row.lat.toFixed(4)}, {row.lng.toFixed(4)}</span>
              : <span style={{ color: "#333" }}>—</span>,
          },
          {
            key: "inventoryCount", label: "Medicines", sortable: true,
            render: row => (
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{
                  background: row.inventoryCount > 0 ? "#14532d" : "#1c1c1c",
                  color: row.inventoryCount > 0 ? "#4ADE80" : "#555",
                  border: `1px solid ${row.inventoryCount > 0 ? "#166534" : "#2c2c2c"}`,
                  borderRadius: 4, padding: "2px 8px", fontSize: 12, fontWeight: 800,
                }}>
                  {row.inventoryCount}
                </span>
              </div>
            ),
          },
          {
            key: "isVerified", label: "Verification",
            render: row => row.isVerified
              ? <span style={{ background: "#14532d", color: "#4ADE80", border: "1px solid #166534", borderRadius: 4, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>Verified ✓</span>
              : <span style={{ background: "#1c1c1c", color: "#F59E0B", border: "1px solid #2c2c2c", borderRadius: 4, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>Pending</span>,
          },
          {
            key: "isActive", label: "Status",
            render: row => row.isActive
              ? <span style={{ display: "flex", alignItems: "center", gap: 5, color: "#4ADE80", fontSize: 12, fontWeight: 600 }}>
                  <span style={{ width: 6, height: 6, background: "#4ADE80", borderRadius: "50%", boxShadow: "0 0 6px #4ADE80" }} />
                  Active
                </span>
              : <span style={{ color: "#555", fontSize: 12 }}>Inactive</span>,
          },
          {
            key: "rating", label: "Rating",
            render: row => row.rating
              ? <span style={{ color: "#FACC15", fontWeight: 700, fontSize: 13 }}>★ {row.rating.toFixed(1)}</span>
              : <span style={{ color: "#333" }}>—</span>,
          },
          {
            key: "createdAt", label: "Joined", sortable: true,
            render: row => <span style={{ color: "#666", fontSize: 12 }}>{fmtDate(row.createdAt)}</span>,
          },
        ]}
      />
    </AdminLayout>
  );
}
