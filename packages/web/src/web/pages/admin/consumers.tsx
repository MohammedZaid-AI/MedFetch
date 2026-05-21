import { AdminLayout } from "./layout";
import { AdminDataTable } from "../../components/admin-datatable";

interface Consumer {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  createdAt: number | null;
  lastLogin: number | null;
  authUserId: string | null;
}

function fmtDate(ts: number | null | string) {
  if (!ts) return "—";
  const d = new Date(typeof ts === "number" ? ts * 1000 : ts);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function fmtTime(ts: number | null | string) {
  if (!ts) return "—";
  const d = new Date(typeof ts === "number" ? ts * 1000 : ts);
  const now = Date.now();
  const diff = now - d.getTime();
  if (diff < 60000) return "Just now";
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return fmtDate(ts);
}

export default function AdminConsumersPage() {
  return (
    <AdminLayout>
      <AdminDataTable<Consumer>
        title="Consumers"
        subtitle="All registered consumer accounts — persisted in Turso"
        fetchUrl="/api/admin/consumers"
        rowKey="id"
        badge={{ label: "TURSO LIVE", color: "#4ADE80" }}
        columns={[
          {
            key: "fullName", label: "Name", sortable: true, width: "200px",
            render: row => (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{
                  width: 30, height: 30, borderRadius: "50%",
                  background: "#1E1E1E", border: "1px solid #2A2A2A",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 12, fontWeight: 800, color: "#60A5FA", flexShrink: 0,
                }}>
                  {(row.fullName ?? "?")[0].toUpperCase()}
                </div>
                <span style={{ fontWeight: 600, color: "#E5E5E5" }}>{row.fullName || "—"}</span>
              </div>
            ),
          },
          {
            key: "email", label: "Email", sortable: true,
            render: row => <span style={{ color: "#888", fontFamily: "monospace", fontSize: 12 }}>{row.email}</span>,
          },
          {
            key: "phone", label: "Phone",
            render: row => row.phone ? <span style={{ color: "#CCC" }}>{row.phone}</span> : <span style={{ color: "#333" }}>—</span>,
          },
          {
            key: "createdAt", label: "Joined", sortable: true,
            render: row => <span style={{ color: "#666", fontSize: 12 }}>{fmtDate(row.createdAt)}</span>,
          },
          {
            key: "lastLogin", label: "Last Login",
            render: row => (
              <span style={{
                fontSize: 12,
                color: row.lastLogin ? "#4ADE80" : "#333",
              }}>
                {fmtTime(row.lastLogin)}
              </span>
            ),
          },
          {
            key: "authUserId", label: "Auth ID",
            render: row => row.authUserId
              ? <span style={{ fontFamily: "monospace", fontSize: 10, color: "#444" }}>{row.authUserId.slice(0, 12)}…</span>
              : <span style={{ color: "#333", fontSize: 11 }}>—</span>,
          },
        ]}
      />
    </AdminLayout>
  );
}
