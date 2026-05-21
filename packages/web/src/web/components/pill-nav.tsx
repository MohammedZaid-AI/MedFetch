import { useLocation, Link } from "wouter";
import { authClient, clearToken } from "../lib/auth";
import { useState, useEffect } from "react";
import { Menu, X, MapPin } from "lucide-react";

const PROTECTED = ["/compare", "/upload", "/generics", "/dashboard"];

const navItems = [
  { href: "/", label: "Home" },
  { href: "/compare", label: "Compare" },
  { href: "/upload", label: "Upload Rx" },
  { href: "/generics", label: "Generics" },
  { href: "/dashboard", label: "Dashboard" },
];

export function PillNav() {
  const [location] = useLocation();
  const { data: session } = authClient.useSession();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [locationCity, setLocationCity] = useState<string | null>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("medfetch_user_location");
      if (stored) setLocationCity(JSON.parse(stored)?.city ?? null);
    } catch {}
    const handler = () => {
      try {
        const stored = localStorage.getItem("medfetch_user_location");
        setLocationCity(stored ? JSON.parse(stored)?.city ?? null : null);
      } catch {}
    };
    window.addEventListener("storage", handler);
    return () => window.removeEventListener("storage", handler);
  }, []);

  useEffect(() => { setMobileOpen(false); }, [location]);

  const handleSignOut = async () => {
    setSigningOut(true);
    await authClient.signOut();
    clearToken();
    window.location.href = "/";
  };

  return (
    <>
      {/* ── Top navbar (always visible) ── */}
      <nav style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50,
        height: 'var(--nav-h, 60px)',
        background: '#F4F4F2',
        borderBottom: '2.5px solid #111',
      }}>
        <div style={{ maxWidth: 1160, margin: '0 auto', padding: '0 16px', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          {/* Logo */}
          <Link href="/">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', userSelect: 'none', flexShrink: 0 }}>
              <div style={{
                width: 32, height: 32,
                background: '#111', color: '#fff',
                border: '2.5px solid #111',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 14, fontWeight: 900,
                boxShadow: '3px 3px 0 #111',
              }}>
                M
              </div>
              <span style={{ fontSize: 16, fontWeight: 800, color: '#111', letterSpacing: '-0.02em' }}>
                MedFetch
              </span>
            </div>
          </Link>

          {/* Center nav — desktop only */}
          <div className="hidden md:flex" style={{ alignItems: 'center', gap: 4, flex: 1, justifyContent: 'center' }}>
            {navItems.map((item) => {
              const isActive = location === item.href;
              const isProtected = PROTECTED.includes(item.href);
              const href = (!session && isProtected) ? `/sign-in?redirect=${encodeURIComponent(item.href)}` : item.href;
              return (
                <Link key={item.href} href={href}>
                  <div
                    style={{
                      padding: '6px 14px',
                      fontSize: 14, fontWeight: isActive ? 700 : 500,
                      color: '#111',
                      background: isActive ? '#FACC15' : 'transparent',
                      border: isActive ? '2px solid #111' : '2px solid transparent',
                      cursor: 'pointer',
                      transition: 'background 0.12s, border-color 0.12s',
                      whiteSpace: 'nowrap',
                    }}
                    onMouseOver={e => { if (!isActive) (e.currentTarget as HTMLElement).style.background = 'rgba(0,0,0,0.06)'; }}
                    onMouseOut={e => { if (!isActive) (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
                  >
                    {item.label}
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Right side */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            {/* Location chip — desktop only */}
            {locationCity && (
              <div className="hidden md:block">
                <Link href="/compare">
                  <div
                    style={{
                      display: 'flex', alignItems: 'center', gap: 5,
                      padding: '5px 10px', border: '2px solid #111',
                      background: '#fff', fontSize: 11, fontWeight: 700,
                      color: '#111', cursor: 'pointer', letterSpacing: '0.01em',
                      boxShadow: '2px 2px 0 #111',
                      transition: 'transform 0.15s, box-shadow 0.15s',
                    }}
                    onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = 'translate(-1px,-1px)'; el.style.boxShadow = '4px 4px 0 #111'; el.style.background = '#FACC15'; }}
                    onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ''; el.style.boxShadow = '2px 2px 0 #111'; el.style.background = '#fff'; }}
                  >
                    <MapPin size={10} />
                    {locationCity}
                  </div>
                </Link>
              </div>
            )}

            {/* Auth buttons — desktop only */}
            {session ? (
              <div className="hidden md:flex" style={{ alignItems: 'center', gap: 8 }}>
                <Link href="/dashboard">
                  <div
                    style={{
                      padding: '6px 14px', fontSize: 13, fontWeight: 700, color: '#111',
                      border: '2.5px solid #111', cursor: 'pointer',
                      background: 'transparent', boxShadow: '4px 4px 0 #111',
                      userSelect: 'none',
                      transition: 'background 0.18s, color 0.18s, box-shadow 0.15s, transform 0.12s',
                    }}
                    onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.background = '#111'; el.style.color = '#fff'; el.style.boxShadow = '6px 6px 0 #111'; el.style.transform = 'translate(-1px,-1px)'; }}
                    onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.background = 'transparent'; el.style.color = '#111'; el.style.boxShadow = '4px 4px 0 #111'; el.style.transform = ''; }}
                  >
                    Dashboard
                  </div>
                </Link>
                <Link href="/profile">
                  <div style={{
                    width: 34, height: 34,
                    background: '#111', color: '#fff',
                    border: '2.5px solid #111', boxShadow: '2px 2px 0 #111',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 13, fontWeight: 800, cursor: 'pointer',
                  }}>
                    {session.user.name?.[0]?.toUpperCase() ?? "U"}
                  </div>
                </Link>
                <button
                  onClick={handleSignOut}
                  disabled={signingOut}
                  style={{
                    padding: '6px 14px', fontSize: 13, fontWeight: 700,
                    color: signingOut ? '#fff' : '#111',
                    background: signingOut ? '#111' : 'transparent',
                    border: '2.5px solid #111', boxShadow: signingOut ? '2px 2px 0 #111' : '4px 4px 0 #111',
                    cursor: signingOut ? 'not-allowed' : 'pointer',
                    fontFamily: 'inherit',
                    display: 'flex', alignItems: 'center', gap: 6,
                    transition: 'background 0.18s, color 0.18s, box-shadow 0.15s, transform 0.12s',
                    userSelect: 'none',
                  }}
                  onMouseOver={e => { if (signingOut) return; const el = e.currentTarget as HTMLElement; el.style.background = '#111'; el.style.color = '#fff'; el.style.boxShadow = '6px 6px 0 #111'; el.style.transform = 'translate(-1px,-1px)'; }}
                  onMouseOut={e => { if (signingOut) return; const el = e.currentTarget as HTMLElement; el.style.background = 'transparent'; el.style.color = '#111'; el.style.boxShadow = '4px 4px 0 #111'; el.style.transform = ''; }}
                >
                  {signingOut ? (
                    <><span style={{ width: 12, height: 12, border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', display: 'inline-block', animation: 'spin 0.7s linear infinite', flexShrink: 0 }} />Signing out…</>
                  ) : 'Sign out'}
                </button>
              </div>
            ) : (
              <div className="hidden md:flex" style={{ alignItems: 'center', gap: 8 }}>
                <Link href="/sign-in">
                  <div
                    style={{
                      padding: '6px 14px', fontSize: 13, fontWeight: 600, color: '#111',
                      border: '2px solid transparent', cursor: 'pointer',
                    }}
                    onMouseOver={e => (e.currentTarget as HTMLElement).style.borderColor = '#111'}
                    onMouseOut={e => (e.currentTarget as HTMLElement).style.borderColor = 'transparent'}
                  >
                    Sign in
                  </div>
                </Link>
                <Link href={`/sign-in?redirect=${encodeURIComponent("/upload")}`}>
                  <div
                    style={{
                      padding: '8px 18px', fontSize: 13, fontWeight: 700, color: '#fff',
                      background: '#111', border: '2.5px solid #111',
                      boxShadow: '3px 3px 0 #111', cursor: 'pointer',
                      transition: 'transform 0.1s, box-shadow 0.1s',
                      whiteSpace: 'nowrap',
                    }}
                    onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = 'translate(-2px,-2px)'; el.style.boxShadow = '5px 5px 0 #111'; }}
                    onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ''; el.style.boxShadow = '3px 3px 0 #111'; }}
                  >
                    Get Started
                  </div>
                </Link>
              </div>
            )}

            {/* Hamburger — mobile only */}
            <button
              className="md:hidden flex items-center justify-center"
              style={{
                width: 40, height: 40,
                background: 'transparent', border: '2.5px solid #111',
                cursor: 'pointer', color: '#111', fontFamily: 'inherit',
                flexShrink: 0,
              }}
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Menu"
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
      </nav>

      {/* ── Mobile drawer ── */}
      {/* Backdrop */}
      {mobileOpen && (
        <div
          className="md:hidden"
          onClick={() => setMobileOpen(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 9998, background: 'rgba(0,0,0,0.4)' }}
        />
      )}

      {/* Drawer panel */}
      <div
        className="md:hidden"
        style={{
          position: 'fixed', inset: 0,
          zIndex: 9999,
          background: '#F4F4F2',
          transform: mobileOpen ? 'translateX(0)' : 'translateX(-100%)',
          transition: 'transform 0.25s cubic-bezier(.4,0,.2,1)',
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', padding: '16px 0' }}>
          {/* Close row */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 24px 16px', borderBottom: '2px solid #111' }}>
            <span style={{ fontSize: 16, fontWeight: 800, color: '#111' }}>Menu</span>
            <button onClick={() => setMobileOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#111' }}>
              <X size={22} />
            </button>
          </div>

          {navItems.map((item) => {
            const isActive = location === item.href;
            const isProtected = PROTECTED.includes(item.href);
            const href = (!session && isProtected) ? `/sign-in?redirect=${encodeURIComponent(item.href)}` : item.href;
            return (
              <Link key={item.href} href={href} onClick={() => setMobileOpen(false)}>
                <div style={{
                  fontSize: 18, fontWeight: isActive ? 800 : 600,
                  color: '#111',
                  padding: '14px 24px',
                  borderBottom: '1px solid #e5e5e5',
                  cursor: 'pointer',
                  background: isActive ? '#FACC15' : 'transparent',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                }}>
                  {item.label}
                  {!session && isProtected && (
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#888', border: '1.5px solid #ccc', padding: '2px 7px', letterSpacing: '0.06em' }}>LOGIN</span>
                  )}
                  {isActive && <span style={{ width: 8, height: 8, background: '#111', display: 'inline-block' }} />}
                </div>
              </Link>
            );
          })}

          {/* Profile link in drawer */}
          <Link href="/profile" onClick={() => setMobileOpen(false)}>
            <div style={{
              fontSize: 18, fontWeight: location === '/profile' ? 800 : 600,
              color: '#111',
              padding: '14px 24px',
              borderBottom: '1px solid #e5e5e5',
              cursor: 'pointer',
              background: location === '/profile' ? '#FACC15' : 'transparent',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            }}>
              Profile
              {location === '/profile' && <span style={{ width: 8, height: 8, background: '#111', display: 'inline-block' }} />}
            </div>
          </Link>

          {locationCity && (
            <div style={{ padding: '12px 24px', borderBottom: '1px solid #e5e5e5' }}>
              <Link href="/compare" onClick={() => setMobileOpen(false)}>
                <div style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  padding: '6px 12px', border: '2px solid #111',
                  background: '#fff', fontSize: 12, fontWeight: 700,
                  color: '#111', cursor: 'pointer', boxShadow: '2px 2px 0 #111',
                }}>
                  <MapPin size={12} />
                  {locationCity}
                </div>
              </Link>
            </div>
          )}

          <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            {session ? (
              <>
                <Link href="/profile" onClick={() => setMobileOpen(false)}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0' }}>
                    <div style={{
                      width: 40, height: 40, background: '#111', color: '#fff',
                      border: '2.5px solid #111', display: 'flex', alignItems: 'center',
                      justifyContent: 'center', fontSize: 16, fontWeight: 800, flexShrink: 0,
                    }}>
                      {session.user.name?.[0]?.toUpperCase() ?? "U"}
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: '#111' }}>{session.user.name}</div>
                      <div style={{ fontSize: 12, color: '#666' }}>{session.user.email}</div>
                    </div>
                  </div>
                </Link>
                <button
                  onClick={handleSignOut}
                  disabled={signingOut}
                  style={{
                    padding: '14px 24px', fontSize: 15, fontWeight: 700,
                    color: '#fff', background: '#111',
                    border: '2.5px solid #111', boxShadow: '4px 4px 0 #111',
                    cursor: signingOut ? 'not-allowed' : 'pointer',
                    fontFamily: 'inherit', textAlign: 'center',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    minHeight: 48,
                  }}
                >
                  {signingOut ? (
                    <><span style={{ width: 14, height: 14, border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', display: 'inline-block', animation: 'spin 0.7s linear infinite' }} />Signing out…</>
                  ) : 'Sign out'}
                </button>
              </>
            ) : (
              <>
                <Link href="/sign-in" onClick={() => setMobileOpen(false)}>
                  <div style={{
                    padding: '14px 24px', fontSize: 15, fontWeight: 700, color: '#111',
                    border: '2.5px solid #111', boxShadow: '4px 4px 0 #111',
                    textAlign: 'center', cursor: 'pointer', background: 'transparent',
                    minHeight: 48, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    Sign in
                  </div>
                </Link>
                <Link href={`/sign-in?redirect=${encodeURIComponent("/upload")}`} onClick={() => setMobileOpen(false)}>
                  <div style={{
                    padding: '14px 24px', fontSize: 15, fontWeight: 700, color: '#fff',
                    background: '#111', border: '2.5px solid #111',
                    boxShadow: '4px 4px 0 #111', textAlign: 'center', cursor: 'pointer',
                    minHeight: 48, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    Upload Prescription
                  </div>
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }
      `}</style>
    </>
  );
}
