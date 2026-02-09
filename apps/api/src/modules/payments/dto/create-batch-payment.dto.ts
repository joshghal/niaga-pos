import { IsDateString, IsOptional, IsString, IsUUID } from 'class-validator';

// VB6: FrmPiutang.frm Lunas_Click() — force-settles ALL old invoices
// (before current month) regardless of payment amount.
// totalAmount is no longer used; each invoice is settled for its full outstanding.
export class CreateBatchPaymentDto {
  @IsUUID('4', { message: 'ID pelanggan tidak valid' })
  customerId!: string;

  @IsDateString({}, { message: 'Tanggal pembayaran tidak valid' })
  paymentDate!: string;

  @IsOptional()
  @IsString()
  paymentMethod?: string;
}
