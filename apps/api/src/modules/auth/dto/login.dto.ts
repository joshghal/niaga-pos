import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  /**
   * User login ID (maps to User.uid).
   * @example "admin"
   */
  @IsString()
  @IsNotEmpty({ message: 'User ID tidak boleh kosong' })
  @MaxLength(50, { message: 'User ID maksimal 50 karakter' })
  uid!: string;

  /**
   * Plain-text password. Will be compared with bcrypt hash.
   * @example "secret123"
   */
  @IsString()
  @IsNotEmpty({ message: 'Password tidak boleh kosong' })
  @MinLength(4, { message: 'Password minimal 4 karakter' })
  @MaxLength(128, { message: 'Password maksimal 128 karakter' })
  password!: string;
}
