import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { RequestWithUser } from './user-id.guard.js';

/**
 * Controller parameter: the id of the user making this request.
 * Only works on routes protected by UserIdGuard (which sets it).
 */
export const CurrentUserId = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string =>
    context.switchToHttp().getRequest<RequestWithUser>().userId,
);