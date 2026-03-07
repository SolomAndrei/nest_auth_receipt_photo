import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DEFAULT_TAGS } from '../common/constants';

@Injectable()
export class TagService {
  private readonly logger = new Logger(TagService.name);
  constructor(private readonly prisma: PrismaService) {}

  async getUserTags(userId: string) {
    this.logger.log(`Fetching tags for user: ${userId}`);

    try {
      const userTags = await this.prisma.tag.findMany({
        where: { userId: userId },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      });

      if (userTags.length > 0) {
        return userTags;
      }

      return DEFAULT_TAGS.map((tagName) => ({
        id: `default-${tagName.toLowerCase()}`,
        name: tagName,
      }));
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : undefined;
      // 1. Log the exact error and stack trace to the server console for the developer
      this.logger.error(
        `❌ Error fetching tags for user ${userId}: ${errorMessage}`,
        errorStack,
      );

      // 2. Throw a neat HTTP 500 exception for the frontend
      throw new InternalServerErrorException(
        'Failed to fetch tags due to a database error.',
      );
    }
  }
}
