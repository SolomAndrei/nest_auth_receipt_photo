import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TAuthUser } from './dto/jwt-payload.dto';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async syncUserProfile(user: TAuthUser) {
    return await this.prisma.user.upsert({
      where: { id: user.userId },
      update: {},
      create: {
        id: user.userId,
        email: user.email,
      },
    });
  }
}
