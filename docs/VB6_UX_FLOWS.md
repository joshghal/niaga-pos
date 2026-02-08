# POS GROSIR 6.0 — Complete UX Flows & Interaction Map

> Every screen, every button, every keyboard shortcut, every flow.
> Use this to replicate the exact VB6 UX in the web version.

---

## Table of Contents
1. [Application Flow (Screen Navigation)](#1-application-flow)
2. [Main Menu (FrmMenu)](#2-main-menu)
3. [POS Terminal — Sales (FrmPenjualan)](#3-pos-terminal--sales)
4. [Purchase Entry (FrmPembelian)](#4-purchase-entry)
5. [Master Data CRUD Pattern](#5-master-data-crud-pattern)
6. [Products (FrmBarang)](#6-products)
7. [Customers (FrmPelanggan)](#7-customers)
8. [Suppliers (FrmPemasok)](#8-suppliers)
9. [Salesman (FrmSalesman)](#9-salesman)
10. [Returns — Sales & Purchases](#10-returns)
11. [Payments — Piutang & Hutang](#11-payments--receivables--payables)
12. [Finance — Cash, Expenses, Deposits](#12-finance)
13. [Reports](#13-reports)
14. [Settings & User Management](#14-settings--user-management)
15. [Utility Screens](#15-utility-screens)
16. [Global Keyboard Shortcuts](#16-global-keyboard-shortcuts)
17. [Updated Frontend Phase Plan](#17-updated-frontend-phase-plan)

---

## 1. Application Flow

```
┌────────────┐     ┌────────────┐     ┌────────────┐
│ FrmSerial  │────→│ FrmLogin   │────→│ FrmMenu    │
│ (one-time) │     │ (every     │     │ (main hub) │
│            │     │  session)  │     │            │
└────────────┘     └────────────┘     └─────┬──────┘
                                            │
                   ┌────────────────────────┬┴──────────────────────┐
                   ▼                        ▼                       ▼
            ┌─────────────┐         ┌──────────────┐        ┌────────────┐
            │ Transaction │         │ Master Data  │        │ Reports    │
            │ Forms       │         │ Forms        │        │ Forms      │
            │             │         │              │        │            │
            │ Penjualan   │         │ Barang       │        │ LapJual    │
            │ Pembelian   │         │ Pelanggan    │        │ LapBeli    │
            │ ReturJual   │         │ Pemasok      │        │ LapRetur   │
            │ ReturBeli   │         │ Salesman     │        │ Mutasi     │
            │ Transfer    │         │ Kategori     │        │ LabaRugi   │
            │ Pemesanan   │         │ KelBrg       │        │ etc.       │
            │ Kas/Biaya   │         │ TrfBank      │        │            │
            └─────────────┘         └──────────────┘        └────────────┘
```

### 1.1 FrmSerial (One-Time Registration)
- **When:** First launch only (no serial file found)
- **Layout:** 4 locked code fields (Text1-4) + 4 input fields (Text5-8)
- **Flow:**
  1. System shows random 16-digit code in Text1-4
  2. User enters authorization code in Text5-8
  3. Each field auto-advances after 4 digits typed
  4. Click "OK" → validates → proceeds to login
  5. Click "Keluar" → exits app
- **Web equivalent:** License/activation page (may not be needed for SaaS)

### 1.2 FrmLogin (Every Session)
- **Layout:** User ID field, Password field (masked), OK/Exit buttons
- **Flow:**
  1. Type User ID in Text1 → name auto-fills in Label3 (real-time lookup)
  2. Press Enter → focus moves to Text2 (password)
  3. Type password → Press Enter or click OK
  4. System: MD5 hash compare against `pemakaian` table
  5. Max 3 failed attempts → app exits
  6. On success: loads 80+ settings from Setting table, opens FrmMenu
- **Scrolling animation:** Timer scrolls company name + time in title bar
- **Web equivalent:** `/login` page with real-time username lookup

### 1.3 FrmMenu (Main Hub)
- **Layout:** Full-screen maximized, toolbar at top, status bar at bottom
- **Window:** Fixed dialog, no resize/minimize/close buttons, maximized
- **Status Bar:** 4 panels — Operator name | Date | Time | Giro notifications
- **Background:** Custom image from `Background.atp`

---

## 2. Main Menu

### 2.1 Toolbar (13 Buttons with Icons)

| # | Button Label | Alt Key | Opens | Icon |
|---|---|---|---|---|
| 1 | &Supplier | Alt+S | FrmPemasok | Supplier icon |
| 2 | &Barang | Alt+B | FrmBarang | Product icon |
| 3 | Ce&tak Label | Alt+T | FrmBarangDtl | Label icon |
| 4 | Pelangga&n | Alt+N | FrmPelanggan | Customer icon |
| 5 | P&embelian | Alt+E | FrmPembelian | Purchase icon |
| 6 | L&ap Pembelian | Alt+A | FrmlapBeli | Report icon |
| 7 | Pen&jualan | Alt+J | FrmPenjualan | Sales icon |
| 8 | &Lap Penjualan | Alt+L | FrmlapJual | Report icon |
| 9 | &Kas | Alt+K | FrmKas | Cash icon |
| 10 | Biaya &Opr | Alt+O | FrmBiaya | Expense icon |
| 11 | &Hutang | Alt+H | FrmHutang | AP icon |
| 12 | &Piutang | Alt+P | FrmPiutang | AR icon |
| 13 | Konfiguras&i | Alt+I | FrmConfig | Settings icon |

**Visibility:** Each button shown/hidden per user based on `Menu` table permissions.

### 2.2 Menu Bar

#### Data Menu
| Menu Item | Shortcut | Opens |
|---|---|---|
| Kelompok Barang | Ctrl+K | FrmKelBrg |
| Data Barang | — | FrmBarang |
| Poin Promo | Ctrl+R | FrmPromo |
| Info Barang - Cetak Label | Ctrl+L | FrmBarangDtl |
| Supplier | — | FrmPemasok |
| Kategori Pelanggan | Ctrl+E | FrmKategori |
| Pelanggan | — | FrmPelanggan |
| Salesman | Ctrl+N | FrmSalesman |
| Transfer Bank | Ctrl+B | FrmTrfBank |
| Hutang | — | FrmHutang |
| Piutang | — | FrmPiutang |
| Giro/Cheque | Ctrl+G | FrmGiro |

#### Transaksi Menu
| Menu Item | Shortcut | Opens |
|---|---|---|
| Pembelian | — | FrmPembelian |
| Retur Pembelian | Ctrl+A | FrmReturPembelian |
| Transfer Barang | Ctrl+T | FrmTransfer |
| Penjualan | — | FrmPenjualan |
| Retur Penjualan | Ctrl+J | FrmReturPenjualan |
| Pemesanan | Ctrl+P | FrmPemesanan |
| Penyesuaian Stok | Ctrl+S | FrmPenyesuaianStok |
| Setoran Kasir | Ctrl+I | FrmSetoran |
| Kas | — | FrmKas |
| Biaya Operasional | — | FrmBiaya |

#### Laporan Menu (17+ Reports)
| Menu Item | Shortcut | Opens |
|---|---|---|
| Lap. Pembelian Periodik | — | FrmlapBeli |
| Lap. Retur Pembelian | Ctrl+F1 | FrmlapReturBeli |
| Lap. Penjualan Periodik | — | FrmlapJual |
| Lap. Penjualan Bulanan | Ctrl+F2 | FrmlapJualBulanan |
| Lap. Retur Penjualan | Ctrl+F3 | FrmlapReturJual |
| Lap. Pembatalan Faktur | Ctrl+F4 | FrmlapPembatalan |
| Lap. Muatan Barang | Ctrl+M | FrmLapMuatan |
| Lap. Transfer Barang | Ctrl+F | FrmLapDistribusi |
| Lap. Mutasi | Ctrl+F5 | FrmMutasi |
| Lap. Penyesuaian Stok | Ctrl+F6 | FrmlapPenyesuaian |
| Lap. Penukaran Poin | Ctrl+F7 | FrmLapTukar |
| Lap. Setoran Kasir | Shift+F8 | FrmLapSetor |
| Lap. Deposit | Ctrl+F8 | FrmLapDeposit |
| Lap. Tagihan | Ctrl+F9 | FrmLapPenagihan |
| Lap. Pembayaran Hutang | Ctrl+F11 | FrmLapPembayaranHutang |
| Lap. Pembayaran Piutang | Ctrl+F12 | FrmLapPembayaranPiutang |
| Lap. Laba-Rugi Bulanan | Shift+F12 | FrmlapRLBulanan |

#### Pengaturan Menu
| Menu Item | Shortcut | Opens |
|---|---|---|
| Data Pengguna | Ctrl+D | frmUser |
| Hak Akses | Ctrl+H | FrmHakAkses |
| Ganti Password | Ctrl+W | FrmGantiPassword |
| Konfigurasi | — | FrmConfig |
| Refresh Data | — | FrmRefresh |
| BackUp Data | — | File copy dialog |
| Restore Data | — | File copy dialog |

#### Keluar Menu
| Menu Item | Action |
|---|---|
| LogOff | Unload all forms → FrmLogin |
| Ya (Exit) | End application |

### 2.3 Timers (Background Processes)

| Timer | Interval | Purpose |
|---|---|---|
| Timer1 | 100ms | Scrolling title bar text animation |
| Timer2 | 100ms | Auto-lock idle detection (keyboard/mouse check) |
| Timer3 | 100ms | Idle timeout trigger → shows logAuto lock screen |
| Timer4 | 100ms | Scrolling giro maturity notifications in status bar |
| Timer5 | 100ms | Auto-backup on schedule |
| Timer6 | 100ms | Customer display refresh (Epson/IBM/Posiflex pole display) |

**Web equivalent:**
- Timer1 → CSS animation or no equivalent (not needed in web)
- Timer2/3 → `useIdleTimer` hook → auto-lock after configurable minutes
- Timer4 → WebSocket push for due giro notifications
- Timer5 → Server-side cron (pg_dump)
- Timer6 → Not needed (no pole display in web POS)

---

## 3. POS Terminal — Sales (FrmPenjualan)

This is the **most critical screen** — 6,125+ lines of VB6 code, 228KB.

### 3.1 Screen Layout

```
┌─────────────────────────────────────────────────────────────────┐
│ [Faktur: INV-240101-001]  [Tgl: 01/01/2024]  [Operator: ADMIN] │
│ [Pelanggan: ▼ 0000-UMUM________]  [Sales: ▼ _____________]     │
├─────────────────────────────────────────────────────────────────┤
│ ┌─────┬──────────────────┬──────┬─────┬─────┬─────┬──────────┐ │
│ │Kode │ Nama Barang      │Harga │ Qty │Sat  │Disc%│ Subtotal │ │
│ ├─────┼──────────────────┼──────┼─────┼─────┼─────┼──────────┤ │
│ │_____│ (type code here) │      │     │     │     │          │ │
│ │00001│ Indomie Goreng   │3,500 │  5  │ Pcs │  0  │  17,500  │ │
│ │00002│ Aqua 600ml       │4,000 │  3  │ Pcs │  0  │  12,000  │ │
│ │     │                  │      │     │     │     │          │ │
│ │     │                  │      │     │     │     │          │ │
│ └─────┴──────────────────┴──────┴─────┴─────┴─────┴──────────┘ │
├─────────────────────────────────────────────────────────────────┤
│ SubTotal: 29,500  │  PPN: 0  │  Total: 29,500                  │
│                                                                 │
│  ┌──────────────────────────────────────────────────┐           │
│  │           Rp 29,500                              │ ← BIG    │
│  └──────────────────────────────────────────────────┘   DISPLAY │
│                                                                 │
│  ○ Cash  ○ Credit Card  ○ Debit Card  ○ Transfer               │
│  ● Tunai  ○ Kredit                                              │
│                                                                 │
│  [Simpan]  [Cetak]  [Cetak P2]  [Kembali]                      │
│  [Koreksi] [Hapus Baris] [Hapus Semua]                          │
└─────────────────────────────────────────────────────────────────┘
```

### 3.2 Grid Columns (VSFlexGrid)

| Col | Header | Width | Editable | Content |
|---|---|---|---|---|
| 0 | No | 40px | No | Row number |
| 1 | Kode Barang | 120px | Yes | Product code / barcode input |
| 2 | Nama Barang | 200px | No | Auto-filled from lookup |
| 3 | Harga | 100px | Yes* | Sell price (editable if permitted) |
| 4 | Qty | 60px | Yes | Quantity |
| 5 | Satuan | 60px | No | Unit (Pcs, Box, etc.) |
| 6 | Disc% | 60px | Yes | Line item discount % |
| 7 | PPN% | 60px | Yes* | Tax % (if bPPN enabled) |
| 8 | SubTotal | 120px | No | Auto-calculated |
| 9 | Stock | hidden | — | Current stock (internal) |
| 10 | IsService | hidden | — | Service item flag (internal) |
| 11 | PackageCode | hidden | — | Parent package code (internal) |

*Price editing: controlled by user permission. Admin can always edit. Some users restricted.

### 3.3 Product Entry Flow (Most Important UX)

```
User types in Col 1 (Kode) → Press Enter
│
├─ Check "qty*code" format (e.g. "5*00010001")
│  ├─ Yes → split: qty=5, code=00010001
│  └─ No → qty=1, code=typed value
│
├─ Search Barang WHERE Kode_Barang = code
│  ├─ Found → use it
│  └─ Not found → Search DataAlias WHERE alias = code
│     ├─ Found → use parent product
│     └─ Not found → Search Barang WHERE RIGHT(Kode_Barang,4) = code
│        ├─ Found (unique) → use it
│        └─ Not found → Try EAN13 barcode trim
│           ├─ Found → use it
│           └─ Not found → ❌ "Barang Tidak Ditemukan" error beep
│
├─ Product found:
│  ├─ Check if already in grid (duplicate code)
│  │  ├─ Yes → increment existing row's Qty by new qty
│  │  └─ No → add new row
│  │
│  ├─ Check stock (Stock_Aktual)
│  │  ├─ Stock = 0 → ⚠️ "Stok Barang Kosong!" warning
│  │  └─ Stock > 0 → proceed
│  │
│  ├─ Set price via CekHarga():
│  │  ├─ Get customer's price level (1-5 or Umum)
│  │  ├─ Check quantity thresholds (q1-q5)
│  │  ├─ Higher qty → may upgrade to better price tier
│  │  └─ Set Col 3 = determined price
│  │
│  ├─ Auto-fill: Col 2 (name), Col 5 (unit), Col 8 (subtotal)
│  └─ Move cursor to next empty row, Col 1
│
└─ Recalculate: SubTotal, PPN, Total, Big Display
```

### 3.4 Price Level Logic (CekHarga)

```
Customer has LevelHarga = "Harga Jual Umum" | "Harga Jual 1" | ... | "Harga Jual 5"

Each product has:
  h0 = Harga_Jual (base price / Harga Jual Umum)
  h1 = Harga_Jual_1 (level 1)
  h2 = Harga_Jual_2 (level 2)
  h3 = Harga_Jual_3 (level 3)
  h4 = Harga_Jual_4 (level 4)
  h5 = Harga_Jual_5 (level 5)

Quantity thresholds per product (from Setting or Barang):
  q1, q2, q3, q4, q5

Logic:
  IF customer level = "Harga Jual 1" → base = h1
  IF qty >= q5 AND h5 > 0 → use h5
  ELIF qty >= q4 AND h4 > 0 → use h4
  ELIF qty >= q3 AND h3 > 0 → use h3
  ELIF qty >= q2 AND h2 > 0 → use h2
  ELIF qty >= q1 AND h1 > 0 → use h1
  ELSE → use base (h0 or customer level price)
```

### 3.5 Grid Keyboard Navigation

| Key | Context | Action |
|---|---|---|
| Enter | Col 1 (code) | Look up product, fill row, move to next row Col 1 |
| Enter | Col 4 (qty) | Recalculate subtotal, move back to Col 1 next row |
| F1 | Col 1 | Open FrmFilterBrg (product search dialog) |
| Right Arrow | Col 1 | Jump to Col 3 (price) |
| Right Arrow | Col 2 | Jump to Col 3 (price) |
| Up/Down Arrow | Any col | Navigate rows |
| Delete | Selected row | Remove line item (with confirmation) |
| Esc | Anywhere | Close form / cancel |

### 3.6 Payment Selection

| Control | Label | Behavior |
|---|---|---|
| Option1 | Tunai | Cash payment (default) |
| Option2 | Kredit | Credit payment → shows extra fields |
| Option5 | Credit Card | Card payment → shows card number input |
| Option6 | Cash | Default radio (within tunai group) |
| Option7 | Debit Card | Debit card → shows card number input |
| Option8 | Transfer | Bank transfer (hidden unless bTrfBank setting) |

**When Kredit selected (Option2):**
- Shows: Tgl1 (due date picker), credit limit display, outstanding AR display
- Validates: outstanding_ar + new_total <= credit_limit (if bLimitKredit)
- Customer must not be "0000" (UMUM/generic)

**When Credit Card/Debit Card selected:**
- Shows: Card number input field (masked: ****-****-****-XXXX)
- Card number stored in Penjualan_Umum.Credit_Card

**When Transfer selected:**
- Shows: Bank selection dropdown (from TrfBank table)

### 3.7 Save Flow (TombolSimpan → MakeFF)

```
Click "Simpan" button
│
├─ Verifikasi() — Pre-save validation:
│  ├─ Grid must have at least 1 item
│  ├─ All items must have qty > 0
│  ├─ All items must have price > 0
│  ├─ If Kredit → customer required (not UMUM)
│  ├─ If Transfer → bank required
│  ├─ If bSales setting → salesman required
│  ├─ Check stock sufficiency for every item
│  └─ Return True/False
│
├─ If Kredit:
│  ├─ Check credit limit: outstanding + total <= limit
│  └─ If over limit → show warning, abort
│
├─ If Credit Card/Debit:
│  └─ Validate card number not empty
│
├─ Call KonversiStok() — Auto package conversion if needed
│
├─ Call MakeFF() — Core FIFO engine:
│  ├─ BEGIN TRANSACTION
│  ├─ INSERT Penjualan_Umum (header)
│  ├─ FOR each grid item:
│  │  ├─ FIFO: consume purchase batches oldest-first
│  │  ├─ INSERT Penjualan_Detil (with FIFO link)
│  │  ├─ UPDATE Pembelian_Detil.Sisa (reduce remaining)
│  │  └─ UPDATE Barang.Stock_Aktual (recalc)
│  ├─ INSERT Kas (if cash payment)
│  ├─ UPDATE Pelanggan (totals, piutang, poin)
│  ├─ COMMIT TRANSACTION
│  └─ Return True/False
│
├─ If auto-print enabled (bAutoFaktur):
│  └─ CetakFakturStruk() → print receipt
│
├─ Show success dialog / change amount
│
└─ Reset form for next transaction:
   ├─ Clear grid
   ├─ Generate new invoice number
   ├─ Reset customer to UMUM
   ├─ Reset payment to Tunai
   └─ Focus on Col 1 Row 1
```

### 3.8 Invoice Correction (Koreksi)

```
Click "Koreksi" button
│
├─ Password prompt (CekPassword) — Admin password required
│
├─ Open FrmLapJual (sales report) to select invoice
│  └─ User selects invoice to edit
│
├─ Validation:
│  ├─ Check for existing returns on this invoice → block if returns exist
│  ├─ Check for payments made → block if payments exist
│  └─ If bLimitEdit → only same-day invoices editable
│
├─ Load invoice into grid:
│  ├─ Fill header fields (customer, payment type, date)
│  ├─ Fill grid with all line items
│  └─ Mark as "editing mode"
│
├─ User modifies items/quantities/prices
│
└─ Save → reverses old FIFO + creates new FIFO
```

### 3.9 Other POS Buttons

| Button | Label | Action |
|---|---|---|
| TombolCetak | Cetak | Reprint last saved invoice |
| CetakP2 | Cetak Printer 2 | Print to secondary printer |
| TombolBalik | Kembali | Close POS, return to main menu |
| Hapus Baris | (context) | Delete selected grid row |
| Hapus Semua | (context) | Clear all grid rows |

### 3.10 Receipt Layout (Thermal 80mm)

```
┌──────────────────────────────────────────┐
│        ** COMPANY NAME **                │  ← Wide font
│     Address Line 1                       │
│     City, Phone                          │
├──────────────────────────────────────────┤
│ INV-240101-001  01/01/2024 14:30         │
│ Operator: ADMIN  Sales: BUDI             │
│ Pelanggan: TOKO ABC                      │
│ Pembayaran: TUNAI                        │
├──────────────────────────────────────────┤
│ 5 Pcs  Indomie Goreng    3,500   17,500 │
│ 3 Pcs  Aqua 600ml        4,000   12,000 │
│ 1 Box  Teh Botol         48,000  48,000 │
├──────────────────────────────────────────┤
│ Total Item: 9                            │
│ SubTotal:                       77,500   │
│ PPN 11%:                         8,525   │
│ GRAND TOTAL:                    86,025   │
│                                          │
│ Bayar:                         100,000   │
│ Kembali:                        13,975   │
├──────────────────────────────────────────┤
│ Terbilang: delapan puluh enam ribu       │
│ dua puluh lima rupiah                    │
├──────────────────────────────────────────┤
│                                          │
│ Ttd Penerima:           Ttd Pengirim:    │
│                                          │
│ ____________           ____________      │
│                                          │
│       Terima Kasih / Thank You           │
└──────────────────────────────────────────┘
```

---

## 4. Purchase Entry (FrmPembelian)

### 4.1 Layout
Similar to FrmPenjualan but for incoming purchases:
- Supplier selection (DataCombo instead of Customer)
- Invoice number from supplier (manual entry or auto-generate)
- Purchase type: Tunai (cash) / Kredit (credit)
- Grid: same column pattern but with purchase-specific fields

### 4.2 Grid Columns
| Col | Header | Editable | Content |
|---|---|---|---|
| 0 | No | No | Row number |
| 1 | Kode Barang | Yes | Product code |
| 2 | Nama Barang | No | Auto-filled |
| 3 | Harga Beli | Yes | Purchase price |
| 4 | Qty | Yes | Quantity purchased |
| 5 | Satuan | No | Unit |
| 6 | Disc1% | Yes | Discount tier 1 |
| 7 | Disc2% | Yes | Discount tier 2 |
| 8 | Disc3% | Yes | Discount tier 3 |
| 9 | Disc4% | Yes | Discount tier 4 |
| 10 | PPN% | Yes | Tax rate |
| 11 | SubTotal | No | Auto-calculated |

### 4.3 Save Flow
```
Click "Simpan"
│
├─ Validate: supplier selected, items exist, quantities > 0
│
├─ INSERT Pembelian_Umum (header)
├─ FOR each item:
│  ├─ INSERT Pembelian_Detil (remaining = quantity = FIFO init)
│  └─ UPDATE Barang.Stock_Aktual += quantity
│
├─ If Kredit:
│  └─ UPDATE Supplier.Outstanding_AP += total
│
└─ COMMIT
```

### 4.4 Buttons
| Button | Label | Action |
|---|---|---|
| Simpan | Save | Save purchase with FIFO init |
| Kembali | Return | Close, go back to menu |
| Koreksi | Edit | Edit existing purchase (password required) |
| Option1 | Tunai | Cash purchase |
| Option2 | Kredit | Credit purchase → due date field appears |
| Otomatis | Auto | Auto-generate invoice number |

---

## 5. Master Data CRUD Pattern

All master data forms follow the **same toolbar pattern**:

### 5.1 Standard Toolbar

| Button | Key | Label | Action |
|---|---|---|---|
| 1 | F2 | Tambah | Add new record — clears input fields, enables editing |
| 2 | F3 | Ubah | Edit selected record — enables editing of current row |
| 3 | F4 | Simpan | Save — validates + saves (INSERT or UPDATE) |
| 4 | F5 | Hapus | Delete — confirmation dialog → DELETE/soft-delete |
| 5 | F6 | Batal | Cancel — reverts to read-only, clears unsaved changes |
| 6 | F7 | Cetak | Print — opens print dialog or sends to printer |
| 7 | F8 | (varies) | Secondary action (e.g., product groups, export) |
| 8 | Esc | Keluar | Close form, return to menu |

### 5.2 Standard Form States

```
READ MODE (default):
  - Input fields: LOCKED
  - Grid: clickable (select row → fills fields)
  - Buttons: Tambah, Ubah, Hapus, Cetak, Keluar enabled
  - Buttons: Simpan, Batal disabled

EDIT MODE (after Tambah or Ubah):
  - Input fields: UNLOCKED
  - Grid: locked (can't change selection)
  - Buttons: Simpan, Batal enabled
  - Buttons: Tambah, Ubah, Hapus, Cetak disabled

SAVE:
  - Validate all required fields
  - If new: INSERT → add to grid
  - If edit: UPDATE → refresh grid row
  - Return to READ MODE

CANCEL:
  - Revert all changes
  - Return to READ MODE
```

### 5.3 Grid Click Behavior
```
User clicks row in grid
│
├─ Fill all input fields from selected row
├─ Set selected row highlight
├─ If nested detail grid exists:
│  └─ Query and fill detail grid for selected record
└─ Enable Ubah/Hapus buttons
```

---

## 6. Products (FrmBarang)

### 6.1 Extra Controls (beyond standard CRUD)
| Control | Action |
|---|---|
| Check1 "Status Non-Aktif" | Toggle: show/hide inactive products |
| Check2 "Kode Barang Otomatis" | Toggle: auto-generate product codes |
| F8 "Klp Barang" | Open FrmKelBrg (product groups) |
| JMButton2 "Export Data" | Export product list to file |
| Vs (main grid) | All products list |
| Vs2 (detail grid) | Selected product's price levels & aliases |

### 6.2 Product Fields
| Field | Label | Type | Notes |
|---|---|---|---|
| Kode_Barang | Kode | Text | Auto or manual |
| Nama_Barang | Nama | Text | Required |
| Barcode | Barcode | Text | For scanner |
| Satuan | Satuan | Text | Unit (Pcs, Box, etc.) |
| Harga_Beli | Harga Beli | Currency | Purchase price |
| Harga_Jual | Harga Jual | Currency | Base sell price |
| Harga_Jual_1..5 | Harga 1-5 | Currency | Tiered prices |
| Kategori | Kategori | Dropdown | Category |
| Kelompok_Barang | Kelompok | Dropdown | Product group |
| Stock_Aktual | Stok | Number | Current stock (read-only) |
| Min_Jual | Min Stok | Number | Reorder point |
| Stok_Max | Max Stok | Number | Maximum stock level |
| Pajak | PPN% | Number | Default tax rate |
| Nilai_Komisi | Komisi | Currency | Commission per unit |
| Jasa | Jasa | Checkbox | Is service item? |
| Kode_Kemasan | Kemasan | Dropdown | Parent package product |
| Isi_Kemasan | Isi | Number | Units per package |

---

## 7. Customers (FrmPelanggan)

### 7.1 Extra Controls
| Control | Action |
|---|---|
| JMButton1 "Tukar Poin" | Open FrmPenukaran (redeem loyalty points) |
| JMButton3 "Histori Poin" | View point transaction history |
| JMButton2 "Export Data" | Export customer list |
| Vs (main grid) | Customer list |
| Vs2 (detail grid) | Selected customer's transaction history |
| Cari button + text field | Search by name/code |
| Combo filter | Filter by customer category |

### 7.2 Customer Fields
| Field | Label | Type | Notes |
|---|---|---|---|
| Kode_Pelanggan | Kode | Text | "0000" = UMUM (generic/walk-in) |
| Nama_Pelanggan | Nama | Text | Required |
| Alamat | Alamat | Text | Address |
| Telepon | Telepon | Text | Phone |
| Kategori | Kategori | Dropdown | Customer category |
| Tipe | Tipe Harga | Dropdown | Price level (1-5 / Umum) |
| Limit_Kredit | Limit Kredit | Currency | Credit limit |
| Jangka | Jangka (hari) | Number | Credit term in days |
| Nilai_Penjualan | Total Beli | Currency | Read-only, auto-calculated |
| Nilai_Piutang | Piutang | Currency | Read-only, outstanding AR |
| Poin | Poin | Number | Read-only, loyalty points |
| Deposit | Deposit | Currency | Read-only, prepaid balance |
| NonPoin | Non Poin | Checkbox | Exclude from loyalty |

---

## 8. Suppliers (FrmPemasok)

Standard CRUD with fields:
| Field | Label |
|---|---|
| Kode_Supplier | Kode |
| Nama_Supplier | Nama |
| Alamat | Alamat |
| Telepon | Telepon |
| Contact | Contact Person |
| Jangka | Jangka (hari) |
| Nilai_Pembelian | Total Beli (read-only) |
| Nilai_Hutang | Hutang (read-only) |

---

## 9. Salesman (FrmSalesman)

Standard CRUD with fields:
| Field | Label |
|---|---|
| Kode | Kode |
| Nama_Sales | Nama |

Plus commission summary view.

---

## 10. Returns

### 10.1 Sales Returns (FrmReturPenjualan)
```
Flow:
1. Select invoice to return (search by invoice number or customer)
2. System shows all items from that invoice
3. Enter return quantity per item (cannot exceed sold qty)
4. Enter reason
5. Save → creates Retur_Jual record
6. FIFO reversal: purchase_detail.remaining += return_qty
7. UPDATE Barang.Stock_Aktual += return_qty
8. If invoice was Kredit: reduce customer.outstanding_ar
9. Print return note
```

### 10.2 Purchase Returns (FrmReturPembelian)
```
Flow:
1. Select purchase invoice
2. Enter return quantity per item
3. Save → creates Retur_Beli record
4. UPDATE Barang.Stock_Aktual -= return_qty
5. If purchase was Kredit: reduce supplier.outstanding_ap
```

---

## 11. Payments — Receivables & Payables

### 11.1 Piutang / Accounts Receivable (FrmPiutang)

**Layout:**
- Type filter: Tunai / Non Tunai (radio buttons)
- Main grid (Vs): List of all customer invoices with outstanding amounts
- Detail grid (Vs3): Aging breakdown for selected invoice
- Combo1: Filter by customer or operator
- Totals: Text1 (total piutang), Text2 (total terbayar)

**Payment Flow:**
```
1. Select unpaid invoice in grid
2. Click "Bayar" → Enter payment amount
3. If partial: settlement stays "Belum Lunas"
4. If full: settlement becomes "Lunas"
5. INSERT Pembayaran_Penjualan record
6. UPDATE Pelanggan.Nilai_Piutang -= amount
7. Print receipt
```

### 11.2 Hutang / Accounts Payable (FrmHutang)

Same layout as Piutang but for suppliers. Identical flow but:
- INSERT Pembayaran_Pembelian
- UPDATE Supplier.Nilai_Hutang -= amount

### 11.3 Giro/Cheque (FrmGiro)

**Flow:**
```
1. View list of pending giros (status = "Belum Cair")
2. Select giro → see details (number, amount, due date, bank)
3. Actions:
   a. "Cairkan" → status = "Cair" (cleared)
      → reduce outstanding_ar or outstanding_ap
   b. "Tolak" → status = "Tolak" (bounced)
      → amount stays outstanding, notify user
4. Filter by: status, date range, customer/supplier
```

---

## 12. Finance

### 12.1 Cash Book (FrmKas)
- **Date range picker:** Tg1 (from) — Tg2 (to)
- **Button "Tampilkan":** Load cash transactions for period
- **Grid:** Date | Description | Cash In | Cash Out
- **Summary frame:**
  - Jumlah Uang Masuk (total in)
  - Jumlah Uang Keluar (total out)
  - Saldo Akhir (closing balance) — shown in 36pt bold font

### 12.2 Operating Expenses (FrmBiaya)
- Date, Description, Amount, Category fields
- Standard CRUD toolbar
- Grid with all expenses

### 12.3 Cashier Deposits (FrmSetoran)
- Date, Cashier name, Deposit amount
- Links to daily cash register totals
- Tracks vault/safe deposits

### 12.4 Customer Deposits (FrmDeposit)
- Customer selection
- Credit/Debit amounts
- Running balance display

### 12.5 Loyalty Points (FrmPenukaran via FrmPelanggan)
```
Flow:
1. Open FrmPelanggan → select customer
2. Click "Tukar Poin"
3. Opens FrmPenukaran with customer's point balance
4. Enter points to redeem
5. Validate: redeem <= balance
6. Save → INSERT Penukaran record
7. UPDATE Pelanggan.Poin -= redeemed
```

### 12.6 Commission Payments
- Select salesman
- View unpaid commission total
- Enter payment amount
- INSERT Pembayaran_Komisi_Sales

---

## 13. Reports

### 13.1 Common Report Pattern

All report forms share this layout:
```
┌─────────────────────────────────────────────┐
│ [Date From: ___] [Date To: ___] [Tampilkan] │
│ [Filter1: ▼] [Filter2: ▼] [Filter: ▼]      │
├─────────────────────────────────────────────┤
│ ┌─────────────────────────────────────────┐ │
│ │        VSFlexGrid Report Data           │ │
│ │   (with subtotals and grand totals)     │ │
│ │                                         │ │
│ └─────────────────────────────────────────┘ │
├─────────────────────────────────────────────┤
│ [Cetak] [Export] [Tutup]                    │
│ Grand Total: Rp XXX,XXX,XXX                │
└─────────────────────────────────────────────┘
```

### 13.2 Sales Reports (FrmlapJual) — 3 Views

| Mode | Grouped By | Columns |
|---|---|---|
| Mode 1 | Customer | Invoice count, Sales value, Profit* |
| Mode 2 | Product | Qty sold, Total value, Profit* |
| Mode 3 | Operator | Transaction count, Cash/Credit/CC/DC/Transfer breakdown |

*Profit column: **hidden for non-admin users** (level=False)

### 13.3 Purchase Reports (FrmlapBeli) — 4 Views

| Mode | Grouped By | Columns |
|---|---|---|
| Mode 1 | Supplier | Total purchase value |
| Mode 2 | Product | Qty, Unit cost, Total |
| Mode 3 | Detail | All discounts, PPN, remaining stock |
| Mode 4 | Invoice | Supplier, items, costs |

### 13.4 All Report Types

| Report | Form | Key Data |
|---|---|---|
| Sales Periodic | FrmlapJual | 3 views (customer/product/operator) |
| Sales Monthly | FrmlapJualBulanan | Monthly aggregation |
| Sales Returns | FrmlapReturJual | 4 views (customer/product/operator/detail) |
| Invoice Cancellations | FrmlapPembatalan | Cancelled invoices with reasons |
| Purchase Periodic | FrmlapBeli | 4 views |
| Purchase Returns | FrmlapReturBeli | By supplier/product |
| Stock Mutation | FrmMutasi | In/Out/Balance per product |
| Stock Adjustment | FrmlapPenyesuaian | Corrections and variances |
| Shipping | FrmLapMuatan | Item consolidation |
| Transfer | FrmLapDistribusi | Inter-location movements |
| Point Redemption | FrmLapTukar | Customer loyalty exchanges |
| Cashier Deposits | FrmLapSetor | Daily deposits per cashier |
| Customer Deposits | FrmLapDeposit | Prepaid balances |
| Collection Report | FrmLapPenagihan | Due invoices for collection |
| AP Payments | FrmLapPembayaranHutang | Supplier payments |
| AR Payments | FrmLapPembayaranPiutang | Customer payments |
| Monthly P&L | FrmlapRLBulanan | Revenue - COGS - Expenses = Profit |

---

## 14. Settings & User Management

### 14.1 Configuration (FrmConfig)

80+ settings organized in tabs/sections:

**Company Info:**
- Company name, Address, City, Phone, NPWP (tax ID)

**Printer Settings:**
- Printer type: Dot Matrix / Mini POS (thermal)
- Port: COM1-COM9 or IP address
- Thermal size: 80mm / 58mm
- Auto-cut: Yes/No
- Auto-print on save: Yes/No
- Multi-printer: Printer 1 / Printer 2

**Tax & Discount:**
- PPN enabled: Yes/No
- Default PPN rate: 0-100%
- Discount columns visible: Yes/No
- Commission tracking: Yes/No

**Features:**
- Barcode mode: Yes/No
- Loyalty points: Yes/No
- Point calculation mode: Per transaction / Per item
- Credit limit enforcement: Yes/No
- Transfer bank: Yes/No
- Salesman required: Yes/No
- Customer display: Yes/No
- Auto-backup: Yes/No + interval
- Idle lock timeout: minutes
- Invoice edit restriction: same-day only / unlimited

**Display:**
- Customer display type: IBM / Wincor / Posiflex / Epson
- Display port: COM port

### 14.2 User Management (frmUser)

Standard CRUD for users:
| Field | Type |
|---|---|
| User ID | Text (max 10) |
| Full Name | Text |
| Password | Masked text |
| Level | Dropdown: Admin / User |
| Active | Checkbox |

### 14.3 Access Rights (FrmHakAkses)

- Select user from dropdown
- Checkbox matrix: each menu item can be toggled On/Off
- Saves to Menu table: one row per user-menu combination

### 14.4 Password Change (FrmGantiPassword)

- Current password verification
- New password (typed twice for confirmation)
- MD5 hash stored in pemakaian.pwd

---

## 15. Utility Screens

### 15.1 Product Search Dialog (FrmFilterBrg)
- Triggered by F1 in POS grid Col 1
- Search by: code, name, barcode, category
- Grid shows matching products
- Double-click or Enter → returns selected product to POS grid

### 15.2 Invoice Filter (FrmFilterBon)
- Search invoices by: number, date range, customer, operator
- Used by Koreksi (edit) and Reprint functions

### 15.3 Auto-Lock (logAuto)
- Triggered after idle timeout
- Shows lock screen with password input
- Must enter correct password to unlock
- Displays: "Komputer Terkunci Otomatis"

### 15.4 Database Refresh (FrmRefresh)
- Compact & repair Access database
- Should be run periodically to prevent bloat

### 15.5 Backup/Restore
- File copy dialog
- Copies .mdb to backup location
- Restore: copies backup .mdb back to data location

---

## 16. Global Keyboard Shortcuts

### 16.1 Main Menu Shortcuts (FrmMenu)

| Shortcut | Action |
|---|---|
| Alt+S | Open Supplier |
| Alt+B | Open Products |
| Alt+T | Open Label Printing |
| Alt+N | Open Customers |
| Alt+E | Open Purchases |
| Alt+A | Open Purchase Report |
| Alt+J | Open Sales (POS) |
| Alt+L | Open Sales Report |
| Alt+K | Open Cash Book |
| Alt+O | Open Operating Expenses |
| Alt+H | Open Accounts Payable |
| Alt+P | Open Accounts Receivable |
| Alt+I | Open Configuration |
| Esc | Exit application |

### 16.2 CRUD Form Shortcuts (Universal)

| Shortcut | Action |
|---|---|
| F2 | Add new record |
| F3 | Edit selected record |
| F4 | Save changes |
| F5 | Delete record |
| F6 | Cancel / revert |
| F7 | Print |
| F8 | Secondary action (varies) |
| Esc | Close form |
| Enter | Navigate between fields |
| Tab | Next field |

### 16.3 POS Terminal Shortcuts

| Shortcut | Action |
|---|---|
| F1 | Product search dialog (in grid Col 1) |
| Enter (Col 1) | Look up product code/barcode |
| Enter (Col 4) | Confirm qty, move to next row |
| 5*CODE | Sell 5 units of CODE |
| Delete | Remove selected row |
| Esc | Close POS |

### 16.4 Menu Bar Shortcuts (Ctrl+ combinations)

| Shortcut | Opens |
|---|---|
| Ctrl+K | Product Groups |
| Ctrl+R | Point Promotions |
| Ctrl+L | Product Labels |
| Ctrl+E | Customer Categories |
| Ctrl+N | Salesman |
| Ctrl+B | Bank Transfers |
| Ctrl+G | Giro/Cheque |
| Ctrl+A | Purchase Returns |
| Ctrl+T | Stock Transfers |
| Ctrl+J | Sales Returns |
| Ctrl+P | Purchase Orders |
| Ctrl+S | Stock Adjustment |
| Ctrl+I | Cashier Deposits |
| Ctrl+D | User Management |
| Ctrl+H | Access Rights |
| Ctrl+W | Change Password |
| Ctrl+M | Shipping Report |
| Ctrl+F | Transfer Report |
| Ctrl+F1 | Purchase Return Report |
| Ctrl+F2 | Monthly Sales Report |
| Ctrl+F3 | Sales Return Report |
| Ctrl+F4 | Cancellation Report |
| Ctrl+F5 | Stock Mutation Report |
| Ctrl+F6 | Stock Adjustment Report |
| Ctrl+F7 | Point Redemption Report |
| Ctrl+F8 | Deposit Report |
| Ctrl+F9 | Collection Report |
| Ctrl+F11 | AP Payment Report |
| Ctrl+F12 | AR Payment Report |
| Shift+F8 | Cashier Deposit Report |
| Shift+F12 | Monthly P&L Report |

---

## 17. Updated Frontend Phase Plan

### Phase 5A: Core Layout & Navigation (Week 12-13)

> Replicate FrmMenu — the central hub users see 90% of the time.

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 5A.1 Login page | FrmLogin | `/login` | P0 |
| 5A.2 Main layout with sidebar/toolbar | FrmMenu toolbar | `/(dashboard)/layout.tsx` | P0 |
| 5A.3 13 toolbar buttons with icons | Toolbar1 buttons | Sidebar nav items | P0 |
| 5A.4 Menu bar structure | Menu bar 4 groups | Command palette (Cmd+K) | P1 |
| 5A.5 Status bar (operator, time, notifications) | StatusBar | Bottom bar or header | P1 |
| 5A.6 Keyboard shortcuts (Alt+S, Alt+B, etc.) | Form_KeyDown | `useHotkeys` hook | P1 |
| 5A.7 Idle auto-lock with re-login | Timer2/Timer3/logAuto | `useIdleTimer` → lock overlay | P1 |
| 5A.8 Per-user menu visibility (RBAC) | Menu table | Role-based nav filtering | P0 |
| 5A.9 Giro due notifications | Timer4 | WebSocket push + toast | P2 |

### Phase 5B: POS Terminal (Week 13-15)

> Replicate FrmPenjualan — the screen cashiers use all day every day.

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 5B.1 POS page layout (grid + payment + totals) | FrmPenjualan layout | `/pos/page.tsx` | P0 |
| 5B.2 Product entry grid with inline editing | VSFlexGrid Vs | TanStack Table + inline inputs | P0 |
| 5B.3 Barcode/code entry in Col 1 | Vs_AfterEdit col=1 | Auto-focus text input + lookup | P0 |
| 5B.4 Product lookup chain (code→alias→partial→EAN) | Vs_AfterEdit search flow | API call `GET /products/lookup` | P0 |
| 5B.5 Qty*Code shortcut (e.g. "5*00010001") | Qty*code parsing | Parse in input handler | P0 |
| 5B.6 Duplicate product → qty increment | Existing row check | Merge logic in cart store | P0 |
| 5B.7 F1 product search dialog | FrmFilterBrg | Command palette / modal search | P0 |
| 5B.8 Price level logic (6 levels + qty thresholds) | CekHarga() | API-side price resolution | P0 |
| 5B.9 Big total display (36pt) | Label12 | Large font total component | P0 |
| 5B.10 Customer selector (UMUM default) | DataCombo1/Option3-4 | Combobox with search | P0 |
| 5B.11 Salesman selector | DataCombo2 | Combobox with search | P1 |
| 5B.12 Payment type radios (5 types) | Option1-2/5-8 | Radio group component | P0 |
| 5B.13 Kredit → due date + credit limit check | Option2 click handler | Conditional fields | P0 |
| 5B.14 Credit/Debit card → card number input | Option5/7 click handler | Masked input field | P1 |
| 5B.15 Transfer → bank selector | Option8 click handler | Dropdown (if bTrfBank) | P2 |
| 5B.16 Save flow → API call with FIFO | TombolSimpan → MakeFF | `POST /api/sales` | P0 |
| 5B.17 Cash payment dialog (amount + change) | Payment dialog | Modal with auto-calculate | P0 |
| 5B.18 Invoice number display | CreateNF() | Read-only header field | P0 |
| 5B.19 Date selector (admin can change) | DTP1 | DatePicker (admin only) | P1 |
| 5B.20 Grid keyboard nav (Enter, F1, arrows) | Vs_KeyDown/Vs_KeyDownEdit | Keyboard event handlers | P0 |
| 5B.21 Delete row / Clear all | Context buttons | Delete key + clear button | P0 |
| 5B.22 Stock warning on entry | Stock check | Toast/inline warning | P0 |
| 5B.23 SubTotal/PPN/Total auto-calculation | Real-time calc | Zustand cart store computed | P0 |
| 5B.24 Koreksi (invoice edit) flow | Koreksi_Click | Edit mode with invoice lookup | P1 |
| 5B.25 POS cart state (Zustand) | Grid state | `usePosStore` with persistence | P0 |
| 5B.26 Receipt print (browser print) | CetakFakturStruk | HTML receipt template + print | P1 |
| 5B.27 WebSocket stock updates | (new) | Real-time stock toast | P1 |

### Phase 5C: Purchase Entry (Week 15-16)

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 5C.1 Purchase page layout | FrmPembelian | `/purchases/new/page.tsx` | P0 |
| 5C.2 Supplier selector | DataCombo2 | Combobox with search | P0 |
| 5C.3 Item grid (4 discount columns) | VSFlexGrid | TanStack Table + inline edit | P0 |
| 5C.4 Payment type (Tunai/Kredit) | Option1/Option2 | Radio group | P0 |
| 5C.5 Invoice number (manual/auto) | Otomatis button | Toggle auto/manual | P0 |
| 5C.6 Save with FIFO init | Simpan | `POST /api/purchases` | P0 |
| 5C.7 Koreksi flow | Koreksi | Edit existing purchase | P1 |

### Phase 5D: PDF/Receipt Generation (Week 16)

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 5D.1 Thermal receipt (80mm) HTML template | CetakStruk() | HTML + `@media print` | P0 |
| 5D.2 Invoice A4 template | CetakInvKecil() | HTML/PDF template | P1 |
| 5D.3 Surat Jalan (delivery note) | CetakInvKecil(SJ=True) | HTML/PDF template | P2 |
| 5D.4 Terbilang utility | MdlTerbilang.bas | Port to TypeScript | P0 |
| 5D.5 Multi-page handling | bPage logic | CSS page breaks | P2 |
| 5D.6 Company header from settings | MCompany/MAlamat | API settings fetch | P0 |

### Phase 6A: Master Data Pages (Week 17-18)

> Replicate the standard CRUD forms with F2-F8 pattern.

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 6A.1 Reusable DataTable component | VSFlexGrid pattern | TanStack Table + toolbar | P0 |
| 6A.2 Reusable CRUD toolbar (F2-F8) | Toolbar pattern | Toolbar component with hotkeys | P0 |
| 6A.3 Products list + edit page | FrmBarang | `/products/page.tsx` | P0 |
| 6A.4 Product detail with prices/aliases | FrmBarang Vs2 | Tabs: Info / Prices / Aliases | P0 |
| 6A.5 Product label printing | FrmBarangDtl | `/products/[id]/labels` | P2 |
| 6A.6 Product groups | FrmKelBrg | `/products/groups` | P1 |
| 6A.7 Customers list + edit page | FrmPelanggan | `/customers/page.tsx` | P0 |
| 6A.8 Customer detail with history/points | FrmPelanggan Vs2/JMButton | Customer detail tabs | P0 |
| 6A.9 Point redemption | FrmPenukaran | Modal or sub-page | P1 |
| 6A.10 Suppliers list + edit | FrmPemasok | `/suppliers/page.tsx` | P0 |
| 6A.11 Salesman list + edit | FrmSalesman | `/salesman/page.tsx` | P0 |
| 6A.12 Categories management | FrmKategori | `/categories/page.tsx` | P1 |
| 6A.13 Export to Excel | Export buttons | xlsx/csv download | P1 |

### Phase 6B: Returns & Payments (Week 18-19)

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 6B.1 Sales returns page | FrmReturPenjualan | `/returns/sales/page.tsx` | P0 |
| 6B.2 Purchase returns page | FrmReturPembelian | `/returns/purchases/page.tsx` | P0 |
| 6B.3 Accounts receivable (Piutang) | FrmPiutang | `/receivables/page.tsx` | P0 |
| 6B.4 Receivable payment flow | Payment dialog | Payment modal | P0 |
| 6B.5 Accounts payable (Hutang) | FrmHutang | `/payables/page.tsx` | P0 |
| 6B.6 Payable payment flow | Payment dialog | Payment modal | P0 |
| 6B.7 Giro management | FrmGiro | `/giro/page.tsx` | P1 |
| 6B.8 Giro status changes (clear/bounce) | Status buttons | Action buttons | P1 |

### Phase 6C: Finance (Week 19-20)

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 6C.1 Cash book | FrmKas | `/cash/page.tsx` | P0 |
| 6C.2 Operating expenses | FrmBiaya | `/expenses/page.tsx` | P0 |
| 6C.3 Cashier deposits | FrmSetoran | `/deposits/cashier/page.tsx` | P1 |
| 6C.4 Customer deposits | FrmDeposit | `/deposits/customer/page.tsx` | P1 |
| 6C.5 Commission payments | (from FrmSalesman) | `/commissions/page.tsx` | P2 |
| 6C.6 Stock adjustments | FrmPenyesuaianStok | `/inventory/adjustments` | P0 |
| 6C.7 Stock transfers | FrmTransfer | `/inventory/transfers` | P1 |
| 6C.8 Purchase orders | FrmPemesanan | `/orders/page.tsx` | P2 |

### Phase 6D: Reports (Week 20-22)

> Replicate all 17 report types with same filters + export.

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 6D.1 Reusable report layout component | Common pattern | ReportPage component | P0 |
| 6D.2 Sales report (3 views) | FrmlapJual RsAdo1-3 | `/reports/sales` | P0 |
| 6D.3 Profit column RBAC (hidden for non-admin) | level flag | Role-based column | P0 |
| 6D.4 Monthly sales report | FrmlapJualBulanan | `/reports/sales/monthly` | P1 |
| 6D.5 Purchase report (4 views) | FrmlapBeli RsLapBeli1-4 | `/reports/purchases` | P0 |
| 6D.6 Sales return report (4 views) | FrmlapReturJual | `/reports/returns/sales` | P1 |
| 6D.7 Purchase return report | FrmlapReturBeli | `/reports/returns/purchases` | P1 |
| 6D.8 Cancellation report | FrmlapPembatalan | `/reports/cancellations` | P2 |
| 6D.9 Stock mutation report | FrmMutasi | `/reports/stock/mutation` | P0 |
| 6D.10 Stock adjustment report | FrmlapPenyesuaian | `/reports/stock/adjustments` | P1 |
| 6D.11 Shipping report | FrmLapMuatan | `/reports/shipping` | P2 |
| 6D.12 Transfer report | FrmLapDistribusi | `/reports/transfers` | P2 |
| 6D.13 Point redemption report | FrmLapTukar | `/reports/loyalty` | P2 |
| 6D.14 Cashier deposit report | FrmLapSetor | `/reports/deposits/cashier` | P1 |
| 6D.15 Customer deposit report | FrmLapDeposit | `/reports/deposits/customer` | P2 |
| 6D.16 Collection report (Tagihan) | FrmLapPenagihan | `/reports/collections` | P1 |
| 6D.17 AP payment report | FrmLapPembayaranHutang | `/reports/payments/payables` | P1 |
| 6D.18 AR payment report | FrmLapPembayaranPiutang | `/reports/payments/receivables` | P1 |
| 6D.19 Monthly P&L | FrmlapRLBulanan | `/reports/profit-loss` | P0 |
| 6D.20 PDF export for all reports | VSPrinter/PrintGrid | Puppeteer PDF generation | P1 |
| 6D.21 Excel export for all reports | Export button | xlsx download | P1 |

### Phase 7: Settings & Admin (Week 22-23)

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 7.1 Settings page (tabs for 80+ settings) | FrmConfig | `/settings/page.tsx` | P0 |
| 7.2 Company info settings | Company fields | Settings tab | P0 |
| 7.3 Printer settings | Printer fields | Settings tab (may differ for web) | P1 |
| 7.4 Feature toggles (PPN, loyalty, etc.) | bPPN, bPoin, etc. | Settings tab with switches | P0 |
| 7.5 User management CRUD | frmUser | `/settings/users/page.tsx` | P0 |
| 7.6 Access rights matrix | FrmHakAkses | `/settings/access/page.tsx` | P0 |
| 7.7 Password change | FrmGantiPassword | `/settings/password/page.tsx` | P0 |
| 7.8 Database backup/restore | Backup/Restore menu | Admin settings (server-side) | P2 |

### Phase 8: Dashboard (Week 23-24)

> NEW — VB6 doesn't have a dashboard. This is a web-only improvement.

| Task | Web Target | Priority |
|---|---|---|
| 8.1 Today's sales summary cards | `/dashboard` | P0 |
| 8.2 Real-time sales counter (WebSocket) | Dashboard widget | P1 |
| 8.3 Top selling products today | Dashboard widget | P1 |
| 8.4 Outstanding AR/AP summary | Dashboard widget | P0 |
| 8.5 Giro due alerts | Dashboard widget | P1 |
| 8.6 Low stock alerts | Dashboard widget | P1 |
| 8.7 Cashier performance (today) | Dashboard widget | P2 |

---

## Summary: Total Frontend Tasks

| Phase | Tasks | Weeks | Risk |
|---|---|---|---|
| 5A: Layout & Navigation | 9 | 1-2 | Low |
| 5B: POS Terminal | 27 | 2-3 | **HIGH** |
| 5C: Purchase Entry | 7 | 1 | Medium |
| 5D: PDF/Receipts | 6 | 1 | Medium |
| 6A: Master Data Pages | 13 | 2 | Low |
| 6B: Returns & Payments | 8 | 1-2 | Medium |
| 6C: Finance | 8 | 1-2 | Low |
| 6D: Reports | 21 | 2-3 | Low |
| 7: Settings & Admin | 8 | 1-2 | Low |
| 8: Dashboard | 7 | 1 | Low |
| **Total** | **114** | **~14-20** | |

**Critical Path:** Phase 5B (POS Terminal) — this is the screen cashiers use all day. Get this right first.
