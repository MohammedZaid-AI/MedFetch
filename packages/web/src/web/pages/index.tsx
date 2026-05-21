import { useState } from "react";
import { Link } from "wouter";
import { Search, Upload, MapPin, Pill, TrendingDown, ArrowRight } from "lucide-react";

const trending = ["Dolo 650", "Crocin", "Pan 40", "Azithromycin", "Augmentin", "Atorva", "Metformin"];

function StatCard({ number, label }: { number: string; label: string }) {
  return (
    <div style={{
      padding: '40px 32px', textAlign: 'center',
      border: '2.5px solid #111',
      background: '#fff',
    }}>
      <div style={{ fontSize: 42, fontWeight: 900, color: '#111', letterSpacing: '-0.04em', lineHeight: 1 }}>{number}</div>
      <div style={{ fontSize: 13, fontWeight: 600, color: '#666', marginTop: 8, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{label}</div>
    </div>
  );
}

function FeatureCard({ icon, title, desc, accent }: { icon: React.ReactNode; title: string; desc: string; accent: string }) {
  return (
    <div style={{
      padding: '28px 28px',
      border: '2.5px solid #111',
      boxShadow: '4px 4px 0 #111',
      background: '#fff',
      transition: 'transform 0.12s, box-shadow 0.12s',
    }}
    onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = 'translate(-3px,-3px)'; el.style.boxShadow = '7px 7px 0 #111'; }}
    onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ''; el.style.boxShadow = '4px 4px 0 #111'; }}
    >
      <div style={{
        width: 44, height: 44, background: accent,
        border: '2.5px solid #111', display: 'flex', alignItems: 'center',
        justifyContent: 'center', marginBottom: 20,
      }}>
        {icon}
      </div>
      <h3 style={{ fontSize: 17, fontWeight: 800, color: '#111', marginBottom: 10, letterSpacing: '-0.02em' }}>{title}</h3>
      <p style={{ fontSize: 14, color: '#555', lineHeight: 1.65 }}>{desc}</p>
    </div>
  );
}

