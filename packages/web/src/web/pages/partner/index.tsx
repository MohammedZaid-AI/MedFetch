import { useEffect } from "react";
import { useLocation, Link } from "wouter";
import { isPartnerAuthed } from "../../lib/partner-auth";
import { ArrowRight, Package, BarChart3, MapPin, Shield, Zap, Users } from "lucide-react";

export default function PartnerLandingPage() {
  const [, navigate] = useLocation();

  useEffect(() => {
    if (isPartnerAuthed()) navigate("/partner/dashboard");
  }, []);

  return (
    <div style={{
      minHeight: "100vh", fontFamily: "'Space Grotesk', system-ui, sans-serif",
      background: "#111", color: "#fff",
      backgroundImage: "radial-gradient(circle at 20% 50%, #1a1a2e 0%, #111 60%)",
    }}>
      {/* Topbar */}
      <nav style={{
        borderBottom: "2px solid #222", padding: "0 40px", height: 60,
        display: "flex", alignItems: "center", justifyContent: "space-between",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 32, height: 32, background: "#FACC15", display: "flex",
            alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 900, color: "#111",
          }}>M</div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 900, letterSpacing: "-0.02em" }}>MedFetch</div>
            <div style={{ fontSize: 9, color: "#FACC15", fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", marginTop: -2 }}>Partner Portal</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <Link href="/partner/login">
            <button style={{
              background: "transparent", border: "2px solid #444", color: "#fff",
              padding: "8px 18px", fontSize: 12, fontWeight: 700, cursor: "pointer",
              fontFamily: "inherit", transition: "all 0.1s",
            }}
            onMouseOver={e => { (e.currentTarget as HTMLElement).style.borderColor = "#FACC15"; (e.currentTarget as HTMLElement).style.color = "#FACC15"; }}
            onMouseOut={e => { (e.currentTarget as HTMLElement).style.borderColor = "#444"; (e.currentTarget as HTMLElement).style.color = "#fff"; }}
            >Partner Login</button>
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section style={{ padding: "80px 40px 60px", maxWidth: 1100, margin: "0 auto" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 60, alignItems: "center" }}>
          <div>
            <div style={{
              display: "inline-flex", alignItems: "center", gap: 7, padding: "6px 12px",
              border: "1.5px solid #FACC1566", background: "#FACC1511", marginBottom: 24,
            }}>
              <div style={{ width: 6, height: 6, background: "#22C55E", borderRadius: "50%", animation: "pulse 2s infinite" }} />
              <span style={{ fontSize: 11, color: "#FACC15", fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase" }}>Now accepting pharmacy partners</span>
            </div>
            <h1 style={{ fontSize: 52, fontWeight: 900, letterSpacing: "-0.04em", lineHeight: 1.05, marginBottom: 20 }}>
              Manage your pharmacy<br />
              <span style={{ color: "#FACC15" }}>inventory.</span>
            </h1>
            <p style={{ fontSize: 17, color: "#aaa", lineHeight: 1.6, marginBottom: 36, maxWidth: 460 }}>
              Join MedFetch and help nearby customers discover medicines in real time. 
              List your stock, set prices, and get found by thousands of patients searching for medicines near them.
            </p>
            <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
              <Link href="/partner/login">
                <button style={{
                  background: "#FACC15", border: "2.5px solid #FACC15", color: "#111",
                  padding: "14px 28px", fontSize: 14, fontWeight: 800, cursor: "pointer",
                  fontFamily: "inherit", display: "flex", alignItems: "center", gap: 8,
                  boxShadow: "4px 4px 0 #FACC1566", transition: "all 0.1s",
                }}
                onMouseOver={e => { (e.currentTarget as HTMLElement).style.transform = "translate(-2px,-2px)"; (e.currentTarget as HTMLElement).style.boxShadow = "6px 6px 0 #FACC1566"; }}
                onMouseOut={e => { (e.currentTarget as HTMLElement).style.transform = ""; (e.currentTarget as HTMLElement).style.boxShadow = "4px 4px 0 #FACC1566"; }}
                >
                  Partner Login <ArrowRight size={15} />
                </button>
              </Link>
              <Link href="/partner/register">
                <button style={{
                  background: "transparent", border: "2.5px solid #444", color: "#fff",
                  padding: "14px 28px", fontSize: 14, fontWeight: 700, cursor: "pointer",
                  fontFamily: "inherit", display: "flex", alignItems: "center", gap: 8,
                  transition: "all 0.1s",
                }}
                onMouseOver={e => { (e.currentTarget as HTMLElement).style.borderColor = "#fff"; (e.currentTarget as HTMLElement).style.boxShadow = "4px 4px 0 #333"; }}
                onMouseOut={e => { (e.currentTarget as HTMLElement).style.borderColor = "#444"; (e.currentTarget as HTMLElement).style.boxShadow = ""; }}
                >
                  Register Pharmacy
                </button>
              </Link>
            </div>
          </div>

          {/* Visual */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {[
              { icon: Package, label: "Inventory Management", desc: "Add, edit, manage your full medicine stock", color: "#FACC15" },
              { icon: BarChart3, label: "Search Analytics", desc: "See what patients near you are searching for", color: "#22C55E" },
              { icon: MapPin, label: "Location Visibility", desc: "Appear on MedFetch maps when patients search", color: "#60A5FA" },
            ].map(({ icon: Icon, label, desc, color }) => (
              <div key={label} style={{
                border: "2px solid #222", padding: "18px 20px", background: "#1a1a1a",
                display: "flex", gap: 16, alignItems: "flex-start",
                transition: "border-color 0.15s",
              }}
              onMouseOver={e => (e.currentTarget as HTMLElement).style.borderColor = color}
              onMouseOut={e => (e.currentTarget as HTMLElement).style.borderColor = "#222"}
              >
                <div style={{
                  width: 40, height: 40, background: color + "22", border: `2px solid ${color}44`,
                  display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                }}>
                  <Icon size={18} color={color} />
                </div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: "#fff", marginBottom: 4 }}>{label}</div>
                  <div style={{ fontSize: 12, color: "#777" }}>{desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Stats bar */}
      <div style={{ borderTop: "2px solid #222", borderBottom: "2px solid #222", padding: "28px 40px" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 0 }}>
          {[
            { val: "48,000+", label: "Monthly searches" },
            { val: "12+",     label: "Cities covered" },
            { val: "490+",    label: "Active pharmacies" },
            { val: "₹12M+",   label: "Savings generated" },
          ].map(({ val, label }, i) => (
            <div key={label} style={{
              textAlign: "center", padding: "8px 0",
              borderRight: i < 3 ? "1px solid #222" : "none",
            }}>
              <div style={{ fontSize: 28, fontWeight: 900, color: "#FACC15", letterSpacing: "-0.03em" }}>{val}</div>
              <div style={{ fontSize: 12, color: "#666", marginTop: 2 }}>{label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Features */}
      <section style={{ padding: "60px 40px", maxWidth: 1100, margin: "0 auto" }}>
        <h2 style={{ fontSize: 32, fontWeight: 900, letterSpacing: "-0.03em", marginBottom: 40, textAlign: "center" }}>
          Everything you need to run your pharmacy online
        </h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 20 }}>
          {[
            { icon: Package,  color: "#FACC15", title: "Smart Inventory",    desc: "Track stock levels, set low-stock alerts, manage expiry dates in one place." },
            { icon: Zap,      color: "#22C55E", title: "Real-time Visibility", desc: "When a patient searches for a medicine you carry, you appear instantly on their map." },
            { icon: BarChart3,color: "#60A5FA", title: "Demand Analytics",   desc: "See what medicines are trending nearby. Stock up before demand spikes." },
            { icon: MapPin,   color: "#F472B6", title: "Location Discovery", desc: "Interactive map pins your pharmacy on every nearby search. Never miss a customer." },
            { icon: Shield,   color: "#A78BFA", title: "Verified Badge",     desc: "Complete verification to get the trusted badge and rank higher in results." },
            { icon: Users,    color: "#FB923C", title: "Customer Reach",     desc: "Reach patients actively looking for medicines — not just foot traffic." },
          ].map(({ icon: Icon, color, title, desc }) => (
            <div key={title} style={{
              border: "2px solid #222", padding: "24px", background: "#161616",
              transition: "all 0.15s",
            }}
            onMouseOver={e => { (e.currentTarget as HTMLElement).style.borderColor = color; (e.currentTarget as HTMLElement).style.boxShadow = `4px 4px 0 ${color}33`; }}
            onMouseOut={e => { (e.currentTarget as HTMLElement).style.borderColor = "#222"; (e.currentTarget as HTMLElement).style.boxShadow = ""; }}
            >
              <div style={{
                width: 44, height: 44, background: color + "1a", border: `2px solid ${color}44`,
                display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 16,
              }}>
                <Icon size={20} color={color} />
              </div>
              <div style={{ fontSize: 14, fontWeight: 800, color: "#fff", marginBottom: 8 }}>{title}</div>
              <div style={{ fontSize: 12, color: "#666", lineHeight: 1.6 }}>{desc}</div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section style={{ padding: "60px 40px", borderTop: "2px solid #222", textAlign: "center" }}>
        <h2 style={{ fontSize: 36, fontWeight: 900, letterSpacing: "-0.03em", marginBottom: 12 }}>
          Ready to grow your pharmacy?
        </h2>
        <p style={{ fontSize: 15, color: "#888", marginBottom: 32 }}>Set up your partner account in under 5 minutes.</p>
        <Link href="/partner/register">
          <button
            style={{
              background: "#FACC15", border: "3px solid #111", color: "#111",
              padding: "16px 40px", fontSize: 15, fontWeight: 800, cursor: "pointer",
              fontFamily: "inherit", display: "inline-flex", alignItems: "center", gap: 10,
              boxShadow: "6px 6px 0 #111",
              transition: "transform 0.15s ease, box-shadow 0.15s ease",
              userSelect: "none",
            }}
            onMouseOver={e => {
              const el = e.currentTarget as HTMLElement;
              el.style.transform = "translate(-2px,-2px)";
              el.style.boxShadow = "8px 8px 0 #111";
              const arrow = el.querySelector(".btn-arrow") as HTMLElement;
              if (arrow) arrow.style.transform = "translateX(4px)";
            }}
            onMouseOut={e => {
              const el = e.currentTarget as HTMLElement;
              el.style.transform = "";
              el.style.boxShadow = "6px 6px 0 #111";
              const arrow = el.querySelector(".btn-arrow") as HTMLElement;
              if (arrow) arrow.style.transform = "";
            }}
            onMouseDown={e => {
              const el = e.currentTarget as HTMLElement;
              el.style.transform = "translate(4px,4px)";
              el.style.boxShadow = "2px 2px 0 #111";
            }}
            onMouseUp={e => {
              const el = e.currentTarget as HTMLElement;
              el.style.transform = "translate(-2px,-2px)";
              el.style.boxShadow = "8px 8px 0 #111";
            }}
          >
            Register Your Pharmacy
            <span className="btn-arrow" style={{ display: "inline-flex", transition: "transform 0.15s ease" }}>
              <ArrowRight size={16} />
            </span>
          </button>
        </Link>
      </section>

      <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }`}</style>
    </div>
  );
}
