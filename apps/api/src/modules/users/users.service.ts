import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { QueryUsersDto } from './dto/query-users.dto';
import { UserRole } from '@prisma/client';

const BCRYPT_ROUNDS = 12;

const userSelectWithoutPassword = {
  id: true,
  uid: true,
  fullName: true,
  role: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
};

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryUsersDto) {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const where: any = {};

    if (query.search) {
      where.OR = [
        { uid: { contains: query.search, mode: 'insensitive' } },
        { fullName: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (query.role) {
      where.role = query.role;
    }

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: userSelectWithoutPassword,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: userSelectWithoutPassword,
    });

    if (!user) {
      throw new NotFoundException('User tidak ditemukan');
    }

    return user;
  }

  async create(dto: CreateUserDto) {
    // Check uid uniqueness
    const existing = await this.prisma.user.findUnique({
      where: { uid: dto.uid },
    });

    if (existing) {
      throw new ConflictException('User ID sudah digunakan');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    const user = await this.prisma.user.create({
      data: {
        uid: dto.uid,
        fullName: dto.fullName,
        passwordHash,
        role: dto.role,
        isActive: dto.isActive ?? true,
      },
      select: userSelectWithoutPassword,
    });

    return user;
  }

  async update(id: string, dto: UpdateUserDto) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException('User tidak ditemukan');
    }

    // Prevent last super_admin demotion
    if (user.role === UserRole.super_admin && dto.role && dto.role !== UserRole.super_admin) {
      const superAdminCount = await this.prisma.user.count({
        where: { role: UserRole.super_admin, isActive: true },
      });
      if (superAdminCount <= 1) {
        throw new BadRequestException('Tidak dapat mengubah role super admin terakhir');
      }
    }

    // Prevent last super_admin deactivation
    if (user.role === UserRole.super_admin && dto.isActive === false) {
      const superAdminCount = await this.prisma.user.count({
        where: { role: UserRole.super_admin, isActive: true },
      });
      if (superAdminCount <= 1) {
        throw new BadRequestException('Tidak dapat menonaktifkan super admin terakhir');
      }
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: dto,
      select: userSelectWithoutPassword,
    });

    return updated;
  }

  async resetPassword(id: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException('User tidak ditemukan');
    }

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

    await this.prisma.user.update({
      where: { id },
      data: { passwordHash },
    });

    return { message: 'Password berhasil direset' };
  }

  async softDelete(id: string, currentUserId: string) {
    // Prevent self-delete
    if (id === currentUserId) {
      throw new BadRequestException('Tidak dapat menghapus akun sendiri');
    }

    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException('User tidak ditemukan');
    }

    // Prevent deleting last super_admin
    if (user.role === UserRole.super_admin) {
      const superAdminCount = await this.prisma.user.count({
        where: { role: UserRole.super_admin, isActive: true },
      });
      if (superAdminCount <= 1) {
        throw new BadRequestException('Tidak dapat menghapus super admin terakhir');
      }
    }

    await this.prisma.user.update({
      where: { id },
      data: { isActive: false },
    });

    return { message: 'User berhasil dinonaktifkan' };
  }

  async getPermissions(userId: string) {
    const permissions = await this.prisma.userPermissionOverride.findMany({
      where: { userId },
      select: {
        id: true,
        resource: true,
        action: true,
        granted: true,
      },
    });
    return permissions;
  }

  async updatePermissions(
    userId: string,
    permissions: Array<{ resource: string; action: string; granted: boolean }>,
  ) {
    // Verify user exists
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User tidak ditemukan');
    }

    // Use transaction: delete old overrides, create new ones
    await this.prisma.$transaction(async (tx) => {
      await tx.userPermissionOverride.deleteMany({ where: { userId } });
      if (permissions.length > 0) {
        await tx.userPermissionOverride.createMany({
          data: permissions.map((p) => ({ userId, ...p })),
        });
      }
    });

    // Return updated permissions
    return this.getPermissions(userId);
  }
}
