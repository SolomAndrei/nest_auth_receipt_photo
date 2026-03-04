import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CurrentUser } from './current-user.decorator';
import type { TAuthUser } from './dto/jwt-payload.dto';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @UseGuards(AuthGuard('supabase'))
  @Get('profile')
  async getProfile(@CurrentUser() user: TAuthUser) {
    return this.authService.syncUserProfile(user);
  }
}
