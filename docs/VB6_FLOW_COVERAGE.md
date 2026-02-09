# VB6 Flow Coverage — Complete Migration Status

> Last updated: 2026-02-09
> Backend test count: 334 E2E tests passing
> Phase: 4.10 Complete — All business logic migrated

---

## 1. Overview

This document maps every VB6 form, module, and database table to the NestJS backend implementation. It serves as the single source of truth for understanding what has been migrated, what is pending (Phase 5: Reports & Frontend), and what is intentionally skipped.

### Migration Stats

| Metric | Count |
|--------|-------|
| VB6 Forms (total) | 66 |
| VB6 Forms — business logic | 25 |
| VB6 Forms — reports (read-only) | 15 |
| VB6 Forms — UI/utility (no backend) | 14 |
| VB6 Forms — unused/legacy | 12 |
| NestJS Modules | 14 active |
| NestJS Endpoints | 98 |
| NestJS Service LOC | ~8,332 |
| E2E Tests | 334 |
| MDB Tables (total) | 43 |
| MDB Tables with data | 22 |

---

## 2. Transaction Forms (Core Business Logic)

### 2.1 Sales — FrmPenjualan + MdlPenjualan.bas

**VB6 Flow:**
1. User selects payment type (Tunai/Kredit/Card/Transfer)
2. Adds items to grid (barcode scan or manual entry)
3. Price resolved from customer's `Level_Harga` + quantity breakpoints
4. System applies customer `Disc` (default discount)
5. For kredit: validates credit limit, sets due date, accepts DP
6. On save: inserts `Penjualan_Umum` + `Penjualan_Detil` + `Penjualan`
7. FIFO: consumes `Pembelian_Detil.Sisa` (oldest first), records `No_Faktur_Beli` per line
8. Updates `Barang.Stock_Aktual` = SUM(Sisa) from FIFO
9. Updates `Barang.Harga_Modal` = weighted average cost
10. Creates `Kas` masuk entry (tunai only, or kredit DP if > 0)
11. Updates `Pelanggan.Nilai_Penjualan` + `Nilai_Piutang` (kredit)
12. Calculates commission from `Sales.Komisi` rate
13. Awards loyalty points (if enabled, not UMUM, not promo)

**MDB Evidence:** 31,782 sales (31,781 tunai + 1 kredit), 390,363 detail lines, 32,937 kas entries

**NestJS Implementation:** `sales.service.ts` (803 LOC) + `fifo.service.ts` + `price-resolver.service.ts`

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| Tunai sale + kas masuk | IMPLEMENTED | Ph 4.5 (A2) | Multiple tests |
| Kredit sale + settlement logic | IMPLEMENTED | Ph 4.5 (A1) | #P49-B2-01..04 |
| Kredit DP kas masuk | IMPLEMENTED | Ph 4.5 (A2) | Existing |
| FIFO consumption (oldest first) | IMPLEMENTED | Ph 3 | Multiple tests |
| Weighted average cost price | IMPLEMENTED | Ph 4.5 (B1) | Existing |
| Stock reconciliation SUM(remaining) | IMPLEMENTED | Ph 4.5 (E1) | Existing |
| PriceResolverService (levels + qty) | IMPLEMENTED | Ph 4.7 (B5) | #P47-B5 |
| Customer default discount | IMPLEMENTED | Ph 4.6 (B8a) | #P46-B8a |
| Commission from salesman rate | IMPLEMENTED | Ph 4.6 (B3) | #P46-B3 |
| Loyalty points on sale | IMPLEMENTED | Ph 4.5 (A3) | Existing |
| UMUM customer rules (no kredit) | IMPLEMENTED | Ph 4.5 (A5) | Existing |
| Invoice prefix (NF-) configurable | IMPLEMENTED | Ph 4.5 (A6) | Existing |
| Keterangan composition | IMPLEMENTED | Ph 4.7 (B4) | Existing |
| Packaging conversion | IMPLEMENTED | Ph 4.7 (B7) | Existing |
| Credit limit validation | IMPLEMENTED | Ph 3 | Existing |
| Card number validation | IMPLEMENTED | Ph 4.5 (C5) | Existing |

**Status: COMPLETE**

---

### 2.2 Purchases — FrmPembelian

