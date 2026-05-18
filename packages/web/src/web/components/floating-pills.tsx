import { motion } from "framer-motion";

const pillsData = [
  { emoji: "💊", size: 40, x: "10%", y: "20%", delay: 0, duration: 6 },
  { emoji: "🩺", size: 32, x: "85%", y: "15%", delay: 1, duration: 8 },
  { emoji: "💊", size: 24, x: "75%", y: "70%", delay: 2, duration: 7 },
  { emoji: "🧬", size: 36, x: "5%", y: "65%", delay: 0.5, duration: 9 },
  { emoji: "💉", size: 28, x: "92%", y: "45%", delay: 1.5, duration: 6.5 },
  { emoji: "💊", size: 20, x: "20%", y: "80%", delay: 3, duration: 7.5 },
  { emoji: "🔬", size: 30, x: "60%", y: "10%", delay: 2.5, duration: 8.5 },
];

export function FloatingPills() {
  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
      {pillsData.map((pill, i) => (
        <motion.div
          key={i}
          className="absolute text-opacity-20 select-none"
          style={{ left: pill.x, top: pill.y, fontSize: pill.size, opacity: 0.06 }}
          animate={{
            y: [-20, 20, -20],
            rotate: [-10, 10, -10],
          }}
          transition={{
            duration: pill.duration,
            delay: pill.delay,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        >
          {pill.emoji}
        </motion.div>
      ))}
    </div>
  );
}

// Decorative blob backgrounds
export function BlobBackground() {
  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
      {/* Green blob */}
      <div
        className="absolute animate-blob"
        style={{
          width: '600px',
          height: '600px',
          background: 'radial-gradient(circle, rgba(124,255,107,0.06) 0%, transparent 70%)',
          top: '-200px',
          right: '-200px',
        }}
      />
      {/* Blue blob */}
      <div
        className="absolute animate-blob"
        style={{
          width: '500px',
          height: '500px',
          background: 'radial-gradient(circle, rgba(91,231,255,0.05) 0%, transparent 70%)',
          bottom: '-100px',
          left: '-100px',
          animationDelay: '3s',
        }}
      />
    </div>
  );
}
