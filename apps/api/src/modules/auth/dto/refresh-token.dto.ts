import { IsNotEmpty, IsString } from 'class-validator';

export class RefreshTokenDto {
  /**
   * The refresh token. Sent via HttpOnly cookie automatically, but also
   * accepted in the request body as a fallback for non-browser clients.
   */
  @IsString()
  @IsNotEmpty({ message: 'Refresh token tidak boleh kosong' })
  refreshToken!: string;
}
