# Prompt: Deep VB6 vs NestJS Deviation Recheck

## Context

You are working on a VB6 POS migration project (kOMPRES — "Selling Management System-Grosir" v6.0 by Centraldata Software). The original VB6 + MS Access app has been migrated to NestJS + Prisma + PostgreSQL.

**Phases 1-4.5 are COMPLETE** with all Priority 1-3 fixes applied.
**232/232 E2E tests passing.**
**49/85 deviations resolved (57.6% resolution rate).**

### What Has Already Been Fixed

Before auditing, review the current `DEVIATION_AUDIT_REPORT.md` which tracks all 85 deviations and their resolution status. The following fix rounds are COMPLETE:

- **Priority 1 (Fixes 1-12):** Critical business logic — service items, FIFO cost, giro validations, purchase returns, kas entries, UMUM guards, stock adjustments
- **Priority 2 (Fixes 13-22):** Missing features — non-invoice returns (3 modes), sell price on purchase, isBranch, AP clamping, permission overrides, commission tracking, profit-based loyalty, branch transfers, packaging conversion
- **Priority 3 (Fixes 23-35):** Alignment/polish — auto-number formats (YYMMDD), FIFO validasi filter, UMUM guards, non-admin visibility, feature flags, point reversal, overpayment refund, kas defaults, totalPaid consistency, expense cascade

### Remaining Open Deviations (36 items)

- **2 HIGH** — Both intentional (cancellation audit trail, stored point balance)
- **26 MEDIUM** — Various (see Section 22 of audit report)
- **8 LOW** — Acceptable differences

## Before You Start — READ THESE FILES FIRST

Read every file listed below in full before doing ANY analysis. Do not skip any file.

### VB6 Architecture Documentation
1. `docs/ARCHITECTURE.md` — System architecture overview
2. `docs/DATABASE.md` — Full database schema (all tables, fields, relationships)
3. `docs/FLOWS.md` — All business flows and use cases
4. `docs/MODULES.md` — Module and form reference

### Migration Plan & Current Audit
5. `kompres-pos/MIGRATION_PLAN.md` — Single source of truth for migration
6. `kompres-pos/DEVIATION_AUDIT_REPORT.md` — Current deviation status (49 resolved, 36 remaining)
7. `kompres-pos/apps/api/prisma/schema.prisma` — Current Prisma schema (30+ models, 6 enums)

### All NestJS Service Files (Business Logic)
8. `kompres-pos/apps/api/src/modules/sales/sales.service.ts`
9. `kompres-pos/apps/api/src/modules/sales/fifo.service.ts`
10. `kompres-pos/apps/api/src/modules/purchases/purchases.service.ts`
11. `kompres-pos/apps/api/src/modules/returns/returns.service.ts`
12. `kompres-pos/apps/api/src/modules/payments/payments.service.ts`
13. `kompres-pos/apps/api/src/modules/finance/finance.service.ts`
14. `kompres-pos/apps/api/src/modules/inventory/inventory.service.ts`
15. `kompres-pos/apps/api/src/modules/loyalty/loyalty.service.ts`
16. `kompres-pos/apps/api/src/modules/products/products.service.ts`
17. `kompres-pos/apps/api/src/modules/products/packaging.service.ts`
18. `kompres-pos/apps/api/src/modules/customers/customers.service.ts`
19. `kompres-pos/apps/api/src/modules/suppliers/suppliers.service.ts`
20. `kompres-pos/apps/api/src/modules/settings/settings.service.ts`
21. `kompres-pos/apps/api/src/modules/auth/auth.service.ts`

### Auth & Permission System
22. `kompres-pos/apps/api/src/common/guards/roles.guard.ts`
23. `kompres-pos/apps/api/src/common/decorators/resource.decorator.ts`

### All DTOs (Data Contracts)
24. `kompres-pos/apps/api/src/modules/sales/dto/create-sale.dto.ts`
25. `kompres-pos/apps/api/src/modules/purchases/dto/create-purchase.dto.ts`
26. `kompres-pos/apps/api/src/modules/returns/dto/create-sale-return.dto.ts`
27. `kompres-pos/apps/api/src/modules/returns/dto/create-purchase-return.dto.ts`
28. `kompres-pos/apps/api/src/modules/payments/dto/` — ALL files in this directory
29. `kompres-pos/apps/api/src/modules/finance/dto/` — ALL files in this directory
30. `kompres-pos/apps/api/src/modules/products/dto/` — ALL product DTOs
31. `kompres-pos/apps/api/src/modules/customers/dto/create-customer.dto.ts`

### E2E Tests (Current Behavior Specification)
32. `kompres-pos/apps/api/test/app.e2e-spec.ts` — 232 tests, read all

### Seed Data
33. `kompres-pos/apps/api/prisma/seed.ts`