**VB6 Flow:**
1. User enters supplier, payment type, invoice number
2. Adds items with purchase price and optional 4-tier discounts
3. For validation purchases (Check2=1): "NV-" prefix, `Validasi=True`, no stock update
4. On save: inserts `Pembelian_Umum` + `Pembelian_Detil`
5. Sets `Sisa = Jumlah_Beli` (initial FIFO availability)
6. Updates `Barang.Stock_Aktual`, `Harga_Modal`, `Harga_Beli`
7. Updates `Barang.Margin` and sell prices
8. Updates `Supplier.Nilai_Pembelian` + `Nilai_Hutang` (kredit)
9. Optional kas keluar (Check1 "Potong Kas" checkbox)
10. Koreksi (edit): blocks if any FIFO batch partially sold

**MDB Evidence:** 52,606 purchases, 59,453 detail lines, 0 kas entries for purchases

**NestJS Implementation:** `purchases.service.ts` (861 LOC) + `packaging.service.ts`

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| Purchase create + FIFO batch | IMPLEMENTED | Ph 3 | Multiple tests |
| 4-tier discounts | IMPLEMENTED | Ph 3 | Existing |
| Weighted average cost | IMPLEMENTED | Ph 4.5 (B1) | Existing |
| Margin + sell price cascade | IMPLEMENTED | Ph 4.5 (B2) | Existing |
| Packaging cascade (parent update) | IMPLEMENTED | Ph 4.7 (B7) | #P47-B7 |
| Packaging margin preserve | IMPLEMENTED | Ph 4.9 (B1) | #P49-B1-04 |
| Supplier AP recalculation (SUM) | IMPLEMENTED | Ph 4.7 (B1) | Existing |
| Price levels 2-5 update | IMPLEMENTED | Ph 4.8 (B1) | Existing |
| Auto invoice numbering | IMPLEMENTED | Ph 4.8 (B1) | Existing |
| Kredit DP kas keluar | IMPLEMENTED | Ph 4.8 (B1) | Existing |
| Optional kas entry (createKasEntry) | IMPLEMENTED | Ph 4.7 (B3) | Existing |
| Koreksi (update) with FIFO check | IMPLEMENTED | Ph 3 | Existing |
| Koreksi deletes old kas entries | IMPLEMENTED | Ph 4.9 (B3) | #P49-B3-04 |
| isValidated workflow (PUR-09) | IMPLEMENTED | Ph 4.6 (B8b) | Existing |
| "NV-" prefix for validation only | IMPLEMENTED | Ph 4.10 | #P410-06 |
| Validation purchase skips stock | IMPLEMENTED | Ph 4.10 | #P410-07 |

**Status: COMPLETE**

---

### 2.3 Sale Returns — FrmReturPenjualan + MdlReturJual.bas

**VB6 Flow:**
1. Invoice-based return: enter original invoice number, select items to return
2. Non-invoice return: enter customer + items directly
3. Date validation: returnDate cannot be future, cannot be before sale date
4. FIFO reversal: creates new `Pembelian_Detil` batch (restocking)
5. For tunai sales: creates `Kas` keluar (refund)
6. For kredit sales: reduces `Pelanggan.Nilai_Piutang` (no kas)
7. Updates `Penjualan_Umum.Nilai_Penjualan` and `Total_Penjualan`
8. Overpayment refund: if kredit return causes overpaid, refund via kas
9. Non-invoice modes: cash refund, point deduction, or deposit credit

**MDB Evidence:** 1,356 sale returns, 1,159 kas keluar entries (= tunai returns)

**NestJS Implementation:** `returns.service.ts` (1,135 LOC)

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| Invoice-based sale return | IMPLEMENTED | Ph 3 | Multiple tests |
| Non-invoice sale return | IMPLEMENTED | Ph 4.5 (D1) | Existing |
| FIFO reversal (new batch) | IMPLEMENTED | Ph 3 | Existing |
| Kas keluar for tunai returns | IMPLEMENTED | Ph 3 | Existing |
| Kredit return → reduce AR | IMPLEMENTED | Ph 3 | Existing |
| Overpayment refund (kredit) | IMPLEMENTED | Ph 4.6 | Existing |
| Return qty tracking | IMPLEMENTED | Ph 4.6 (B2) | Existing |
| Tax in return value | IMPLEMENTED | Ph 4.6 (B2) | Existing |
| Future date rejected | IMPLEMENTED | Ph 4.9 (B3) | #P49-B3-01 |
| Before sale date rejected | IMPLEMENTED | Ph 4.9 (B3) | #P49-B3-02 |
| Non-invoice refund modes | IMPLEMENTED | Ph 4.5 (D1) | Existing |

**Status: COMPLETE**

---

### 2.4 Purchase Returns — FrmReturPembelian

