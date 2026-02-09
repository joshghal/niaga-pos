import { IsDateString, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class CreateRedemptionDto {
  @IsUUID('4', { message: 'ID pelanggan tidak valid' })
  customerId!: string;

  @IsDateString({}, { message: 'Tanggal penukaran tidak valid' })
  redemptionDate!: string;

  @IsNumber({}, { message: 'Jumlah poin harus berupa angka' })
  @Min(1, { message: 'Jumlah poin minimal 1' })
  pointsRedeemed!: number;

  @IsOptional()
  @IsString()
  notes?: string;
}
