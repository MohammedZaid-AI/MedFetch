import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { verifyPartnerSession, clearPartner } from "../lib/partner-auth";

interface Props { children: React.ReactNode; }

/**
 * Wraps all /partner/* pages (except login/register/landing).
 * On EVERY mount, verifies the partner token server-side.
 * No localStorage-only trust. No auto-login from stale tokens.
 */
export function PartnerProtectedRoute({ children }: Props) {
  const [status, setStatus] = useState<"checking" | "ok" | "denied">("checking");
  const [, navigate] = useLocation();

  useEffect(() => {
    let cancelled = false;
    verifyPartnerSession().then(partner => {
      if (cancelled) return;
      if (partner) {
        setStatus("ok");
      } else {
        clearPartner();
        setStatus("denied");
        navigate("/partner/login");
      }
    });
    return () => { cancelled = true; };
  }, []);

  if (status === "checking") {
    return (
      <div style={{
        minHeight: "100vh", background: "#111",
        display: "flex", alignItems: "center", justifyContent: "center",
        flexDirection: "column", gap: 14,
      }}>
        <div style={{
          width: 32, height: 32,
          border: "3px solid #222", borderTopColor: "#FACC15",
          borderRadius: "50%", animation: "spin 0.7s linear infinite",
        }} />
        <span style={{ color: "#444", fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase" }}>
          Verifying session...
        </span>
        <style>{`@keyframes spin { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }`}</style>
      </div>
    );
  }

  if (status === "denied") return null; // navigate() already fired

  return <>{children}</>;
}
