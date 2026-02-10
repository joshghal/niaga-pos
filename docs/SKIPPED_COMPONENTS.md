# Skipped & N/A Components — VB6 → NestJS Migration

> Documents every VB6 component intentionally excluded from the modern web migration, with full rationale, original source analysis, and modern alternatives.

---

## Summary

| # | VB6 Component | Category | Reason |
|---|--------------|----------|--------|
| 1 | FrmSerial.frm | SKIP | Desktop licensing → SaaS model |
| 2 | FrmSplash.frm | SKIP | Splash screen unnecessary in web |
| 3 | FrmOrder.frm + MdlOrder.bas | N/A | Optical/eyewear-specific orders (FrmPemesanan reorder part → Phase 4.13 ReorderModule) |
| 4 | FrmRefresh.frm | SKIP | MS Access repair → PostgreSQL native |
| 5 | FrmOnline.frm | SKIP | Winsock comm replaced by HTTP |
| 6 | FrmGambar.frm | SKIP | Product images deferred |
| 7 | Encrypt.bas | N/A | Custom cipher replaced by bcrypt + HTTPS |
| 8 | GIF.cls | N/A | GIF export not needed |
| 9 | Effects.bas | N/A | Window animations → CSS transitions |
| 10 | FrmlapPemesanan.frm | DONE | Reorder history report → Phase 4.13 `GET /api/reorder/history` |
| 11 | ~34 cosmetic feature flags | DEFERRED | UI toggles, frontend-only |

---

## 1. FrmSerial.frm — Software Activation / Licensing

### What It Does

First form loaded on application startup. Implements a **challenge-response licensing** system between vendor (Centraldata) and client.

**Two modes:**
- **Demo/Trial**: 30-day free trial tracked via `kos.Bar` date field
- **Full Version**: Requires authorization code exchange with vendor

### Algorithm

```
Random Code (16 digits):  3890  1097  7204  0072
Extract positions:         2nd   4th   3rd   1st   → "8700" (key)

Auth Code (16 digits):    8___  7___  0___  0___
Extract positions:         1st   1st   1st   1st   → "8700" (answer)

Valid if: key == answer
Pattern: always 2-4-3-1 (static, never changes)
```

Persistence: `c:\windows\rdmcod.log` + `c:\windows\autcod.log` store codes for subsequent launches.

### Key Fields

| Table/File | Field | Purpose |
|-----------|-------|---------|
| Setting | Serial_Number | Encrypted with key "sa", prefix "CD" = full version |
| kos | Bar | Trial expiry date (dd/mm/yyyy) |
| c:\windows\rdmcod.log | 16-digit string | Random challenge code |
| c:\windows\autcod.log | 16-digit string | Authorization response code |

### VB6 Source Reference

| Location | Function |
|---------|---------|
| FrmSerial.frm:338-349 | `Serial()` — generate 4 random codes |
| FrmSerial.frm:355-501 | `Form_Load()` — main flow + persistent verification |
| FrmSerial.frm:503-561 | `JMButton1_Click()` — validate authorization code |

### Why Skipped

1. **Desktop-only mechanism**: Relies on Windows file system (`c:\windows\*.log`) for persistence
2. **Weak security**: Static pattern (2-4-3-1), only 10,000 combinations, no server validation, client-side only
3. **SaaS model**: Modern web apps use JWT tokens, subscription management (Stripe), OAuth2 — not challenge-response codes
4. **No runtime equivalent needed**: The NestJS `AuthModule` with JWT + bcrypt + 6-role RBAC provides modern authentication and authorization

### Modern Alternative

- **Authentication**: `POST /api/auth/login` with JWT (15min access + 7d refresh in Redis)
- **Authorization**: Role-based access (6 roles) + per-user permission overrides
- **Subscription**: Can be added via Stripe/Paddle if commercial licensing is needed later

---

## 2. FrmSplash.frm — Splash Screen

### What It Does

Displays a loading splash screen with company logo during application initialization (database connection, loading settings, etc.).

### Why Skipped

1. **Web apps don't need splash screens**: The browser handles loading states natively
2. **No business logic**: Pure UI decoration with no data access
3. **Modern alternative**: Next.js `loading.tsx` provides skeleton/spinner during page loads automatically

