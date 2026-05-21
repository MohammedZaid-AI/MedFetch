import { useLocation } from "wouter";
import { authClient } from "../lib/auth";
import { Lock, ArrowRight, Sparkles } from "lucide-react";

interface ProtectedRouteProps {
  children: React.ReactNode;
  /** Custom message shown on the gate */
  message?: string;
  /** Short feature label, e.g. "compare prices" */
  feature?: string;
}

const GATE_COPY: Record<string, { headline: string; sub: string }> = {
  "/compare":   { headline: "Compare prices near you.", sub: "Sign in to see real-time prices from pharmacies around you and save on every purchase." },
  "/upload":    { headline: "Upload & track prescriptions.", sub: "Create an account to upload prescriptions, get generics suggestions, and track your savings." },
  "/generics":  { headline: "Find cheaper generic alternatives.", sub: "Sign in to browse generic equivalents and see how much you can save on branded medicines." },
  "/dashboard": { headline: "Your personal health dashboard.", sub: "Sign in to access your prescription history, saved medicines, and tracked savings." },
};

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { data: session, isPending } = authClient.useSession();
  const [loc, navigate] = useLocation();

  /* ── Loading spinner ── */
  if (isPending) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#F4F4F2" }}>
        <div style={{ width: 32, height: 32, border: "3px solid #e5e5e5", borderTopColor: "#111", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
        <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
      </div>
    );
  }

  /* ── Authenticated — render children ── */
  if (session) return <>{children}</>;

  /* ── Auth Gate ── */
  const copy = GATE_COPY[loc] ?? { headline: "Sign in to continue.", sub: "Create a free MedFetch account to access this feature." };
  const redirect = encodeURIComponent(loc);

  return (
    <div style={{
      minHeight: "100vh",
      background: "#F4F4F2",
      backgroundImage: "linear-gradient(rgba(0,0,0,0.055) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.055) 1px, transparent 1px)",
      backgroundSize: "40px 40px",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "80px 24px 40px",
    }}>
      <div style={{ width: "100%", maxWidth: 480 }}>

        {/* Card */}
        <div style={{
          background: "#fff",
          border: "2.5px solid #111",
          boxShadow: "6px 6px 0 #111",
          padding: "clamp(24px,5vw,48px) clamp(20px,5vw,44px)",
        }}>

          {/* Lock badge */}
          <div style={{
            display: "inline-flex", alignItems: "center", gap: 7,
            background: "#111", color: "#FACC15",
            padding: "6px 14px",
            fontSize: 11, fontWeight: 800, letterSpacing: "0.08em",
            textTransform: "uppercase",
            marginBottom: 28,
          }}>
            <Lock size={11} strokeWidth={3} />
            Members only
          </div>

          {/* Headline */}
          <h1 style={{
            fontSize: 30, fontWeight: 900, color: "#111",
            letterSpacing: "-0.04em", lineHeight: 1.15, marginBottom: 12,
          }}>
            {copy.headline}
          </h1>
          <p style={{ fontSize: 15, color: "#555", lineHeight: 1.6, marginBottom: 36 }}>
            {copy.sub}
          </p>

          {/* Feature pills */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 36 }}>
            {["Free to join", "No credit card", "Save on medicines", "Private & secure"].map(t => (
              <span key={t} style={{
                fontSize: 12, fontWeight: 600, color: "#111",
                border: "2px solid #111", padding: "4px 10px",
                display: "flex", alignItems: "center", gap: 5,
              }}>
                <Sparkles size={10} />
                {t}
              </span>
            ))}
          </div>

          {/* CTA buttons */}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <button
              onClick={() => navigate(`/sign-in?redirect=${redirect}`)}
              style={{
                width: "100%", padding: "15px",
                fontSize: 15, fontWeight: 800,
                background: "#111", color: "#fff",
                border: "2.5px solid #111",
                boxShadow: "4px 4px 0 #111",
                cursor: "pointer", fontFamily: "inherit",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                transition: "transform 0.1s, box-shadow 0.1s",
              }}
              onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = "translate(-2px,-2px)"; el.style.boxShadow = "6px 6px 0 #111"; }}
              onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ""; el.style.boxShadow = "4px 4px 0 #111"; }}
            >
              Sign in to continue <ArrowRight size={15} />
            </button>

            <button
              onClick={() => navigate(`/sign-up?redirect=${redirect}`)}
              style={{
                width: "100%", padding: "14px",
                fontSize: 15, fontWeight: 700,
                background: "#FACC15", color: "#111",
                border: "2.5px solid #111",
                boxShadow: "4px 4px 0 #111",
                cursor: "pointer", fontFamily: "inherit",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                transition: "transform 0.1s, box-shadow 0.1s",
              }}
              onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = "translate(-2px,-2px)"; el.style.boxShadow = "6px 6px 0 #111"; }}
              onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ""; el.style.boxShadow = "4px 4px 0 #111"; }}
            >
              Create free account <ArrowRight size={15} />
            </button>
          </div>

          {/* Footer note */}
          <p style={{ marginTop: 28, paddingTop: 20, borderTop: "2px solid #e5e5e5", fontSize: 13, color: "#888", textAlign: "center" }}>
            Already a partner pharmacy?{" "}
            <a href="/partner/login" style={{ color: "#111", fontWeight: 700, textDecoration: "underline", textUnderlineOffset: 3 }}>
              Partner login →
            </a>
          </p>
        </div>
      </div>

      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}
