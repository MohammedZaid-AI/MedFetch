import { useState, useEffect } from "react";
import AdminLoginPage from "../pages/admin/login";
import { Shield } from "lucide-react";

interface AdminSession {
  name: string;
  email: string;
}

interface AdminProtectedRouteProps {
  children: React.ReactNode;
}

/**
 * Wraps ALL admin pages.
 * On EVERY mount (refresh, new tab, revisit) it hits /api/admin/me.
 * If the server says no valid session → show login.
 * No client-side role trust whatsoever.
 */
export function AdminProtectedRoute({ children }: AdminProtectedRouteProps) {
  const [status, setStatus] = useState<"checking" | "authenticated" | "unauthenticated">("checking");
  const [admin, setAdmin] = useState<AdminSession | null>(null);

  async function checkSession() {
    setStatus("checking");
    try {
      const res = await fetch("/api/admin/me", { credentials: "include" });
      if (res.ok) {
        const data = await res.json() as any;
        setAdmin({ name: data.name, email: data.email });
        setStatus("authenticated");
      } else {
        setAdmin(null);
        setStatus("unauthenticated");
      }
    } catch {
      setAdmin(null);
      setStatus("unauthenticated");
    }
  }

  // Check on every mount — never cache
  useEffect(() => { checkSession(); }, []);

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST", credentials: "include" });
    setAdmin(null);
    setStatus("unauthenticated");
  }

  // ── Checking spinner ───────────────────────────────────────────────────────
  if (status === "checking") {
    return (
      <div style={{
        minHeight: "100vh", background: "#0a0a0a",
        display: "flex", alignItems: "center", justifyContent: "center",
        flexDirection: "column", gap: 16,
      }}>
        <div style={{
          width: 36, height: 36,
          border: "3px solid #1e1e1e", borderTopColor: "#FACC15",
          borderRadius: "50%", animation: "spin 0.7s linear infinite",
        }} />
        <span style={{ color: "#333", fontSize: 12, letterSpacing: "0.1em", textTransform: "uppercase" }}>
          Verifying session...
        </span>
        <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  // ── Not authenticated → login wall ─────────────────────────────────────────
  if (status === "unauthenticated") {
    return (
      <AdminLoginPage
        onSuccess={(name, email) => {
          setAdmin({ name, email });
          setStatus("authenticated");
        }}
      />
    );
  }

  // ── Authenticated — inject admin context + logout button ───────────────────
  return (
    <>
      {/* Persistent logout bar at top of every admin page */}
      <div style={{
        position: "fixed", top: 0, left: 0, right: 0, zIndex: 99999,
        background: "#0d0d0d",
        borderBottom: "1px solid #1e1e1e",
        padding: "8px 20px",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        fontSize: 11,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#333" }}>
          <Shield size={11} color="#FACC15" />
          <span style={{ color: "#FACC15", fontWeight: 700, letterSpacing: "0.08em" }}>ADMIN SESSION</span>
          <span style={{ color: "#333" }}>·</span>
          <span style={{ color: "#444" }}>{admin?.email}</span>
        </div>
        <button
          onClick={handleLogout}
          style={{
            background: "none", border: "1px solid #2a2a2a",
            color: "#555", fontSize: 11, fontWeight: 600,
            padding: "4px 10px", cursor: "pointer",
            fontFamily: "inherit", letterSpacing: "0.05em",
            transition: "all 0.15s",
          }}
          onMouseOver={e => { e.currentTarget.style.borderColor = "#ef4444"; e.currentTarget.style.color = "#ef4444"; }}
          onMouseOut={e => { e.currentTarget.style.borderColor = "#2a2a2a"; e.currentTarget.style.color = "#555"; }}
        >
          Logout
        </button>
      </div>

      {/* Offset content below the bar */}
      <div style={{ paddingTop: 33 }}>
        {children}
      </div>
    </>
  );
}