---

## 3. FrmOrder.frm + MdlOrder.bas — Optical Prescription Orders (N/A)

> **Note:** FrmPemesanan.frm (reorder suggestions) was originally grouped here but has been **implemented in Phase 4.13** as the `ReorderModule` with 5 endpoints. See `apps/api/src/modules/reorder/`. FrmlapPemesanan.frm (order history report) is implemented as `GET /api/reorder/history`.

### What It Does

**FrmOrder.frm + MdlOrder.bas — Optical Prescription Orders**
**100% domain-specific to eyewear/optical shops.** Manages eyeglass lens orders with medical prescription data.

### Key Fields (Eyewear-Specific)

```sql
[Order] (
  No_Pesanan,          -- Order number
  Tgl_Pesan,           -- Order date
  Tgl_Selesai,         -- Completion date
  Kode_Frame,          -- Frame product code
  No_Resep,            -- Prescription number

  -- LEFT EYE (OS - Oculus Sinister)
  Kode_Lensa_OS,       -- Lens code
  Lensa_OS_Sph,        -- Sphere power
  Lensa_OS_Cyl,        -- Cylinder power
  Lensa_OS_Ax,         -- Axis angle (0-180°)

  -- RIGHT EYE (OD - Oculus Dexter)
  Kode_Lensa_OD,       -- Lens code
  Lensa_OD_Sph,        -- Sphere power
  Lensa_OD_Cyl,        -- Cylinder power
  Lensa_OD_Ax,         -- Axis angle (0-180°)

  MADD,                -- Addition (bifocal/progressive)
  DIAMETER,            -- Contact lens diameter
  Kode_pelanggan,      -- Customer FK
  Operator             -- Logged-in user
)
```

### VB6 Source Reference

| Location | Function |
|---------|---------|
| MdlOrder.bas (139 LOC) | Order save/update/delete logic |
| FrmOrder.frm | Order entry form with prescription fields |
| FrmPemesanan.frm | Purchase reorder suggestion generator |

### Why N/A

1. **Optical vertical add-on**: The OS/OD Sph/Cyl/Axis fields are 100% eyewear-specific — not part of general wholesale/retail POS
2. **Medical compliance**: Prescription tracking requires specific regulatory handling not scoped for general POS migration
3. **No equivalent in modern schema**: None of the eyewear fields exist in the Prisma schema (and shouldn't — they're domain-specific)
4. **Reorder suggestions covered elsewhere**: The `GET /api/reports/inventory/stock-valuation` endpoint provides stock level visibility for manual reorder decisions

### If Needed Later

If optical functionality is required in a future phase:
- Create a new `OpticalOrdersModule` with dedicated Prisma models
- Add `OD/OS` prescription fields to a new `OpticalOrder` model
- Build a dedicated `/optical-orders` page in the frontend
- This would be a vertical extension, not a core POS feature

---

## 4. FrmRefresh.frm — Data Verification & Repair Utility

### What It Does

A **database maintenance/repair tool** that runs 28 distinct integrity checks on the MS Access database, fixing accumulated data quality issues:

| # | Check | What It Fixes |
|---|-------|--------------|
| 1 | Supplier totals | Recalculates `Nilai_Pembelian`, `Nilai_Hutang` from transaction sums |
| 2 | Customer totals | Recalculates `Nilai_Penjualan`, `Nilai_Piutang`, `Poin` |
| 3 | FIFO correction | Sets `Pembelian_Detil.Sisa = 0` where negative; caps `Jumlah_Retur` to `Jumlah_Beli` |
| 4 | Orphaned items | Detects sales in `Penjualan` with missing `Penjualan_Detil` → reconstructs via FIFO |
| 5 | Lost transactions | Finds `Penjualan_Umum` with no `Penjualan_Detil` → inserts dummy `KOREKSI` records |
| 6 | Cash register gaps | Finds `Type='Tunai'` sales with no KAS entry → inserts missing cash-in records |
| 7 | Stock reconciliation | Compares calculated stock vs `Stock_Aktual` → inserts `BY SYSTEM` adjustment |
| 8 | Margin recalculation | Updates `Barang.Margin`, `Harga_Modal` from weighted average FIFO cost |
| 9 | Packaging cleanup | Clears `Kode_Kemasan` if referenced product doesn't exist |
| 10 | Alias cleanup | Deletes `DataAlias` for deleted products |
| 11 | PPN propagation | Sets `Pembelian_Detil.PPN_Asal = PPN` for all purchases |
| 12 | CompactRepair | MS Access `.mdb` database compaction (JRO.JetEngine) |