**VB6 Flow:**
1. Invoice-based: enter purchase invoice, select items
2. Non-invoice: enter supplier + items directly
3. Date validation: returnDate cannot be future
4. FIFO: updates `Pembelian_Detil.Sisa` and `Jumlah_retur`
5. Updates `Supplier.Nilai_Hutang` for kredit purchases
6. Recalculates stock from FIFO sums

**MDB Evidence:** 7 purchase returns

**NestJS Implementation:** `returns.service.ts` (shared with sale returns)

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| Invoice-based purchase return | IMPLEMENTED | Ph 3 | Multiple tests |
| Non-invoice purchase return | IMPLEMENTED | Ph 4.5 (D1) | Existing |
| FIFO Sisa/Jumlah_retur update | IMPLEMENTED | Ph 3 | Existing |
| Supplier AP recalculation | IMPLEMENTED | Ph 4.7 (B1) | Existing |
| Future date rejected | IMPLEMENTED | Ph 4.9 (B3) | #P49-B3-03 |
| Stock recalculation | IMPLEMENTED | Ph 3 | Existing |

**Status: COMPLETE**

---

### 2.5 Sale Cancellation — FrmPenjualan (cancel flow)

**VB6 Flow:**
1. User selects an existing invoice to cancel
2. System records each cancelled item in `Pembatalan_Faktur`
3. Reverses FIFO (restores `Pembelian_Detil.Sisa`)
4. Deletes kas entry associated with the sale
5. Updates customer totals

**MDB Evidence:** 890 cancellation records in `Pembatalan_Faktur`

**NestJS Implementation:** `sales.service.ts` (cancel endpoint)

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| Cancel sale + FIFO reversal | IMPLEMENTED | Ph 3 | Existing |
| Delete associated kas entries | IMPLEMENTED | Ph 3 | Existing |
| Customer total recalculation | IMPLEMENTED | Ph 4.7 (B1) | Existing |
| Cancellation audit table | NOT IMPLEMENTED | — | — |

**Note:** VB6 writes cancelled items to `Pembatalan_Faktur` for audit. NestJS does not have an equivalent audit table. Deferred to Phase 5.

**Status: MOSTLY COMPLETE** (missing audit table only)

---

## 3. Payment Forms

### 3.1 AR Payments — FrmPiutang + FrmPembayaranPiutang

**VB6 Flow:**
1. Select customer → shows outstanding kredit invoices
2. Enter payment amount per invoice
3. Payment methods: cash, deposit (deducts customer deposit balance)
4. Creates `Pembayaran_Penjualan_Kredit` record
5. Creates kas masuk (unless deposit payment)
6. Flips `Pelunasan` to "Lunas" when fully paid
7. Batch settlement: settles all invoices before current month

**MDB Evidence:** 0 rows (feature unused by this store — only 1 kredit sale)

**NestJS Implementation:** `payments.service.ts` (1,199 LOC)

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| Single AR payment | IMPLEMENTED | Ph 4 | Multiple tests |
| Partial payment tracking | IMPLEMENTED | Ph 4 | Existing |
| Settlement flip to lunas | IMPLEMENTED | Ph 4 | Existing |
| Deposit as payment method | IMPLEMENTED | Ph 4.5 (C1) | Existing |
| Batch AR settlement | IMPLEMENTED | Ph 4.5 (C2) | Existing |
| Debt auto-settlement | IMPLEMENTED | Ph 4.5 (C3) | Existing |
| Outstanding = total - DP - paid | IMPLEMENTED | Ph 4.9 (B2) | #P49-B2-01..02 |
| Receipt auto-numbering (KP-) | IMPLEMENTED | Ph 4 | Existing |
| Batch creates payment records | IMPLEMENTED | Ph 4.8 (B2) | Existing |

**Status: COMPLETE**

---

### 3.2 AP Payments — FrmHutang + FrmPembayaranHutang

**VB6 Flow:**
1. Select supplier → shows outstanding kredit purchases
2. Enter payment amount
3. Optional kas keluar (Check1 "Potong Kas" checkbox)
4. Creates `Pembayaran_Pembelian_Kredit` record
5. Flips `Pelunasan` to "Lunas" when fully paid

**MDB Evidence:** 0 rows (no kredit purchases in this store)

**NestJS Implementation:** `payments.service.ts` (shared)

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| Single AP payment | IMPLEMENTED | Ph 4 | Multiple tests |
| Settlement flip to lunas | IMPLEMENTED | Ph 4 | Existing |
| Optional kas keluar (createKasEntry) | IMPLEMENTED | Ph 4.8 (B2) | Existing |
| Outstanding = total - DP - paid | IMPLEMENTED | Ph 4.9 (B2) | #P49-B2-03..04 |
| Receipt auto-numbering (KH-) | IMPLEMENTED | Ph 4 | Existing |

