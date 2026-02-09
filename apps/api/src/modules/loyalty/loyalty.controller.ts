import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { LoyaltyService } from './loyalty.service';
import { CreateRedemptionDto } from './dto/create-redemption.dto';
import { QueryRedemptionDto } from './dto/query-loyalty.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';

@Controller('loyalty')
export class LoyaltyController {
  constructor(private readonly loyaltyService: LoyaltyService) {}

  // ------------------------------------------------------------------
  // GET /api/loyalty/points/:customerId — get point balance
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin, UserRole.cashier)
  @Get('points/:customerId')
  async getPointBalance(
    @Param('customerId', ParseUuidPipe) customerId: string,
  ) {
    return this.loyaltyService.getPointBalance(customerId);
  }

  // ------------------------------------------------------------------
  // POST /api/loyalty/points/:customerId/add — add points to customer
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Post('points/:customerId/add')
  @HttpCode(HttpStatus.OK)
  async addPoints(
    @Param('customerId', ParseUuidPipe) customerId: string,
    @Body('points') points: number,
    @CurrentUser('fullName') operator: string,
  ) {
    const result = await this.loyaltyService.addPoints(
      customerId,
      points,
      operator,
    );
    return { message: 'Poin berhasil ditambahkan', data: result };
  }

  // ------------------------------------------------------------------
  // GET /api/loyalty/redemptions — paginated redemption list
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Get('redemptions')
  async findRedemptions(@Query() query: QueryRedemptionDto) {
    return this.loyaltyService.findRedemptions(query);
  }

  // ------------------------------------------------------------------
  // POST /api/loyalty/redemptions — redeem points
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin, UserRole.cashier)
  @Post('redemptions')
  @HttpCode(HttpStatus.CREATED)
  async createRedemption(
    @Body() dto: CreateRedemptionDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const redemption = await this.loyaltyService.createRedemption(
      dto,
      operator,
    );
    return { message: 'Penukaran poin berhasil', data: redemption };
  }

  // ------------------------------------------------------------------
  // PATCH /api/loyalty/redemptions/:id/cancel — cancel redemption
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Patch('redemptions/:id/cancel')
  async cancelRedemption(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser('fullName') operator: string,
  ) {
    const result = await this.loyaltyService.cancelRedemption(id, operator);
    return { message: 'Penukaran poin berhasil dibatalkan', data: result };
  }
}
