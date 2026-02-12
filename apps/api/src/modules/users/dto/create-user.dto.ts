import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';
import { UserRole } from '@prisma/client';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty({ message: 'User ID wajib diisi' })
  uid!: string;

  @IsString()
  @IsNotEmpty({ message: 'Nama lengkap wajib diisi' })
  fullName!: string;

  @IsString()
  @MinLength(4, { message: 'Password minimal 4 karakter' })
  password!: string;

  @IsEnum(UserRole, { message: 'Role tidak valid' })
  role!: UserRole;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
