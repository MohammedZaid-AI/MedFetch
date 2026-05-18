import { TrendingDown } from "lucide-react";

const messages = [
  "Users saved ₹1,24,20,000 this month",
  "Crocin → Paracetamol Generic — Save ₹27 per strip",
  "48,320+ users comparing medicines daily",
  "Augmentin → Generic — Save ₹195 per course",
  "Apollo ₹420 vs Local Pharmacy ₹250 — Same medicine",
  "Pan 40mg → Pantoprazole Generic — Save ₹54 per strip",
  "Atorva 10mg → Atorvastatin Generic — Save ₹63 per pack",
];

export function SavingsTicker() {
  const doubled = [...messages, ...messages];

  return (
    <div
      className="relative overflow-hidden py-3 border-y"
      style={{ borderColor: 'rgba(124,255,107,0.15)', background: 'rgba(124,255,107,0.03)' }}
    >
      <div className="flex items-center gap-0 animate-ticker whitespace-nowrap" style={{ width: 'max-content' }}>
        {doubled.map((msg, i) => (
          <span key={i} className="flex items-center gap-2 px-8 text-sm font-medium"
            style={{ color: 'var(--accent-green)' }}>
            <TrendingDown size={14} className="shrink-0" />
            {msg}
            <span style={{ color: 'rgba(124,255,107,0.3)' }}>•</span>
          </span>
        ))}
      </div>
    </div>
  );
}
