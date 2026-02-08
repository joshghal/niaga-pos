import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class ChangePasswordDto {
  /**
   * The user's current password for verification.
   */
  @IsString()
  @IsNotEmpty({ message: 'Password lama tidak boleh kosong' })
  oldPassword!: string;

  /**
   * The desired new password. Minimum 6 characters for security.
   */
  @IsString()
  @IsNotEmpty({ message: 'Password baru tidak boleh kosong' })
  @MinLength(6, { message: 'Password baru minimal 6 karakter' })
  @MaxLength(128, { message: 'Password baru maksimal 128 karakter' })
  newPassword!: string;
}