**Status: COMPLETE**

---

### 3.3 Giro/Cheque — FrmGiro + MdlGiro.bas

**VB6 Flow:**
1. Create giro: linked to AR or AP invoice, with due date and amount
2. Clear giro: marks as "cair" (cleared), reduces customer/supplier outstanding
3. Bounce giro: marks as "tolak" (bounced), no financial reversal
4. Due-today alert: shows giros due on current date
5. No kas entry on giro clear (confirmed from MDB data)

**MDB Evidence:** 0 rows (giro feature unused)

**NestJS Implementation:** `payments.service.ts` (shared)

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| Create receivable giro | IMPLEMENTED | Ph 4 | Existing |
| Create payable giro | IMPLEMENTED | Ph 4 | Existing |
| Clear receivable giro | IMPLEMENTED | Ph 4 | Existing |
| Clear payable giro | IMPLEMENTED | Ph 4 | Existing |
| Bounce giro | IMPLEMENTED | Ph 4 | Existing |
| Giro due-today alert | IMPLEMENTED | Ph 4.5 (F1) | Existing |
| No kas on giro clear | VERIFIED | Ph 4.6 (B8c) | Existing |
| Settlement after giro clear | IMPLEMENTED | Ph 4.6 (B5) | Existing |

**Status: COMPLETE**

---

## 4. Finance Forms

### 4.1 Cash Book — FrmKas

**VB6 Flow:**
1. Manual kas masuk/keluar entries (user-created)
2. Auto entries from sales, returns, payments (system-created)
3. Auto entries cannot be deleted (guard)
4. Displays daily summary

**MDB Evidence:** 32,937 entries (31,778 masuk from sales + 1,159 keluar from returns)

**NestJS Implementation:** `finance.service.ts` (682 LOC)

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| Manual kas masuk/keluar | IMPLEMENTED | Ph 4 | Existing |
| Auto-entry protection (no delete) | IMPLEMENTED | Ph 4 | Existing |
| Cash summary endpoint | IMPLEMENTED | Ph 4 | Existing |
| Auto-numbering (KM-/KK-) | IMPLEMENTED | Ph 4 | Existing |

**Status: COMPLETE**

---

### 4.2 Operational Expenses — FrmBiaya

**VB6 Flow:**
1. Enter expense description and amount
2. Optional kas keluar (Check1 checkbox)
3. Delete cascades to linked kas entry

**MDB Evidence:** 0 rows (unused)

**NestJS Implementation:** `finance.service.ts` (shared)

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| Create expense | IMPLEMENTED | Ph 4 | Existing |
| Optional kas entry (createKasEntry) | IMPLEMENTED | Ph 4.7 (B3) | Existing |
| Cascade delete kas entry | IMPLEMENTED | Ph 4.6 (B5) | Existing |
| hasKasEntry flag | IMPLEMENTED | Ph 4.6 (B5) | Existing |

**Status: COMPLETE**

---

### 4.3 Cashier Deposits — FrmSetoran

**VB6 Flow:**
1. Cashier submits end-of-shift cash deposit
2. Auto-numbering: ST-{YYMMDD}{seq}
3. Records operator, amount, timestamp

**MDB Evidence:** 0 rows (unused)

**NestJS Implementation:** `finance.service.ts` (shared)

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| Create cashier deposit | IMPLEMENTED | Ph 4 | Existing |
| Auto-numbering (ST-) | IMPLEMENTED | Ph 4 | Existing |

**Status: COMPLETE**

---

### 4.4 Customer Deposits — FrmDeposit

**VB6 Flow:**
1. Credit (setor): adds to customer deposit balance
2. Debit (tarik): withdraws from deposit balance (validates sufficient)
3. Optional kas masuk/keluar (Check1 checkbox)
4. Auto-numbering: DP-{YYMMDD}{seq}
5. UMUM customer blocked from deposits

**MDB Evidence:** 0 rows (unused)

**NestJS Implementation:** `finance.service.ts` (shared)

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| Deposit credit/debit | IMPLEMENTED | Ph 4 | Existing |
| Balance validation | IMPLEMENTED | Ph 4 | Existing |
| Optional kas entry | IMPLEMENTED | Ph 4.7 (B3) | Existing |
| Balance consistency check | IMPLEMENTED | Ph 4.6 (B6) | Existing |
| UMUM customer blocked | IMPLEMENTED | Ph 4.5 (A5) | Existing |
| Auto-numbering (DP-) | IMPLEMENTED | Ph 4 | Existing |

