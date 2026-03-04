import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { supabaseJwtSchema } from './dto/jwt-payload.dto';

@Injectable()
export class SupabaseStrategy extends PassportStrategy(Strategy, 'supabase') {
  constructor() {
    const secret = process.env.SUPABASE_JWT_SECRET;
    if (!secret) {
      throw new Error('SUPABASE_JWT_SECRET is not set');
    }
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }
  validate(payload: unknown) {
    const result = supabaseJwtSchema.safeParse(payload);
    if (!result.success) {
      throw new UnauthorizedException('Invalid token');
    }
    return {
      userId: result.data.sub,
      email: result.data.email,
    };
  }
}
