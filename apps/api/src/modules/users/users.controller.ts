import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { QueryUsersDto } from './dto/query-users.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';
import { IsNotEmpty, IsString, MinLength, IsArray, ValidateNested, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';

class ResetPasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'Password baru wajib diisi' })
  @MinLength(4, { message: 'Password minimal 4 karakter' })
  newPassword!: string;
}

class PermissionItemDto {
  @IsString()
  resource!: string;

  @IsString()
  action!: string;

  @IsBoolean()
  granted!: boolean;
}

class UpdatePermissionsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PermissionItemDto)
  permissions!: PermissionItemDto[];
}

@Controller('users')
@Roles(UserRole.admin, UserRole.super_admin)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  async findAll(@Query() query: QueryUsersDto) {
    return this.usersService.findAll(query);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUuidPipe) id: string) {
    const user = await this.usersService.findOne(id);
    return { data: user };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateUserDto) {
    const user = await this.usersService.create(dto);
    return { message: 'User berhasil ditambahkan', data: user };
  }

  @Put(':id')
  async update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateUserDto,
  ) {
    const user = await this.usersService.update(id, dto);
    return { message: 'User berhasil diperbarui', data: user };
  }

  @Roles(UserRole.super_admin)
  @Put(':id/reset-password')
  async resetPassword(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: ResetPasswordDto,
  ) {
    return this.usersService.resetPassword(id, dto.newPassword);
  }

  @Roles(UserRole.super_admin)
  @Delete(':id')
  async softDelete(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.usersService.softDelete(id, user.sub);
  }

  @Roles(UserRole.admin, UserRole.super_admin)
  @Get(':id/permissions')
  async getPermissions(@Param('id', ParseUuidPipe) id: string) {
    const permissions = await this.usersService.getPermissions(id);
    return { data: permissions };
  }

  @Roles(UserRole.admin, UserRole.super_admin)
  @Put(':id/permissions')
  async updatePermissions(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdatePermissionsDto,
  ) {
    const permissions = await this.usersService.updatePermissions(id, dto.permissions);
    return { message: 'Permissions updated', data: permissions };
  }
}
