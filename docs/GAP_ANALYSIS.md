# VB6 → Modern System: Gap Analysis

> Updated 2026-02-11 — Post Phase 13.5 comprehensive re-audit.
>
> **Baseline:** 572 BE tests (22 files), 456 FE tests (80 suites), 40+ routes, 24 API modules, 44 Prisma models
>
> **Phase 10 (P0 Gaps):** All 10 P0 gaps RESOLVED
> **Phase 11+12 (P1+P2 Gaps):** 35 items across 7 batches — 18/20 P1 RESOLVED, 13/15 P2 RESOLVED
> **Phase 13 (Deviations):** 26 fixes — voided invoices FE, promo auto-apply, receipts, CSV export, stock opname FE
> **Phase 13.5 (Final Fixes):** 5 BE fixes + 4 FE pages — deductPoints, PIUTANG cost, operatorCommission, isPriceLocked, service return guard

---

## Summary

| Category | Total Flows | Full | Partial | Missing |
|----------|-------------|------|---------|---------|
| Sales/POS | 63 | 59 | 1 | 3 |
| Purchases | 19 | 19 | 0 | 0 |
| Returns | 18 | 18 | 0 | 0 |
| Payments/Finance | 28 | 27 | 1 | 0 |
| Master Data | 40 | 40 | 0 | 0 |
| Inventory | 12 | 12 | 0 | 0 |
| Reports | 38 | 32 | 2 | 4 |
| Settings/Admin | 16 | 10 | 2 | 4 |
| Promotions | 6 | 6 | 0 | 0 |
| Hardware | 8 | 0 | 0 | 8 |
| **TOTAL** | **248** | **223 (90%)** | **6 (2%)** | **19 (8%)** |

**Improvement:** 197→223 Full (+26), 15→6 Partial (-9), 22→19 Missing (-3)
**From Phase 12:** 149→223 Full (+74), 36→6 Partial (-30), 49→19 Missing (-30)

---

## Priority Definitions

- **P0 (Critical):** Blocks daily POS operation — ALL RESOLVED
- **P1 (Important):** Missing feature users notice first week — 18/20 RESOLVED
- **P2 (Nice-to-have):** Enhancement or legacy feature — 13/15 RESOLVED
- **P3 (Future):** Hardware-dependent or rarely used — DEFERRED

---

## P0 — Critical Gaps (10 items) — ALL RESOLVED (Phase 10)

All 10 P0 items were resolved in Phase 10. See git history for details.

<details><summary>P0 items (click to expand)</summary>

| ID | Description | Resolution |
|----|-------------|------------|
| P0-GAP-01 | No invoice list/management page | `/sales` page with DataTable + filters + actions |
| P0-GAP-02 | No purchase list/edit page | `/purchases` page with DataTable + filters + koreksi |
| P0-GAP-03 | Multi-invoice AR payment allocation | `POST /payments/receivables/multi` + FE dialog |
| P0-GAP-04 | Multi-invoice AP payment allocation | `POST /payments/payables/multi` + FE dialog |
| P0-GAP-05 | Invoice search by number (not UUID) | Invoice number search on returns page |
| P0-GAP-06 | Non-invoice return UI | "Retur Non-Faktur" toggle + manual product entry |
| P0-GAP-07 | Transaction correction (koreksi) workflow | `PUT /sales/:id` + POS correction flow |
| P0-GAP-08 | Transaction-level (header) discount | `dto.discount` wired + POS footer input |
| P0-GAP-09 | Batch settlement UI | "Lunaskan Semua" button + batch endpoint |
| P0-GAP-10 | Sales/purchase history pages | Covered by P0-GAP-01 + P0-GAP-02 |

</details>

---

## P1 — Important Gaps (20 items) — 18 RESOLVED, 2 PARTIAL

### P1-GAP-01: AR/AP Aging Report Pages — RESOLVED

**Resolved in Phase 11 (Batch 2):**
- New pages at `/reports/ar-aging` and `/reports/ap-aging`
- Aging buckets: current, 30d, 60d, 90d, >90d per customer/supplier
- Backend endpoints `GET /reports/ar-aging` and `GET /reports/ap-aging` (Phase 9)
- Tests: FE page tests + BE E2E tests

---

### P1-GAP-02: Stock Card Report Page — RESOLVED

**Resolved in Phase 11 (Batch 2):**
- New page at `/reports/stock-card`
- Product selector + date range filter
- Columns: date, reference, type (beli/jual/retur/adjust), qty in, qty out, balance
- Backend endpoint `GET /reports/stock-card?productId=&startDate=&endDate=` (Phase 9)

---

### P1-GAP-03: Cashier EOD Summary Page — RESOLVED

**Resolved in Phase 11 (Batch 2):**
- New page at `/reports/cashier-summary`
- Date picker + optional cashier filter
- Summary cards: salesTotal, returnsTotal, expensesTotal, depositsReceived, expectedCash
- Backend endpoint `GET /finance/cashier-summary` (Phase 9)

---

### P1-GAP-04: Monthly P&L Report — RESOLVED

**Resolved in Phase 11 (Batch 2):**
- Page at `/reports/profit-loss` (existed, verified working)
- Backend endpoint `GET /reports/finance/profit-loss` (admin/super_admin only)

---

### P1-GAP-05: Voided Invoice Report — RESOLVED

**Resolved in Phase 13 (Batch 2):**
- **Backend:** Endpoint `GET /reports/voided-invoices?from=&to=` (Phase 11)
- **Frontend:** New page at `/reports/voided-invoices` with ReportPage component
- Columns: invoice#, customer, date, total, cancelledBy, reason
- Sidebar link under Laporan section
- E2E tests in `20-p1-gaps.e2e-spec.ts` + FE page test

---

### P1-GAP-06: Promotion Engine — RESOLVED

