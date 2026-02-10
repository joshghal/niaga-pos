# VB6 → NestJS Deviation Report

> Generated: 2026-02-10
> Based on: Comprehensive analysis of VB6 source code vs NestJS backend (334 E2E tests)
> Scope: Business logic deviations only (not UI/reports)

---

## Summary

| Priority | Count | Description |
|----------|-------|-------------|
| **P0 (Critical)** | 5 | Missing business logic that would cause incorrect data |
| **P1 (Important)** | 8 | Behavioral differences that may affect correctness |
| **P2 (Minor)** | 7 | Cosmetic or deferrable differences |
| **Total** | 20 | |

---

## P0 — Critical Deviations

### DEV-P0-01: "PIUTANG SEBELUMNYA" — Pay Off Old AR via New Sale

**VB6 Behavior (FrmPenjualan.frm lines 4632-4707, MdlPenjualan.bas lines 429-451):**
- VB6 has a special service item called "PIUTANG SEBELUMNYA" (Outstanding AR)
- When a customer selects this item, the system queries their unpaid kredit invoices
- The "price" of this item = SUM(Total_Penjualan) of all unpaid invoices
- On save, `LunasPiutang()` is called which:
  1. Loops through all unpaid invoices for the customer
  2. Creates `Pembayaran_Penjualan` record per invoice (receipt = new invoice number)
  3. Sets each old invoice `Pelunasan='Lunas'`
  4. Reduces `Pelanggan.Nilai_Piutang` accordingly
- This effectively allows "debt consolidation" — old debts rolled into new sale

**NestJS Behavior:**
- No equivalent mechanism exists
- AR payments are only handled through the dedicated payments endpoint (`POST /payments/receivable`)
- No concept of a service item that auto-settles old AR

**Impact:** Stores that used this feature in VB6 cannot consolidate old AR through a new sale.

**Recommendation:** Implement as a special flow in sales service, triggered when a service item with a specific code (e.g., `PIUTANG_SEBELUMNYA`) is included in the sale.

---

### DEV-P0-02: Packaging Conversion Creates Dummy Pembelian_Umum Record

**VB6 Behavior (MdlPenjualan.bas lines 453-609, AmbilStok function):**
- When stock is insufficient and packaging conversion occurs, VB6 creates:
  1. A dummy `Pembelian_Umum` with `Type = "Konversi"` and auto-generated invoice `"NK-" & DiAcak()`
  2. New `Pembelian_Detil` batches for the child product
  3. A dummy `Penjualan_Detil` with `No_Faktur_Jual = "NJT-" & DiAcak()`
- These "konversi" records are essential for audit trail and FIFO integrity

**NestJS Behavior (packaging.service.ts):**
- Creates new FIFO batches with `origin='packaging_conversion'`
- Does NOT create a PurchaseHeader record
- Does NOT create a dummy SaleDetail record

**Impact:** Audit trail difference. NestJS batches from packaging conversion have no parent PurchaseHeader, which could cause issues in reporting or data reconciliation. The `origin` field partially compensates but is not a 1:1 match.

**Recommendation:** Create a PurchaseHeader with `purchaseType='konversi'` during packaging conversion for audit trail parity.

---

### DEV-P0-03: Cashier Deposit Auto-Number Prefix Mismatch

**VB6 Behavior (FrmSetoran.frm line 458):**
- Prefix: `"NS-"` (Nomor Setoran)
- Format: `NS-{YYMMDD}{4-digit sequence}`

**NestJS Behavior (finance.service.ts):**
- Prefix: `"ST-"` (Setoran)
- Format: `ST-{YYMMDD}{4-digit sequence}`

**Impact:** If migrating data from VB6, existing setoran records will have "NS-" prefix while new ones get "ST-". This breaks the assumption of consistent numbering for lookups and reports.

**Recommendation:** Change NestJS prefix to `"NS-"` to match VB6, or add a migration step to convert existing records.

---

### DEV-P0-04: Commission Payment Auto-Number Uses 5-Digit Date

**VB6 Behavior (FrmPembayaranKomisi.frm line 557):**
- Prefix: `"KS-"`
- Date format: **5-digit** `YYMMD` (NOT 6-digit YYMMDD)
- Format: `KS-{YYMMD}{sequence}`

**NestJS Behavior:**
- Commission payments create an OperationalExpense, not a dedicated record with auto-numbering
- No `KS-` prefix auto-numbering exists

