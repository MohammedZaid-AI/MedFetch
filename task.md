# Partner Portal Build Plan

## What to build
1. DB schema additions: `pharmacyOwner` table (userId, pharmacyId, role)
2. API routes: `/api/partner/*` — CRUD for inventory, pharmacy settings
3. Frontend pages (under /partner):
   - /partner → landing (redirect to /partner/dashboard if authed as owner)
   - /partner/login → dedicated partner login/register
   - /partner/dashboard → overview cards
   - /partner/inventory → medicine CRUD table
   - /partner/settings → pharmacy address, hours, location picker
   - /partner/analytics → search trends
4. Partner layout component (separate from PillNav)
5. Update app.tsx to route /partner/* without PillNav

## Architecture
- No PillNav on /partner/* routes
- Separate PartnerLayout with sidebar nav
- Role stored in user metadata OR separate `partnerPharmacy` table
- Simulated auth: partner login sets a flag in sessionStorage for demo
- API: /api/partner/auth/login, /api/partner/inventory, /api/partner/pharmacy

## Style
- Dark sidebar (#111) + white content
- Yellow (#FACC15) accents
- Neo-brutalist cards
- "Swiggy Partner" vibes
