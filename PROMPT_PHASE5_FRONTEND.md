# Prompt: Phase 5 — Frontend Implementation (Next.js + React)

## Context

You are continuing the VB6 POS migration project (kOMPRES — "Selling Management System-Grosir" v6.0 by Centraldata Software).

**Backend is COMPLETE:**
- Phases 1-4.5 done, 209/209 E2E tests passing
- NestJS + Prisma + PostgreSQL 16 + Redis 7
- Auth: JWT (15min access, 7d refresh) + bcrypt + 6-role RBAC
- 20+ API modules: auth, sales, purchases, returns, payments, finance, inventory, loyalty, products, customers, suppliers, salesman, categories, settings, etc.

**Frontend is NOT STARTED:**
- `kompres-pos/apps/web/` directory exists but is empty
- Tech stack decided: Next.js 14 (App Router) + React + shadcn/ui + Tailwind + Zustand + TanStack Query + TanStack Table

## Before You Start — READ THESE FILES FIRST

Read every file listed below in full before doing ANY implementation. Do not skip any file.

### Architecture & Business Flows
1. `docs/ARCHITECTURE.md` — System architecture overview
2. `docs/DATABASE.md` — Full database schema
3. `docs/FLOWS.md` — All business flows and VB6 UX interactions
4. `docs/MODULES.md` — Module and form reference

### Migration Plan (the blueprint)
5. `kompres-pos/MIGRATION_PLAN.md` — Full plan with Phase 5-8 task breakdowns, VB6-to-web mappings, and priority levels. **This is your single source of truth.**

### Prisma Schema (API data contracts)
6. `kompres-pos/apps/api/prisma/schema.prisma` — 30+ models, 6 enums

### API Endpoints (read controllers for all routes)
7. `kompres-pos/apps/api/src/modules/auth/auth.controller.ts`
8. `kompres-pos/apps/api/src/modules/sales/sales.controller.ts`
9. `kompres-pos/apps/api/src/modules/purchases/purchases.controller.ts`
10. `kompres-pos/apps/api/src/modules/returns/returns.controller.ts`
11. `kompres-pos/apps/api/src/modules/payments/payments.controller.ts`
12. `kompres-pos/apps/api/src/modules/finance/finance.controller.ts`
13. `kompres-pos/apps/api/src/modules/inventory/inventory.controller.ts`
14. `kompres-pos/apps/api/src/modules/loyalty/loyalty.controller.ts`
15. `kompres-pos/apps/api/src/modules/products/products.controller.ts`
16. `kompres-pos/apps/api/src/modules/customers/customers.controller.ts`
17. `kompres-pos/apps/api/src/modules/suppliers/suppliers.controller.ts`
18. `kompres-pos/apps/api/src/modules/salesman/salesman.controller.ts`
19. `kompres-pos/apps/api/src/modules/categories/categories.controller.ts`
20. `kompres-pos/apps/api/src/modules/settings/settings.controller.ts`

### API DTOs (request/response shapes)
21. Read ALL `dto/*.ts` files in each module above

### VB6 UI Reference (what we're replicating)
22. `POS GROSIR NEW - 2025/Form/FrmMenu.frm` — Main menu (toolbar buttons, status bar, giro alerts)
23. `POS GROSIR NEW - 2025/Form/FrmPenjualan.frm` — POS terminal (6125+ LOC — the most critical form)
24. `POS GROSIR NEW - 2025/Form/FrmPembelian.frm` — Purchase entry
25. `POS GROSIR NEW - 2025/Form/FrmBarang.frm` — Product management
26. `POS GROSIR NEW - 2025/Form/FrmPelanggan.frm` — Customer management
27. `POS GROSIR NEW - 2025/Form/FrmLogin.frm` — Login
28. `POS GROSIR NEW - 2025/Mdl/MdlPublic.bas` — Global variables (session, config, flags)
29. `POS GROSIR NEW - 2025/Mdl/MdlCetak.bas` — Print/receipt templates (4129 LOC)
30. `POS GROSIR NEW - 2025/Mdl/MdlTerbilang.bas` — Number-to-words (for receipts)

### Existing Monorepo Config
31. `kompres-pos/package.json` — Root package.json (Turborepo)
32. `kompres-pos/turbo.json` — Turborepo config
33. `kompres-pos/tsconfig.json` — Root TypeScript config
34. `kompres-pos/packages/shared/src/index.ts` — Shared types package

## Implementation Order (from MIGRATION_PLAN.md)

