import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Res,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // ------------------------------------------------------------------
  // POST /api/auth/login
  // ------------------------------------------------------------------
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } }) // 5 attempts per minute
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { accessToken, refreshToken, user } = await this.authService.login(
      dto.uid,
      dto.password,
    );

    this.setTokenCookies(res, accessToken, refreshToken);

    return {
      message: 'Login berhasil',
      user,
      // Also include tokens in body for non-browser clients
      accessToken,
      refreshToken,
    };
  }

  // ------------------------------------------------------------------
  // POST /api/auth/refresh
  // ------------------------------------------------------------------
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } }) // 10 refreshes per minute
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    // Read refresh token from cookie first, body as fallback
    const refreshToken =
      req.cookies?.refresh_token || req.body?.refreshToken;

    if (!refreshToken) {
      return res.status(HttpStatus.UNAUTHORIZED).json({
        statusCode: HttpStatus.UNAUTHORIZED,
        message: 'Refresh token tidak ditemukan',
        error: 'Unauthorized',
      });
    }

    const tokens = await this.authService.refreshToken(refreshToken);

    this.setTokenCookies(res, tokens.accessToken, tokens.refreshToken);

    return {
      message: 'Token diperbarui',
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  // ------------------------------------------------------------------
  // PUT /api/auth/change-password
  // ------------------------------------------------------------------
  @Put('change-password')
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @CurrentUser('sub') userId: string,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.changePassword(
      userId,
      dto.oldPassword,
      dto.newPassword,
    );

    // Clear cookies since all tokens are revoked after password change
    this.clearTokenCookies(res);

    return {
      message: 'Password berhasil diubah. Silakan login kembali.',
    };
  }

  // ------------------------------------------------------------------
  // POST /api/auth/logout
  // ------------------------------------------------------------------
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken =
      req.cookies?.refresh_token || req.body?.refreshToken;

    if (refreshToken) {
      await this.authService.logout(refreshToken);
    }

    this.clearTokenCookies(res);

    return { message: 'Logout berhasil' };
  }

  // ------------------------------------------------------------------
  // GET /api/auth/time  (public — returns server timestamp)
  // ------------------------------------------------------------------
  @Public()
  @Get('time')
  getServerTime() {
    const now = new Date();
    return {
      iso: now.toISOString(),
      date: now.toISOString().slice(0, 10),
      timestamp: now.getTime(),
    };
  }

  // ------------------------------------------------------------------
  // GET /api/auth/permissions
  // ------------------------------------------------------------------
  @Get('permissions')
  async getPermissions(@CurrentUser('sub') userId: string) {
    const permissions = await this.authService.getEffectivePermissions(userId);

    return {
      message: 'Izin efektif pengguna',
      ...permissions,
    };
  }

  // ====================================================================
  // Cookie helpers
  // ====================================================================

  /**
   * Set HttpOnly, Secure, SameSite cookies for both tokens.
   * Access token and refresh token are stored in separate cookies
   * to allow different paths / lifetimes.
   */
  private setTokenCookies(
    res: Response,
    accessToken: string,
    refreshToken: string,
  ): void {
    const isProduction = process.env.NODE_ENV === 'production';

    // Access token cookie
    res.cookie('access_token', accessToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'strict' : 'lax',
      maxAge: this.authService.accessTtlSeconds * 1000,
      path: '/',
    });

    // Refresh token cookie — narrower path for security
    res.cookie('refresh_token', refreshToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'strict' : 'lax',
      maxAge: this.authService.refreshTtlSeconds * 1000,
      path: '/api/auth',
    });
  }

  /**
   * Clear both token cookies on logout or password change.
   */
  private clearTokenCookies(res: Response): void {
    const isProduction = process.env.NODE_ENV === 'production';

    res.clearCookie('access_token', {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'strict' : 'lax',
      path: '/',
    });

    res.clearCookie('refresh_token', {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'strict' : 'lax',
      path: '/api/auth',
    });
  }
}