**Status: COMPLETE**

---

### 4.5 Commission Payments — FrmPembayaranKomisi

**VB6 Flow:**
1. Select salesman → shows unpaid commission
2. Enter payment amount
3. Always creates expense record
4. Optional kas keluar (Check1 checkbox)

**MDB Evidence:** 0 rows (unused)

**NestJS Implementation:** `finance.service.ts` (shared)

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| Commission payment | IMPLEMENTED | Ph 4 | Existing |
| Expense record creation | IMPLEMENTED | Ph 4 | Existing |
| Optional kas entry | IMPLEMENTED | Ph 4.6 (B5) | Existing |
| SaleHeader validation | IMPLEMENTED | Ph 4.6 | Existing |

**Status: COMPLETE**

---

## 5. Loyalty Forms

### 5.1 Point History — FrmHistoriPoin

**VB6 Flow:**
1. Points auto-awarded on qualifying sales
2. Two modes: per-item (NominalPoin) or profit-based (PoinTrans)
3. UMUM customer excluded
4. excludePoints flag per customer
5. No points on kredit (configurable)
6. Saldo table tracks running balance

**MDB Evidence:** 0 rows (unused)

**NestJS Implementation:** `loyalty.service.ts` (398 LOC)

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| Point auto-award on sale | IMPLEMENTED | Ph 4.5 (A3) | Existing |
| Per-item mode | IMPLEMENTED | Ph 4 | Existing |
| Profit-based mode | IMPLEMENTED | Ph 4 | Existing |
| UMUM excluded | IMPLEMENTED | Ph 4.5 (A5) | Existing |
| excludePoints flag | IMPLEMENTED | Ph 4.6 | Existing |
| No points on kredit | IMPLEMENTED | Ph 4 | Existing |
| Balance auto-create | IMPLEMENTED | Ph 4 | Existing |

**Status: COMPLETE**

---

### 5.2 Point Redemption — FrmPenukaran

**VB6 Flow:**
1. Customer redeems points for rewards
2. Validates sufficient point balance
3. Auto-numbering: TP-{YYMMDD}{seq}
4. Records balanceBefore/After

**MDB Evidence:** 0 rows (unused)

**NestJS Implementation:** `loyalty.service.ts` (shared)

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| Point redemption | IMPLEMENTED | Ph 4 | Existing |
| Balance validation | IMPLEMENTED | Ph 4 | Existing |
| Cancel redemption | IMPLEMENTED | Ph 4 | Existing |
| balanceBefore/After | IMPLEMENTED | Ph 4.6 (B6) | Existing |

**Status: COMPLETE**

---

## 6. Master Data Forms

### 6.1 Customers — FrmPelanggan

**VB6 Flow:**
1. CRUD with code, name, address, phone, category
2. Price level assignment (Harga Jual 1-5)
3. Credit limit and credit term days
4. Default discount (max 100%)
5. UMUM (code '0000') protected from edit/delete
6. Auto-code generation (0001-9999)

**MDB Evidence:** 143 customers

**NestJS Implementation:** `customers.service.ts` (335 LOC)

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| CRUD operations | IMPLEMENTED | Ph 2 | Multiple tests |
| Price level assignment | IMPLEMENTED | Ph 2 | Existing |
| Credit limit/term | IMPLEMENTED | Ph 2 | Existing |
| Default discount | IMPLEMENTED | Ph 4.6 (B8a) | Existing |
| Discount max 100% | IMPLEMENTED | Ph 4.10 | #P410-01..02 |
| UMUM code '0000' protection | IMPLEMENTED | Ph 4.9 (B1) | #P49-B1-01..02 |
| Soft delete with AR check | IMPLEMENTED | Ph 2 | Existing |
| Auto-code generation | NOT IMPLEMENTED | — | — |

**Note:** Auto-code is a UX convenience. API accepts explicit codes from frontend.

**Status: COMPLETE** (auto-code deferred to frontend)

---

### 6.2 Suppliers — FrmPemasok

**VB6 Flow:**
1. CRUD with code, name, address, phone
2. Credit term days, PKP flag
3. Delete blocked if has purchase history or outstanding AP

**MDB Evidence:** 7 suppliers

**NestJS Implementation:** `suppliers.service.ts` (274 LOC)

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| CRUD operations | IMPLEMENTED | Ph 2 | Multiple tests |
| Delete — purchase history check | IMPLEMENTED | Ph 4.9 (B1) | #P49-B1-03 |
| Delete — outstanding AP check | IMPLEMENTED | Ph 2 | Existing |

