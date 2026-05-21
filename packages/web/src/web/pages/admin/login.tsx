import { useState, useRef, useEffect } from "react";
import { Shield, Eye, EyeOff, AlertTriangle } from "lucide-react";

interface AdminLoginProps {
  onSuccess: (name: string, email: string) => void;
}

export default function AdminLoginPage({ onSuccess }: AdminLoginProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [shake, setShake] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => { emailRef.current?.focus(); }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email || !password) return;

    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });

      const data = await res.json() as any;

      if (!res.ok || !data.ok) {
        setError(data.error ?? "Invalid admin credentials.");
        setShake(true);
        setTimeout(() => setShake(false), 600);
        setPassword("");
      } else {
        onSuccess(data.name, data.email);
      }
    } catch {
      setError("Network error. Please try again.");
      setShake(true);
      setTimeout(() => setShake(false), 600);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{
      minHeight: "100vh",
      background: "#0a0a0a",
      backgroundImage: `
        radial-gradient(ellipse at 20% 50%, rgba(250,204,21,0.04) 0%, transparent 60%),
        linear-gradient(rgba(255,255,255,0.02) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255,255,255,0.02) 1px, transparent 1px)
      `,
      backgroundSize: "auto, 40px 40px, 40px 40px",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      padding: "40px 24px",
      fontFamily: "inherit",
    }}>

      {/* Top label */}
      <div style={{
        display: "flex", alignItems: "center", gap: 8,
        marginBottom: 40,
        opacity: 0.5,
      }}>
        <div style={{ width: 1, height: 16, background: "#444" }} />
        <span style={{ color: "#666", fontSize: 11, fontWeight: 700, letterSpacing: "0.15em", textTransform: "uppercase" }}>
          MEDFETCH INTERNAL
        </span>
        <div style={{ width: 1, height: 16, background: "#444" }} />
      </div>

      {/* Card */}
      <div
        style={{
          width: "100%",
          maxWidth: 420,
          background: "#111",
          border: "1px solid #222",
          boxShadow: "0 0 0 1px rgba(250,204,21,0.06), 0 32px 64px rgba(0,0,0,0.8)",
          padding: "40px 36px",
          animation: shake ? "adminShake 0.5s ease" : "none",
        }}
      >
        {/* Shield icon + title */}
        <div style={{ marginBottom: 32, textAlign: "center" }}>
          <div style={{
            width: 52, height: 52,
            background: "rgba(250,204,21,0.08)",
            border: "1px solid rgba(250,204,21,0.2)",
            borderRadius: "50%",
            display: "flex", alignItems: "center", justifyContent: "center",
            margin: "0 auto 20px",
          }}>
            <Shield size={22} color="#FACC15" strokeWidth={2} />
          </div>

          <h1 style={{
            fontSize: 22, fontWeight: 900, color: "#fff",
            letterSpacing: "-0.03em", marginBottom: 8,
          }}>
            Admin Access
          </h1>
          <p style={{ fontSize: 13, color: "#555", lineHeight: 1.5 }}>
            Restricted internal control panel.<br />
            Credentials required every session.
          </p>
        </div>

        {/* Error */}
        {error && (
          <div style={{
            display: "flex", alignItems: "center", gap: 8,
            background: "rgba(239,68,68,0.1)",
            border: "1px solid rgba(239,68,68,0.3)",
            padding: "10px 14px",
            marginBottom: 20,
          }}>
            <AlertTriangle size={14} color="#ef4444" strokeWidth={2.5} />
            <span style={{ fontSize: 13, color: "#ef4444", fontWeight: 600 }}>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* Email */}
          <div style={{ marginBottom: 16 }}>
            <label style={{
              display: "block", fontSize: 11, fontWeight: 700,
              color: "#555", letterSpacing: "0.08em", textTransform: "uppercase",
              marginBottom: 8,
            }}>
              Admin Email
            </label>
            <input
              ref={emailRef}
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="admin@medfetch.in"
              autoComplete="username"
              required
              style={{
                width: "100%", padding: "12px 14px",
                background: "#0d0d0d", border: "1px solid #2a2a2a",
                color: "#fff", fontSize: 14, fontFamily: "inherit",
                outline: "none", boxSizing: "border-box",
                transition: "border-color 0.15s",
              }}
              onFocus={e => e.currentTarget.style.borderColor = "#FACC15"}
              onBlur={e => e.currentTarget.style.borderColor = "#2a2a2a"}
            />
          </div>

          {/* Password */}
          <div style={{ marginBottom: 28 }}>
            <label style={{
              display: "block", fontSize: 11, fontWeight: 700,
              color: "#555", letterSpacing: "0.08em", textTransform: "uppercase",
              marginBottom: 8,
            }}>
              Password
            </label>
            <div style={{ position: "relative" }}>
              <input
                type={showPw ? "text" : "password"}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••••••"
                autoComplete="current-password"
                required
                style={{
                  width: "100%", padding: "12px 44px 12px 14px",
                  background: "#0d0d0d", border: "1px solid #2a2a2a",
                  color: "#fff", fontSize: 14, fontFamily: "inherit",
                  outline: "none", boxSizing: "border-box",
                  transition: "border-color 0.15s",
                }}
                onFocus={e => e.currentTarget.style.borderColor = "#FACC15"}
                onBlur={e => e.currentTarget.style.borderColor = "#2a2a2a"}
              />
              <button
                type="button"
                onClick={() => setShowPw(v => !v)}
                style={{
                  position: "absolute", right: 12, top: "50%",
                  transform: "translateY(-50%)",
                  background: "none", border: "none",
                  cursor: "pointer", color: "#444", padding: 4,
                  display: "flex", alignItems: "center",
                }}
              >
                {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={loading || !email || !password}
            style={{
              width: "100%", padding: "13px",
              background: loading ? "#1a1a1a" : "#FACC15",
              color: loading ? "#555" : "#0a0a0a",
              border: "none", fontSize: 14, fontWeight: 800,
              letterSpacing: "0.02em", cursor: loading ? "not-allowed" : "pointer",
              fontFamily: "inherit",
              display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
              transition: "all 0.15s",
            }}
          >
            {loading ? (
              <>
                <div style={{
                  width: 14, height: 14,
                  border: "2px solid #333", borderTopColor: "#666",
                  borderRadius: "50%", animation: "spin 0.7s linear infinite",
                }} />
                Verifying...
              </>
            ) : (
              <>
                <Shield size={14} strokeWidth={3} />
                Secure Login
              </>
            )}
          </button>
        </form>

        {/* Footer */}
        <div style={{
          marginTop: 28, paddingTop: 20,
          borderTop: "1px solid #1e1e1e",
          textAlign: "center",
        }}>
          <p style={{ fontSize: 11, color: "#333", lineHeight: 1.6 }}>
            Session expires after 30 minutes of inactivity.<br />
            Unauthorized access attempts are logged.
          </p>
        </div>
      </div>

      {/* Bottom label */}
      <div style={{ marginTop: 32, textAlign: "center" }}>
        <p style={{ fontSize: 11, color: "#2a2a2a", letterSpacing: "0.05em" }}>
          MedFetch Admin Portal · Not for public use
        </p>
      </div>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes adminShake {
          0%, 100% { transform: translateX(0); }
          15% { transform: translateX(-8px); }
          30% { transform: translateX(8px); }
          45% { transform: translateX(-6px); }
          60% { transform: translateX(6px); }
          75% { transform: translateX(-3px); }
          90% { transform: translateX(3px); }
        }
        input::placeholder { color: #333; }
      `}</style>
    </div>
  );
}
