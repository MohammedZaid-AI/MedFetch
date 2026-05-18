import { useLocation, Link } from "wouter";
import { authClient, clearToken } from "../lib/auth";
import { useState } from "react";
import { Menu, X } from "lucide-react";

const navItems = [
  { href: "/", label: "Home" },
  { href: "/compare", label: "Compare" },
  { href: "/upload", label: "Upload Rx" },
  { href: "/pharmacies", label: "Pharmacies" },
  { href: "/generics", label: "Generics" },
];

export function PillNav() {
  const [location] = useLocation();
  const { data: session } = authClient.useSession();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSignOut = async () => {
    await authClient.signOut();
    clearToken();
    window.location.href = "/";
  };

  return (
    <>
      <nav style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50,
        height: 64,
        background: '#F4F4F2',
        borderBottom: '2.5px solid #111',
      }}>
        <div style={{ maxWidth: 1160, margin: '0 auto', padding: '0 32px', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          {/* Logo */}
          <Link href="/">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', userSelect: 'none' }}>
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

          {/* Center nav — desktop */}
          <div className="hidden md:flex" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {navItems.map((item) => {
              const isActive = location === item.href;
              return (
                <Link key={item.href} href={item.href}>
                  <div style={{
                    padding: '6px 14px',
                    fontSize: 14, fontWeight: isActive ? 700 : 500,
                    color: '#111',
                    background: isActive ? '#FACC15' : 'transparent',
                    border: isActive ? '2px solid #111' : '2px solid transparent',
                    cursor: 'pointer',
                    transition: 'background 0.12s, border-color 0.12s',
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {session ? (
              <>
                <Link href="/dashboard">
                  <div style={{
                    padding: '6px 14px', fontSize: 13, fontWeight: 600, color: '#111',
                    border: '2px solid #111', cursor: 'pointer',
                    background: 'transparent',
                  }}
                  onMouseOver={e => (e.currentTarget as HTMLElement).style.background = '#f0f0ee'}
                  onMouseOut={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}
                  >
                    Dashboard
                  </div>
                </Link>
                <Link href="/profile">
                  <div style={{
                    width: 34, height: 34,
                    background: '#111', color: '#fff',
                    border: '2.5px solid #111',
                    boxShadow: '2px 2px 0 #111',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 13, fontWeight: 800, cursor: 'pointer',
                  }}>
                    {session.user.name?.[0]?.toUpperCase() ?? "U"}
                  </div>
                </Link>
                <button
                  onClick={handleSignOut}
                  style={{
                    padding: '6px 14px', fontSize: 13, fontWeight: 600, color: '#111',
                    border: '2px solid #111', cursor: 'pointer',
                    background: 'transparent',
                    fontFamily: 'inherit',
                  }}
                  onMouseOver={e => (e.currentTarget as HTMLElement).style.background = '#f0f0ee'}
                  onMouseOut={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link href="/sign-in">
                  <div style={{
                    padding: '6px 14px', fontSize: 13, fontWeight: 600, color: '#111',
                    border: '2px solid transparent', cursor: 'pointer',
                  }}
                  onMouseOver={e => (e.currentTarget as HTMLElement).style.borderColor = '#111'}
                  onMouseOut={e => (e.currentTarget as HTMLElement).style.borderColor = 'transparent'}
                  >
                    Sign in
                  </div>
                </Link>
                <Link href="/upload">
                  <div style={{
                    padding: '8px 18px', fontSize: 13, fontWeight: 700, color: '#fff',
                    background: '#111', border: '2.5px solid #111',
                    boxShadow: '3px 3px 0 #111',
                    cursor: 'pointer',
                    transition: 'transform 0.1s, box-shadow 0.1s',
                  }}
                  onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = 'translate(-2px,-2px)'; el.style.boxShadow = '5px 5px 0 #111'; }}
                  onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ''; el.style.boxShadow = '3px 3px 0 #111'; }}
                  >
                    Upload Prescription
                  </div>
                </Link>
              </>
            )}

            {/* Mobile hamburger */}
            <button
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                width: 36, height: 36,
                background: 'transparent', border: '2.5px solid #111',
                cursor: 'pointer', color: '#111', fontFamily: 'inherit',
              }}
              onClick={() => setMobileOpen(!mobileOpen)}
            >
              {mobileOpen ? <X size={16} /> : <Menu size={16} />}
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile menu */}
      {mobileOpen && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 40, paddingTop: 64,
          background: '#F4F4F2', borderBottom: '2.5px solid #111',
        }}>
          <div style={{ display: 'flex', flexDirection: 'column', padding: '24px 32px', gap: 0 }}>
            {navItems.map((item) => (
              <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)}>
                <div style={{
                  fontSize: 22, fontWeight: 800, letterSpacing: '-0.03em', color: '#111',
                  padding: '16px 0', borderBottom: '2px solid #111', cursor: 'pointer',
                }}>
                  {item.label}
                </div>
              </Link>
            ))}
            <div style={{ marginTop: 28 }}>
              <Link href="/upload" onClick={() => setMobileOpen(false)}>
                <div style={{
                  padding: '14px 24px', fontSize: 15, fontWeight: 700, color: '#fff',
                  background: '#111', border: '2.5px solid #111',
                  boxShadow: '4px 4px 0 #111', textAlign: 'center', cursor: 'pointer',
                }}>
                  Upload Prescription
                </div>
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