**Status: COMPLETE**

---

### 6.3 Salesmen — FrmSalesman

**VB6 Flow:**
1. CRUD with code, name, commission rate
2. Commission rate max 100%
3. Delete blocked if has sale history

**MDB Evidence:** 1 salesman ("UMUM")

**NestJS Implementation:** `salesman.service.ts` (270 LOC)

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| CRUD operations | IMPLEMENTED | Ph 2 | Multiple tests |
| Commission rate max 100% | IMPLEMENTED | Ph 4.10 | #P410-03 |
| Delete — sale history check | IMPLEMENTED | Ph 4.10 | #P410-04..05 |
| Commission summary | IMPLEMENTED | Ph 2 | Existing |

**Status: COMPLETE**

---

### 6.4 Products — FrmBarang + FrmBarangDtl

**VB6 Flow:**
1. CRUD with code, name, unit, group, supplier
2. Multiple price levels (Harga_Jual 1-5 with quantity breakpoints)
3. Packaging hierarchy (parent/child via Isi_Kemasan + Kode_Kemasan)
4. Barcode aliases (DataAlias table)
5. Stock tracking (Stock_Aktual from FIFO sums)
6. Sell price validation (cannot be below cost)

**MDB Evidence:** 4,706 products, 1,723 aliases, 39 product groups

**NestJS Implementation:** `products.service.ts` (664 LOC) + `packaging.service.ts`

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| CRUD operations | IMPLEMENTED | Ph 2 | Multiple tests |
| Price levels 1-5 | IMPLEMENTED | Ph 4.8 (B1) | Existing |
| Qty breakpoint pricing | IMPLEMENTED | Ph 4.7 (B5) | Existing |
| Packaging hierarchy | IMPLEMENTED | Ph 4.5 (E2) | Existing |
| Barcode aliases | IMPLEMENTED | Ph 2 | Existing |
| Extended barcode lookup | IMPLEMENTED | Ph 4.7 (B6) | Existing |
| Stock from FIFO sums | IMPLEMENTED | Ph 4.5 (E1) | Existing |
| Sell price validation | IMPLEMENTED | Ph 4.6 (B7) | Existing |

**Status: COMPLETE**

---

### 6.5 Categories & Product Groups

**VB6 Flow:** Simple CRUD for Kategori and Kelompok_Barang tables.

**MDB Evidence:** 0 categories, 39 product groups

**NestJS Implementation:** `categories.service.ts` (293 LOC)

**Status: COMPLETE**

---

## 7. Inventory Forms

### 7.1 Stock Adjustments — FrmPenyesuaianStok

**VB6 Flow:**
1. Enter product, adjustment quantity (masuk/keluar)
2. Keluar only (stock decrease) — VB6 rejects increase
3. Optional expense creation (Check1 checkbox)
4. Updates `Barang.Stock_Aktual` via FIFO consume

**MDB Evidence:** 0 rows (unused)

**NestJS Implementation:** `inventory.service.ts` (814 LOC)

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| Stock adjustment (keluar) | IMPLEMENTED | Ph 3 | Existing |
| Reject stock increase | IMPLEMENTED | Ph 4.7 (B2) | Existing |
| FIFO consumption | IMPLEMENTED | Ph 3 | Existing |
| Optional expense creation | IMPLEMENTED | Ph 4.7 (B3) | Existing |

**Status: COMPLETE**

---

### 7.2 Stock Transfers — FrmTransfer

**VB6 Flow:**
1. Transfer stock between locations/customers
2. Creates transfer header + detail records
3. Updates FIFO (consumes from source)
4. Auto-numbering: TF-{YYMMDDNNNN}

**MDB Evidence:** 31 transfers, 269 detail lines

**NestJS Implementation:** `inventory.service.ts` (shared)

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| Create transfer | IMPLEMENTED | Ph 3 | Existing |
| Transfer detail | IMPLEMENTED | Ph 4.6 (B7) | Existing |
| FIFO consumption | IMPLEMENTED | Ph 3 | Existing |
| Destination customer resolve | IMPLEMENTED | Ph 4.7 (B4) | Existing |

**Status: COMPLETE**

---

## 8. Auth & System Forms

### 8.1 Authentication — Frmlogin + FrmPassword + FrmUserSetting

**VB6 Flow:**
1. Login with username + MD5 password
2. User levels: Admin (level=True) vs User (level=False)
3. Admin sees profit data, user sees only sales
4. Password change via FrmUbahPassword

