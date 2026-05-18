import { authClient, clearToken } from "../lib/auth";
import { useLocation } from "wouter";
import { TrendingDown, Clock, Upload, Edit2, LogOut } from "lucide-react";

export default function ProfilePage() {
  const { data: session } = authClient.useSession();
  const [, navigate] = useLocation();

  const handleSignOut = async () => {
    await authClient.signOut();
    clearToken();
    window.location.href = "/";
  };

  const user = session?.user;
  const initials = user?.name?.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2) ?? 'U';

  return (
    <div style={{ background: '#F4F4F2', minHeight: '100vh' }}>
      {/* Header */}
      <section style={{
        paddingTop: 88, paddingBottom: 0,
        borderBottom: '2.5px solid #111',
        background: '#F4F4F2',
        backgroundImage: 'linear-gradient(rgba(0,0,0,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.06) 1px, transparent 1px)',
        backgroundSize: '40px 40px',
      }}>
        <div style={{ maxWidth: 760, margin: '0 auto', padding: '40px 32px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap' }}>
            {/* Avatar */}
            <div style={{
              width: 80, height: 80, background: '#111', color: '#FACC15',
              border: '2.5px solid #111', boxShadow: '5px 5px 0 #111',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 28, fontWeight: 900, flexShrink: 0,
            }}>
              {initials}
            </div>
            <div style={{ flex: 1 }}>
              <h1 style={{ fontSize: 'clamp(28px, 4vw, 44px)', fontWeight: 900, color: '#111', letterSpacing: '-0.04em', lineHeight: 1.1, marginBottom: 4 }}>
                {user?.name ?? 'Your Profile'}
              </h1>
              <p style={{ fontSize: 15, color: '#666', fontWeight: 500 }}>{user?.email}</p>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button style={{
                padding: '10px 18px', fontSize: 13, fontWeight: 700, color: '#111',
                background: '#fff', border: '2.5px solid #111', boxShadow: '3px 3px 0 #111',
                cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 6,
              }}>
                <Edit2 size={14} /> Edit
              </button>
              <button
                onClick={handleSignOut}
                style={{
                  padding: '10px 18px', fontSize: 13, fontWeight: 700, color: '#fff',
                  background: '#EF4444', border: '2.5px solid #111', boxShadow: '3px 3px 0 #111',
                  cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 6,
                }}
              >
                <LogOut size={14} /> Sign out
              </button>
            </div>
          </div>
        </div>
      </section>

      <div style={{ maxWidth: 760, margin: '0 auto', padding: '40px 32px 80px' }}>
        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 0, border: '2.5px solid #111', boxShadow: '6px 6px 0 #111', marginBottom: 32 }}>
          {[
            { label: "Total Saved", value: "₹5,420", icon: <TrendingDown size={18} />, accent: '#FACC15' },
            { label: "Searches", value: "47", icon: <Clock size={18} />, accent: '#93C5FD' },
            { label: "Prescriptions", value: "8", icon: <Upload size={18} />, accent: '#86EFAC' },
          ].map((stat, i) => (
            <div key={i} style={{
              padding: '28px 24px', textAlign: 'center',
              borderRight: i < 2 ? '2.5px solid #111' : 'none',
              background: '#fff',
            }}>
              <div style={{
                width: 36, height: 36, background: stat.accent,
                border: '2.5px solid #111', display: 'flex', alignItems: 'center',
                justifyContent: 'center', margin: '0 auto 12px',
              }}>
                {stat.icon}
              </div>
              <div style={{ fontSize: 28, fontWeight: 900, color: '#111', letterSpacing: '-0.04em' }}>{stat.value}</div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: '0.07em', marginTop: 4 }}>{stat.label}</div>
            </div>
          ))}
        </div>

        {/* Account details */}
        <div style={{ border: '2.5px solid #111', background: '#fff', boxShadow: '4px 4px 0 #111', marginBottom: 24 }}>
          <div style={{ padding: '16px 24px', borderBottom: '2.5px solid #111', background: '#F4F4F2' }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: '#111', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Account Details</div>
          </div>
          {[
            { label: "Full Name", value: user?.name ?? '—' },
            { label: "Email Address", value: user?.email ?? '—' },
            { label: "Member Since", value: "December 2024" },
            { label: "Location", value: "India" },
          ].map((row, i) => (
            <div key={i} style={{
              padding: '18px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              borderBottom: i < 3 ? '1.5px solid #E5E5E5' : 'none',
              flexWrap: 'wrap', gap: 8,
            }}>
              <span style={{ fontSize: 12, fontWeight: 800, color: '#888', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{row.label}</span>
              <span style={{ fontSize: 15, fontWeight: 700, color: '#111' }}>{row.value}</span>
            </div>
          ))}
        </div>

        {/* Danger zone */}
        <div style={{ border: '2.5px solid #EF4444', background: '#FEF2F2', padding: '24px 28px' }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: '#EF4444', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 12 }}>Danger Zone</div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#111', marginBottom: 4 }}>Delete account</div>
              <div style={{ fontSize: 13, color: '#888' }}>This action cannot be undone.</div>
            </div>
            <button style={{
              padding: '10px 20px', fontSize: 13, fontWeight: 800, color: '#fff',
              background: '#EF4444', border: '2.5px solid #EF4444',
              cursor: 'pointer', fontFamily: 'inherit',
            }}>
              Delete Account
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
