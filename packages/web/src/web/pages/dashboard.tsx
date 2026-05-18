import { Link } from "wouter";
import { authClient } from "../lib/auth";
import { TrendingDown, Clock, Upload, ArrowRight } from "lucide-react";

const HISTORY = [
  { date: "Today, 10:32am", medicine: "Paracetamol 500mg", pharmacy: "Apollo Pharmacy", saved: "₹86", type: "Generic" },
  { date: "Yesterday, 3:15pm", medicine: "Azithromycin 250mg", pharmacy: "MedPlus", saved: "₹202", type: "Compare" },
  { date: "Dec 18, 9:00am", medicine: "Pantoprazole 40mg", pharmacy: "Generic Pharma", saved: "₹73", type: "Generic" },
  { date: "Dec 15, 2:45pm", medicine: "Metformin 500mg", pharmacy: "1mg Nearby", saved: "₹107", type: "Compare" },
  { date: "Dec 12, 11:20am", medicine: "Atorvastatin 10mg", pharmacy: "Apollo Pharmacy", saved: "₹133", type: "Generic" },
];

const BAR_DATA = [
  { month: "Jul", saved: 520 },
  { month: "Aug", saved: 860 },
  { month: "Sep", saved: 640 },
  { month: "Oct", saved: 1100 },
  { month: "Nov", saved: 920 },
  { month: "Dec", saved: 1380 },
];

export default function DashboardPage() {
  const { data: session } = authClient.useSession();
  const maxVal = Math.max(...BAR_DATA.map(b => b.saved));

  return (
    <div style={{ background: '#F4F4F2', minHeight: '100vh' }}>
      {/* Header */}
      <section style={{
        paddingTop: 88, paddingBottom: 32,
        borderBottom: '2.5px solid #111',
        background: '#F4F4F2',
        backgroundImage: 'linear-gradient(rgba(0,0,0,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.06) 1px, transparent 1px)',
        backgroundSize: '40px 40px',
      }}>
        <div style={{ maxWidth: 1160, margin: '0 auto', padding: '32px 32px 0' }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#999', marginBottom: 8 }}>Your Dashboard</div>
          <h1 style={{ fontSize: 'clamp(32px, 4vw, 52px)', fontWeight: 900, color: '#111', letterSpacing: '-0.04em', lineHeight: 1.1 }}>
            Welcome back, {session?.user.name?.split(' ')[0] ?? 'there'}.
          </h1>
        </div>
      </section>

      <div style={{ maxWidth: 1160, margin: '0 auto', padding: '40px 32px 80px' }}>
        {/* Stat cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 0, border: '2.5px solid #111', boxShadow: '6px 6px 0 #111', marginBottom: 32 }}>
          {[
            { label: "Total Saved", value: "₹5,420", icon: <TrendingDown size={20} />, accent: '#FACC15' },
            { label: "Searches Made", value: "47", icon: <Clock size={20} />, accent: '#93C5FD' },
            { label: "Generics Used", value: "23", icon: <TrendingDown size={20} />, accent: '#86EFAC' },
            { label: "Prescriptions", value: "8", icon: <Upload size={20} />, accent: '#FCA5A5' },
          ].map((stat, i) => (
            <div key={i} style={{
              padding: '28px 24px',
              borderRight: i < 3 ? '2.5px solid #111' : 'none',
              background: '#fff',
            }}>
              <div style={{
                width: 40, height: 40, background: stat.accent,
                border: '2.5px solid #111', boxShadow: '2px 2px 0 #111',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                marginBottom: 16,
              }}>
                {stat.icon}
              </div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 6 }}>{stat.label}</div>
              <div style={{ fontSize: 34, fontWeight: 900, color: '#111', letterSpacing: '-0.04em' }}>{stat.value}</div>
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
          {/* Savings chart */}
          <div style={{ border: '2.5px solid #111', background: '#fff', boxShadow: '4px 4px 0 #111', padding: '28px' }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#111', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 24 }}>Monthly Savings</div>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, height: 140 }}>
              {BAR_DATA.map((bar, i) => (
                <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, height: '100%', justifyContent: 'flex-end' }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: '#999' }}>₹{bar.saved >= 1000 ? (bar.saved/1000).toFixed(1)+'k' : bar.saved}</div>
                  <div style={{
                    width: '100%',
                    height: `${(bar.saved / maxVal) * 100}%`,
                    background: i === BAR_DATA.length - 1 ? '#111' : '#F4F4F2',
                    border: '2px solid #111',
                    boxShadow: i === BAR_DATA.length - 1 ? '2px 2px 0 #111' : 'none',
                    minHeight: 8,
                  }} />
                  <div style={{ fontSize: 11, fontWeight: 600, color: '#888' }}>{bar.month}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Quick actions */}
          <div style={{ border: '2.5px solid #111', background: '#fff', boxShadow: '4px 4px 0 #111', padding: '28px' }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#111', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 20 }}>Quick Actions</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {[
                { label: "Upload a prescription", href: "/upload", bg: '#FACC15' },
                { label: "Compare medicine prices", href: "/compare", bg: '#86EFAC' },
                { label: "Find nearby pharmacies", href: "/pharmacies", bg: '#93C5FD' },
                { label: "Browse generic alternatives", href: "/generics", bg: '#FCA5A5' },
              ].map((action, i) => (
                <Link key={i} href={action.href}>
                  <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '14px 18px',
                    border: '2.5px solid #111', background: action.bg,
                    fontSize: 14, fontWeight: 700, color: '#111', cursor: 'pointer',
                    boxShadow: '2px 2px 0 #111',
                    transition: 'transform 0.1s, box-shadow 0.1s',
                  }}
                  onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = 'translate(-2px,-2px)'; el.style.boxShadow = '5px 5px 0 #111'; }}
                  onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ''; el.style.boxShadow = '2px 2px 0 #111'; }}
                  >
                    {action.label}
                    <ArrowRight size={15} />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* History */}
        <div style={{ marginTop: 24, border: '2.5px solid #111', background: '#fff', boxShadow: '4px 4px 0 #111' }}>
          <div style={{
            padding: '20px 28px', borderBottom: '2.5px solid #111',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#111', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Recent Activity</div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#888' }}>{HISTORY.length} records</div>
          </div>
          {HISTORY.map((item, i) => (
            <div key={i} style={{
              padding: '16px 28px',
              borderBottom: i < HISTORY.length - 1 ? '2px solid #E5E5E5' : 'none',
              display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap',
              transition: 'background 0.1s',
            }}
            onMouseOver={e => (e.currentTarget as HTMLElement).style.background = '#F4F4F2'}
            onMouseOut={e => (e.currentTarget as HTMLElement).style.background = '#fff'}
            >
              <div style={{
                padding: '3px 10px', fontSize: 10, fontWeight: 800,
                background: item.type === 'Generic' ? '#86EFAC' : '#93C5FD',
                border: '2px solid #111', color: '#111',
                textTransform: 'uppercase', letterSpacing: '0.06em', flexShrink: 0,
              }}>{item.type}</div>
              <div style={{ flex: 1, minWidth: 140 }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#111' }}>{item.medicine}</div>
                <div style={{ fontSize: 12, color: '#888', fontWeight: 500 }}>{item.pharmacy}</div>
              </div>
              <div style={{ fontSize: 12, color: '#aaa', fontWeight: 500 }}>{item.date}</div>
              <div style={{
                fontSize: 16, fontWeight: 900, color: '#00C853',
                border: '2.5px solid #00C853', padding: '4px 12px',
                letterSpacing: '-0.02em',
              }}>
                {item.saved}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
