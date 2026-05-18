import { useEffect, useRef } from "react";
import { useInView } from "framer-motion";
import { gsap } from "gsap";

interface AnimatedCounterProps {
  value: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
  className?: string;
  decimals?: number;
}

export function AnimatedCounter({ value, prefix = "", suffix = "", duration = 2, className = "", decimals = 0 }: AnimatedCounterProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const inViewRef = useRef<HTMLSpanElement>(null);
  const isInView = useInView(inViewRef, { once: true, margin: "-50px" });
  const hasAnimated = useRef(false);

  useEffect(() => {
    if (isInView && !hasAnimated.current && ref.current) {
      hasAnimated.current = true;
      const obj = { val: 0 };
      gsap.to(obj, {
        val: value,
        duration,
        ease: "power2.out",
        onUpdate: () => {
          if (ref.current) {
            const formatted = decimals > 0
              ? obj.val.toFixed(decimals)
              : Math.floor(obj.val).toLocaleString("en-IN");
            ref.current.textContent = prefix + formatted + suffix;
          }
        },
      });
    }
  }, [isInView, value, prefix, suffix, duration, decimals]);

  return (
    <span ref={inViewRef} className={className}>
      <span ref={ref}>{prefix}0{suffix}</span>
    </span>
  );
}
