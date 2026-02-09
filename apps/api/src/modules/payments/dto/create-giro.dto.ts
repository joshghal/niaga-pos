import {
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class CreateReceivableGiroDto {
  @IsString({ message: 'Nomor giro tidak boleh kosong' })
  giroNumber!: string;

  @IsUUID('4', { message: 'ID pelanggan tidak valid' })
  customerId!: string;

  @IsNumber({}, { message: 'Jumlah giro harus berupa angka' })
  @Min(0.01, { message: 'Jumlah giro harus lebih dari 0' })
  amount!: number;

  @IsDateString({}, { message: 'Tanggal jatuh tempo tidak valid' })
  dueDate!: string;

  @IsOptional()
  @IsString()
  recipient?: string;

  @IsOptional()
  @IsUUID('4')
  saleHeaderId?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreatePayableGiroDto {
  @IsString({ message: 'Nomor giro tidak boleh kosong' })
  giroNumber!: string;

  @IsUUID('4', { message: 'ID supplier tidak valid' })
  supplierId!: string;

  @IsNumber({}, { message: 'Jumlah giro harus berupa angka' })
  @Min(0.01, { message: 'Jumlah giro harus lebih dari 0' })
  amount!: number;

  @IsDateString({}, { message: 'Tanggal jatuh tempo tidak valid' })
  dueDate!: string;

  @IsOptional()
  @IsString()
  payer?: string;

  @IsOptional()
  @IsUUID('4')
  purchaseHeaderId?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