**Resolved in Phase 12 (Batch 7):**
- **Backend:** Full CRUD module (`promotions`): `GET/POST/PUT/DELETE /promotions`
- Prisma `Promotion` model with `promoType` (percentage_discount, fixed_price, buy_x_get_y)
- Fields: discountPct, fixedPrice, buyQty, getQty, categoryId, productId, startDate, endDate
- **Frontend:** `/promotions` page with CRUDToolbar + DataTable, promo type selector, date range
- **Sidebar:** "Promosi" under Master Data
- **Sales integration:** `isPromo` flag on sale items — sales.service.ts validates against active promotions
- E2E tests in `20-p1-gaps.e2e-spec.ts` (6 tests)

**Phase 13 (Batch 3):** Promo auto-application now wired — `applyPromotions()` in PriceResolverService called during sales create. Supports percentage_discount, fixed_price, buy_x_get_y. `promotionId` stored on SaleDetail when promo applied.

---

### P1-GAP-07: Points Redemption — RESOLVED

**Resolved in Phase 11+12:**
- **Backend:** `POST /loyalty/redemptions` endpoint (cashier/admin/super_admin), `GET /loyalty/redemptions`, `PATCH /loyalty/redemptions/:id/cancel`
- **Frontend POS:** "Tukar Poin" section in POS footer — shows point balance, input for redemption amount, deducts from grand total
- Store: `pointsRedeemed` state + `setPointsRedeemed` action
- Tests: FE tests in `pos-footer.test.tsx` (3 tests: show/hide/deduct)

---

### P1-GAP-08: Category Hierarchical Tree View — RESOLVED

**Resolved in Phase 11 (Batch 4):**
- Tree view display with indented children (└ prefix)
- Parent selector dropdown in edit form
- Prevents self-parenting + circular references
- Backend: Full hierarchical support (parentId, children nesting)

---

### P1-GAP-09: Product Breakpoint Pricing Config UI — RESOLVED

**Resolved in Phase 11 (Batch 4):**
- New "Harga Breakpoint" tab on products page
- Displays 5-level minQuantity + sellPrice grid from ProductPrice table
- Backend: `PUT /products/:id/prices` for updates

---

### P1-GAP-10: Product FIFO Batch Viewer — RESOLVED

**Resolved in Phase 11 (Batch 4):**
- New "Batch FIFO" tab on products page
- Shows active batches: purchase date, invoice#, remaining qty, cost price
- Backend: `GET /products/:id/fifo-batches`

---

### P1-GAP-11: Product Category Filter in List — RESOLVED

**Resolved in Phase 11 (Batch 1):**
- Category dropdown filter above products DataTable
- Passes `categoryId` query param to product list API

---

### P1-GAP-12: Customer Points and Deposit Display — RESOLVED

**Resolved in Phase 11 (Batch 4):**
- Points column in customers DataTable
- Deposit balance column in customers DataTable
- Points + deposit summary cards in customer detail view

---

### P1-GAP-13: Supplier Purchase History Tab — RESOLVED

**Resolved in Phase 11 (Batch 3+4):**
- **Backend:** `GET /suppliers/:id/purchases` — paginated purchase history
- **Frontend:** "Riwayat Pembelian" tab on supplier detail page
- E2E tests in `20-p1-gaps.e2e-spec.ts` (2 tests)

---

### P1-GAP-14: Salesman Commission Summary Display — RESOLVED

**Resolved in Phase 11 (Batch 4):**
- Commission summary cards on salesman page: rate, total sales, total commission, remaining
- Backend: `GET /salesman/:id/commission-summary`

---

### P1-GAP-15: Min Sell Qty Enforcement — RESOLVED

**Resolved in Phase 11 (Batch 1):**
- POS `usePosStore.addItem()`: checks `product.minSellQty`
- If qty < minSellQty, auto-sets to minSellQty with toast notification

---

### P1-GAP-16: AR Payment Card Method — RESOLVED

**Resolved in Phase 11 (Batch 1):**
- Receivables payment dialog now includes: tunai, transfer, giro, deposit, credit_card, debit_card

---

### P1-GAP-17: Exclude from Points Flag — RESOLVED

**Resolved in Phase 11 (Batch 1):**
- "Kecualikan dari Poin" checkbox on customer edit form
- Saves `excludePoints` boolean to Customer model

---

### P1-GAP-18: Auto-Generate Codes — RESOLVED

**Resolved in Phase 11 (Batch 3):**
- `code` field made optional in Product/Customer/Supplier create DTOs
- Auto-generates: `PRD-XXXXXX`, `CST-XXXXXX`, `SUP-XXXXXX` when code is empty
- E2E tests in `20-p1-gaps.e2e-spec.ts` (3 tests)

---

### P1-GAP-19: Purchase Order → Purchase Conversion — RESOLVED

**Resolved in Phase 12 (Batch 7):**
- **Backend:** New `purchase-orders` module
  - `POST /orders` — create PO
  - `GET /orders` / `GET /orders/:id` — list/detail
  - `POST /orders/:id/receive` — convert PO to purchase (creates PurchaseHeader from PO data)
- **Prisma:** PurchaseOrder + PurchaseOrderDetail models with status tracking
- **Frontend:** Orders page "Purchase Orders" tab with "Terima Barang" button → pre-fills `/purchases/new`
- E2E tests in `20-p1-gaps.e2e-spec.ts` (5 tests)

---

### P1-GAP-20: Barcode Scanner Input Mode — PARTIAL

**Resolved (core functionality):**
- POS page has visible barcode input field
- Supports N*CODE wildcard (e.g., `5*ABC123` → adds 5 units)
- On Enter → auto-lookup via `/products/lookup?barcode=X` → auto-add to cart

**NOT resolved:**
- No scanner mode toggle (always active vs manual entry)
- No `Method.txt`-equivalent setting to enable/disable scanner behavior
- Minor — function works, just lacks the on/off toggle from VB6

