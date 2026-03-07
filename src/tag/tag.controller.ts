import { Controller, Get, UseGuards, Logger } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import type { TAuthUser } from '../auth/dto/jwt-payload.dto';
import { TagService } from './tag.service';

@ApiTags('Tags')
@Controller('tag')
export class TagController {
  private readonly logger = new Logger(TagController.name);
  constructor(private readonly tagService: TagService) {}

  @Get()
  @UseGuards(AuthGuard('supabase'))
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get all user tags',
    description:
      'Returns a list of available tags for the user (custom or default) to use in UI dropdowns.',
  })
  async getUserTags(@CurrentUser() user: TAuthUser) {
    this.logger.log(`👤 Request to get tags from: ${user.email}`);

    const tags = await this.tagService.getUserTags(user.userId);

    return {
      message: 'Tags fetched successfully',
      data: tags,
    };
  }
}
