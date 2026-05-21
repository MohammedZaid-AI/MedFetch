import { AdminLayout } from "./layout";
import { AdminDataTable } from "../../components/admin-datatable";

interface Owner {
  id: number;
  ownerName: string;
  email: string;
  phone: string | null;
  pharmacyId: number | null;
  pharmacyName: string | null;
  isVerified: boolean | null;
  createdAt: number | null;
}

function fmtDate(ts: number | null | string) {
  if (!ts) return "—";
  const d = new Date(typeof ts === "number" ? ts * 1000 : ts);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export default function AdminOwnersPage() {
  return (
    <AdminLayout>
      <AdminDataTable<Owner>
        title="Pharmacy Owners"
        subtitle="All registered partner/pharmacy owner accounts"
        fetchUrl="/api/admin/owners"
        rowKey="id"
        badge={{ label: "TURSO LIVE", color: "#4ADE80" }}
        columns={[
          {
            key: "ownerName", label: "Owner Name", sortable: true, width: "180px",
            render: row => (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{
                  width: 30, height: 30, borderRadius: 6,
                  background: "#1E1E1E", border: "1px solid #2A2A2A",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 12, fontWeight: 800, color: "#A78BFA", flexShrink: 0,
                }}>
                  {(row.ownerName ?? "?")[0].toUpperCase()}
                </div>
                <span style={{ fontWeight: 600, color: "#E5E5E5" }}>{row.ownerName || "—"}</span>
              </div>
            ),
          },
          {
            key: "email", label: "Email", sortable: true,
            render: row => <span style={{ color: "#888", fontFamily: "monospace", fontSize: 12 }}>{row.email}</span>,
          },
          {
            key: "phone", label: "Phone",
            render: row => row.phone
              ? <span style={{ color: "#CCC" }}>{row.phone}</span>
              : <span style={{ color: "#333" }}>—</span>,
          },
          {
            key: "pharmacyName", label: "Pharmacy", sortable: true,
            render: row => row.pharmacyName
              ? (
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <div style={{ width: 6, height: 6, background: "#34D399", borderRadius: "50%" }} />
                  <span style={{ color: "#34D399", fontWeight: 600, fontSize: 13 }}>{row.pharmacyName}</span>
                </div>
              )
              : <span style={{ color: "#333", fontSize: 11 }}>Not linked</span>,
          },
          {
            key: "isVerified", label: "Status",
            render: row => row.isVerified
              ? <span style={{ background: "#14532d", color: "#4ADE80", border: "1px solid #166534", borderRadius: 4, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>Verified</span>
              : <span style={{ background: "#1c1c1c", color: "#F59E0B", border: "1px solid #2c2c2c", borderRadius: 4, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>Pending</span>,
          },
          {
            key: "createdAt", label: "Registered", sortable: true,
            render: row => <span style={{ color: "#666", fontSize: 12 }}>{fmtDate(row.createdAt)}</span>,
          },
        ]}
      />
    </AdminLayout>
  );
}