---

## P2 — Nice-to-Have Gaps (15 items) — 13 RESOLVED, 2 REMAINING

### P2-GAP-01: Missing Report Types — PARTIAL (4 remain)

**RESOLVED reports (have BE endpoints + FE pages):**

| Report | Endpoint | FE Page | Phase |
|--------|----------|---------|-------|
| Voided invoices | `GET /reports/voided-invoices` | `/reports/voided-invoices` | 13 |
| Profit & Loss | `GET /reports/finance/profit-loss` | `/reports/profit-loss` | 11 |
| Stock adjustment | `GET /reports/inventory/adjustments` | `/reports/stock` | 11 |
| Commission | `GET /salesman/:id/commission-summary` | Salesman page cards | 11 |
| Purchase order | `GET /orders` | Orders page PO tab | 12 |
| Monthly sales summary | `GET /reports/sales/monthly` | `/reports/monthly-sales` | 13.5 |
| Customer deposit report | `GET /reports/deposits` | `/reports/deposits` | 13.5 |
| Point redemption report | `GET /reports/points-redemption` | `/reports/points-redemption` | 13.5 |

**STILL MISSING reports:**

| ID | Report | VB6 Form | Notes |
|----|--------|----------|-------|
| b | Detailed collection/aging | FrmLapPenagihan | Partly covered by ar-aging |
| d | Stock transfer report | FrmLapTransfer | Low priority |
| g | Cashier deposit report | FrmLapSetor | Low priority |
| h | Loading manifest | FrmLapMuatan | Distributor-specific |

---

### P2-GAP-02: Wildcard Qty Entry (`5*ABC123`) — RESOLVED

**Resolved in Phase 11 (Batch 1):** POS barcode input parses `N*CODE` pattern → adds N units.

---

### P2-GAP-03: Cost Price (Modal) Sale Mode — RESOLVED

**Resolved in Phase 12 (Batch 6):** "Jual Modal" checkbox on POS (admin-only), uses costPrice instead of sellPrice.

---

### P2-GAP-04: Password-Protected Cancel — RESOLVED

**Resolved in Phase 12 (Batch 6):** Supervisor password dialog required before cancelling a sale on `/sales` page.

---

### P2-GAP-05: Cash Entry Edit — RESOLVED

**Resolved in Phase 11 (Batch 3):** `PUT /finance/cash/:id` — updates manual cash entries. Rejects editing auto-generated entries. E2E tests (2 tests).

---

### P2-GAP-06: Purchase Deletion — RESOLVED

**Resolved in Phase 11 (Batch 3):** `DELETE /purchases/:id` — deletes purchase with full FIFO reversal (super_admin only). Rejects if items have been sold. E2E tests (3 tests).

---

### P2-GAP-07: Return Transaction Deletion — RESOLVED

**Resolved in Phase 12 (Batch 5):**
- `DELETE /returns/sales/:id` — deletes sale return, reverses stock/AR/loyalty (super_admin only)
- `DELETE /returns/purchases/:id` — deletes purchase return, reverses stock/AP (super_admin only)
- E2E tests (4 tests)

---

### P2-GAP-08: Stock Opname Worksheet — RESOLVED

**Resolved in Phase 12 (Batch 5):**
- `POST /inventory/stock-opname` — accepts `{ items: [{ productId, physicalCount }] }`
- Calculates variance (physical - system), creates stock adjustments
- No adjustment when physical == system
- Prisma: StockOpnameRecord model
- E2E tests (2 tests)

---

### P2-GAP-09: Transfer Confirmation (Receiver) — RESOLVED

**Resolved in Phase 12 (Batch 5):**
- `PATCH /inventory/transfers/:id/confirm` — confirms pending transfer, updates status
- TransferHeader now has `status` field (pending → confirmed)
- Rejects if already confirmed
- E2E tests (2 tests)

---

### P2-GAP-10: Last Purchase Price Display — RESOLVED

**Resolved in Phase 12 (Batch 6):** Last purchase price column shown in `/purchases/new` item grid.

---

### P2-GAP-11: Auto Sell Price Preview — RESOLVED

**Resolved in Phase 12 (Batch 6):** Calculated sell price preview column shown in `/purchases/new` grid when cost price changes.

---

### P2-GAP-12: Packaging Unit Conversion Display — RESOLVED

**Resolved in Phase 12 (Batch 6):** POS product search shows packaging info (e.g., "1 Karton = 12 Pcs").

---

### P2-GAP-13: Salesman Requirement Toggle — RESOLVED

**Resolved in Phase 12 (Batch 1):**
- `PosSaveButton` reads `salesman_required` setting on mount
- When enabled: validates salesman selection before save, shows toast if missing

---

### P2-GAP-14: Giro Date Range Filter — RESOLVED

**Resolved in Phase 11 (Batch 1):** Date range filter (Jatuh Tempo Dari/Sampai) on giro page.

---

### P2-GAP-15: Excel/CSV Export — RESOLVED

**Resolved in Phase 13 (Batch 5):**
- `lib/csv-export.ts` utility for client-side CSV generation
- `ReportPage` component `onExport` callback wired to all report pages
- Downloads `.csv` file with proper column headers and data formatting

---

## P3 — Future / Hardware-Dependent (8 items) — DEFERRED

| ID | Feature | Notes |
|----|---------|-------|
| P3-01 | Thermal printer ESC/POS (80mm, 58mm) | Needs browser ESC/POS library or print server |
| P3-02 | Dot matrix printer support | Legacy, likely not needed |
| P3-03 | Cash drawer control | Hardware serial/USB command |
| P3-04 | Pole display integration (4 models) | Hardware serial/USB |
| P3-05 | Customer-facing display messages | Depends on P3-04 |
| P3-06 | Dual printer support | Two printers for original + copy |
| P3-07 | Barcode scanner auto-detect | Browser HID API or keyboard wedge |
| P3-08 | Invoice format selection (8 types) | Print template variants |