Also includes **Backup** (copy Master.mdb to Setting.Path) and **Restore** (overwrite Data/Master.mdb from backup).

### VB6 Source Reference

| Location | Function |
|---------|---------|
| FrmRefresh.frm (780+ LOC) | All 28 verification checks + backup/restore |
| FrmRefresh.CmdTampilkan_Click() | Main entry point — runs all checks sequentially |
| FrmRefresh lines 770-780 | JRO.JetEngine compact/repair (Access-specific) |

### Why Skipped

1. **Modern RDBMS prevents these issues**:
   - **Foreign keys** prevent orphaned records (CASCADE delete/restrict)
   - **Database transactions** prevent partial writes (ACID compliance)
   - **CHECK constraints** prevent negative FIFO remaining
   - **Triggers/service logic** ensure kas entries always accompany transactions
2. **Built-in NestJS equivalents**:
   - SUM-based AR/AP recalculation runs after every transaction (`recalculateCustomerAr()`, `recalculateSupplierAp()`)
   - E1 stock reconciliation (`product.stockActual = SUM(remaining)`) runs after every FIFO operation
   - Packaging cleanup on product soft-delete already implemented
3. **PostgreSQL native tools**:
   - **Backup**: `pg_dump` / `pg_restore` (configured in Docker Compose)
   - **Compaction**: PostgreSQL auto-VACUUM handles this automatically
   - **Integrity**: `pg_catalog` system tables + constraint violations caught at write time
4. **MS Access artifacts**: Most issues this tool fixes are caused by MS Access limitations (no FK constraints, no transactions, file-locking issues with concurrent access)

### Modern Alternative

| VB6 Function | NestJS Equivalent |
|-------------|------------------|
| Recalculate totals | SUM-based recalculation in every service method |
| FIFO correction | `consumeFifo()` / `reverseFifo()` with E1 reconciliation |
| Cash register gaps | Auto kas posting in `FinanceService.createCashEntryInTx()` |
| Stock reconciliation | `product.stockActual = SUM(purchaseDetails.remaining)` |
| Compact/Repair | PostgreSQL auto-VACUUM + `pg_dump` for backup |

---

## 5. FrmOnline.frm — Digital Payment / Winsock Communication

### What It Does

**Two interpretations from the VB6 source:**

#### A. Simple CRUD for digital payment methods
A lookup table (`Data_Online`) for digital payment types (GoPay, OVO, DANA, etc.) with only 2 fields:
```sql
Data_Online (Kode VARCHAR(2), Deskripsi VARCHAR(11))
```

#### B. Winsock network communication
Uses VB6 `Winsock` control for direct TCP/IP communication (multi-branch data sync).

### Why Skipped

1. **Insufficient payment design**: 2 fields (code + description) cannot support modern payment integrations that require API credentials, callback URLs, transaction tracking, fee calculation, and settlement batches
2. **Winsock obsolete**: Direct TCP sockets replaced by HTTP/REST APIs and WebSocket for real-time communication
3. **Payment types handled differently**: The NestJS system uses a `PaymentType` enum (`tunai`, `kredit`, `credit_card`, `debit_card`, `transfer`) — extensible via settings when payment gateway integration is added later
4. **Modern alternative**: Payment gateway (Midtrans, Xendit, etc.) integration would be a Phase 6+ feature with proper webhook handling, not a simple lookup table

---

## 6. FrmGambar.frm — Product Image Preview

### What It Does

Displays product images from the file system. Uses VB6 `PictureBox` control to load image files associated with products.

### Why Skipped

