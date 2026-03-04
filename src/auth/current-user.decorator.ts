import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { TSupabaseJwtPayload } from './dto/jwt-payload.dto';

interface RequestWithUser {
  user: TSupabaseJwtPayload;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<RequestWithUser>();
    return request.user;
  },
);
