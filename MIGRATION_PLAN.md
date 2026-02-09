# kOMPRES POS Migration Plan
## VB6 + Access → NestJS + Next.js + PostgreSQL

> **Single source of truth** for the entire migration project.
> Includes: system analysis, database schema, tech stack, FIFO engine, VB6 UX flows, field mapping, and all task breakdowns.

---

# Table of Contents

**Analysis & Architecture**
- [Part 1: Current System Problems](#part-1-current-system-problems)
- [Part 2: Database Transformation](#part-2-database-transformation)
- [Part 3: Full PostgreSQL Schema](#part-3-full-postgresql-schema)
- [Part 4: Tech Stack](#part-4-tech-stack)
- [Part 5: FIFO Engine Deep Dive](#part-5-fifo-engine-deep-dive)
- [Part 6: Problem → Solution Matrix](#part-6-problem--solution-matrix)

**VB6 UX Reference**
- [Part 7: Application Flow & Navigation](#part-7-application-flow--navigation)
- [Part 8: POS Terminal — Sales (FrmPenjualan)](#part-8-pos-terminal--sales)
- [Part 9: All Screen Interactions](#part-9-all-screen-interactions)
- [Part 10: Global Keyboard Shortcuts](#part-10-global-keyboard-shortcuts)

**Implementation**
- [Part 11: Field Mapping — Access → PostgreSQL](#part-11-field-mapping)
- [Part 12: Migration Phases & Task Breakdown](#part-12-migration-phases--task-breakdown)

---

# Part 1: Current System Problems

## 1.1 CRITICAL: SQL Injection Everywhere (50+ locations)

**Every single SQL query** uses raw string concatenation. Zero parameterized queries.

```vb
' MdlPenjualan.bas — typical pattern across ALL modules
RsData.Open "Select * From Barang Where Kode_Barang='" & Trim(TKode) & "'"

' MdlGlobalFileOp.bas — the CRUD helpers themselves are vulnerable
TData.Open "INSERT INTO " & TableName & " (" & ColName & ") VALUES (" & DataName & ")"
```

**New system fix**: Prisma ORM uses parameterized queries by default.

## 1.2 CRITICAL: FIFO Race Condition — Overselling

`MakeFF()` in MdlPenjualan.bas has a **TOCTOU race condition**:

```
Terminal 1                         Terminal 2
─────────                         ─────────
READ Sisa = 10
                                  READ Sisa = 10  (same stale value!)
SELL 8, SET Sisa = 2
                                  SELL 7, SET Sisa = 3  (OVERWRITES!)
Result: 15 units sold from 10 in stock
```

**Root cause**: Access/Jet uses `adLockOptimistic` — no row locking.

**New system fix**: PostgreSQL `SELECT ... FOR UPDATE` locks FIFO rows during transaction.

## 1.3 CRITICAL: Silent Error Swallowing

The 862-line MakeFF() has ONE error handler. CRUD helpers always return `True`:

```vb
Public Function TambahData(...) As Boolean
    TData.Open "INSERT INTO ..." & DataName & "..."
    TambahData = True   ' ← Never checks if INSERT worked!
End Function
```

Multiple locations use `On Error Resume Next` silently ignoring ALL errors.

**New system fix**: NestJS exception filters, typed errors, HTTP status codes.

## 1.4 CRITICAL: Floating Point Financial Math

Financial amounts stored as `String`, calculated using `CDbl()` (float):

```vb
THarga = CDbl(...) * (1 - CDbl(...)/100) * (1 - CDbl(...)/100) * ... * (1 + CDbl(...)/100)
```

Rp 100.00 becomes Rp 99.9999997. Compounds over thousands of transactions.

**New system fix**: PostgreSQL `DECIMAL(18,2)` + Decimal.js for exact arithmetic.

## 1.5 CRITICAL: Hardcoded Secrets

| Secret | Location | Value |
|---|---|---|
| Database password | MdlGlobalFileOp.bas line 135 | `PETA` |
| Encryption key | Encrypt.bas line 33 | `sa` |
| DB path | Setting.atp line 1 | Full UNC network path |

**New system fix**: Environment variables via `.env`, bcrypt for passwords.

## 1.6 CRITICAL: Weak Custom Encryption

`Encrypt.bas` — homegrown cipher: no IV, key is ASCII sum, no authentication, deterministic.

**New system fix**: AES-256-GCM or database-level encryption.

## 1.7 HIGH: No Concurrency Control

All recordset ops use `adLockOptimistic` — last write wins silently.

**New system fix**: PostgreSQL row-level locking + optimistic versioning.

## 1.8 HIGH: No Foreign Key Constraints

Can delete customer with outstanding invoices → orphaned records.

**New system fix**: PostgreSQL enforced FK with `ON DELETE RESTRICT`.

## 1.9 HIGH: No Input Validation

No check if quantity negative, dates valid, amounts reasonable.

**New system fix**: NestJS `class-validator` on all DTOs.

## 1.10 MEDIUM: Power Loss = Data Corruption

Access/Jet partial commits during multi-table writes in MakeFF().

**New system fix**: PostgreSQL ACID + WAL = crash-safe.

## 1.11 MEDIUM: No Audit Trail

Only partial logging (Ubah_Penjualan, Pembatalan_Faktur).

**New system fix**: Generic `audit_log` table with JSONB old/new values.

## 1.12 MEDIUM: Printer Port Resource Leaks

Unclosed file handles when printer offline.

**New system fix**: Web-based printing via browser print dialog.

## 1.13 MEDIUM: Infinite Loop Risk in Packaging

`StokBesar()` — circular packaging references cause crash after 9 iterations.

**New system fix**: Recursive CTE with cycle detection.

---

# Part 2: Database Transformation

## 2.1 Current vs Target

| Aspect | Access (.mdb) | PostgreSQL |
|---|---|---|
| Max DB size | 2 GB | Unlimited |
| Concurrent users | ~5 | 1000+ |
| Row-level locking | No | Yes |
| ACID transactions | Partial | Full |
| Crash recovery | Manual repair | Automatic (WAL) |
| Full-text search | None | Built-in (tsvector) |
| JSON support | None | JSONB |
| Constraints | Minimal | Full FK, CHECK, UNIQUE |

## 2.2 Data Type Mapping

| Access Type | PostgreSQL Type | Notes |
|---|---|---|
| Text(50) | VARCHAR(50) | |
| Currency | DECIMAL(18,2) | Exact arithmetic |
| Double | DECIMAL(18,4) | For quantities |
| Boolean | BOOLEAN | Native |
| Date/Time | TIMESTAMPTZ | Timezone-aware |
| AutoNumber | UUID or SERIAL | UUID preferred |

## 2.3 Data Migration Strategy

```
Step 1: Extract from Access .mdb (mdbtools / node-adodb)
Step 2: Transform (text PKs → UUIDs, normalize prices, convert settings)
Step 3: Load into PostgreSQL (dependency order)
Step 4: Verify (FIFO integrity, customer balances, totals)
```

---

# Part 3: Full PostgreSQL Schema

## 3.1 Enums
```sql
CREATE TYPE payment_type AS ENUM ('tunai', 'kredit', 'credit_card', 'debit_card', 'transfer');
CREATE TYPE purchase_type AS ENUM ('tunai', 'kredit', 'konversi');
CREATE TYPE settlement_status AS ENUM ('lunas', 'belum_lunas');
CREATE TYPE giro_status AS ENUM ('belum_cair', 'cair', 'tolak');
CREATE TYPE cash_direction AS ENUM ('masuk', 'keluar');
CREATE TYPE user_role AS ENUM ('super_admin', 'admin', 'cashier', 'warehouse', 'sales_rep', 'viewer');
```

## 3.2 Auth & Users
```sql
CREATE TABLE users (
    id UUID PRIMARY KEY, uid VARCHAR(50) UNIQUE NOT NULL, full_name VARCHAR(200) NOT NULL,
    password_hash VARCHAR(255) NOT NULL, role user_role NOT NULL DEFAULT 'cashier',
    is_active BOOLEAN DEFAULT TRUE, last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE permissions (
    id SERIAL PRIMARY KEY, role user_role NOT NULL, resource VARCHAR(100) NOT NULL,
    action VARCHAR(50) NOT NULL, UNIQUE(role, resource, action)
);

CREATE TABLE user_permission_overrides (
    id SERIAL PRIMARY KEY, user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    resource VARCHAR(100), action VARCHAR(50), granted BOOLEAN DEFAULT TRUE,
    UNIQUE(user_id, resource, action)
);
```

## 3.3 Master Data
```sql
CREATE TABLE categories (
    id SERIAL PRIMARY KEY, code VARCHAR(20) UNIQUE NOT NULL, name VARCHAR(200) NOT NULL,
    parent_id INTEGER REFERENCES categories(id), created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE products (
    id UUID PRIMARY KEY, code VARCHAR(50) UNIQUE NOT NULL, name VARCHAR(500) NOT NULL,
    barcode VARCHAR(100), unit VARCHAR(50) NOT NULL, category_id INTEGER REFERENCES categories(id),
    product_group VARCHAR(100), purchase_price DECIMAL(18,2) DEFAULT 0,
    cost_price DECIMAL(18,2) DEFAULT 0, margin DECIMAL(8,2) DEFAULT 0,
    stock_actual DECIMAL(18,4) DEFAULT 0, min_stock DECIMAL(18,4) DEFAULT 0,
    max_stock DECIMAL(18,4) DEFAULT 0, tax_rate DECIMAL(5,2) DEFAULT 0,
    commission DECIMAL(18,2) DEFAULT 0, is_service BOOLEAN DEFAULT FALSE,
    parent_product_code VARCHAR(50), pack_quantity DECIMAL(18,4) DEFAULT 1,
    is_active BOOLEAN DEFAULT TRUE, image_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE product_prices (
    id SERIAL PRIMARY KEY, product_id UUID REFERENCES products(id) ON DELETE CASCADE,
    price_level SMALLINT CHECK (price_level BETWEEN 1 AND 10),
    sell_price DECIMAL(18,2) DEFAULT 0, UNIQUE(product_id, price_level)
);

CREATE TABLE product_aliases (
    id SERIAL PRIMARY KEY, product_id UUID REFERENCES products(id) ON DELETE CASCADE,
    alias_code VARCHAR(100) UNIQUE NOT NULL
);

CREATE TABLE customers (
    id UUID PRIMARY KEY, code VARCHAR(50) UNIQUE NOT NULL, name VARCHAR(500) NOT NULL,
    address TEXT, phone VARCHAR(50), price_type SMALLINT DEFAULT 1 CHECK (price_type BETWEEN 1 AND 10),
    total_purchases DECIMAL(18,2) DEFAULT 0, outstanding_ar DECIMAL(18,2) DEFAULT 0,
    points DECIMAL(18,2) DEFAULT 0, deposit_balance DECIMAL(18,2) DEFAULT 0,
    credit_limit DECIMAL(18,2) DEFAULT 0, credit_term_days INTEGER DEFAULT 0,
    exclude_points BOOLEAN DEFAULT FALSE, is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE suppliers (
    id UUID PRIMARY KEY, code VARCHAR(50) UNIQUE NOT NULL, name VARCHAR(500) NOT NULL,
    address TEXT, phone VARCHAR(50), contact_person VARCHAR(200),
    outstanding_ap DECIMAL(18,2) DEFAULT 0, is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE salesman (
    id UUID PRIMARY KEY, code VARCHAR(50) UNIQUE NOT NULL, name VARCHAR(200) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE, created_at TIMESTAMPTZ DEFAULT NOW()
);
```

## 3.4 Transactions (FIFO)
```sql
CREATE TABLE purchase_headers (
    id UUID PRIMARY KEY, invoice_number VARCHAR(50) UNIQUE NOT NULL, purchase_date DATE NOT NULL,
    supplier_id UUID REFERENCES suppliers(id), purchase_type purchase_type NOT NULL,
    subtotal DECIMAL(18,2) DEFAULT 0, total DECIMAL(18,2) DEFAULT 0,
    down_payment DECIMAL(18,2) DEFAULT 0, tax_rate DECIMAL(5,2) DEFAULT 0,
    discount DECIMAL(5,2) DEFAULT 0, operator VARCHAR(100) NOT NULL,
    settlement settlement_status DEFAULT 'lunas', due_date DATE,
    created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- THE FIFO QUEUE — most critical table
CREATE TABLE purchase_details (
    id UUID PRIMARY KEY, purchase_header_id UUID REFERENCES purchase_headers(id) ON DELETE CASCADE,
    product_id UUID REFERENCES products(id), purchase_price DECIMAL(18,2) NOT NULL,
    quantity DECIMAL(18,4) NOT NULL, remaining DECIMAL(18,4) NOT NULL,
    discount_1 DECIMAL(8,4) DEFAULT 0, discount_2 DECIMAL(8,4) DEFAULT 0,
    discount_3 DECIMAL(8,4) DEFAULT 0, discount_4 DECIMAL(8,4) DEFAULT 0,
    tax_pct DECIMAL(5,2) DEFAULT 0, purchase_date DATE NOT NULL, purchase_time TIME NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_fifo ON purchase_details(product_id, remaining, purchase_date, purchase_time)
    WHERE remaining > 0;

CREATE TABLE sale_headers (
    id UUID PRIMARY KEY, invoice_number VARCHAR(50) UNIQUE NOT NULL, sale_date DATE NOT NULL,
    sale_time TIME DEFAULT CURRENT_TIME, payment_type payment_type NOT NULL,
    customer_id UUID REFERENCES customers(id), salesman_id UUID REFERENCES salesman(id),
    subtotal DECIMAL(18,2) DEFAULT 0, total DECIMAL(18,2) DEFAULT 0,
    down_payment DECIMAL(18,2) DEFAULT 0, settlement settlement_status DEFAULT 'lunas',
    due_date DATE, operator VARCHAR(100) NOT NULL, tax_rate DECIMAL(5,2) DEFAULT 0,
    discount DECIMAL(5,2) DEFAULT 0, commission DECIMAL(18,2) DEFAULT 0,
    card_number VARCHAR(100), points_earned DECIMAL(18,2) DEFAULT 0,
    total_paid DECIMAL(18,2) DEFAULT 0, notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE sale_details (
    id UUID PRIMARY KEY, sale_header_id UUID REFERENCES sale_headers(id) ON DELETE CASCADE,
    purchase_detail_id UUID REFERENCES purchase_details(id),
    product_id UUID REFERENCES products(id), cost_price DECIMAL(18,2) DEFAULT 0,
    sell_price DECIMAL(18,2) DEFAULT 0, quantity DECIMAL(18,4) NOT NULL,
    discount_pct DECIMAL(8,4) DEFAULT 0, tax_pct DECIMAL(5,2) DEFAULT 0,
    commission DECIMAL(18,2) DEFAULT 0, is_promo BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

## 3.5 Returns, Payments, Operations, Loyalty, Audit

```sql
-- Returns
CREATE TABLE sale_returns (...);      -- Links to sale_headers + purchase_details for FIFO reversal
CREATE TABLE purchase_returns (...);  -- Links to purchase_headers

-- Payments
CREATE TABLE receivable_payments (...);  -- Customer invoice payments
CREATE TABLE receivable_giros (...);     -- Customer cheques with status lifecycle
CREATE TABLE payable_payments (...);     -- Supplier invoice payments
CREATE TABLE payable_giros (...);        -- Supplier cheques

-- Operations
CREATE TABLE cash_transactions (...);     -- Cash in/out (direction enum)
CREATE TABLE operational_expenses (...);  -- Operating costs
CREATE TABLE stock_adjustments (...);     -- Inventory corrections
CREATE TABLE transfer_headers (...);      -- Inter-location transfers
CREATE TABLE transfer_details (...);
CREATE TABLE cashier_deposits (...);      -- Daily cash deposits
CREATE TABLE customer_deposits (...);     -- Prepaid balances
CREATE TABLE commission_payments (...);   -- Salesman commission payouts

-- Loyalty
CREATE TABLE point_balances (...);     -- Customer point balance
CREATE TABLE point_redemptions (...);  -- Point exchange records
CREATE TABLE promotions (...);         -- Point promo rules per product

-- Audit (NEW — doesn't exist in VB6)
CREATE TABLE audit_log (...);              -- JSONB old/new on all mutations
CREATE TABLE invoice_cancellations (...);  -- Sale cancellation records

-- Settings (replaces 80+ column single-row Setting table)
CREATE TABLE settings (
    id SERIAL PRIMARY KEY, key VARCHAR(100) UNIQUE NOT NULL, value TEXT,
    value_type VARCHAR(20) DEFAULT 'string', category VARCHAR(50) NOT NULL,
    description TEXT, updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Distributor-specific
CREATE TABLE stores (...);
CREATE TABLE distribution_headers (...);
CREATE TABLE distribution_details (...);
CREATE TABLE stock_opname_records (...);
```

> Full schema with all columns: see `kompres-pos/apps/api/prisma/schema.prisma` (858 lines, 38 models)

---

# Part 4: Tech Stack

| Layer | Technology | Replaces |
|---|---|---|
| Backend | NestJS + TypeScript + Prisma + PostgreSQL 16 + Redis 7 | VB6 + ADODB + Access |
| Frontend | Next.js 14 (App Router) + React + shadcn/ui + Tailwind | VB6 Forms + VSFlexGrid |
| State | Zustand (client) + TanStack Query (server) | 120+ global vars in MdlPublic |
| Data Grid | TanStack Table | VSFlexGrid 7 |
| Real-time | Socket.IO (@nestjs/websockets) | Single-machine file DB |
| PDF | Puppeteer / browser print | MdlCetak.bas (4129 LOC) |
| Auth | JWT + bcrypt + 6-role RBAC | MD5 + custom cipher + Admin/User boolean |
| Shared Types | `@kompres/shared` package | None |

### Why Prisma over TypeORM
- Auto-generated types from schema, shared with frontend
- Declarative migrations (schema diffing)
- FIFO query needs `$queryRaw` for `FOR UPDATE` anyway

### Why shadcn/ui over Ant Design
- Lightest weight, most customizable for POS terminal
- TanStack Table integration (replaces VSFlexGrid)

### Why Zustand over Redux
- Simplest API for POS cart state
- Pair with TanStack Query for server state

### Why Socket.IO
- Rooms/namespaces for per-store + admin channels
- Auto-reconnect essential for POS terminals running all day

---

# Part 5: FIFO Engine Deep Dive

## 5.1 VB6 Algorithm (MdlPenjualan.MakeFF — simplified)

```
BEGIN TRANSACTION
INSERT sale_header
FOR each item in cart:
  IF stock < needed: Try packaging conversion (KonversiLagi)
  OPEN CURSOR: purchase_details WHERE product=X AND remaining>0 ORDER BY date ASC
  WHILE remaining_to_sell > 0:
    cost = batch.price * (1-d1%) * (1-d2%) * (1-d3%) * (1-d4%) * (1+ppn%)
    consumed = MIN(batch.remaining, remaining_to_sell)
    INSERT sale_detail (batch_link, cost, quantity)
    UPDATE purchase_details SET remaining -= consumed
    remaining_to_sell -= consumed
  UPDATE product.stock_actual = SUM(all remaining)
UPDATE customer (totals, AR, points)
COMMIT TRANSACTION
```

## 5.2 New System with Row Locking

```typescript
async createSale(dto: CreateSaleDto): Promise<Sale> {
  return this.prisma.$transaction(async (tx) => {
    const header = await tx.saleHeader.create({ data: { ... } });

    for (const item of dto.items) {
      // ROW-LEVEL LOCK — prevents concurrent overselling
      const batches = await tx.$queryRaw`
        SELECT * FROM purchase_details
        WHERE product_id = ${item.productId}::uuid AND remaining > 0
        ORDER BY purchase_date ASC, purchase_time ASC
        FOR UPDATE
      `;

      let remainingToSell = item.quantity;
      for (const batch of batches) {
        if (remainingToSell <= 0) break;
        const consumed = Math.min(batch.remaining, remainingToSell);
        const costPrice = calculateCost(batch); // Decimal.js exact math

        await tx.purchaseDetail.update({
          where: { id: batch.id },
          data: { remaining: batch.remaining - consumed }
        });

        await tx.saleDetail.create({
          data: { saleHeaderId: header.id, purchaseDetailId: batch.id,
                  productId: item.productId, costPrice, sellPrice: item.sellPrice,
                  quantity: consumed, discountPct: item.discount, taxPct: item.tax }
        });

        remainingToSell -= consumed;
      }

      if (remainingToSell > 0) throw new InsufficientStockError(item.productId);
    }

    return header;
  }, { isolationLevel: 'Serializable', timeout: 10000 });
}
```

## 5.3 Multi-Discount Formula (Decimal.js)

```typescript
function calculateCost(batch: PurchaseDetail): Decimal {
  return new Decimal(batch.purchasePrice)
    .mul(new Decimal(1).minus(new Decimal(batch.discount1).div(100)))
    .mul(new Decimal(1).minus(new Decimal(batch.discount2).div(100)))
    .mul(new Decimal(1).minus(new Decimal(batch.discount3).div(100)))
    .mul(new Decimal(1).minus(new Decimal(batch.discount4).div(100)))
    .mul(new Decimal(1).plus(new Decimal(batch.taxPct).div(100)))
    .toDecimalPlaces(2);
}
```

---

# Part 6: Problem → Solution Matrix

| # | VB6 Problem | New System Solution |
|---|---|---|
| 1 | SQL injection (50+ locations) | Prisma parameterized queries |
| 2 | FIFO race condition | PostgreSQL `FOR UPDATE` |
| 3 | Silent error swallowing | NestJS exception filters |
| 4 | Floating point financial math | `DECIMAL(18,2)` + Decimal.js |
| 5 | Hardcoded DB password | Environment variables |
| 6 | Weak custom encryption | AES-256-GCM |
| 7 | MD5 password hashing | bcrypt with salt rounds |
| 8 | No concurrency control | Row locking + optimistic versioning |
| 9 | No FK constraints | PostgreSQL enforced FKs |
| 10 | No input validation | class-validator DTOs |
| 11 | Power loss = corruption | PostgreSQL WAL, crash-safe ACID |
| 12 | No audit trail | JSONB audit_log |
| 13 | Printer port leaks | Browser print / network print |
| 14 | Infinite loop in packaging | Recursive CTE with cycle detection |
| 15 | Single machine only | Cloud PostgreSQL, multi-terminal |
| 16 | No real-time sync | Socket.IO WebSocket |
| 17 | Admin/User boolean only | 6-role RBAC |
| 18 | 120+ global variables | Zustand stores + settings API |
| 19 | 2GB database limit | PostgreSQL unlimited |
| 20 | ~5 concurrent users | PostgreSQL 1000+ connections |

---

# Part 7: Application Flow & Navigation

## 7.1 Screen Flow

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

## 7.2 Login (FrmLogin)
- User ID field → name auto-fills in real-time
- Password field (masked) → Enter to submit
- MD5 hash compare → max 3 attempts → app exits
- On success: loads 80+ settings, opens FrmMenu
- **Web:** `/login` page with real-time username lookup

## 7.3 Main Menu (FrmMenu)

### Toolbar (13 Buttons)

| # | Button | Alt Key | Opens |
|---|---|---|---|
| 1 | Supplier | Alt+S | FrmPemasok |
| 2 | Barang | Alt+B | FrmBarang |
| 3 | Cetak Label | Alt+T | FrmBarangDtl |
| 4 | Pelanggan | Alt+N | FrmPelanggan |
| 5 | Pembelian | Alt+E | FrmPembelian |
| 6 | Lap Pembelian | Alt+A | FrmlapBeli |
| 7 | Penjualan | Alt+J | FrmPenjualan |
| 8 | Lap Penjualan | Alt+L | FrmlapJual |
| 9 | Kas | Alt+K | FrmKas |
| 10 | Biaya Opr | Alt+O | FrmBiaya |
| 11 | Hutang | Alt+H | FrmHutang |
| 12 | Piutang | Alt+P | FrmPiutang |
| 13 | Konfigurasi | Alt+I | FrmConfig |

**Visibility:** Per-user based on `Menu` table permissions.

### Menu Bar

#### Data Menu
| Item | Shortcut | Opens |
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
| Item | Shortcut | Opens |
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

#### Laporan Menu (17 Reports)
| Item | Shortcut | Opens |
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
| Item | Shortcut | Opens |
|---|---|---|
| Data Pengguna | Ctrl+D | frmUser |
| Hak Akses | Ctrl+H | FrmHakAkses |
| Ganti Password | Ctrl+W | FrmGantiPassword |
| Konfigurasi | — | FrmConfig |
| Refresh Data | — | FrmRefresh |
| BackUp Data | — | File copy dialog |
| Restore Data | — | File copy dialog |

### Background Timers

| Timer | Purpose | Web Equivalent |
|---|---|---|
| Timer1 | Scrolling title animation | Not needed |
| Timer2/3 | Idle auto-lock | `useIdleTimer` hook → lock overlay |
| Timer4 | Giro due notifications | WebSocket push + toast |
| Timer5 | Auto-backup | Server-side cron |
| Timer6 | Customer pole display | Not needed (no hardware display) |

---

# Part 8: POS Terminal — Sales

This is the **most critical screen** — 6,125+ lines of VB6 code (FrmPenjualan.frm).

## 8.1 Screen Layout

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
│ └─────┴──────────────────┴──────┴─────┴─────┴─────┴──────────┘ │
├─────────────────────────────────────────────────────────────────┤
│ SubTotal: 29,500  │  PPN: 0  │  Total: 29,500                  │
│  ┌──────────────────────────────────────────────┐               │
│  │           Rp 29,500                          │ ← BIG DISPLAY │
│  └──────────────────────────────────────────────┘               │
│  ○ Cash  ○ Credit Card  ○ Debit Card  ○ Transfer               │
│  ● Tunai  ○ Kredit                                              │
│  [Simpan]  [Cetak]  [Cetak P2]  [Kembali]  [Koreksi]           │
└─────────────────────────────────────────────────────────────────┘
```

## 8.2 Grid Columns

| Col | Header | Editable | Content |
|---|---|---|---|
| 0 | No | No | Row number |
| 1 | Kode Barang | Yes | Product code / barcode input |
| 2 | Nama Barang | No | Auto-filled from lookup |
| 3 | Harga | Yes* | Sell price (*permission-controlled) |
| 4 | Qty | Yes | Quantity |
| 5 | Satuan | No | Unit (Pcs, Box, etc.) |
| 6 | Disc% | Yes | Line item discount % |
| 7 | PPN% | Yes* | Tax % (*if bPPN enabled) |
| 8 | SubTotal | No | Auto-calculated |
| 9 | Stock | hidden | Current stock (internal) |
| 10 | IsService | hidden | Service item flag |
| 11 | PackageCode | hidden | Parent package code |

## 8.3 Product Entry Flow

```
User types in Col 1 (Kode) → Press Enter
│
├─ Parse "qty*code" format (e.g. "5*00010001")
│  ├─ Yes → qty=5, code=00010001
│  └─ No → qty=1, code=typed value
│
├─ Lookup chain:
│  1. Barang WHERE Kode_Barang = code
│  2. DataAlias WHERE alias = code
│  3. Barang WHERE RIGHT(Kode_Barang,4) = code
│  4. EAN13 barcode trim
│  └─ Not found → "Barang Tidak Ditemukan" beep
│
├─ If already in grid → increment existing row's Qty
├─ If stock = 0 → "Stok Barang Kosong!" warning
├─ Set price via CekHarga() (6 levels + qty thresholds)
├─ Auto-fill: name, unit, subtotal
└─ Move cursor to next empty row, Col 1
```

## 8.4 Price Level Logic (CekHarga)

```
Customer LevelHarga → selects base price (h0-h5)
Quantity thresholds (q1-q5) → upgrade to better tier

IF qty >= q5 AND h5 > 0 → h5
ELIF qty >= q4 AND h4 > 0 → h4
ELIF qty >= q3 AND h3 > 0 → h3
ELIF qty >= q2 AND h2 > 0 → h2
ELIF qty >= q1 AND h1 > 0 → h1
ELSE → base price
```

## 8.5 Grid Keyboard Navigation

| Key | Context | Action |
|---|---|---|
| Enter | Col 1 | Look up product, fill row, move to next row |
| Enter | Col 4 | Recalculate subtotal, move to next row Col 1 |
| F1 | Col 1 | Open product search dialog |
| Right Arrow | Col 1/2 | Jump to Col 3 (price) |
| Up/Down | Any | Navigate rows |
| Delete | Row | Remove line item |
| Esc | Any | Close form |

## 8.6 Payment Types

| Control | Label | Behavior |
|---|---|---|
| Option1 | Tunai | Cash (default) |
| Option2 | Kredit | Credit → due date picker, credit limit check |
| Option5 | Credit Card | → card number input (masked) |
| Option7 | Debit Card | → card number input (masked) |
| Option8 | Transfer | → bank selector (hidden unless bTrfBank) |

**Kredit rules:**
- Customer cannot be UMUM (0000)
- `outstanding_ar + new_total <= credit_limit` (if bLimitKredit)

## 8.7 Save Flow

```
Click "Simpan"
├─ Verifikasi(): at least 1 item, qty>0, price>0, customer for kredit
├─ Credit limit check (if kredit)
├─ KonversiStok() (package conversion if needed)
├─ MakeFF() — FIFO engine (see Part 5)
├─ Auto-print receipt (if bAutoFaktur)
├─ Show cash dialog (amount + change)
└─ Reset form: clear grid, new invoice#, UMUM customer, Tunai payment
```

## 8.8 Invoice Correction (Koreksi)

```
Click "Koreksi"
├─ Admin password required
├─ Open sales report → select invoice
├─ Block if: returns exist, payments made, or bLimitEdit + different day
├─ Load invoice into grid (edit mode)
├─ User modifies items
└─ Save → reverse old FIFO + create new FIFO
```

## 8.9 Receipt Layout (Thermal 80mm)

```
┌──────────────────────────────────────────┐
│        ** COMPANY NAME **                │
│     Address, City, Phone                 │
├──────────────────────────────────────────┤
│ INV-240101-001  01/01/2024 14:30         │
│ Operator: ADMIN  Sales: BUDI             │
│ Pelanggan: TOKO ABC  Pembayaran: TUNAI   │
├──────────────────────────────────────────┤
│ 5 Pcs  Indomie Goreng    3,500   17,500 │
│ 3 Pcs  Aqua 600ml        4,000   12,000 │
├──────────────────────────────────────────┤
│ Total Item: 8  GRAND TOTAL:      29,500  │
│ Bayar: 50,000  Kembali:          20,500  │
├──────────────────────────────────────────┤
│ Terbilang: dua puluh sembilan ribu       │
│ lima ratus rupiah                        │
│                                          │
│ Ttd Penerima:         Ttd Pengirim:      │
│ ____________         ____________        │
│       Terima Kasih / Thank You           │
└──────────────────────────────────────────┘
```

---

# Part 9: All Screen Interactions

## 9.1 Standard CRUD Pattern (All Master Data Forms)

### Toolbar (F2-F8)
| Key | Label | Action |
|---|---|---|
| F2 | Tambah | Add — clears fields, enables editing |
| F3 | Ubah | Edit — enables editing of selected record |
| F4 | Simpan | Save — validates + INSERT or UPDATE |
| F5 | Hapus | Delete — confirmation → soft-delete |
| F6 | Batal | Cancel — reverts to read-only |
| F7 | Cetak | Print |
| F8 | (varies) | Secondary action |
| Esc | Keluar | Close form |

### Form States
```
READ MODE: fields locked, grid clickable → fills fields on row click
EDIT MODE: fields unlocked, grid locked, Simpan/Batal enabled
SAVE: validate → INSERT/UPDATE → back to READ MODE
CANCEL: revert → back to READ MODE
```

## 9.2 Products (FrmBarang)

Extra controls beyond standard CRUD:
- Check1 "Status Non-Aktif" → show/hide inactive
- Check2 "Kode Barang Otomatis" → auto-generate codes
- F8 → open product groups (FrmKelBrg)
- Export button → file export
- Vs (main grid) + Vs2 (detail grid: prices & aliases)

Fields: code, name, barcode, unit, purchase price, sell price, 5 tiered prices, category, group, stock (read-only), min/max stock, PPN%, commission, is_service, package parent, pack qty.

## 9.3 Customers (FrmPelanggan)

Extra controls:
- "Tukar Poin" → FrmPenukaran (redeem loyalty)
- "Histori Poin" → point history view
- "Export Data" → file export
- Vs (list) + Vs2 (transaction history)
- Search bar + category filter combo

Fields: code ("0000"=UMUM walk-in), name, address, phone, category, price level (1-5/Umum), credit limit, credit term days, total purchases (read-only), outstanding AR (read-only), points (read-only), deposit (read-only), exclude_points checkbox.

## 9.4 Suppliers (FrmPemasok)

Standard CRUD. Fields: code, name, address, phone, contact person, credit term, total purchases (read-only), outstanding AP (read-only).

## 9.5 Salesman (FrmSalesman)

Standard CRUD. Fields: code, name. Plus commission summary view.

## 9.6 Purchase Entry (FrmPembelian)

Grid with 4 discount tiers: code, name, price, qty, unit, disc1%, disc2%, disc3%, disc4%, ppn%, subtotal.
- Supplier selector
- Payment: Tunai/Kredit radios
- Invoice: manual or auto-generate
- Koreksi: edit existing (password required)

Save → INSERT header + details (remaining=quantity=FIFO init) → UPDATE stock.

## 9.7 Sales Returns (FrmReturPenjualan)

Flow: select invoice → show items → enter return qty per item → save → FIFO reversal (remaining += return_qty) → update stock → reduce customer AR if kredit.

## 9.8 Purchase Returns (FrmReturPembelian)

Flow: select purchase invoice → enter return qty → save → reduce stock → reduce supplier AP if kredit.

## 9.9 Accounts Receivable — Piutang (FrmPiutang)

Layout: Tunai/Non Tunai filter, main grid (unpaid invoices), detail grid (aging), totals.
Payment flow: select invoice → enter amount → partial keeps "Belum Lunas", full sets "Lunas" → update customer AR.

## 9.10 Accounts Payable — Hutang (FrmHutang)

Same layout as Piutang but for suppliers.

## 9.11 Giro/Cheque (FrmGiro)

View pending giros → "Cairkan" (clear) reduces AR/AP → "Tolak" (bounce) keeps outstanding.

## 9.12 Cash Book (FrmKas)

Date range picker → "Tampilkan" → grid of transactions → summary: Cash In, Cash Out, Closing Balance (36pt bold).

## 9.13 Operating Expenses (FrmBiaya)

Standard CRUD: date, description, amount, category.

## 9.14 Loyalty Points (FrmPenukaran)

From FrmPelanggan → "Tukar Poin" → enter points to redeem → validate ≤ balance → save.

## 9.15 Reports (Common Pattern)

```
[Date From] [Date To] [Tampilkan] [Filter1 ▼] [Filter2 ▼]
┌────────────────────────────────────────────┐
│        Grid with subtotals & grand totals  │
└────────────────────────────────────────────┘
[Cetak] [Export] [Tutup]  Grand Total: Rp XXX
```

### 17 Report Types

| Report | Views | Key Feature |
|---|---|---|
| Sales Periodic | 3 (customer/product/operator) | Profit hidden for non-admin |
| Sales Monthly | 1 | Monthly aggregation |
| Sales Returns | 4 (customer/product/operator/detail) | Cost impact |
| Invoice Cancellations | 1 | Reasons |
| Purchase Periodic | 4 (supplier/product/detail/invoice) | 4 discount tiers |
| Purchase Returns | 2 | By supplier/product |
| Stock Mutation | 1 | In/Out/Balance per product |
| Stock Adjustment | 1 | Corrections |
| Shipping | 1 | Consolidation |
| Transfer | 1 | Inter-location |
| Point Redemption | 1 | Customer loyalty |
| Cashier Deposits | 1 | Per cashier per day |
| Customer Deposits | 1 | Prepaid balances |
| Collection (Tagihan) | 1 | Due invoices |
| AP Payments | 1 | Supplier payments |
| AR Payments | 1 | Customer payments |
| Monthly P&L | 1 | Revenue - COGS - Expenses |

## 9.16 Settings (FrmConfig — 80+ settings)

**Company:** name, address, city, phone, NPWP
**Printer:** type (Dot Matrix/Thermal), port, size (80mm/58mm), auto-cut, auto-print, multi-printer
**Tax:** PPN enabled, default rate, discount columns visible, commission tracking
**Features:** barcode mode, loyalty points, point calculation mode, credit limit enforcement, transfer bank, salesman required, auto-backup, idle lock timeout, invoice edit restriction

## 9.17 User Management (frmUser)

CRUD: user ID, full name, password (masked), level (Admin/User), active.

## 9.18 Access Rights (FrmHakAkses)

User dropdown → checkbox matrix per menu item → saves to Menu table.

## 9.19 Utility Screens

- **FrmFilterBrg:** Product search dialog (F1 from POS grid) — search by code/name/barcode/category
- **FrmFilterBon:** Invoice filter — by number/date/customer/operator
- **logAuto:** Auto-lock screen after idle timeout
- **FrmRefresh:** Database compact & repair
- **Backup/Restore:** File copy dialogs

---

# Part 10: Global Keyboard Shortcuts

## 10.1 Main Menu (Alt+ keys)

| Shortcut | Action |
|---|---|
| Alt+S | Supplier |
| Alt+B | Products |
| Alt+T | Label Printing |
| Alt+N | Customers |
| Alt+E | Purchases |
| Alt+A | Purchase Report |
| Alt+J | Sales (POS) |
| Alt+L | Sales Report |
| Alt+K | Cash Book |
| Alt+O | Operating Expenses |
| Alt+H | Accounts Payable |
| Alt+P | Accounts Receivable |
| Alt+I | Configuration |
| Esc | Exit |

## 10.2 CRUD Forms (Universal)

| Key | Action |
|---|---|
| F2 | Add new |
| F3 | Edit selected |
| F4 | Save |
| F5 | Delete |
| F6 | Cancel |
| F7 | Print |
| F8 | Secondary |
| Esc | Close |

## 10.3 POS Terminal

| Key | Action |
|---|---|
| F1 | Product search dialog (Col 1) |
| Enter (Col 1) | Look up product |
| Enter (Col 4) | Confirm qty, next row |
| 5*CODE | Sell 5 of CODE |
| Delete | Remove row |
| Esc | Close POS |

## 10.4 Menu Bar (Ctrl+ combinations)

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

# Part 11: Field Mapping

> Every Access field → PostgreSQL column. Missing fields flagged.

### Barang → products + product_prices
| Access | PostgreSQL | Notes |
|---|---|---|
| Kode_Barang (PK) | code | UUID PK added, code as unique |
| Nama_Barang | name | |
| Harga_Beli | purchase_price | |
| Harga_Jual | product_prices (level=1) | Normalized |
| Harga_Jual_2..5 | product_prices (level=2..5) | Normalized |
| Satuan | unit | |
| Stock_Aktual | stock_actual | |
| Stok_Max | max_stock | |
| Pajak | tax_rate | |
| Nilai_Komisi | commission | |
| Kategori | category_id (FK) | |
| Harga_Modal | cost_price | |
| Barcode | barcode | |
| Kode_Kemasan | parent_product_code | |
| Isi_Kemasan | pack_quantity | |

### Pelanggan → customers
| Access | PostgreSQL | Notes |
|---|---|---|
| Kode_Pelanggan | code | |
| Nama_Pelanggan | name | |
| Alamat | address | |
| Telepon | phone | |
| Tipe | price_type (SMALLINT 1-10) | |
| Limit_Kredit | credit_limit | |
| Jangka | credit_term_days | |
| Nilai_Penjualan | total_purchases | |
| Nilai_Piutang | outstanding_ar | |
| Poin | points | |
| Deposit | deposit_balance | |
| NonPoin | exclude_points | |

### Penjualan_Umum → sale_headers
| Access | PostgreSQL | Notes |
|---|---|---|
| No_Faktur_Jual | invoice_number | UUID PK added |
| Tgl_Jual | sale_date | |
| Type | payment_type (enum) | |
| Kode_Pelanggan | customer_id (FK) | |
| Nilai_Penjualan | subtotal | |
| Total_Penjualan | total | |
| DP | down_payment | |
| Pelunasan | settlement (enum) | |
| Tgl_Jatuh_Tempo | due_date | |
| Credit_Card | card_number | |

### Pembelian_Detil → purchase_details (FIFO)
| Access | PostgreSQL | Notes |
|---|---|---|
| Sisa | remaining | **FIFO KEY FIELD** |
| Harga_Beli | purchase_price | |
| Jumlah_Beli | quantity | |
| Diskon/Disc2/3/4 | discount_1/2/3/4 | |
| PPN | tax_pct | |
| Tgl_Beli | purchase_date | |
| Jam | purchase_time | |

### Fields to Add to Schema
1. `purchase_headers.tax_invoice_no` (from NoFP)
2. `purchase_details.return_quantity` (from Jumlah_Retur)
3. `receivable_giros.recipient` + `received_date`
4. `payable_giros.payer` + `received_date`
5. `stock_adjustments.qty_out` (from Jumlah_Keluar)
6. `transfer_details.source_purchase_invoice` (from NoFakBeli)
7. `products.cubication` (from Kubikasi)
8. `customers.branch` + `join_date`

---

# Part 12: Migration Phases & Task Breakdown

## Build Status

| Phase | Status | Tasks |
|---|---|---|
| Phase 1: Foundation | **COMPLETE** | Monorepo, Prisma schema, Docker, shared pkg |
| Phase 2: Core Backend | **COMPLETE** | Auth + 6 CRUD modules, 65 E2E tests passing |
| Phase 3: Transaction Engine | **COMPLETE** | FIFO, Sales, Purchases, Returns — 4/4 modules + 17 advanced tests |
| Phase 4: Payments & Finance | **COMPLETE** | AR/AP, Giro, Cash, Loyalty — 3 modules + 8 integration tests |
| Phase 4.5: Business Logic Alignment | **COMPLETE** | 19 VB6 mismatches fixed + 21 new tests |
| Phase 4.6: Deviation Fixes (TDD) | **COMPLETE** | 27 deviations fixed + 47 new tests — 92.7% VB6 alignment |
| Phase 4.7: Full VB6 Alignment (TDD) | **COMPLETE** | 17 changes across 8 batches + 23 new tests |
| Phase 4.8: Remaining Deviation Fixes (TDD) | **COMPLETE** | 5 deviations fixed + 13 new tests — 315 total E2E |
| Phase 5: Frontend - Core | NOT STARTED | Layout, POS Terminal, Purchases, PDF |
| Phase 6: Frontend - Data | NOT STARTED | Master Data, Returns, Payments, Reports |
| Phase 7: Settings & Admin | NOT STARTED | Config, Users, Access Rights |
| Phase 8: Dashboard | NOT STARTED | Real-time widgets (web-only) |

### Backend Summary (as of 2026-02-09)
- **315/315 E2E tests passing** across all modules (Phase 2-4.8)
- **81/87 deviations resolved** (~93% VB6 alignment)
- **6 remaining:** 2 intentional improvements + 4 low-impact acceptable differences
- Phase 4.8 fixes: purchase auto-numbering, price levels 2-5, kredit DP kas, batch settlement records, AP kas opt-in

---

## Phase 3: Transaction Engine (HIGHEST RISK)

### 3.1 Purchases Module
- [ ] `POST /api/purchases` — create with FIFO queue init (remaining=quantity)
- [ ] Multi-discount fields (4 tiers)
- [ ] Supplier outstanding_ap update (kredit only)
- [ ] `GET /api/purchases` — list with filters
- [ ] `GET /api/purchases/:id` — detail with items

### 3.2 FIFO Service (Port of MakeFF)
- [ ] consumeFifo — single batch covers sale
- [ ] consumeFifo — spans multiple batches
- [ ] consumeFifo — insufficient stock throws error
- [ ] consumeFifo — FIFO order (oldest first)
- [ ] consumeFifo — cost from correct batch (multi-discount formula)
- [ ] consumeFifo — concurrent access with ROW LOCKING (**most important test**)
- [ ] consumeFifo — decimal quantities (e.g., 2.5 kg)

### 3.3 Sales Module
- [ ] `POST /api/sales` — tunai sale with FIFO
- [ ] sale_detail links to purchase_detail (traceability)
- [ ] kredit sale: settlement=belum_lunas, due_date, credit limit check
- [ ] customer totals updated (total_purchases, outstanding_ar, points)
- [ ] multi-item sale, item-level + header-level discount, PPN
- [ ] 5 payment types (tunai, kredit, cc, debit, transfer)
- [ ] invoice number auto-generation
- [ ] WebSocket events (stock:updated, sale:created)
- [ ] transaction rollback on error
- [ ] `DELETE /api/sales/:id/cancel` — FIFO reversal

### 3.4 Packaging Conversion
- [ ] Simple parent-child conversion
- [ ] Cycle detection (A→B→A → error, not infinite loop)
- [ ] Sell unit B from A stock (auto-convert)

### 3.5 Returns Module
- [ ] Sales return → FIFO reversal (remaining += return_qty)
- [ ] Partial return, cannot exceed sold qty
- [ ] Customer AR + totals updated
- [ ] Purchase return → stock reduced, supplier AP updated

### 3.6 Inventory Module
- [ ] Stock adjustment (positive/negative)
- [ ] Stock transfer between locations
- [ ] Stock mutation log

### 3.7 WebSocket Module
- [ ] stock:updated event
- [ ] sale:created event
- [ ] Dashboard namespace: sales-today, top-products

---

## Phase 4: Payments + Finance

### 4.1 Receivable Payments
- [ ] Pay invoice (partial keeps belum_lunas, full sets lunas)
- [ ] Overpayment rejected
- [ ] Outstanding invoices list

### 4.2 Giro Management
- [ ] Create giro (status=belum_cair)
- [ ] Clear giro (cair → reduce AR/AP)
- [ ] Bounce giro (tolak)
- [ ] Due today list

### 4.3 Payable Payments
- [ ] Pay supplier, supplier AP reduced

### 4.4 Finance
- [ ] Cash in/out
- [ ] Operational expenses
- [ ] Cashier deposits
- [ ] Commission payments

### 4.5 Loyalty
- [ ] Points calculation (standard + promo modes)
- [ ] No points on kredit (if setting)
- [ ] Excluded customers
- [ ] Point redemption
- [ ] Customer deposits (credit/debit)

---

## Phase 5A: Layout & Navigation

> Replicate FrmMenu — the hub users see 90% of the time.

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 5A.1 Login page | FrmLogin | `/login` | P0 |
| 5A.2 Main layout with sidebar/toolbar | FrmMenu toolbar | `/(dashboard)/layout.tsx` | P0 |
| 5A.3 13 toolbar buttons with icons | Toolbar1 buttons | Sidebar nav items | P0 |
| 5A.4 Menu bar structure | Menu bar 4 groups | Command palette (Cmd+K) | P1 |
| 5A.5 Status bar (operator, time, notifications) | StatusBar | Bottom bar or header | P1 |
| 5A.6 Keyboard shortcuts (Alt+S, Alt+B, etc.) | Form_KeyDown | `useHotkeys` hook | P1 |
| 5A.7 Idle auto-lock with re-login | Timer2/3/logAuto | `useIdleTimer` → lock overlay | P1 |
| 5A.8 Per-user menu visibility (RBAC) | Menu table | Role-based nav filtering | P0 |
| 5A.9 Giro due notifications | Timer4 | WebSocket push + toast | P2 |

## Phase 5B: POS Terminal

> Replicate FrmPenjualan — cashiers use this all day every day.

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 5B.1 POS page layout | FrmPenjualan layout | `/pos/page.tsx` | P0 |
| 5B.2 Product entry grid with inline editing | VSFlexGrid Vs | TanStack Table + inline inputs | P0 |
| 5B.3 Barcode/code entry in Col 1 | Vs_AfterEdit col=1 | Auto-focus text input + lookup | P0 |
| 5B.4 Product lookup chain (code→alias→partial→EAN) | Search flow | `GET /products/lookup` | P0 |
| 5B.5 Qty*Code shortcut | Qty*code parsing | Input handler parse | P0 |
| 5B.6 Duplicate product → qty increment | Row check | Cart store merge logic | P0 |
| 5B.7 F1 product search dialog | FrmFilterBrg | Command palette / modal | P0 |
| 5B.8 Price level logic (6 levels + qty thresholds) | CekHarga() | API-side price resolution | P0 |
| 5B.9 Big total display (36pt) | Label12 | Large font component | P0 |
| 5B.10 Customer selector (UMUM default) | DataCombo1 | Combobox with search | P0 |
| 5B.11 Salesman selector | DataCombo2 | Combobox with search | P1 |
| 5B.12 Payment type radios (5 types) | Option1-2/5-8 | Radio group | P0 |
| 5B.13 Kredit → due date + credit limit check | Option2 handler | Conditional fields | P0 |
| 5B.14 Credit/Debit card → card number input | Option5/7 handler | Masked input | P1 |
| 5B.15 Transfer → bank selector | Option8 handler | Dropdown | P2 |
| 5B.16 Save flow → API call with FIFO | TombolSimpan→MakeFF | `POST /api/sales` | P0 |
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

## Phase 5C: Purchase Entry

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 5C.1 Purchase page layout | FrmPembelian | `/purchases/new` | P0 |
| 5C.2 Supplier selector | DataCombo2 | Combobox | P0 |
| 5C.3 Item grid (4 discount columns) | VSFlexGrid | TanStack Table | P0 |
| 5C.4 Payment type (Tunai/Kredit) | Option1/2 | Radio group | P0 |
| 5C.5 Invoice number (manual/auto) | Otomatis | Toggle | P0 |
| 5C.6 Save with FIFO init | Simpan | `POST /api/purchases` | P0 |
| 5C.7 Koreksi flow | Koreksi | Edit existing | P1 |

## Phase 5D: PDF/Receipt Generation

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 5D.1 Thermal receipt (80mm) template | CetakStruk() | HTML + `@media print` | P0 |
| 5D.2 Invoice A4 template | CetakInvKecil() | HTML/PDF | P1 |
| 5D.3 Surat Jalan (delivery note) | CetakInvKecil(SJ) | HTML/PDF | P2 |
| 5D.4 Terbilang utility | MdlTerbilang.bas | TypeScript port | P0 |
| 5D.5 Multi-page handling | bPage logic | CSS page breaks | P2 |
| 5D.6 Company header from settings | MCompany/MAlamat | Settings API | P0 |

## Phase 6A: Master Data Pages

> Replicate F2-F8 CRUD pattern.

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 6A.1 Reusable DataTable component | VSFlexGrid | TanStack Table + toolbar | P0 |
| 6A.2 Reusable CRUD toolbar (F2-F8) | Toolbar pattern | Toolbar + hotkeys | P0 |
| 6A.3 Products list + edit | FrmBarang | `/products` | P0 |
| 6A.4 Product detail (prices/aliases) | FrmBarang Vs2 | Tabs | P0 |
| 6A.5 Product label printing | FrmBarangDtl | `/products/[id]/labels` | P2 |
| 6A.6 Product groups | FrmKelBrg | `/products/groups` | P1 |
| 6A.7 Customers list + edit | FrmPelanggan | `/customers` | P0 |
| 6A.8 Customer detail (history/points) | Vs2/JMButton | Detail tabs | P0 |
| 6A.9 Point redemption | FrmPenukaran | Modal | P1 |
| 6A.10 Suppliers list + edit | FrmPemasok | `/suppliers` | P0 |
| 6A.11 Salesman list + edit | FrmSalesman | `/salesman` | P0 |
| 6A.12 Categories management | FrmKategori | `/categories` | P1 |
| 6A.13 Export to Excel | Export buttons | xlsx/csv download | P1 |

## Phase 6B: Returns & Payments

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 6B.1 Sales returns | FrmReturPenjualan | `/returns/sales` | P0 |
| 6B.2 Purchase returns | FrmReturPembelian | `/returns/purchases` | P0 |
| 6B.3 Accounts receivable | FrmPiutang | `/receivables` | P0 |
| 6B.4 Receivable payment flow | Payment dialog | Payment modal | P0 |
| 6B.5 Accounts payable | FrmHutang | `/payables` | P0 |
| 6B.6 Payable payment flow | Payment dialog | Payment modal | P0 |
| 6B.7 Giro management | FrmGiro | `/giro` | P1 |
| 6B.8 Giro status changes | Status buttons | Action buttons | P1 |

## Phase 6C: Finance

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 6C.1 Cash book | FrmKas | `/cash` | P0 |
| 6C.2 Operating expenses | FrmBiaya | `/expenses` | P0 |
| 6C.3 Cashier deposits | FrmSetoran | `/deposits/cashier` | P1 |
| 6C.4 Customer deposits | FrmDeposit | `/deposits/customer` | P1 |
| 6C.5 Commission payments | FrmSalesman | `/commissions` | P2 |
| 6C.6 Stock adjustments | FrmPenyesuaianStok | `/inventory/adjustments` | P0 |
| 6C.7 Stock transfers | FrmTransfer | `/inventory/transfers` | P1 |
| 6C.8 Purchase orders | FrmPemesanan | `/orders` | P2 |

## Phase 6D: Reports (17 Types)

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 6D.1 Reusable report layout | Common pattern | ReportPage component | P0 |
| 6D.2 Sales report (3 views) | FrmlapJual | `/reports/sales` | P0 |
| 6D.3 Profit column RBAC | level flag | Role-based column | P0 |
| 6D.4 Monthly sales report | FrmlapJualBulanan | `/reports/sales/monthly` | P1 |
| 6D.5 Purchase report (4 views) | FrmlapBeli | `/reports/purchases` | P0 |
| 6D.6 Sales return report | FrmlapReturJual | `/reports/returns/sales` | P1 |
| 6D.7 Purchase return report | FrmlapReturBeli | `/reports/returns/purchases` | P1 |
| 6D.8 Cancellation report | FrmlapPembatalan | `/reports/cancellations` | P2 |
| 6D.9 Stock mutation report | FrmMutasi | `/reports/stock/mutation` | P0 |
| 6D.10 Stock adjustment report | FrmlapPenyesuaian | `/reports/stock/adjustments` | P1 |
| 6D.11 Shipping report | FrmLapMuatan | `/reports/shipping` | P2 |
| 6D.12 Transfer report | FrmLapDistribusi | `/reports/transfers` | P2 |
| 6D.13 Point redemption report | FrmLapTukar | `/reports/loyalty` | P2 |
| 6D.14 Cashier deposit report | FrmLapSetor | `/reports/deposits/cashier` | P1 |
| 6D.15 Customer deposit report | FrmLapDeposit | `/reports/deposits/customer` | P2 |
| 6D.16 Collection report | FrmLapPenagihan | `/reports/collections` | P1 |
| 6D.17 AP payment report | FrmLapPembayaranHutang | `/reports/payments/payables` | P1 |
| 6D.18 AR payment report | FrmLapPembayaranPiutang | `/reports/payments/receivables` | P1 |
| 6D.19 Monthly P&L | FrmlapRLBulanan | `/reports/profit-loss` | P0 |
| 6D.20 PDF export | VSPrinter/PrintGrid | Puppeteer | P1 |
| 6D.21 Excel export | Export button | xlsx download | P1 |

## Phase 7: Settings & Admin

| Task | VB6 Source | Web Target | Priority |
|---|---|---|---|
| 7.1 Settings page (80+ settings) | FrmConfig | `/settings` | P0 |
| 7.2 Company info | Company fields | Settings tab | P0 |
| 7.3 Printer settings | Printer fields | Settings tab | P1 |
| 7.4 Feature toggles | bPPN, bPoin, etc. | Switches | P0 |
| 7.5 User management CRUD | frmUser | `/settings/users` | P0 |
| 7.6 Access rights matrix | FrmHakAkses | `/settings/access` | P0 |
| 7.7 Password change | FrmGantiPassword | `/settings/password` | P0 |
| 7.8 Database backup/restore | Backup menu | Admin settings | P2 |

## Phase 8: Dashboard (Web-Only)

| Task | Web Target | Priority |
|---|---|---|
| 8.1 Today's sales summary | `/dashboard` | P0 |
| 8.2 Real-time sales counter | WebSocket widget | P1 |
| 8.3 Top selling products | Widget | P1 |
| 8.4 Outstanding AR/AP summary | Widget | P0 |
| 8.5 Giro due alerts | Widget | P1 |
| 8.6 Low stock alerts | Widget | P1 |
| 8.7 Cashier performance | Widget | P2 |

---

## Task Summary

| Phase | Tasks | Status | Risk |
|---|---|---|---|
| 1: Foundation | ~35 | **DONE** | — |
| 2: Core Backend | ~45 | **DONE** | — |
| 3: Transaction Engine | ~30 | Next | **HIGH** |
| 4: Payments + Finance | ~25 | Blocked by 3 | Medium |
| 5A: Layout & Nav | 9 | Blocked by 3 | Low |
| 5B: POS Terminal | 27 | Blocked by 3 | **HIGH** |
| 5C: Purchase Entry | 7 | Blocked by 3 | Medium |
| 5D: PDF/Receipts | 6 | Blocked by 3 | Medium |
| 6A: Master Data | 13 | Can start now | Low |
| 6B: Returns & Payments | 8 | Blocked by 3-4 | Medium |
| 6C: Finance | 8 | Blocked by 4 | Low |
| 6D: Reports | 21 | Blocked by 3-4 | Low |
| 7: Settings & Admin | 8 | Can start now | Low |
| 8: Dashboard | 7 | Blocked by 3 | Low |
| **Total** | **~250** | | |

**Critical path:** Phase 3 (FIFO engine) → Phase 5B (POS Terminal). If those work, the rest is standard CRUD.

---

## Key Source File Reference

| VB6 File | Extract | Maps To |
|---|---|---|
| MdlPenjualan.bas | FIFO algorithm, packaging | `sales/fifo.service.ts` |
| MdlPublic.bas | 120+ globals, feature flags | Settings API + Zustand |
| MdlCetak.bas | 4129 LOC print formats | PDF templates |
| MdlGlobalFileOp.bas | CRUD helpers, DB connection | Prisma ORM |
| MdlLapJual.bas | Sales report SQL (3 modes) | Reports module |
| MdlTerbilang.bas | Number to Indonesian words | `terbilang.ts` utility |
| Encrypt.bas | Cipher (for data migration) | Migration script |
| FrmPenjualan.frm | POS UI (6125+ LOC) | `/pos` page |
| FrmMenu.frm | Main menu + 6 timers | Layout + hooks |

---

## WebSocket Architecture

```
┌──────────────────────────────────────────────────┐
│                    CLIENTS                        │
│  ┌────────┐  ┌────────┐  ┌────────┐  ┌───────┐  │
│  │Kasir 1 │  │Kasir 2 │  │Kasir 3 │  │ Owner │  │
│  └───┬────┘  └───┬────┘  └───┬────┘  └──┬────┘  │
│      └───────────┴─────┬─────┴───────────┘       │
│                  Socket.IO                        │
├────────────────────────┼─────────────────────────┤
│                  NestJS API                       │
│  /pos namespace:                                  │
│    stock:updated → all terminals                  │
│    sale:created  → dashboard                      │
│    price:updated → all terminals                  │
│  /dashboard namespace:                            │
│    sales-today, top-products, giro-due            │
│  Rooms: store:{id} (distributor), admin (profit)  │
└──────────────────────────────────────────────────┘
```

---

## API Endpoint Summary

| Group | Endpoints |
|---|---|
| Auth | `POST /auth/login`, `POST /auth/refresh`, `PUT /auth/change-password` |
| Products | `GET/POST /products`, `GET/PUT/DELETE /products/:id`, `GET /products/lookup` |
| Customers | `GET/POST /customers`, `GET/PUT/DELETE /customers/:id` |
| Suppliers | `GET/POST /suppliers`, `GET/PUT/DELETE /suppliers/:id` |
| Salesman | `GET/POST /salesman`, `GET/PUT/DELETE /salesman/:id` |
| Categories | `GET/POST /categories`, `PUT/DELETE /categories/:id` |
| Settings | `GET /settings`, `PUT /settings` |
| Sales | `POST /sales`, `GET /sales`, `GET /sales/:id`, `DELETE /sales/:id/cancel` |
| Purchases | `POST /purchases`, `GET /purchases`, `GET /purchases/:id` |
| Returns | `POST /returns/sales`, `POST /returns/purchases` |
| Payments | `POST /payments/receivables`, `POST /payments/payables` |
| Giro | `POST /giro`, `PUT /giro/:id/status` |
| Cash | `POST /cash`, `GET /cash` |
| Expenses | `POST /expenses`, `GET /expenses` |
| Inventory | `POST /inventory/adjustment`, `POST /inventory/transfer` |
| Loyalty | `POST /loyalty/redeem`, `POST /loyalty/deposits` |
| Reports | `GET /reports/{type}` (all support `?format=json\|pdf\|xlsx`) |