---

## Remaining Gaps Summary (Post Phase 13.5)

### Nice-to-Have (6 items)

| ID | Description | Effort | Type |
|----|-------------|--------|------|
| P1-GAP-20b | Scanner mode on/off toggle (settings-based) | Trivial | FE only |
| P2-GAP-01b | Detailed collection report | Small | BE + FE |
| P2-GAP-01d | Stock transfer report | Small | BE + FE |
| P2-GAP-01g | Cashier deposit report | Small | BE + FE |
| P2-GAP-01h | Loading manifest (distributor) | Medium | BE + FE |
| — | Annual P&L report (vs monthly) | Small | BE + FE |

### Deferred from Phase 13 (7 items)

| Item | Reason |
|------|--------|
| Partial koreksi (line-item edit) | Full sale reversal+recreate already works |
| Banker's rounding vs ROUND_HALF_UP | Minimal impact, VB6 also inconsistent |
| PKP tax report | Regulatory — needs tax consultant input |
| Customer x Product cross report | Low priority, can aggregate from existing data |
| Profit multiplier display | Admin-only cosmetic |
| Promo bulk edit UI | Promo CRUD exists, bulk edit is enhancement |
| Profit-based point calc UI | Points system works, profit-based is edge case |

### Hardware-Dependent / Post-MVP (8 items)

All P3 items — thermal printing, cash drawer, pole display, barcode HW, etc.

---

## Cross-Reference: What IS Working (Post Phase 13.5)

### Sales/POS (59 fully working flows)
- Cash/kredit/card/transfer/giro/deposit payment types
- FIFO stock consumption (MakeFF pattern)
- 5-level tiered pricing + breakpoint pricing + group pricing
- Customer-level pricing + default discount
- Item-level 4-tier cascading discount + PPN/VAT
- Transaction-level (header) discount _(Phase 10)_
- Credit limit enforcement
- Customer deposit deduction with "Potong Deposit" checkbox _(Phase 9)_
- AR consolidation
- Min sell price check (lock_sell_below_cost)
- Min sell qty enforcement with auto-adjust + toast _(Phase 11)_
- Date backdate validation
- Stock availability validation
- Duplicate product combining
- Auto-numbering (FJ-YYMMDDNNNN)
- Barcode scanner input with N*CODE wildcard qty _(Phase 11+12)_
- Cost price mode ("Jual Modal" admin-only) _(Phase 12)_
- Points redemption ("Tukar Poin" in POS footer) _(Phase 12)_
- Packaging unit conversion display _(Phase 12)_
- Salesman requirement toggle (settings-driven) _(Phase 12)_
- Hotkeys: F1, F5, F6, F7, F8, Esc
- Sales list page with date/customer/payment filters _(Phase 10)_
- Sales detail drill-down from list _(Phase 10)_
- Cancel sale with supervisor password protection _(Phase 12)_
- Sales correction (Koreksi): load → edit → PUT with FIFO reversal _(Phase 10)_
- Promotion CRUD + isPromo flag on sale items _(Phase 12)_
- Promo auto-apply in price resolution (percentage_discount, fixed_price, buy_x_get_y) _(Phase 13)_
- operatorCommission field on sale header _(Phase 13.5)_
- isPriceLocked enforcement — overrides DTO price with price level _(Phase 13.5)_
- PIUTANG/NOTA service items use sellPrice as costPrice _(Phase 13.5)_
- Invoice number collision retry (FOR UPDATE locking) _(Phase 13)_
- Notes field 100-char truncation _(Phase 13)_
- Price check page (`/price-check`) _(Phase 13.5)_

### Purchases (19 flows — COMPLETE)
- Cash/kredit purchase with FIFO batch creation
- 4-tier cascading discounts + tax
- Cost price weighted average calculation
- Stock update (SUM remaining)
- DP >= total rejection for kredit
- Price validation + margin warning
- Potong Kas / Validasi / Faktur Pajak checkboxes
- Auto-numbering (NB-YYMMDDNNNN)
- Purchase list page with date/supplier filters _(Phase 10)_
- Purchase detail drill-down from list _(Phase 10)_
- Purchase correction from list page _(Phase 10)_
- Purchase deletion with full FIFO reversal (super_admin) _(Phase 11)_
- Last purchase price display in entry grid _(Phase 12)_
- Auto sell price preview on cost price change _(Phase 12)_
- Purchase order CRUD with status tracking _(Phase 12)_
- PO → Purchase conversion ("Terima Barang") _(Phase 12)_
- Konversi payment type support

### Returns (18 flows — COMPLETE)
- Invoice-based sale/purchase returns
- FIFO reversal (sale) + FIFO deduction (purchase)
- Partial quantity returns
- Cash refund for tunai sales
- Overpayment refund for kredit
- Points reversal on return
- AP reduction on purchase return
- Cost price recalculation
- Invoice number search (not UUID) _(Phase 10)_
- Non-invoice return toggle ("Retur Non-Faktur") _(Phase 10)_
- Manual product entry for non-invoice returns _(Phase 10)_
- Sale return deletion with reversal (super_admin) _(Phase 12)_
- Purchase return deletion with reversal (super_admin) _(Phase 12)_
- deductPoints flag — optionally skip point reversal on return _(Phase 13.5)_
- Non-invoice return rejects service items (jasa guard) _(Phase 13.5)_

### Payments/Finance (27 flows)
- AR/AP outstanding views
- Single invoice payments (all methods)
- Multi-invoice AR payment with per-invoice allocation _(Phase 10)_
- Multi-invoice AP payment with per-invoice allocation _(Phase 10)_
- Batch settlement ("Lunaskan Semua") _(Phase 10)_
- Giro management (create, clear, bounce) with date range filter _(Phase 11)_
- Cash book (in/out/running balance) with edit support _(Phase 11)_
- Customer deposits (credit/debit/balance)
- Cashier deposits
- Commission payments
- Operational expenses
- AR payment methods: tunai, transfer, giro, deposit, credit_card, debit_card _(Phase 11)_
- Cashier EOD summary report _(Phase 11)_

