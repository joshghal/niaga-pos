import { IsBoolean, IsDateString, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class CreateCustomerDepositDto {
  @IsDateString({}, { message: 'Tanggal deposit tidak valid' })
  depositDate!: string;

  @IsUUID('4', { message: 'ID pelanggan tidak valid' })
  customerId!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  creditAmount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  debitAmount?: number;

  @IsOptional()
  @IsString()
  source?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsBoolean()
  createKasEntry?: boolean;
}
