import { motion } from "framer-motion";
import { Star, Clock, MapPin, TrendingDown, Package } from "lucide-react";

interface PharmacyPrice {
  pharmacyId: number;
  pharmacyName: string;
  pharmacyType: string;
  pharmacyRating: number;
  pharmacyAddress: string;
  price: number;
  availability: boolean;
  deliveryEta: string;
  isBestDeal: boolean;
  savingsFromMax: number;
  savingsPercent: number;
}

const pharmacyColors: Record<string, string> = {
  apollo: "#0052CC",
  medplus: "#00A651",
  netmeds: "#E31837",
  tata1mg: "#E40046",
  local: "#7CFF6B",
};

const pharmacyIcons: Record<string, string> = {
  apollo: "A",
  medplus: "M+",
  netmeds: "N",
  tata1mg: "1mg",
  local: "💊",
};

export function PharmacyCard({ data, index }: { data: PharmacyPrice; index: number }) {
  const logoKey = data.pharmacyName.toLowerCase().includes("apollo") ? "apollo"
    : data.pharmacyName.toLowerCase().includes("medplus") ? "medplus"
    : data.pharmacyName.toLowerCase().includes("netmeds") ? "netmeds"
    : data.pharmacyName.toLowerCase().includes("1mg") ? "tata1mg"
    : "local";

  const color = pharmacyColors[logoKey] ?? "#7CFF6B";
  const icon = pharmacyIcons[logoKey] ?? "P";

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08, duration: 0.4 }}
      whileHover={{ y: -4, scale: 1.01 }}
      className="glass rounded-2xl p-5 relative overflow-hidden glass-hover transition-all"
      style={{
        border: data.isBestDeal ? '1px solid rgba(124,255,107,0.4)' : '1px solid var(--border)',
        boxShadow: data.isBestDeal ? '0 0 30px rgba(124,255,107,0.1)' : 'none',
      }}
    >
      {data.isBestDeal && (
        <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full text-xs font-bold"
          style={{ background: 'var(--accent-green)', color: '#050505' }}>
          Best Deal
        </div>
      )}

      <div className="flex items-start gap-4">
        {/* Logo */}
        <div className="w-12 h-12 rounded-xl flex items-center justify-center text-white text-sm font-bold shrink-0"
          style={{ background: `${color}22`, border: `1px solid ${color}44`, color }}>
          {icon}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-bold text-base" style={{ fontFamily: 'Cabinet Grotesk' }}>
              {data.pharmacyName}
            </h3>
            <div className="flex items-center gap-1 text-xs" style={{ color: '#FFB800' }}>
              <Star size={11} fill="currentColor" />
              {data.pharmacyRating?.toFixed(1) ?? "4.2"}
            </div>
          </div>

          <div className="flex items-center gap-1 text-xs mb-3" style={{ color: 'var(--muted)' }}>
            <MapPin size={11} />
            <span className="truncate">{data.pharmacyAddress}</span>
          </div>

          <div className="flex items-center gap-4">
            <div>
              <div className="text-2xl font-black" style={{ fontFamily: 'Cabinet Grotesk', color: data.isBestDeal ? 'var(--accent-green)' : 'var(--text)' }}>
                ₹{data.price}
              </div>
            </div>

            {data.savingsFromMax > 0 && (
              <div className="flex items-center gap-1 text-sm font-semibold"
                style={{ color: 'var(--accent-green)' }}>
                <TrendingDown size={14} />
                Save ₹{data.savingsFromMax} ({data.savingsPercent}%)
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-4 pt-4 flex items-center gap-4" style={{ borderTop: '1px solid var(--border)' }}>
        <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--muted)' }}>
          <Clock size={11} />
          {data.deliveryEta ?? "30 mins"}
        </div>
        <div className="flex items-center gap-1.5 text-xs" style={{ color: data.availability ? 'var(--accent-green)' : '#FF6B6B' }}>
          <Package size={11} />
          {data.availability ? "In Stock" : "Out of Stock"}
        </div>
        {data.pharmacyType === "online" && (
          <div className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'var(--accent-blue-dim)', color: 'var(--accent-blue)' }}>
            Online
          </div>
        )}
      </div>
    </motion.div>
  );
}