### Master Data (40 flows)
- Full CRUD for products, customers, suppliers, categories, salesman
- Barcode aliases + product lookup
- Packaging fields
- Product commission + image
- Product category filter in list _(Phase 11)_
- Product breakpoint pricing config UI (5 tiers) _(Phase 11)_
- Product FIFO batch viewer _(Phase 11)_
- Customer credit limit + terms + pricing level
- Customer points + deposit balance display _(Phase 11)_
- Customer excludePoints flag _(Phase 11)_
- Supplier purchase history tab _(Phase 11)_
- Salesman commission summary display _(Phase 11)_
- Category hierarchical tree view + parent selector _(Phase 11)_
- Auto-generate codes (PRD-/CST-/SUP-) _(Phase 11)_
- Protection for UMUM customer/salesman
- Product isPriceLocked field _(Phase 13.5)_
- Product margin auto-calc display _(Phase 13)_

### Inventory (12 flows)
- Stock adjustments (increase/decrease)
- Stock transfers (create + confirm two-step) _(Phase 12)_
- Stock mutations log
- Transfer types CRUD
- Stock opname (batch physical count → variance → adjustments) _(Phase 12)_
- Stock opname FE page (`/inventory/stock-opname`) _(Phase 13)_
- Stock reconciliation with `is_validated = false` filter _(Phase 13)_

### Reports (32 fully working)
- 7 sales reports (by customer/product/salesman/category/operator/daily/detailed)
- 3 purchase reports (by supplier/product/detailed)
- Sales + purchase return reports
- Cash/finance report + cashier settlement
- Stock valuation + stock adjustment
- Profit & loss report _(Phase 11)_
- AR aging report _(Phase 11)_
- AP aging report _(Phase 11)_
- Stock card report _(Phase 11)_
- Cashier EOD summary _(Phase 11)_
- Voided invoices (BE + FE) _(Phase 11+13)_
- Daily summary with payment breakdown (cash/transfer/card split) _(Phase 13)_
- Salesman detail report (?detail=true product-level) _(Phase 13)_
- CSV export on all report pages _(Phase 13)_
- Monthly sales summary report _(Phase 13.5)_
- Customer deposit report _(Phase 13.5)_
- Points redemption report _(Phase 13.5)_

### Receipts/Printing (6 working)
- Thermal receipt template with customer address _(Phase 13)_
- Receipt footer notes from settings _(Phase 13)_
- Receipt point balance display _(Phase 13)_
- Return receipt template _(Phase 13)_
- Delivery note (surat jalan) mode _(Phase 13)_
- Receipt settings seeded (receipt_note_1, receipt_note_2, receipt_show_points) _(Phase 13)_

### Settings/Admin (10 flows)
- User CRUD + reset password + soft delete
- Role-based access (6 roles)
- Per-user menu permissions (UserPermission model)
- Business settings UI (83 settings)
- Idle session lock
- Change password
- Dashboard with role-based profit visibility

### Promotions (6 flows)
- Promotion CRUD (percentage_discount, fixed_price, buy_x_get_y)
- Product/category targeting with date range
- Active/inactive status management
- isPromo flag validation in sales flow
- Auto-apply promotions during price resolution _(Phase 13)_
- promotionId stored on SaleDetail when promo applied _(Phase 13)_

---

## Backend Endpoint Inventory (147 endpoints across 24 modules)

| Module | Endpoints | Key Operations |
|--------|-----------|----------------|
| Auth | 4 | Login, refresh, change-password, logout |
| Users | 8 | CRUD, reset-password, permissions |
| Products | 10 | CRUD, lookup, prices, aliases, FIFO batches |
| Customers | 6 | CRUD, transactions |
| Suppliers | 6 | CRUD, purchase history |
| Categories | 5 | CRUD (tree structure) |
| Salesman | 6 | CRUD, commission-summary |
| Sales | 5 | CRUD, correction, cancel |
| Purchases | 6 | CRUD, correction, delete, validate detail |
| Returns | 6 | Create + delete for sales and purchases |
| Payments | 20 | AR/AP single/multi/batch, giros (R+P) |
| Finance | 14 | Cash CRUD, expenses, deposits, commissions, cashier-summary |
| Inventory | 9 | Adjustments, transfers, mutations, transfer-types, stock-opname, confirm |
| Reports | 21 | 7 sales + 3 purchase + 2 return + 4 finance + 3 inventory + AR/AP aging |
| Promotions | 5 | CRUD |
| Purchase Orders | 4 | CRUD + receive |
| Loyalty | 5 | Points, redemptions |
| Reorder | 5 | Suggestions, calculate, save, movement, history |
| Shipments | 3 | CRUD |
| Dashboard | 1 | Aggregated stats |
| Settings | 5 | CRUD grouped by category |
| Print | — | Receipt template (FE component) |
| Distributor | — | Distribution module (stub) |
| WebSocket | — | Real-time events (stub) |

---

## Frontend Route Inventory (40+ routes)

