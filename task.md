# MedFetch Admin DB System

## PLAN

### 1. Schema additions
- Add `consumers` table (separate from Better Auth `user`)
- Add `pharmacy_owners` table (separate from `partner_pharmacies`)
- These will mirror/sync from auth + partner auth flows
- `partner_pharmacies` already = pharmacies table (use as-is)
- `partner_inventory` already = inventory table (use as-is)

### 2. API endpoints
- GET /api/admin/stats — live DB counts
- GET /api/admin/consumers — paginated, searchable
- GET /api/admin/owners — paginated, searchable  
- GET /api/admin/pharmacies — paginated, searchable
- GET /api/admin/inventory — paginated, searchable

### 3. Auto-sync on signup
- Consumer signup (sign-up.tsx) → inserts to consumers table
- Partner register → already inserts to partner_pharmacies
- Track last_login on consumer sign-in

### 4. Admin pages (4 pages)
- /admin/consumers
- /admin/owners  
- /admin/pharmacies
- /admin/inventory
- Shared DataTable component with search, pagination, sort, row count
- Live DB Count widget on each page

### 5. Routes
- Add /admin/* routes to app.tsx (no auth guard for now — internal tool)

## STATUS
- [ ] Schema additions
- [ ] API endpoints
- [ ] Frontend admin pages
- [ ] App routes
- [ ] Consumer signup sync