**Impact:** VB6 has a dedicated `Pembayaran_Komisi_Sales` table with its own numbering. NestJS merges this into OperationalExpense. The numbering format and the 5-digit date are lost.

**Recommendation:** If numbering fidelity matters, add a `KS-` reference number to commission expense records.

---

### DEV-P0-05: Sale Cancel Should Delete Pembayaran_Penjualan Records

**VB6 Behavior (FrmPenjualan.frm lines 6022-6049):**
- On sale cancellation, VB6 deletes:
  1. `Pembayaran_Penjualan` WHERE `No_Kwitansi = invoice` (direct payment records)
  2. `Pembayaran_Penjualan_Kredit` WHERE `No_Faktur_Jual = invoice` (giro records)
  3. `Pembayaran_Penjualan` WHERE `No_Faktur_Jual = invoice` (all remaining)
- Before deleting payments, it reverses customer `Nilai_Piutang` adjustments

**NestJS Behavior (sales.service.ts cancel):**
- Checks that no AR payments exist before allowing cancel: `Cannot cancel sale with existing payments`
- If payments exist, cancel is BLOCKED entirely

**Impact:** Behavioral difference — VB6 force-deletes payments on cancel, NestJS blocks cancel if payments exist. This means in NestJS, a kredit sale with partial payment cannot be cancelled without first manually deleting the payments.

**Recommendation:** Align with VB6 behavior: auto-delete associated AR payments and giros during cancellation, or provide a `force` flag.

---

## P1 — Important Deviations

### DEV-P1-01: Sell Price Validation on Purchase Save

**VB6 Behavior (FrmPembelian.frm lines 2948-3006):**
- For admin users only, validates that modal cost does NOT exceed any sell price level:
  - `If ModalCost > Harga_Jual` → Warning "Harga Modal Melebihi Harga Jual"
  - Checks all 6 price levels (Umum, 1-5)
- This is a WARNING, not a hard block — user can still proceed

**NestJS Behavior:**
- No such validation exists during purchase creation
- Products can have cost price > sell price without any warning

**Impact:** Users won't be warned about negative-margin products during purchase entry.

---

### DEV-P1-02: Customer Code Change Cascades to All Related Records

**VB6 Behavior (FrmPelanggan.frm lines 914-922):**
- When customer code changes, VB6 updates the code in:
  1. `Pembayaran_Penjualan.Dari`
  2. `Pembayaran_Penjualan_Kredit.Dari`
  3. `Penjualan_Detil.Pembeli`
  4. `Penjualan_Umum.Kode_Pelanggan`
  5. `Penukaran.Kode`
  6. `Retur_Jual` (customer reference)

**NestJS Behavior:**
- Customer update endpoint (`PUT /customers/:id`) updates the Customer record only
- No cascade updates to related transaction records
- Uses UUID as primary key (not mutable code), so code change doesn't break FK references