### Phase 5A: Layout & Navigation (9 tasks)
> Replicate FrmMenu — the hub users see 90% of the time.

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 5A.1 Login page | FrmLogin | `/login` | P0 |
| 5A.2 Main layout with sidebar/toolbar | FrmMenu toolbar | `/(dashboard)/layout.tsx` | P0 |
| 5A.3 13 toolbar buttons with icons | Toolbar1 buttons | Sidebar nav items | P0 |
| 5A.4 Menu bar structure | Menu bar 4 groups | Command palette (Cmd+K) | P1 |
| 5A.5 Status bar (operator, time, notifications) | StatusBar | Bottom bar or header | P1 |
| 5A.6 Keyboard shortcuts (Alt+S, Alt+B, etc.) | Form_KeyDown | `useHotkeys` hook | P1 |
| 5A.7 Idle auto-lock with re-login | Timer2/3/logAuto | `useIdleTimer` -> lock overlay | P1 |
| 5A.8 Per-user menu visibility (RBAC) | Menu table | Role-based nav filtering | P0 |
| 5A.9 Giro due notifications | Timer4 | WebSocket push + toast | P2 |

### Phase 5B: POS Terminal (27 tasks)
> Replicate FrmPenjualan — cashiers use this all day every day. **CRITICAL PATH.**

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 5B.1 POS page layout | FrmPenjualan layout | `/pos/page.tsx` | P0 |
| 5B.2 Product entry grid with inline editing | VSFlexGrid Vs | TanStack Table + inline inputs | P0 |
| 5B.3 Barcode/code entry in Col 1 | Vs_AfterEdit col=1 | Auto-focus text input + lookup | P0 |
| 5B.4 Product lookup chain (code->alias->partial->EAN) | Search flow | `GET /products/lookup` | P0 |
| 5B.5 Qty*Code shortcut | Qty*code parsing | Input handler parse | P0 |
| 5B.6 Duplicate product -> qty increment | Row check | Cart store merge logic | P0 |
| 5B.7 F1 product search dialog | FrmFilterBrg | Command palette / modal | P0 |
| 5B.8 Price level logic (6 levels + qty thresholds) | CekHarga() | API-side price resolution | P0 |
| 5B.9 Big total display (36pt) | Label12 | Large font component | P0 |
| 5B.10 Customer selector (UMUM default) | DataCombo1 | Combobox with search | P0 |
| 5B.11 Salesman selector | DataCombo2 | Combobox with search | P1 |
| 5B.12 Payment type radios (5 types) | Option1-2/5-8 | Radio group | P0 |
| 5B.13 Kredit -> due date + credit limit check | Option2 handler | Conditional fields | P0 |
| 5B.14 Credit/Debit card -> card number input | Option5/7 handler | Masked input | P1 |
| 5B.15 Transfer -> bank selector | Option8 handler | Dropdown | P2 |
| 5B.16 Save flow -> API call | TombolSimpan->MakeFF | `POST /api/sales` | P0 |
| 5B.17 Cash payment dialog (amount + change) | Payment dialog | Modal with auto-calc | P0 |
| 5B.18 Invoice number display | CreateNF() | Read-only header | P0 |
| 5B.19 Date selector (admin can change) | DTP1 | DatePicker (admin only) | P1 |
| 5B.20 Grid keyboard nav (Enter, F1, arrows) | Vs_KeyDown | Keyboard handlers | P0 |
| 5B.21 Delete row / Clear all | Context buttons | Delete key + clear | P0 |
| 5B.22 Stock warning on entry | Stock check | Toast/inline warning | P0 |
| 5B.23 SubTotal/PPN/Total auto-calc | Real-time calc | Zustand computed | P0 |
| 5B.24 Koreksi (invoice edit) flow | Koreksi_Click | Edit mode + invoice lookup | P1 |
| 5B.25 POS cart state (Zustand) | Grid state | `usePosStore` | P0 |
| 5B.26 Receipt print (browser print) | CetakFakturStruk | HTML template + print | P1 |
| 5B.27 WebSocket stock updates | (new) | Real-time stock toast | P1 |

### Phase 5C: Purchase Entry (7 tasks)
| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 5C.1 Purchase page layout | FrmPembelian | `/purchases/new` | P0 |
| 5C.2 Supplier selector | DataCombo2 | Combobox | P0 |
| 5C.3 Item grid (4 discount columns) | VSFlexGrid | TanStack Table | P0 |
| 5C.4 Payment type (Tunai/Kredit) | Option1/2 | Radio group | P0 |
| 5C.5 Invoice number (manual/auto) | Otomatis | Toggle | P0 |
| 5C.6 Save with FIFO init | Simpan | `POST /api/purchases` | P0 |
| 5C.7 Koreksi flow | Koreksi | Edit existing | P1 |