**NestJS Implementation:** `auth.service.ts` (381 LOC) — JWT + bcrypt + 6-role RBAC

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| Login/logout | IMPLEMENTED | Ph 2 | Multiple tests |
| Password hashing (bcrypt > MD5) | IMPLEMENTED | Ph 2 | Existing |
| Role-based access (6 roles > 2) | IMPLEMENTED | Ph 2 | Existing |
| Token refresh | IMPLEMENTED | Ph 2 | Existing |

**Status: COMPLETE** (improved from VB6 — bcrypt + JWT + RBAC)

---

### 8.2 Settings — FrmConfig + Setting table

**VB6 Flow:** Single-row Setting table with 100+ columns for all system configuration.

**NestJS Implementation:** `settings.service.ts` (223 LOC) — key-value settings table

| VB6 Feature | NestJS Status | Phase Fixed | Test Coverage |
|-------------|---------------|-------------|---------------|
| Get/set settings | IMPLEMENTED | Ph 2 | Existing |
| Invoice prefix config | IMPLEMENTED | Ph 4.5 (A6) | Existing |
| Tax config | IMPLEMENTED | Ph 2 | Existing |
| Loyalty mode config | IMPLEMENTED | Ph 4 | Existing |

**Status: COMPLETE**

---

## 9. Report Forms (Phase 5 — NOT YET IMPLEMENTED)

These are read-only report generators. No business logic — they query existing data and format output.

| VB6 Form | Report Type | Tables Queried | Priority |
|----------|-------------|----------------|----------|
| FrmlapJual | Sales report | Penjualan_Umum/Detil | HIGH |
| FrmlapJualBulanan | Monthly sales | Penjualan_Umum | HIGH |
| FrmlapBeli | Purchase report | Pembelian_Umum/Detil | HIGH |
| FrmlapReturJual | Sale return report | Retur_Jual | MEDIUM |
| FrmlapReturBeli | Purchase return report | Retur_Beli | MEDIUM |
| FrmlapPembatalan | Cancellation report | Pembatalan_Faktur | MEDIUM |
| FrmlapPenyesuaian | Adjustment report | Penyesuaian | LOW |
| FrmlapRL | Profit & Loss | Multiple | HIGH |
| FrmlapRLBulanan | Monthly P&L | Multiple | HIGH |
| FrmLapDeposit | Deposit report | Deposit | LOW |
| FrmLapSetor | Cashier deposit rpt | Setoran | LOW |
| FrmLapTukar | Redemption report | Penukaran | LOW |
| FrmLapPenagihan | Collection report | Piutang | MEDIUM |
| FrmLapMuatan | Loading report | Muatan | LOW |
| FrmLapDistribusi | Distribution report | Transfer | LOW |

**VB6 Report Module:** `MdlCetak.bas` (4,129 LOC), `MdlLapJual.bas` (943 LOC), `MdlLapBeli.bas`, `MdlFont.bas` (326 LOC), `MdlTerbilang.bas`

**Status: PENDING — Phase 5**

---

## 10. UI/Utility Forms (No Backend Logic)

These forms are purely frontend concerns — no business logic to migrate.

| VB6 Form | Purpose | Backend Needed |
|----------|---------|----------------|
| FrmMenu | Main menu navigation | No — frontend routing |
| FrmSplash | Splash screen | No — frontend |
| FrmPreview | Print preview | No — frontend |
| FrmReport | Report viewer | No — frontend |
| FrmGambar | Image viewer | No — frontend |
| FrmInfo | System info dialog | No — frontend |
| FrmHarga | Price lookup display | No — API exists |
| FrmFilterBon/Brg/Data | Filter dialogs | No — query params |
| FrmMutasi | Mutation log viewer | No — read-only |
| FrmHistoriBayar | Payment history view | No — read-only |
| FrmOnline | Online sync | No — N/A |
| FrmRefresh | DB compact/refresh | No — N/A |
| FrmSerial | License validation | No — removed |

---

## 11. Unused/Legacy Forms

| VB6 Form | Purpose | MDB Rows | Decision |
|----------|---------|----------|----------|
| FrmPemesanan | Purchase orders (PDT) | 0 | SKIP — unused |
| TrfBank | Bank transfers | 0 | SKIP — unused |
| logAuto | Auto-logging | — | SKIP — utility |
| FrmInputPassword | Password prompt | — | Replaced by JWT |

---

## 12. MDB Table → NestJS Model Map