1. **No business logic**: Pure UI with no database interaction beyond reading an image path
2. **Web native**: Modern browsers handle image display natively via `<img>` tags
3. **Deferred**: Product image upload/display can be added when a file storage solution (S3, Cloudinary) is configured
4. **Frontend concern**: When implemented, it will be a Next.js component with image optimization (`next/image`)

---

## 7. Encrypt.bas — Custom Symmetric Cipher

### What It Does

Custom encryption/decryption module using key `"sa"` (hardcoded). Used to encrypt company information (`Nama_Perusahaan`, `Alamat`, `Kota`, `Telepon`) in the Setting table.

### Algorithm (282 LOC)

```
Encrypt(plaintext, key="sa"):
  1. Convert key chars to ASCII values (encKEY array)
  2. Math accumulator: add/subtract key values based on position comparison
  3. For each plaintext char: ASCII + Math → encrypted number
  4. Convert encrypted numbers to pseudo-letters (subtract 100 for char range)
  5. Return mixed alphanumeric string

Decrypt(ciphertext, key="sa"):
  1. Reverse the char-to-number conversion (add 100 back)
  2. Parse 3-digit groups from result
  3. For each group: subtract Math accumulator → original ASCII
  4. Return plaintext
```

### Key Fields

| Caller | Usage |
|--------|-------|
| Frmlogin.Form_Load | Decrypt company name/address for global vars |
| FrmConfig | Encrypt company name/address when saving settings |
| FrmSerial | Decrypt Serial_Number to check "CD" prefix |

### Why N/A

1. **Security by obscurity**: Custom crypto is inherently weak — industry standard is AES-256-GCM for data at rest
2. **No use case in web app**: Company settings (`company_name`, `company_address`) don't need encryption — they're stored in PostgreSQL with proper access control (RBAC) and transmitted over HTTPS (TLS)
3. **Password handling upgraded**: VB6 `ClsMD5.cls` (MD5 hashing) replaced by `bcrypt` with 12 rounds — industry standard
4. **License validation obsolete**: `Serial_Number` decryption no longer needed (see FrmSerial above)
5. **284 LOC replaced by 0 LOC**: Modern crypto handled by Node.js `crypto` module if ever needed (1-2 lines vs 284)

### Modern Alternative

| VB6 | NestJS |
|-----|--------|
| `Encrypt(companyName, "sa")` | Plaintext in DB + RBAC + HTTPS |
| `ClsMD5.MD5Hash(password)` | `bcrypt.hash(password, 12)` |
| `Decrypt(serialNumber, "sa")` | N/A (no licensing) |

---

## 8. GIF.cls — GIF Image Encoder

### What It Does

A VB6 class module (~500 LOC) that encodes bitmap data to GIF format. Used for optional image export functionality.

### Why N/A

1. **Browser native**: Modern browsers can export canvas/images via `canvas.toBlob()`, `URL.createObjectURL()`, or libraries like `html2canvas`
2. **No business requirement**: Image export is not a core POS feature
3. **500 LOC replaced by 0 LOC**: If needed, a single npm package (`sharp`, `canvas`) handles this

---

## 9. Effects.bas — Window Animation Effects

### What It Does

A 92-LOC module that provides form animation effects (slide, fade) using Windows API calls (`AnimateWindow`).

### Why N/A

1. **CSS native**: Modern web uses CSS transitions/animations (`transition`, `@keyframes`, `framer-motion`)
2. **No business logic**: Pure visual decoration
3. **Already handled**: Next.js + Tailwind CSS provides animation utilities out of the box

---

## 10. FrmlapPemesanan.frm — Order History Report (IMPLEMENTED)

### What It Does

Report form showing past reorder records with date range filtering.

### Status

**Implemented in Phase 4.13** as `GET /api/reorder/history` in the `ReorderModule`. Returns products with `orderQty > 0` within a date range, ordered by `orderDate` and product code.

---

## 11. Deferred Feature Flags (~34 cosmetic toggles)

### What They Are

VB6 `MdlPublic.bas` contains 80+ Boolean global variables controlling UI behavior. Of these, ~46 key flags have been migrated to the `Setting` table. The remaining ~34 are **cosmetic/UI-only toggles** that don't require backend logic:

### Migrated (46 — in Setting table)

