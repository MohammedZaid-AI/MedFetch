import { useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { authClient, captureToken } from "../lib/auth";
import { ArrowRight, Eye, EyeOff } from "lucide-react";

export default function SignUpPage() {
  const [, navigate] = useLocation();
  const search = useSearch();
  const redirectTo = new URLSearchParams(search).get("redirect") ?? "/dashboard";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await authClient.signUp.email({ name, email, password });
      if (res.error) {
        setError(res.error.message ?? "Failed to create account.");
      } else {
        if (res.data) captureToken({ response: new Response() });
        // Sync to consumers table for admin visibility
        try {
          await fetch("/api/admin/consumers/sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fullName: name, email, authUserId: res.data?.user?.id ?? null }),
          });
        } catch {}
        navigate(redirectTo);
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh', background: '#F4F4F2',
      backgroundImage: 'linear-gradient(rgba(0,0,0,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.06) 1px, transparent 1px)',
      backgroundSize: '40px 40px',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '100px 24px 40px',
    }}>
      <div style={{ width: '100%', maxWidth: 440 }}>
        <div style={{
          background: '#fff', border: '2.5px solid #111',
          boxShadow: '8px 8px 0 #111', padding: '40px 40px',
        }}>
          {/* Logo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 36 }}>
            <div style={{
              width: 32, height: 32, background: '#111', color: '#FACC15',
              border: '2.5px solid #111', display: 'flex', alignItems: 'center',
              justifyContent: 'center', fontSize: 14, fontWeight: 900,
              boxShadow: '3px 3px 0 #111',
            }}>M</div>
            <span style={{ fontSize: 16, fontWeight: 800, color: '#111', letterSpacing: '-0.02em' }}>MedFetch</span>
          </div>

          <h1 style={{ fontSize: 32, fontWeight: 900, color: '#111', letterSpacing: '-0.04em', marginBottom: 6 }}>Create account</h1>
          <p style={{ fontSize: 15, color: '#666', marginBottom: 32 }}>Start saving on medicines today.</p>

          <form onSubmit={handleSignUp} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 800, color: '#111', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Full name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Rahul Kumar"
                required
                autoComplete="name"
                style={{
                  width: '100%', padding: '12px 14px',
                  border: '2.5px solid #111', background: '#F4F4F2',
                  fontSize: 15, color: '#111', outline: 'none', boxSizing: 'border-box',
                  fontFamily: "'Space Grotesk', Inter, system-ui, sans-serif",
                }}
                onFocus={e => (e.currentTarget as HTMLElement).style.background = '#fff'}
                onBlur={e => (e.currentTarget as HTMLElement).style.background = '#F4F4F2'}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 800, color: '#111', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Email address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                autoComplete="email"
                style={{
                  width: '100%', padding: '12px 14px',
                  border: '2.5px solid #111', background: '#F4F4F2',
                  fontSize: 15, color: '#111', outline: 'none', boxSizing: 'border-box',
                  fontFamily: "'Space Grotesk', Inter, system-ui, sans-serif",
                }}
                onFocus={e => (e.currentTarget as HTMLElement).style.background = '#fff'}
                onBlur={e => (e.currentTarget as HTMLElement).style.background = '#F4F4F2'}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 800, color: '#111', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPass ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 8 characters"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  style={{
                    width: '100%', padding: '12px 48px 12px 14px',
                    border: '2.5px solid #111', background: '#F4F4F2',
                    fontSize: 15, color: '#111', outline: 'none', boxSizing: 'border-box',
                    fontFamily: "'Space Grotesk', Inter, system-ui, sans-serif",
                  }}
                  onFocus={e => (e.currentTarget as HTMLElement).style.background = '#fff'}
                  onBlur={e => (e.currentTarget as HTMLElement).style.background = '#F4F4F2'}
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#888', padding: 4 }}
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && (
              <div style={{
                fontSize: 13, fontWeight: 600, color: '#EF4444', padding: '10px 14px',
                background: '#FEF2F2', border: '2px solid #EF4444',
              }}>
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              style={{
                width: '100%', padding: '14px', fontSize: 15, fontWeight: 800,
                background: '#111', color: '#fff', border: '2.5px solid #111',
                boxShadow: '4px 4px 0 #111', cursor: loading ? 'not-allowed' : 'pointer',
                fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                opacity: loading ? 0.7 : 1,
                transition: 'transform 0.1s, box-shadow 0.1s',
              }}
              onMouseOver={e => { if (!loading) { const el = e.currentTarget as HTMLElement; el.style.transform = 'translate(-2px,-2px)'; el.style.boxShadow = '6px 6px 0 #111'; } }}
              onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ''; el.style.boxShadow = '4px 4px 0 #111'; }}
            >
              {loading ? (
                <>
                  <span style={{ width: 16, height: 16, border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', display: 'inline-block', animation: 'spin 0.7s linear infinite' }} />
                  Creating account...
                </>
              ) : (
                <>Create account <ArrowRight size={15} /></>
              )}
            </button>
          </form>

          {/* Terms */}
          <div style={{ marginTop: 16, padding: '12px 14px', border: '2px solid #E5E5E5', background: '#F4F4F2' }}>
            <div style={{ fontSize: 12, color: '#888', textAlign: 'center', fontWeight: 500 }}>
              By signing up, you agree to our{' '}
              <a href="#" style={{ color: '#111', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 2 }}>Terms</a>
              {' '}and{' '}
              <a href="#" style={{ color: '#111', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 2 }}>Privacy Policy</a>
            </div>
          </div>

          <div style={{ marginTop: 24, paddingTop: 20, borderTop: '2px solid #E5E5E5', textAlign: 'center' }}>
            <span style={{ fontSize: 14, color: '#888' }}>Already have an account? </span>
            <Link href="/sign-in">
              <span style={{ fontSize: 14, fontWeight: 800, color: '#111', cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3 }}>
                Sign in
              </span>
            </Link>
          </div>
        </div>
      </div>

      <style>{`@keyframes spin { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}
