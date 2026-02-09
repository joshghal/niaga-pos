import Decimal from 'decimal.js';

/**
 * VB6 Alignment: SUM-based AR/AP recalculation helpers.
 *
 * VB6 recalculates outstanding balances from scratch each time
 * instead of using atomic increment/decrement. This ensures
 * consistency even if individual transactions have rounding errors.
 */

/**
 * Recalculate customer outstanding AR from SUM of unpaid sale invoices.
 * Formula: SUM(total - totalPaid) WHERE settlement = 'belum_lunas'
 * Note: totalPaid already includes downPayment (kredit: totalPaid starts at DP value),
 * so we do NOT subtract downPayment separately to avoid double-counting.
 */
export async function recalculateCustomerAr(
  tx: any,
  customerId: string,
): Promise<number> {
  const result = await tx.$queryRaw`
    SELECT COALESCE(SUM(
      CAST(total AS NUMERIC) - CAST(total_paid AS NUMERIC)
    ), 0) as outstanding
    FROM sale_headers
    WHERE customer_id = ${customerId}::uuid
      AND settlement = 'belum_lunas'
  `;
  const outstanding = Math.max(
    0,
    Number((result as any[])[0]?.outstanding ?? 0),
  );
  await tx.customer.update({
    where: { id: customerId },
    data: { outstandingAr: outstanding },
  });
  return outstanding;
}

/**
 * Recalculate supplier outstanding AP from SUM of unpaid kredit purchase invoices.
 * purchase_headers does NOT have total_paid column, so we join with:
 *   - payable_payments (direct AP payments)
 *   - payable_giros WHERE status='cair' (cleared giro payments)
 * Formula: SUM(ph.total - ph.down_payment - COALESCE(payments, 0) - COALESCE(cleared_giros, 0))
 *   WHERE settlement = 'belum_lunas' AND purchase_type = 'kredit'
 */
export async function recalculateSupplierAp(
  tx: any,
  supplierId: string,
): Promise<number> {
  const result = await tx.$queryRaw`
    SELECT COALESCE(SUM(
      CAST(ph.total AS NUMERIC)
      - CAST(ph.down_payment AS NUMERIC)
      - COALESCE(pp.paid, 0)
      - COALESCE(pg.giro_paid, 0)
    ), 0) as outstanding
    FROM purchase_headers ph
    LEFT JOIN (
      SELECT purchase_header_id, SUM(CAST(amount AS NUMERIC)) as paid
      FROM payable_payments
      GROUP BY purchase_header_id
    ) pp ON pp.purchase_header_id = ph.id
    LEFT JOIN (
      SELECT purchase_header_id, SUM(CAST(amount AS NUMERIC)) as giro_paid
      FROM payable_giros
      WHERE status = 'cair'
        AND purchase_header_id IS NOT NULL
      GROUP BY purchase_header_id
    ) pg ON pg.purchase_header_id = ph.id
    WHERE ph.supplier_id = ${supplierId}::uuid
      AND ph.settlement = 'belum_lunas'
      AND ph.purchase_type = 'kredit'
  `;
  const outstanding = Math.max(
    0,
    Number((result as any[])[0]?.outstanding ?? 0),
  );
  await tx.supplier.update({
    where: { id: supplierId },
    data: { outstandingAp: outstanding },
  });
  return outstanding;
}