### VB6 Source Code (for comparison)
34. `POS GROSIR NEW - 2025/Mdl/MdlPenjualan.bas` — Sales + FIFO logic
35. `POS GROSIR NEW - 2025/Mdl/MdlCetak.bas` — Print/receipt logic
36. `POS GROSIR NEW - 2025/Mdl/MdlPublic.bas` — Global variables
37. `POS GROSIR NEW - 2025/Mdl/MdlGlobalFileOp.bas` — DB helpers
38. `POS GROSIR NEW - 2025/Mdl/MdlLapJual.bas` — Sales reports
39. `POS GROSIR NEW - 2025/Form/FrmPenjualan.frm` — POS form (6125+ LOC)
40. `POS GROSIR NEW - 2025/Form/FrmPembelian.frm` — Purchase form
41. `POS GROSIR NEW - 2025/Form/FrmReturPenjualan.frm` — Sale return form
42. `POS GROSIR NEW - 2025/Form/FrmReturPembelian.frm` — Purchase return form
43. `POS GROSIR NEW - 2025/Form/FrmPiutang.frm` — Accounts receivable
44. `POS GROSIR NEW - 2025/Form/FrmHutang.frm` — Accounts payable
45. `POS GROSIR NEW - 2025/Form/FrmGiro.frm` — Giro/cheque management
46. `POS GROSIR NEW - 2025/Form/FrmKas.frm` — Cash book
47. `POS GROSIR NEW - 2025/Form/FrmBiaya.frm` — Operational expenses
48. `POS GROSIR NEW - 2025/Form/FrmDeposit.frm` — Customer deposits
49. `POS GROSIR NEW - 2025/Form/FrmPembayaranKomisi.frm` — Commission payments
50. `POS GROSIR NEW - 2025/Form/FrmPenyesuaianStok.frm` — Stock adjustments
51. `POS GROSIR NEW - 2025/Form/FrmTransfer.frm` — Stock transfers
52. `POS GROSIR NEW - 2025/Form/FrmBarang.frm` — Products
53. `POS GROSIR NEW - 2025/Form/FrmPelanggan.frm` — Customers
54. `POS GROSIR NEW - 2025/Form/FrmMenu.frm` — Main menu

## Task

After reading ALL files above, perform a **comprehensive deviation recheck** with two goals:

### Goal 1: Verify Resolved Deviations

For each of the 49 RESOLVED deviations in the audit report, verify:
1. The fix is actually implemented in the NestJS code
2. The fix correctly matches the VB6 behavior
3. There are no regressions or partial implementations

Report any that are NOT truly resolved.

### Goal 2: Find NEW Deviations

Look for deviations that were **missed in the original audit**:
1. Business logic in VB6 that has no NestJS equivalent
2. NestJS behaviors that don't exist in VB6 (fabricated)
3. Calculation differences not caught before
4. Edge cases in VB6 that NestJS doesn't handle
5. Side effects (kas entries, AR/AP updates, stock changes) that differ

### Goal 3: Reassess Remaining MEDIUM Deviations

For each of the 26 remaining MEDIUM deviations:
1. Confirm they are still valid (not already fixed)
2. Re-evaluate their impact given the current codebase state
3. Determine if any should be upgraded to HIGH or downgraded to LOW

### Audit Structure

For each module, evaluate these dimensions:

1. **Data model completeness** — Are all VB6 database fields present in Prisma schema?
2. **Business logic accuracy** — Does the NestJS service match VB6 step-by-step?
3. **Calculation precision** — Do formulas (FIFO, discounts, tax, totals) produce identical results?
4. **Side effects** — Does the NestJS code produce the same cascading effects (kas entries, AR/AP updates, stock changes, loyalty points)?
5. **Validation rules** — Does the NestJS code enforce the same constraints as VB6?
6. **Edge cases** — Are VB6 edge cases (zero quantity, UMUM customer, no stock, cancelled items) handled identically?
7. **Fabricated behaviors** — Are there any behaviors in NestJS that DON'T exist in VB6?

### Modules to Audit

| # | Module | VB6 Source | NestJS Service |
|---|--------|-----------|----------------|
| 1 | Sales + FIFO | MdlPenjualan + FrmPenjualan | sales.service + fifo.service |
| 2 | Purchases | FrmPembelian | purchases.service |
| 3 | Sale Returns | FrmReturPenjualan | returns.service |
| 4 | Purchase Returns | FrmReturPembelian | returns.service |
| 5 | AR Payments | FrmPiutang | payments.service |
| 6 | AP Payments | FrmHutang | payments.service |
| 7 | Giro Management | FrmGiro | payments.service |
| 8 | Cash Book | FrmKas | finance.service |
| 9 | Expenses | FrmBiaya | finance.service |
| 10 | Customer Deposits | FrmDeposit | finance.service |
| 11 | Commissions | FrmPembayaranKomisi | finance.service |
| 12 | Stock Adjustments | FrmPenyesuaianStok | inventory.service |
| 13 | Stock Transfers | FrmTransfer | inventory.service |
| 14 | Loyalty/Points | FrmPelanggan + Promo | loyalty.service |
| 15 | Auth/RBAC | FrmLogin + MdlPublic + FrmMenu | auth.service + roles.guard |
| 16 | Products/Packaging | FrmBarang | products.service + packaging.service |

### Output Format

For each module, produce:

```
## Module: [Name]
### Match Level: [FULL MATCH / CLOSE MATCH / PARTIAL / MISMATCH]

### Verified Resolved:
- [DEV-XX] [description] — Correctly fixed ✅ / Partially fixed ⚠️ / Not fixed ❌

### New Deviations Found:
- **[NEW-DEV-XX]** [description]
  - VB6: [exact behavior with line references]
  - NestJS: [current behavior]
  - Impact: [HIGH/MEDIUM/LOW]

### Remaining MEDIUM Reassessment:
- [DEV-XX] — Still MEDIUM / Upgrade to HIGH / Downgrade to LOW
  - Reason: [justification]
```

### Final Summary

After all modules, produce:
1. A verification status table (all 49 resolved items: ✅/⚠️/❌)
2. A list of NEW deviations found
3. An updated remaining deviations table with reassessed priorities
4. Updated total counts

## Important Rules

- **ONLY report confirmed deviations** — if unsure, say "NEEDS VERIFICATION"
- **Always cite VB6 line numbers** for each deviation
- **Do NOT suggest improvements** beyond matching VB6 behavior
- **Ignore UI/form layout differences** — focus only on business logic, data, and side effects
- **Consider the full E2E test suite** as a behavior specification — if a test covers a behavior, note it
- **Cross-reference with DEVIATION_AUDIT_REPORT.md** — don't duplicate existing entries