| Section | Routes |
|---------|--------|
| POS | `/pos`, `/price-check` |
| Sales | `/sales` |
| Purchases | `/purchases`, `/purchases/new` |
| Orders | `/orders` |
| Master Data | `/products`, `/customers`, `/suppliers`, `/salesman`, `/categories`, `/promotions` |
| Returns | `/returns/sales`, `/returns/purchases` |
| Payments | `/receivables`, `/payables`, `/giro` |
| Finance | `/cash`, `/expenses`, `/deposits/cashier`, `/deposits/customer`, `/commissions` |
| Inventory | `/inventory/adjustments`, `/inventory/transfers`, `/inventory/stock-opname` |
| Reports | `/reports/sales`, `/reports/purchases`, `/reports/returns`, `/reports/finance`, `/reports/stock`, `/reports/profit-loss`, `/reports/ar-aging`, `/reports/ap-aging`, `/reports/stock-card`, `/reports/cashier-summary`, `/reports/voided-invoices`, `/reports/monthly-sales`, `/reports/deposits`, `/reports/points-redemption` |
| Settings | `/settings`, `/settings/users` |
| Dashboard | `/` (home) |

---

## Test Coverage

| Layer | Tests | Suites | Coverage |
|-------|-------|--------|----------|
| Backend E2E | 572 | 22 files | All 147+ endpoints tested |
| Frontend Unit | 456 | 80 suites | All pages + components |
| **Total** | **1028** | **102** | |

---

## Implementation Recommendation

### Phase 14: E2E Integration Tests (Playwright/Cypress)

Full user flow tests covering:
- POS sale → payment → return → correction cycle
- Purchase → PO receive → stock verification
- Multi-invoice payment settlement
- Report generation with data verification

### Phase 15: Production Deployment Prep

- ~~Migration consolidation (merge all migrations into single init)~~ DONE
- Environment variable configuration
- Docker production compose
- Seed data for production (settings only, no test data)
- SSL/HTTPS setup

### Phase 16: P3 Hardware (Post-MVP)

```
P3-01 to P3-08: Thermal printing, cash drawer, pole display, barcode HW
```

### Low-Priority Remaining Gaps

```
- P1-GAP-20b: Scanner mode toggle (settings-driven)
- 4 missing minor reports (collection detail, stock transfer, cashier deposit, loading manifest)
- 7 deferred items from Phase 13 (partial koreksi, banker's rounding, PKP tax, etc.)
```

---

## VB6 Deviation Report (Phases 9–13.5)

### Phase 9 — P0+P1 Deviation Fixes (31 items)

| # | ID | Category | Deviation | Resolution | BE/FE | Tests |
|---|-----|----------|-----------|------------|-------|-------|
| 1 | P0-1 | Sales | Customer deposit not deducted from sale total | `deductDeposit` flag + deposit reversal in sales.service.ts | BE+FE | 2 |
| 2 | P0-2 | POS | No deposit deduction UI | "Potong Deposit" checkbox + balance display | FE | 1 |
| 3 | P0-3 | Sales | AR not consolidated on repeat kredit sales | AR consolidation in sales create (upsert receivable) | BE | 1 |
| 4 | P0-4 | Purchase | DP >= total not rejected for kredit | Validation guard in purchases.service.ts | BE | 1 |
| 5 | P0-5 | Payments | AR payment method hardcoded tunai | Payment method selector (6 options) on receivables page | BE+FE | 2 |
| 6 | P0-6 | POS | No giro payment option | Giro payment tab in POS save dialog | FE | 1 |
| 7 | P0-7 | Purchase | No validasi/pajak/kas checkboxes | 3 checkboxes on purchase form | FE | 1 |
| 8 | P0-8 | Payments | Receivables no payment method | Payment method selector on receivables page | FE | 1 |
| 9 | P0-9 | Products | No packaging/breakpoint display | Packaging info + breakpoint tabs on products page | FE | 1 |
| 10 | P1-1 | Sales | No min sell price check | `lock_sell_below_cost` setting enforcement | BE | 1 |
| 11 | P1-2 | Sales | PPN exceeds 11% | PPN cap at `max_ppn_rate` setting (default 11%) | BE | 1 |
| 12 | P1-3 | Sales | No group pricing | `group_pricing_enabled` + PriceResolverService group resolution | BE | 2 |
| 13 | P1-4 | Payments | Receivables no invoice selection | Multi-invoice selection UI | FE | 1 |
| 14 | P1-5 | Payments | Payables no invoice selection | Multi-invoice selection UI | FE | 0 |
| 15 | P1-6 | Products | No commission/image fields | Commission + image URL fields on product form | FE | 0 |
| 16 | P1-7 | POS | Credit limit not enforced | Credit limit check before sale save | FE | 1 |
| 17 | P1-8 | Purchase | No purchase price validation | Price validation vs last purchase price | BE | 1 |
| 18 | P1-9 | Purchase | No margin warning | Margin warning toast when below threshold | BE+FE | 1 |
| 19 | P1-10 | Settings | Missing VB6 settings | +32 VB6 settings seeded (total 79) | BE | 0 |
| 20 | P1-11 | Payments | AP auto-kas not opt-in | `createKasEntry` flag (default false) | BE | 1 |
| 21 | P1-12 | Payments | Giro validation issues | Giro validation fixes (amount/date) | BE | 1 |
| 22 | P1-13 | Reports | No cashier summary | `GET /finance/cashier-summary` endpoint | BE | 2 |
| 23 | P1-14 | Reports | No AR aging | `GET /reports/ar-aging` endpoint | BE | 1 |
| 24 | P1-15 | Reports | No AP aging | `GET /reports/ap-aging` endpoint | BE | 1 |
| 25 | P1-16 | Reports | No stock card | `GET /reports/stock-card` endpoint | BE | 2 |
| 26 | P1-17 | Settings | No settings UI | Settings page with category tabs | FE | 0 |
| 27 | P1-19 | Sales | No backdate validation | `max_backdate_days` setting enforcement | BE | 1 |
| 28 | P1-20 | Printing | No receipt template | `thermal-receipt.tsx` component | FE | 0 |
| 29 | P1-21 | Settings | No idle lock | `use-idle-lock.ts` hook + lock screen | FE | 2 |
| 30 | P1-22 | Admin | No per-user permissions | UserPermission model + CRUD endpoints | BE | 3 |
| 31 | P1-10b | Dashboard | No overdue giro alerts | Giro due soon in dashboard query | BE | 0 |