| MDB Table | Rows | Prisma Model | Status |
|-----------|------|--------------|--------|
| Penjualan_Umum | 31,782 | SaleHeader | MAPPED |
| Penjualan_Detil | 390,363 | SaleDetail | MAPPED |
| Penjualan | 306,067 | (redundant — not needed) | SKIP |
| Pembelian_Umum | 52,606 | PurchaseHeader | MAPPED |
| Pembelian_Detil | 59,453 | PurchaseDetail | MAPPED |
| Pelanggan | 143 | Customer | MAPPED |
| Supplier | 7 | Supplier | MAPPED |
| Barang | 4,706 | Product | MAPPED |
| DataAlias | 1,723 | ProductAlias | MAPPED |
| Kelompok_Barang | 39 | ProductGroup | MAPPED |
| Kategori | 0 | Category | MAPPED |
| Kas | 32,937 | CashTransaction | MAPPED |
| Retur_Jual | 1,356 | SaleReturn | MAPPED |
| Retur_Beli | 7 | PurchaseReturn | MAPPED |
| Pembatalan_Faktur | 890 | (no equivalent) | Phase 5 |
| Pembayaran_Penjualan_Kredit | 0 | ReceivablePayment | MAPPED |
| Pembayaran_Pembelian_Kredit | 0 | PayablePayment | MAPPED |
| Pembayaran_Penjualan | 0 | (merged into ReceivablePayment) | MAPPED |
| Pembayaran_Pembelian | 0 | (merged into PayablePayment) | MAPPED |
| Sales | 1 | Salesman | MAPPED |
| Saldo | 0 | PointBalance | MAPPED |
| Penukaran | 0 | PointRedemption | MAPPED |
| Deposit | 0 | CustomerDeposit | MAPPED |
| Promo | 0 | Promotion | MAPPED |
| Biaya_Operasional | 0 | OperationalExpense | MAPPED |
| Setoran | 0 | CashierDeposit | MAPPED |
| Pembayaran_Komisi_Sales | 0 | CommissionPayment | MAPPED |
| Penyesuaian | 0 | StockAdjustment | MAPPED |
| Transfer_Umum | 31 | TransferHeader | MAPPED |
| Transfer_Detil | 269 | TransferDetail | MAPPED |
| Setting | 1 | Setting | MAPPED |
| Pemakaian | 13 | User | MAPPED |
| Menu | 155 | (frontend routing) | N/A |
| Ubah_Penjualan | 0 | (sale edit audit) | N/A |
| CashFlow | 0 | (unused) | N/A |
| Kos | 1 | (label printer config) | N/A |
| MaxUser | 1 | (license limit) | N/A |
| Muatan | 0 | (loading/shipment) | N/A |
| PDT | 0 | (handheld PDA sync) | N/A |
| Photo | 0 | (product images) | N/A |
| ImportTemp | 0 | (import staging) | N/A |
| Bank | 0 | (bank accounts) | N/A |
| Data_Trf | 1 | (transfer config) | N/A |

---

## 13. Phase Summary

| Phase | Scope | Fixes | Tests Added | Total Tests |
|-------|-------|-------|-------------|-------------|
| 1 | Foundation (monorepo, schema, Docker) | — | — | — |
| 2 | Core Backend (auth + 6 CRUD modules) | — | 65 | 65 |
| 3 | Transactions (sales, purchases, returns, inventory) | — | 17 | 82 |
| 4 | Payments & Finance (AR/AP, giro, kas, deposits, loyalty) | — | 8 | 90 |
| 4.5 | Business Logic Alignment | 19 | 21 | 209 |
| 4.6 | Deviation Fixes TDD | 27 | 70 | 279 |
| 4.7 | Full VB6 Alignment TDD | 17 | 23 | 302 |
| 4.8 | Remaining Deviation Fixes | 5 | 13 | 315 |
| 4.9 | Post-Reassessment Fixes | 7 | 12 | 327 |
| 4.10 | Post-MDB-Scan Fixes | 5 | 7 | 334 |
| **5** | **Reports + Frontend** | **—** | **—** | **Pending** |

---

## 14. Known Deferred Items

| Item | Reason | Target |
|------|--------|--------|
| Pembatalan_Faktur audit table | Sale cancellation audit trail | Phase 5 |
| RET-09: isValidated field separation | Dual-purpose field (FIFO vs supervisor) | Phase 5 |
| Auto-code generation (customer/salesman) | UX convenience — frontend can implement | Phase 5 |
| Report endpoints (15 report forms) | Read-only queries, no business logic | Phase 5 |
| MdlCetak.bas print engine | 4,129 LOC print formatting | Phase 5 |
| MdlTerbilang.bas number-to-words | Indonesian terbilang for invoices | Phase 5 |