### Phase 5D: PDF/Receipt Generation (6 tasks)
| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 5D.1 Thermal receipt (80mm) template | CetakStruk() | HTML + `@media print` | P0 |
| 5D.2 Invoice A4 template | CetakInvKecil() | HTML/PDF | P1 |
| 5D.3 Surat Jalan (delivery note) | CetakInvKecil(SJ) | HTML/PDF | P2 |
| 5D.4 Terbilang utility | MdlTerbilang.bas | TypeScript port | P0 |
| 5D.5 Multi-page handling | bPage logic | CSS page breaks | P2 |
| 5D.6 Company header from settings | MCompany/MAlamat | Settings API | P0 |

## Tech Stack & Conventions

### Required Dependencies
```
next@14 (App Router)
react@18
@tanstack/react-query
@tanstack/react-table
zustand
shadcn/ui (via @shadcn/ui CLI)
tailwindcss
lucide-react (icons)
date-fns (dates)
decimal.js (precision math — MUST match backend)
zod (form validation)
react-hook-form + @hookform/resolvers
socket.io-client (WebSocket)
```

### Project Structure
```
apps/web/
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── (auth)/            # Auth pages (login)
│   │   │   └── login/page.tsx
│   │   ├── (dashboard)/       # Authenticated layout
│   │   │   ├── layout.tsx     # Sidebar + header + auth guard
│   │   │   ├── page.tsx       # Dashboard home
│   │   │   ├── pos/           # POS terminal
│   │   │   ├── purchases/     # Purchase entry
│   │   │   ├── products/      # Product management
│   │   │   ├── customers/     # Customer management
│   │   │   └── ...
│   │   ├── layout.tsx         # Root layout
│   │   └── globals.css
│   ├── components/
│   │   ├── ui/                # shadcn/ui primitives
│   │   ├── data-table/        # Reusable TanStack Table wrapper
│   │   ├── pos/               # POS-specific components
│   │   └── shared/            # Common (combobox, date-picker, etc.)
│   ├── hooks/
│   │   ├── use-auth.ts        # Auth state + token refresh
│   │   ├── use-pos-store.ts   # Zustand POS cart store
│   │   └── use-api.ts         # TanStack Query hooks
│   ├── lib/
│   │   ├── api-client.ts      # Axios/fetch with auth interceptor
│   │   ├── terbilang.ts       # Number-to-Indonesian-words
│   │   └── utils.ts           # Format helpers
│   └── types/
│       └── index.ts           # API response types (from Prisma schema)
├── public/
├── next.config.js
├── tailwind.config.ts
├── tsconfig.json
└── package.json
```

### Key Patterns

1. **Auth Flow:** Login -> store JWT in memory (Zustand) + httpOnly cookie for refresh. Auth guard on `(dashboard)/layout.tsx` redirects to `/login` if no token.

2. **API Calls:** Use TanStack Query for all reads (`useQuery`), mutations for writes (`useMutation`). API client should auto-attach Authorization header and handle 401 -> refresh token -> retry.

3. **POS Cart:** Zustand store (`usePosStore`) with: items array, customer, salesman, paymentType, addItem, removeItem, updateQty, clear. Computed: subtotal, tax, total.

4. **Data Tables:** Reusable `DataTable` component wrapping TanStack Table with: server-side pagination, sorting, filtering. Match VB6's VSFlexGrid keyboard experience.

5. **Forms:** react-hook-form + zod for all forms. Match VB6 validation messages.

6. **Numbers:** Always use `decimal.js` for financial calculations to match backend precision.

7. **Keyboard-First:** VB6 users rely heavily on keyboard. All forms need Tab order, Enter to confirm, Escape to cancel, F1 for search, etc.

## API Base URL

```
http://localhost:3001/api
```

Backend runs on port 3001 (NestJS default). Frontend on port 3000 (Next.js default).

## Implementation Instructions

1. **Start with Phase 5A** — set up the Next.js app, install dependencies, create the layout shell, login page, and auth flow.

2. **Then Phase 5B** — this is the critical path. The POS terminal is used all day by cashiers. Get this right.

3. **Ask before each sub-phase** — get approval before starting 5B, 5C, 5D.

4. **Match VB6 UX precisely** — read the VB6 form code to understand exact interaction flows. The Indonesian business users expect the same workflow.

5. **Use parallel agents** for independent tasks (e.g., 5A login and 5A layout can be done simultaneously).

6. **Test with the real API** — the backend is running. Test every component against actual API responses.

## Important Rules

- **DO NOT modify any backend code** — the API is complete and tested. Frontend-only changes.
- **Match VB6 user workflows** — read FLOWS.md before designing any page
- **Indonesian language** for all user-facing text (labels, messages, validation errors)
- **RBAC enforcement** — hide/disable features based on user role (admin vs cashier vs warehouse)
- **Responsive is NOT required** — this is a desktop-only POS system (min 1024px)
- **Print support** — receipts must work with browser print dialog