### Phase 10 — P0 Gap Fixes (9 items)

| # | ID | Category | Deviation | Resolution | BE/FE | Tests |
|---|-----|----------|-----------|------------|-------|-------|
| 1 | P0-GAP-01 | Sales | No invoice list page | `/sales` page with DataTable + filters | FE | 3 |
| 2 | P0-GAP-02 | Purchase | No purchase list page | `/purchases` page with DataTable + filters | FE | 3 |
| 3 | P0-GAP-03 | Payments | No multi-invoice AR | `POST /payments/receivables/multi` | BE+FE | 4 |
| 4 | P0-GAP-04 | Payments | No multi-invoice AP | `POST /payments/payables/multi` | BE+FE | 3 |
| 5 | P0-GAP-05 | Returns | Invoice search by UUID only | Invoice number search field | FE | 2 |
| 6 | P0-GAP-06 | Returns | No non-invoice return UI | "Retur Non-Faktur" toggle | FE | 2 |
| 7 | P0-GAP-07 | Sales | No correction workflow | `PUT /sales/:id` (FIFO reverse+recreate) | BE+FE | 5 |
| 8 | P0-GAP-08 | Sales | No header discount | `discount` field wired + POS footer input | BE+FE | 3 |
| 9 | P0-GAP-09 | Payments | No batch settlement | "Lunaskan Semua" button | FE | 3 |

### Phase 11+12 — P1+P2 Gap Fixes (35 items)

| # | ID | Category | Deviation | Resolution | BE/FE | Tests |
|---|-----|----------|-----------|------------|-------|-------|
| 1 | P1-GAP-01 | Reports | No AR/AP aging pages | `/reports/ar-aging`, `/reports/ap-aging` | FE | 4 |
| 2 | P1-GAP-02 | Reports | No stock card page | `/reports/stock-card` | FE | 2 |
| 3 | P1-GAP-03 | Reports | No cashier summary page | `/reports/cashier-summary` | FE | 2 |
| 4 | P1-GAP-05 | Reports | No voided invoices endpoint | `GET /reports/voided-invoices` | BE | 2 |
| 5 | P1-GAP-06 | Promos | No promotion engine | CRUD module (percentage/fixed/buy_x_get_y) | BE+FE | 6 |
| 6 | P1-GAP-07 | Loyalty | No points redemption | `POST /loyalty/redemptions` + POS UI | BE+FE | 3 |
| 7 | P1-GAP-08 | Master | No category tree view | Tree display + parent selector | FE | 2 |
| 8 | P1-GAP-09 | Products | No breakpoint pricing UI | "Harga Breakpoint" tab | FE | 2 |
| 9 | P1-GAP-10 | Products | No FIFO batch viewer | "Batch FIFO" tab | FE | 2 |
| 10 | P1-GAP-11 | Products | No category filter | Category dropdown filter | FE | 1 |
| 11 | P1-GAP-12 | Customers | No points/deposit display | Points + deposit columns + cards | FE | 2 |
| 12 | P1-GAP-13 | Suppliers | No purchase history | `GET /suppliers/:id/purchases` + tab | BE+FE | 2 |
| 13 | P1-GAP-14 | Salesman | No commission display | Commission summary cards | FE | 1 |
| 14 | P1-GAP-15 | POS | No min sell qty enforcement | Auto-adjust qty + toast | FE | 1 |
| 15 | P1-GAP-16 | Payments | AR payment tunai-only | 6 payment method options | FE | 1 |
| 16 | P1-GAP-17 | Customers | No exclude-points flag | Checkbox on customer form | FE | 1 |
| 17 | P1-GAP-18 | Master | No auto-generate codes | PRD-/CST-/SUP- auto-codes | BE | 3 |
| 18 | P1-GAP-19 | Purchase | No PO → Purchase conversion | purchase-orders module + receive | BE+FE | 5 |
| 19 | P2-GAP-02 | POS | No wildcard qty | N*CODE parsing in barcode input | FE | 1 |
| 20 | P2-GAP-03 | POS | No cost price mode | "Jual Modal" checkbox (admin-only) | FE | 1 |
| 21 | P2-GAP-04 | Sales | No password-protected cancel | Supervisor password dialog | FE | 1 |
| 22 | P2-GAP-05 | Finance | No cash entry edit | `PUT /finance/cash/:id` | BE | 2 |
| 23 | P2-GAP-06 | Purchase | No purchase deletion | `DELETE /purchases/:id` + FIFO reversal | BE | 3 |
| 24 | P2-GAP-07 | Returns | No return deletion | `DELETE /returns/sales/:id` + `purchases/:id` | BE | 4 |
| 25 | P2-GAP-08 | Inventory | No stock opname endpoint | `POST /inventory/stock-opname` | BE | 2 |
| 26 | P2-GAP-09 | Inventory | No transfer confirmation | `PATCH /inventory/transfers/:id/confirm` | BE | 2 |
| 27 | P2-GAP-10 | Purchase | No last purchase price | Last price column in grid | FE | 0 |
| 28 | P2-GAP-11 | Purchase | No auto sell price preview | Calculated preview column | FE | 0 |
| 29 | P2-GAP-12 | POS | No packaging conversion | Packaging info in product search | FE | 0 |
| 30 | P2-GAP-13 | POS | No salesman requirement toggle | Settings-driven validation | FE | 1 |
| 31 | P2-GAP-14 | Payments | No giro date range filter | Date range filter on giro page | FE | 1 |

### Phase 13 — VB6 Deviation Fixes (26 items)