**Impact:** Low in NestJS (UUID-based FKs don't need cascade), but if `code` is used for display/reporting, old transactions will show the old code. VB6 kept it consistent.

---

### DEV-P1-03: Product Delete Cascades to Packaging References

**VB6 Behavior (FrmBarang.frm lines 2431-2432):**
- When deleting a product:
  1. Delete all `DataAlias` records for that product
  2. Clear `Kode_Kemasan=''` and `Isi_Kemasan=''` on all products referencing this product as their parent package

**NestJS Behavior:**
- Product soft-delete (sets `isActive=false`)
- Does NOT clear packaging references on child products

**Impact:** If a parent product is deactivated, child products still reference it. Packaging conversion would try to walk up to an inactive parent.

---

### DEV-P1-04: Customer Discount Precedence — Product Disc vs Customer Disc

**VB6 Behavior (FrmPenjualan.frm CekDisc lines 5076-5093):**
- If `Barang.Disc` is NOT NULL and NOT empty → use product-specific discount
- Otherwise → use customer's default discount (`Pelanggan.Disc`)
- NOT applied during koreksi (correction) mode

**NestJS Behavior (sales.service.ts):**
- Customer `defaultDiscount` applied to items with `discountPct=0` only
- No concept of product-level `Disc` field in the sales flow (Product model has no `disc` field equivalent)

**Impact:** VB6 has a per-product discount field that overrides customer discount. NestJS only has customer-level default discount. Products with specific discounts in VB6 will lose that override in NestJS.

---

### DEV-P1-05: Transfer Destination Must Be Customer with Cabang=True

**VB6 Behavior (FrmTransfer.frm line 496):**
- Transfer destinations queried from: `Pelanggan WHERE Cabang=True`
- Only customers marked as branches can receive transfers

**NestJS Behavior (inventory.service.ts):**
- Destination can be ANY customer (no branch restriction)

**Impact:** NestJS allows transfers to non-branch customers, which is more permissive than VB6.

---

### DEV-P1-06: Transfer Validates Harga_Jual >= Harga_Beli

**VB6 Behavior (FrmTransfer.frm lines 739-764):**
- For each transfer item: `Harga_Jual >= Harga_Beli` required
- Blocks save if sell price is below purchase price

**NestJS Behavior (inventory.service.ts):**
- Validates `sellPrice` level 1 > 0 for all products
- Does NOT validate sell price >= purchase price

**Impact:** Transfers with below-cost sell prices would be allowed in NestJS but blocked in VB6.

---

### DEV-P1-07: Giro Clear Validates Total_Penjualan/Pembelian Won't Go Negative

**VB6 Behavior (FrmGiro.frm lines 1049-1076, 1114-1141):**
- Before clearing an AR giro: validates `Nilai_Piutang - GiroAmount >= 0`
- Before clearing an AR giro: validates `Total_Penjualan - GiroAmount >= 0`
- If either goes negative → rollback transaction with error
- Same validations for AP giros on supplier side

**NestJS Behavior (payments.service.ts):**
- Validates `giro amount <= customer outstandingAr` (or invoice remaining)
- Does NOT explicitly validate that `Total_Penjualan` won't go negative after update

**Impact:** Edge case — if data is inconsistent (e.g., after manual DB changes), NestJS could allow a giro clear that produces negative totals.

---

### DEV-P1-08: Expense (Biaya) Delete Cascades to Kas Entry via Description Match

**VB6 Behavior (FrmBiaya.frm lines 684-689):**
- When deleting an expense with `Kas=True`:
  - Deletes matching Kas entry by exact match: `Tgl + Deskripsi + Jam + Kas`
  - Uses the SAME description text for matching

**NestJS Behavior (finance.service.ts):**
- Uses `hasKasEntry` flag on OperationalExpense
- Links to Kas entry via `referenceId` + `referenceType='expense'`
- Deletion cascade works correctly via reference link

**Impact:** None functionally — NestJS approach is actually better (explicit link vs text match). This is a pattern difference, not a bug.

---

## P2 — Minor Deviations

### DEV-P2-01: Product Has 6 Price Levels (Umum + 1-5), Not 5

**VB6 Behavior (FrmBarang.frm grid headers):**
- 6 sell price levels: `Harga_Jual` (Umum/default) + `Harga_Jual_1` through `Harga_Jual_5`
- Each with quantity breakpoints: `Jumlah_1` through `Jumlah_5`
- Customer `Level_Harga` can be "Harga Jual Umum" or "Harga Jual 1-5"

**NestJS Behavior:**
- ProductPrice table with levels 1-5
- Level 1 corresponds to Harga_Jual_1 (not Harga_Jual_Umum)
- Product.sellPrice field corresponds to Harga_Jual (Umum)

**Impact:** The mapping `Harga Jual Umum → Product.sellPrice` and `Harga Jual 1-5 → ProductPrice level 1-5` should be correct, but the price resolver needs to handle the "Umum" level by using `Product.sellPrice` directly (fallback). Verify this is the case.

---

### DEV-P2-02: Product Auto-Code Generation per Category

**VB6 Behavior (FrmBarang.frm AutoKode lines 2735-2755):**
- Format: `{Kode_Kelompok}{4-digit-sequence}` (e.g., `ELK0001`)
- Sequence per category, max 9999
- Triggered when `Kelompok` (category) is selected

**NestJS Behavior:**
- No auto-code generation — API accepts explicit codes from frontend
- Documented as "deferred to frontend"

**Impact:** Frontend must implement this if desired. Not a backend deviation per se.

---

### DEV-P2-03: Keterangan Max Length 50 Characters

**VB6 Behavior (MdlPenjualan.bas line 42-89):**
- Sale `Keterangan` truncated to 50 characters: `Left(Keterangan, 50)`

**NestJS Behavior:**
- No length limit enforced in DTO validation for `notes` field

**Impact:** Very long notes could be saved in NestJS but would have been truncated in VB6.

---

### DEV-P2-04: Config.txt File-Based Settings Not Migrated

**VB6 Behavior:**
- Printer type, port, cash drawer, POS display stored in `Config.txt` (6 lines)
- `Thermal.txt`, `T58.txt`, `Linefeed.txt`, `Page.txt` for printer config
- `Method.txt` for scanner mode
- `INV.txt`, `SJ.txt` for invoice format

**NestJS Behavior:**
- All settings in database `Setting` table (key-value store)
- Hardware-specific settings (printer, display, drawer) not yet migrated

**Impact:** Hardware configuration is frontend concern, but the settings should exist in the DB for consistency.

---

### DEV-P2-05: Salesman Field Default "0000" for Empty

**VB6 Behavior (MdlPenjualan.bas line 90):**
- `msales = IIf(DataCombo2.Text = "", "0000", Label20.Caption)`
- Empty salesman defaults to code "0000"

**NestJS Behavior:**
- Salesman is optional in CreateSaleDto
- No auto-default to a specific salesman code

**Impact:** In VB6, every sale has a salesman (defaults to UMUM/"0000"). NestJS allows null salesman.

---

### DEV-P2-06: UMUM Salesman Cannot Be Deleted

**VB6 Behavior (FrmSalesman.frm lines 1423-1425):**
- Cannot delete salesman named "UMUM" — hard block

**NestJS Behavior (salesman.service.ts):**
- Delete guard only checks for sale history
- No special protection for UMUM salesman by name/code

**Impact:** If someone deletes the UMUM salesman in NestJS, the default salesman assignment breaks.

---

### DEV-P2-07: Category Delete Guard Checks Pelanggan.Tipe

**VB6 Behavior (FrmKategori.frm lines 641-643):**
- Cannot delete category if any customer has `Tipe` matching that category code

**NestJS Behavior (categories.service.ts):**
- Delete guard checks products referencing the category
- Does NOT check customers referencing the category as their `Tipe`

**Impact:** A category used as customer type could be deleted in NestJS but not in VB6.

---

## Already Documented / Acknowledged Deviations

These items were already documented in `VB6_FLOW_COVERAGE.md` as deferred:

| Item | Status | Notes |
|------|--------|-------|
| Pembatalan_Faktur audit table | Deferred to Phase 5 | VB6 writes cancelled items to audit table |
| RET-09: isValidated field separation | Deferred to Phase 5 | Dual-purpose field |
| Report endpoints (15 forms) | Phase 5 | Read-only, no business logic |
| MdlCetak.bas print engine | Phase 5 | 4,129 LOC print formatting |
| MdlTerbilang.bas number-to-words | Phase 5 | Indonesian terbilang |
| Auto-code generation | Frontend concern | Customer/salesman codes |

---

## Verification Notes

### Rules Confirmed As Correctly Migrated

The following VB6 rules were verified as correctly implemented in NestJS:

1. **FIFO consumption** — oldest-first, `validasi=false` filter, `Sisa > 0`
2. **4-tier discount** — `price * (1-d1/100) * (1-d2/100) * (1-d3/100) * (1-d4/100)`
3. **Stock reconciliation** — `SUM(remaining) WHERE isValidated=false`
4. **Weighted average cost** — `SUM(remaining * netCost) / SUM(remaining)`
5. **Credit limit validation** — `currentAR + (total - DP) <= creditLimit`
6. **UMUM customer restrictions** — no kredit, no deposits, no points
7. **Settlement logic** — kredit: DP<total = "belum_lunas"; tunai: "lunas"
8. **Kas entry rules** — tunai=kas masuk, kredit DP>0=kas masuk, CC/DC/transfer=no kas
9. **Loyalty points** — per-item and profit modes, UMUM excluded, kredit optionally excluded
10. **Packaging conversion** — walks up parent chain, splits FIFO batches
11. **Return date validation** — cannot be future, cannot be before sale/purchase date
12. **Giro management** — create, clear, bounce, no kas on clear
13. **Batch AR settlement** — settles all invoices before current month
14. **Optional kas entries** — deposit, expense, commission, AP payment all support opt-in kas
15. **Validation purchase** — NV- prefix, isValidated=true, skip stock update
16. **Koreksi FIFO check** — blocks edit if FIFO batches partially consumed
17. **Supplier/Customer SUM-based recalculation** — after every transaction
18. **Packaging margin cascade** — parent costPrice = child/packQty, margin * 1.5 per level
19. **Non-invoice returns** — both sale and purchase, with correct FIFO handling
20. **Overpayment refund** — kredit return creates kas keluar if overpaid