export default function LandingPage() {
  const [searchValue, setSearchValue] = useState("");

  return (
    <div style={{ background: '#F4F4F2' }}>

      {/* ── HERO ── */}
      <section style={{
        paddingTop: 120, paddingBottom: 80,
        background: '#F4F4F2',
        backgroundImage: 'linear-gradient(rgba(0,0,0,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.06) 1px, transparent 1px)',
        backgroundSize: '40px 40px',
        borderBottom: '2.5px solid #111',
      }}>
        <div style={{ maxWidth: 760, margin: '0 auto', padding: '0 24px', textAlign: 'center' }}>
          {/* Badge */}
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 8,
            padding: '6px 16px', marginBottom: 32,
            background: '#FACC15', border: '2.5px solid #111',
            boxShadow: '3px 3px 0 #111',
            fontSize: 12, fontWeight: 700, color: '#111',
            textTransform: 'uppercase', letterSpacing: '0.07em',
          }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#00C853', border: '2px solid #111', display: 'inline-block' }} />
            Medicine Savings · India
          </div>

          {/* Headline */}
          <h1 style={{
            fontSize: 'clamp(44px, 7vw, 80px)',
            fontWeight: 900, color: '#111',
            letterSpacing: '-0.04em', lineHeight: 1.05,
            marginBottom: 24,
          }}>
            Compare medicine<br />
            prices. <span style={{ fontStyle: 'italic', color: '#00C853', WebkitTextStroke: '2px #111' }}>Save instantly.</span>
          </h1>

          <p style={{ fontSize: 18, color: '#444', lineHeight: 1.65, maxWidth: 520, margin: '0 auto 48px' }}>
            Find cheaper nearby pharmacies and discover affordable generic alternatives before you buy medicines.
          </p>

          {/* Search bar */}
          <div style={{
            display: 'flex', alignItems: 'center',
            background: '#fff', border: '2.5px solid #111',
            boxShadow: '5px 5px 0 #111',
            maxWidth: 580, margin: '0 auto',
            overflow: 'hidden',
          }}>
            <div style={{ padding: '0 16px', display: 'flex', alignItems: 'center' }}>
              <Search size={18} color="#111" />
            </div>
            <input
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Search medicine name..."
              style={{
                flex: 1, border: 'none', background: 'transparent',
                fontSize: 16, color: '#111', outline: 'none', padding: '16px 0',
                fontFamily: "'Space Grotesk', Inter, system-ui, sans-serif", fontWeight: 500,
              }}
            />
            <Link href={`/compare${searchValue ? `?q=${encodeURIComponent(searchValue)}` : ''}`}>
              <div style={{
                padding: '16px 28px', background: '#111', color: '#fff',
                fontSize: 14, fontWeight: 700, cursor: 'pointer',
                borderLeft: '2.5px solid #111',
                display: 'flex', alignItems: 'center', gap: 6,
                transition: 'background 0.12s',
              }}
              onMouseOver={e => (e.currentTarget as HTMLElement).style.background = '#333'}
              onMouseOut={e => (e.currentTarget as HTMLElement).style.background = '#111'}
              >
                Search
              </div>
            </Link>
          </div>

          {/* Trending pills */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 20, flexWrap: 'wrap', justifyContent: 'center' }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#999', letterSpacing: '0.08em', textTransform: 'uppercase' }}>Trending</span>
            {trending.map((med) => (
              <button
                key={med}
                onClick={() => setSearchValue(med)}
                style={{
                  padding: '5px 12px', fontSize: 12, fontWeight: 600, color: '#111',
                  background: '#fff', border: '2px solid #111',
                  cursor: 'pointer', fontFamily: 'inherit',
                  transition: 'background 0.1s, transform 0.1s',
                }}
                onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.background = '#FACC15'; el.style.transform = 'translate(-1px,-1px)'; }}
                onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.background = '#fff'; el.style.transform = ''; }}
              >
                {med}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ── TICKER ── */}
      <div style={{ background: '#111', padding: '12px 0', overflow: 'hidden', borderBottom: '2.5px solid #111' }}>
        <div style={{ display: 'flex', gap: 0, animation: 'ticker 24s linear infinite', whiteSpace: 'nowrap' }}>
          {[...Array(4)].map((_, i) => (
            <span key={i} style={{ display: 'inline-flex', gap: 0 }}>
              {["Dolo 650 — ₹32", "Crocin 500 — ₹25", "Azithromycin — ₹68", "Pantoprazole — ₹14", "Metformin — ₹22", "Atorva 10 — ₹38", "Pan-D — ₹55", "Augmentin — ₹142"].map((item, j) => (
                <span key={j} style={{ fontSize: 12, fontWeight: 600, color: '#FACC15', padding: '0 28px', letterSpacing: '0.04em' }}>
                  {item} <span style={{ color: 'rgba(255,255,255,0.2)' }}>·</span>
                </span>
              ))}
            </span>
          ))}
        </div>
        <style>{`@keyframes ticker { from { transform: translateX(0) } to { transform: translateX(-50%) } }`}</style>
      </div>

      {/* ── STATS ── */}
      <section style={{ padding: '80px 0', background: '#F4F4F2' }}>
        <div style={{ maxWidth: 1160, margin: '0 auto', padding: '0 32px' }}>
          <div style={{ textAlign: 'center', marginBottom: 56 }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#999', marginBottom: 12 }}>By the numbers</div>
            <h2 style={{ fontSize: 'clamp(32px, 4vw, 52px)', fontWeight: 900, color: '#111', letterSpacing: '-0.04em', lineHeight: 1.1 }}>
              Indians save more<br />with MedFetch
            </h2>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 0, border: '2.5px solid #111', boxShadow: '6px 6px 0 #111' }}>
            {[
              { number: "₹12L+", label: "Money Saved" },
              { number: "500+", label: "Pharmacies Listed" },
              { number: "70%", label: "Avg Savings" },
              { number: "10K+", label: "Medicine Searches" },
            ].map((stat, i) => (
              <div key={stat.label} style={{ borderRight: i < 3 ? '2.5px solid #111' : 'none' }}>
                <StatCard number={stat.number} label={stat.label} />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FEATURES ── */}
      <section style={{ padding: '80px 0', background: '#fff', borderTop: '2.5px solid #111', borderBottom: '2.5px solid #111' }}>
        <div style={{ maxWidth: 1160, margin: '0 auto', padding: '0 32px' }}>
          <div style={{ textAlign: 'center', marginBottom: 56 }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#999', marginBottom: 12 }}>What we offer</div>
            <h2 style={{ fontSize: 'clamp(32px, 4vw, 52px)', fontWeight: 900, color: '#111', letterSpacing: '-0.04em', lineHeight: 1.1 }}>
              Everything to save<br />on medicines
            </h2>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 20 }}>
            <FeatureCard accent="#FACC15" icon={<Upload size={20} color="#111" />} title="Prescription Upload" desc="Upload your doctor's prescription and let MedFetch automatically identify all medicines and find cheapest options nearby." />
            <FeatureCard accent="#86EFAC" icon={<MapPin size={20} color="#111" />} title="Nearby Pharmacies" desc="Compare real-time prices across pharmacies within 5km of your location. Know exactly where to go before you step out." />
            <FeatureCard accent="#93C5FD" icon={<Pill size={20} color="#111" />} title="Generic Alternatives" desc="Every branded medicine has a generic equivalent — same active ingredient at a fraction of the cost." />
            <FeatureCard accent="#FCA5A5" icon={<TrendingDown size={20} color="#111" />} title="Savings Dashboard" desc="Track how much you've saved over time. See your history, summaries, and spending patterns in one view." />
          </div>
        </div>
      </section>

      {/* ── GENERIC COMPARISON ── */}
      <section style={{ padding: '80px 0', background: '#F4F4F2', borderBottom: '2.5px solid #111' }}>
        <div style={{ maxWidth: 760, margin: '0 auto', padding: '0 32px' }}>
          <div style={{ textAlign: 'center', marginBottom: 56 }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#999', marginBottom: 12 }}>Generic alternatives</div>
            <h2 style={{ fontSize: 'clamp(32px, 4vw, 52px)', fontWeight: 900, color: '#111', letterSpacing: '-0.04em', lineHeight: 1.1 }}>
              Same medicine.<br />
              <span style={{ fontStyle: 'italic', color: '#00C853' }}>Fraction of the price.</span>
            </h2>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {[
              { brand: "Crocin 500mg", brandPrice: "₹120", generic: "Paracetamol 500mg", genericPrice: "₹34", saving: "72%" },
              { brand: "Augmentin 625mg", brandPrice: "₹280", generic: "Amoxicillin+Clavulanate", genericPrice: "₹89", saving: "68%" },
              { brand: "Dolo 650mg", brandPrice: "₹95", generic: "Paracetamol 650mg", genericPrice: "₹22", saving: "77%" },
            ].map((item, i) => (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 16 }}>
                {/* Branded */}
                <div style={{
                  padding: '24px', border: '2.5px solid #111',
                  background: '#fff', boxShadow: '4px 4px 0 #111',
                }}>
                  <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#EF4444', marginBottom: 8 }}>Branded</div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: '#111', marginBottom: 4 }}>{item.brand}</div>
                  <div style={{ fontSize: 32, fontWeight: 900, color: '#111', letterSpacing: '-0.04em' }}>{item.brandPrice}</div>
                  <div style={{ fontSize: 11, color: '#999', marginTop: 4 }}>per strip</div>
                </div>

                {/* VS */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                  <div style={{
                    width: 44, height: 44, background: '#111', color: '#FACC15',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 12, fontWeight: 900, border: '2.5px solid #111',
                  }}>VS</div>
                  <div style={{
                    padding: '4px 12px', background: '#00C853', color: '#111',
                    fontSize: 11, fontWeight: 800, border: '2px solid #111',
                    whiteSpace: 'nowrap',
                  }}>
                    SAVE {item.saving}
                  </div>
                </div>

                {/* Generic */}
                <div style={{
                  padding: '24px', border: '2.5px solid #111',
                  background: '#F0FFF4', boxShadow: '4px 4px 0 #111',
                }}>
                  <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#00C853', marginBottom: 8 }}>Generic</div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: '#111', marginBottom: 4 }}>{item.generic}</div>
                  <div style={{ fontSize: 32, fontWeight: 900, color: '#00C853', letterSpacing: '-0.04em' }}>{item.genericPrice}</div>
                  <div style={{ fontSize: 11, color: '#999', marginTop: 4 }}>per strip</div>
                </div>
              </div>
            ))}
          </div>

          <div style={{ textAlign: 'center', marginTop: 40 }}>
            <Link href="/generics">
              <div style={{
                display: 'inline-flex', alignItems: 'center', gap: 8,
                padding: '14px 28px', background: '#111', color: '#fff',
                border: '2.5px solid #111', boxShadow: '4px 4px 0 #111',
                fontSize: 14, fontWeight: 700, cursor: 'pointer',
                transition: 'transform 0.12s, box-shadow 0.12s',
              }}
              onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = 'translate(-3px,-3px)'; el.style.boxShadow = '7px 7px 0 #111'; }}
              onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ''; el.style.boxShadow = '4px 4px 0 #111'; }}
              >
                Explore all generics <ArrowRight size={15} />
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ── */}
      <section style={{ padding: '80px 0', background: '#fff', borderBottom: '2.5px solid #111' }}>
        <div style={{ maxWidth: 1160, margin: '0 auto', padding: '0 32px' }}>
          <div style={{ textAlign: 'center', marginBottom: 56 }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#999', marginBottom: 12 }}>How it works</div>
            <h2 style={{ fontSize: 'clamp(32px, 4vw, 52px)', fontWeight: 900, color: '#111', letterSpacing: '-0.04em' }}>Three steps to save</h2>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 0, border: '2.5px solid #111', boxShadow: '6px 6px 0 #111' }}>
            {[
              { step: "01", title: "Upload your prescription", desc: "Take a photo or upload a PDF of your doctor's prescription." },
              { step: "02", title: "Compare nearby prices", desc: "We show real prices from pharmacies within 5km of you." },
              { step: "03", title: "Choose and save", desc: "Pick the best option — branded or generic — and save money." },
            ].map((item, i) => (
              <div key={i} style={{
                padding: '40px 32px',
                borderRight: i < 2 ? '2.5px solid #111' : 'none',
                background: i === 1 ? '#FACC15' : '#fff',
              }}>
                <div style={{ fontSize: 52, fontWeight: 900, color: i === 1 ? '#111' : '#E5E5E5', letterSpacing: '-0.05em', lineHeight: 1, marginBottom: 20 }}>{item.step}</div>
                <h3 style={{ fontSize: 17, fontWeight: 800, color: '#111', marginBottom: 10 }}>{item.title}</h3>
                <p style={{ fontSize: 14, color: i === 1 ? '#555' : '#777', lineHeight: 1.65 }}>{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── TESTIMONIALS ── */}
      <section style={{ padding: '80px 0', background: '#F4F4F2', borderBottom: '2.5px solid #111' }}>
        <div style={{ maxWidth: 1160, margin: '0 auto', padding: '0 32px' }}>
          <div style={{ textAlign: 'center', marginBottom: 56 }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#999', marginBottom: 12 }}>Trusted by users</div>
            <h2 style={{ fontSize: 'clamp(32px, 4vw, 52px)', fontWeight: 900, color: '#111', letterSpacing: '-0.04em' }}>Real people, real savings</h2>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 20 }}>
            {[
              { name: "Priya M.", city: "Mumbai", text: "Saved ₹800 on my monthly medicine bill. Found a pharmacy 2km away with 40% lower prices." },
              { name: "Rahul K.", city: "Bangalore", text: "The generic alternatives feature is a game changer. Same medicine, 70% cheaper. Wish I knew earlier." },
              { name: "Anita S.", city: "Delhi", text: "Used it for my father's diabetes medicines. Saved over ₹3,000 last month alone." },
            ].map((review, i) => (
              <div key={i} style={{
                padding: '28px', border: '2.5px solid #111',
                boxShadow: '4px 4px 0 #111', background: '#fff',
                transition: 'transform 0.12s, box-shadow 0.12s',
              }}
              onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = 'translate(-3px,-3px)'; el.style.boxShadow = '7px 7px 0 #111'; }}
              onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ''; el.style.boxShadow = '4px 4px 0 #111'; }}
              >
                <div style={{ fontSize: 18, color: '#FACC15', marginBottom: 16, letterSpacing: 4 }}>★★★★★</div>
                <p style={{ fontSize: 15, color: '#333', lineHeight: 1.7, marginBottom: 20 }}>"{review.text}"</p>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#111' }}>{review.name}</div>
                  <div style={{ fontSize: 12, color: '#999', fontWeight: 600 }}>{review.city}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section style={{ padding: '100px 0', background: '#111' }}>
        <div style={{ maxWidth: 760, margin: '0 auto', padding: '0 32px', textAlign: 'center' }}>
          <h2 style={{ fontSize: 'clamp(40px, 6vw, 72px)', fontWeight: 900, color: '#fff', letterSpacing: '-0.04em', lineHeight: 1.05, marginBottom: 20 }}>
            Stop overpaying<br />for medicines.
          </h2>
          <p style={{ fontSize: 18, color: 'rgba(255,255,255,0.5)', marginBottom: 48 }}>
            Healthcare pricing should be transparent.
          </p>
          <div style={{ display: 'flex', gap: 16, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link href="/upload">
              <div style={{
                display: 'inline-flex', alignItems: 'center', gap: 8,
                padding: '16px 32px', background: '#FACC15', color: '#111',
                border: '2.5px solid #FACC15', boxShadow: '4px 4px 0 rgba(255,255,255,0.3)',
                fontSize: 15, fontWeight: 800, cursor: 'pointer',
                transition: 'transform 0.12s, box-shadow 0.12s',
              }}
              onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.transform = 'translate(-3px,-3px)'; el.style.boxShadow = '7px 7px 0 rgba(255,255,255,0.3)'; }}
              onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.transform = ''; el.style.boxShadow = '4px 4px 0 rgba(255,255,255,0.3)'; }}
              >
                Upload Prescription <ArrowRight size={16} />
              </div>
            </Link>
            <Link href="/compare">
              <div style={{
                display: 'inline-flex', alignItems: 'center', gap: 8,
                padding: '16px 32px', background: 'transparent', color: 'rgba(255,255,255,0.8)',
                border: '2.5px solid rgba(255,255,255,0.3)',
                fontSize: 15, fontWeight: 700, cursor: 'pointer',
                transition: 'border-color 0.12s, color 0.12s',
              }}
              onMouseOver={e => { const el = e.currentTarget as HTMLElement; el.style.borderColor = 'rgba(255,255,255,0.7)'; el.style.color = '#fff'; }}
              onMouseOut={e => { const el = e.currentTarget as HTMLElement; el.style.borderColor = 'rgba(255,255,255,0.3)'; el.style.color = 'rgba(255,255,255,0.8)'; }}
              >
                Compare prices
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer style={{ background: '#111', borderTop: '2.5px solid rgba(255,255,255,0.1)', padding: '40px 0' }}>
        <div style={{ maxWidth: 1160, margin: '0 auto', padding: '0 32px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 30, height: 30, background: '#FACC15', border: '2px solid #FACC15', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 900, color: '#111' }}>M</div>
            <span style={{ fontSize: 15, fontWeight: 800, color: '#fff', letterSpacing: '-0.02em' }}>MedFetch</span>
          </div>
          <div style={{ display: 'flex', gap: 24 }}>
            {["About", "Privacy", "Terms", "Contact"].map((link) => (
              <a key={link} href="#" style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.4)', textDecoration: 'none', transition: 'color 0.12s' }}
                onMouseOver={e => (e.currentTarget as HTMLElement).style.color = 'rgba(255,255,255,0.9)'}
                onMouseOut={e => (e.currentTarget as HTMLElement).style.color = 'rgba(255,255,255,0.4)'}>{link}</a>
            ))}
          </div>
          <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.3)', fontWeight: 500 }}>© 2025 MedFetch</p>
          <a href="/partner/login" style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)', fontWeight: 600, textDecoration: 'none', borderBottom: '1px solid rgba(255,255,255,0.15)', paddingBottom: 1, transition: 'color 0.12s' }}
            onMouseOver={e => (e.currentTarget as HTMLElement).style.color = 'rgba(255,255,255,0.7)'}
            onMouseOut={e => (e.currentTarget as HTMLElement).style.color = 'rgba(255,255,255,0.35)'}>
            Are you a pharmacy owner? →
          </a>
        </div>
      </footer>

    </div>
  );
}
