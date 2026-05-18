# MedFetch Design System

## Brand
- Product: Futuristic medicine savings platform
- Vibe: Premium, cinematic, minimal, emotionally impactful
- Inspired by: Apple, Linear, Arc Browser, Stripe, CRED, Airbnb

## Colors
```css
--bg: #050505
--bg-secondary: #0D0D0D
--accent-green: #7CFF6B
--accent-blue: #5BE7FF
--accent-green-dim: rgba(124, 255, 107, 0.15)
--accent-blue-dim: rgba(91, 231, 255, 0.15)
--text: #F5F5F5
--muted: #8B8B8B
--border: rgba(255,255,255,0.08)
--glass: rgba(255,255,255,0.04)
```

## Typography
- Headings: Cabinet Grotesk (700/800) — loaded via Google Fonts / Fontsource
- Body: Inter (400/500)
- Mono: JetBrains Mono (for prices/numbers)

## Component Patterns
- Glassmorphism cards: `bg-white/4 backdrop-blur-xl border border-white/8 rounded-2xl`
- Glow buttons: accent color + shadow with same color
- Pill nav: rounded-full with active indicator
- Animated counters: GSAP CountTo
- Floating pills: CSS keyframe float animation
- Scan line: animated top-to-bottom gradient line
- Blob background: SVG filters + CSS animation
- Magnetic buttons: mouse-follow transform

## Animation Principles
- Page transitions: fade + slide up (Framer Motion)
- Scroll reveals: opacity 0 → 1, y 40 → 0 (Framer Motion whileInView)
- Hover: scale + glow shadow
- Loading: shimmer skeleton
- Counters: GSAP to() with ease

## Layout
- Max width: 1280px centered
- Section padding: py-24 md:py-32
- Grid-breaking asymmetric layouts
- Generous negative space
- Overlapping elements for depth
