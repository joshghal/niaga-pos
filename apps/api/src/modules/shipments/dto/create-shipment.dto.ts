import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateShipmentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  shipmentNo!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  invoiceNumber!: string;
}