| # | ID | Category | Deviation | Resolution | BE/FE | Tests |
|---|-----|----------|-----------|------------|-------|-------|
| 1 | D-04 | Inventory | Stock reconciliation missing `is_validated=false` | Added filter to SUM(remaining) query | BE | 2 |
| 2 | D-05 | Inventory | Service item FIFO guard in returns | `if (product.isService) continue` guard | BE | 1 |
| 3 | D-06 | Inventory | Adjustment createExpense defaults OFF | Changed default to `true` | BE | 1 |
| 4 | D-08 | Sales | Invoice number collision (no retry) | FOR UPDATE lock + retry loop (max 3) | BE | 2 |
| 5 | D-10 | Settings | `zero_transaction` not seeded | Added to seed (total 83) | BE | 0 |
| 6 | D-11 | Sales | FIFO reversal sort missing secondary | `orderBy: [{ createdAt: 'asc' }, { quantity: 'desc' }]` | BE | 1 |
| 7 | D-12 | Reports | Daily summary missing breakdown | Added cashSales/transferSales/cardSales | BE | 2 |
| 8 | D-13 | Reports | Salesman report missing detail | `?detail=true` query param | BE | 2 |
| 9 | D-14 | Sales | Notes no length cap | `.slice(0, 100)` truncation | BE+FE | 2 |
| 10 | D-15 | Reports | Voided invoices not verified | Verified working (Phase 12 endpoint) | BE | 1 |
| 11 | D-16 | POS | Credit limit doesn't subtract DP | `(grandTotal - dp) + currentOa > creditLimit` | FE | 1 |
| 12 | D-17 | POS | DP >= total FE validation missing | Toast error + block save | FE | 1 |
| 13 | D-18 | POS | Card number format validation | Regex `/^\d{4,}$/` check | FE | 1 |
| 14 | D-19 | POS | Default kredit due date missing | `dueDate = today + 30 days` | FE | 1 |
| 15 | D-20 | Products | Margin auto-calc missing | `((sellPrice1 - costPrice) / costPrice * 100)%` | FE | 1 |
| 16 | D-21 | Reports | Voided invoices FE page | `/reports/voided-invoices` page | FE | 2 |
| 17 | D-22 | Sales | Promo auto-apply dead code | `applyPromotions()` wired into sales create | BE | 5 |
| 18 | D-23 | Printing | Receipt missing customer address | Added `customer.address` below name | FE | 1 |
| 19 | D-24 | Printing | Receipt missing footer notes | Note1/Note2 from settings | FE | 1 |
| 20 | D-25 | Printing | Receipt missing point balance | Show `Poin: {points}` | FE | 1 |
| 21 | D-26 | Printing | No return receipt template | `return-receipt.tsx` component | FE | 2 |
| 22 | D-27 | Printing | No delivery note mode | `delivery-note.tsx` component | FE | 2 |
| 23 | D-28 | Settings | Receipt settings not seeded | +4 receipt settings | BE | 0 |
| 24 | D-30 | Inventory | Stock opname FE page missing | `/inventory/stock-opname` page | FE | 2 |
| 25 | D-31 | Reports | CSV export not wired | `csv-export.ts` utility + all report pages | FE | 2 |
| 26 | D-32 | Sidebar | Stock opname link missing | Added under Inventori | FE | 0 |

### Phase 13.5 — Final Deviation Fixes (5 items)

| # | ID | Category | Deviation | Resolution | BE/FE | Tests |
|---|-----|----------|-----------|------------|-------|-------|
| 1 | DEV-005 | Returns | No `deductPoints` flag | Boolean on DTO, skip point reversal when false | BE+FE | 2 |
| 2 | DEV-008 | Sales | PIUTANG/NOTA service costPrice wrong | Service items named PIUTANG/NOTA use sellPrice as costPrice | BE | 2 |
| 3 | DEV-009 | Sales | No `operatorCommission` field | Decimal field on SaleHeader, stored on create | BE | 2 |
| 4 | DEV-010 | Returns | Non-invoice return accepts service items | BadRequestException for `isService` products | BE | 1 |
| 5 | DEV-013 | Products | No `isPriceLocked` enforcement | Force price resolution even with DTO override | BE+FE | 2 |

### Remaining Deviations (Deferred)

| # | Item | Category | Reason Deferred |
|---|------|----------|-----------------|
| 1 | Partial koreksi (line-item edit) | Sales | Full reversal+recreate already works |
| 2 | Banker's rounding vs ROUND_HALF_UP | Sales | Minimal impact, VB6 also inconsistent |
| 3 | PKP tax report | Reports | Regulatory — needs tax consultant input |
| 4 | Customer x Product cross report | Reports | Low priority, can aggregate from existing data |
| 5 | Profit multiplier display | Reports | Admin-only cosmetic |
| 6 | Promo bulk edit UI | Promos | CRUD exists, bulk edit is enhancement |
| 7 | Profit-based point calc UI | Loyalty | Points system works, edge case |
| 8 | Scanner mode on/off toggle | POS | Core barcode works, just lacks settings toggle |
| 9 | Collection detail report | Reports | Partly covered by AR aging |
| 10 | Stock transfer report | Reports | Low priority |
| 11 | Cashier deposit report | Reports | Low priority |
| 12 | Loading manifest | Reports | Distributor-specific |
| 13 | Annual P&L report | Reports | Monthly exists, annual is enhancement |

### Deviation Statistics

| Phase | Items Fixed | BE Tests Added | FE Tests Added | Total Tests After |
|-------|-----------|----------------|----------------|-------------------|
| Phase 9 | 31 | +30 | +12 | BE: 463, FE: 337 |
| Phase 10 | 9 | +20 | +28 | BE: 483, FE: 365 |
| Phase 11+12 | 35 | +43 | +54 | BE: 526, FE: 419 |
| Phase 13 | 26 | +31 | +30 | BE: 557, FE: 449 |
| Phase 13.5 | 5 | +15 | +7 | BE: 572, FE: 456 |
| **Total** | **106** | **+139** | **+131** | **BE: 572, FE: 456** |