```
company_name, company_address, company_phone, company_city, company_tax_id, company_logo
prefix_sale_invoice, prefix_return_note, default_tax_pct, default_discount_pct
enable_credit_limit, enable_commission, enable_giro, enable_conversion
enable_4tier_discount, enable_promo, enable_deposit
allow_date_change, require_customer, show_cost_in_reports
auto_backup_enabled, backup_path, printer_port, display_type
invoice_type, thermal_width, currency_symbol, default_payment_type
points_per_currency, points_min_redeem, include_tax_in_cost, group_pricing_enabled
... (46 total)
```

### Deferred (frontend-only — no backend logic needed)

| VB6 Flag | Purpose | Why Deferred |
|----------|---------|-------------|
| bTampilStok | Show stock column in POS grid | Frontend display toggle |
| bTampilHarga | Show price column in grid | Frontend display toggle |
| bTampilDisc | Show discount column | Frontend display toggle |
| bTampilPPN | Show tax column | Frontend display toggle |
| bTampilKomisi | Show commission column | Frontend display toggle |
| bCetakOtomatis | Auto-print after save | Frontend workflow |
| bCetakPreview | Print preview before output | Frontend workflow |
| bExportExcel | Export to Excel | Frontend feature |
| bExportPDF | Export to PDF | Frontend feature |
| bDesimal | Allow decimal quantities | Frontend input validation |
| bRetail | Retail mode (vs wholesale) | Frontend layout switch |
| bCutter | Auto-cut thermal paper | Hardware-specific |
| bScanner | Barcode scanner connected | Hardware-specific |
| bCari | Search mode active | Frontend UX state |
| bProtek | Data protection mode | Frontend read-only mode |
| bLogActivity | Log user activities | Can add later if needed |
| bAuditTrail | Track data changes | Prisma middleware candidate |
| bEmailLaporan | Email reports | External service integration |
| bSMSNotifikasi | SMS notifications | External service integration |
| bInternet | Internet connection available | Web app = always online |
| bOnlineBackup | Cloud backup | DevOps concern, not app logic |
| bSinkronisasi | Multi-branch sync | Phase 6+ (multi-tenant) |
| bMultiOperator | Multi-user concurrent | Web app = always multi-user |
| bDiscHeader | Header-level discount | VB6 only has item-level (confirmed) |
| bPPNHeader | Header-level tax | VB6 only has item-level (confirmed) |
| bDiskripsi | Show product description | Frontend display toggle |
| bKeterangan | Allow transaction notes | Already implemented (notes field) |
| bValidasiStok | Validate stock before sale | Already enforced in FIFO |
| bStokMinus | Allow negative stock | Already enforced (FIFO throws error) |
| bRetur | Enable return transactions | Already implemented |
| bTransferBarang | Enable transfer feature | Already implemented |
| bPenyesuaianStok | Enable stock adjustment | Already implemented |
| bReturBatasan | Time limit for returns | Can add as setting if needed |
| bLaporanDetail/bLaporanRingkas | Report detail level | Frontend display option |

### Implementation Path

These flags will be consumed by the frontend when their respective pages are built:
1. Read all settings via `GET /api/settings` on app load
2. Store in Zustand global state
3. Conditionally render columns/features based on flag values
4. No backend changes needed — the `Setting` table + `GET /api/settings` endpoint already supports arbitrary key-value pairs

---

## Decision Matrix

| Decision | Rationale | Reversible? |
|---------|-----------|-------------|
| Skip licensing (FrmSerial) | SaaS model, JWT auth replaces | Yes — can add subscription layer |
| Skip optical orders (MdlOrder) | Domain-specific vertical | Yes — can add OpticalOrdersModule |
| Skip DB repair (FrmRefresh) | PostgreSQL prevents issues | Yes — can add admin health-check endpoint |
| Skip custom crypto (Encrypt.bas) | bcrypt + HTTPS superior | N/A — security upgrade |
| Defer 34 feature flags | Frontend-only, no backend impact | Yes — add to Setting table when needed |
| Skip Winsock (FrmOnline) | HTTP/WebSocket replaces | Yes — add payment gateway in Phase 6+ |

All decisions are reversible and can be implemented as extensions without modifying existing code.
