import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { isUUID } from 'class-validator';
import type { Request } from 'express';
import { UsersService } from './users.service.js';

/** Our requests carry the user id after this guard has run. */
export interface RequestWithUser extends Request {
  userId: string;
}

/**
 * Identifies WHO is calling, before any controller method runs.
 *
 * TEMPORARY identity: the browser creates a random UUID once and sends it in
 * the X-User-Id header. It's an anonymous account per browser, with no password.
 * A later step replaces this with real login (JWT); controllers won't change,
 * because they only use @CurrentUserId().
 */
@Injectable()
export class UserIdGuard implements CanActivate {
  constructor(private readonly users: UsersService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const userId = request.header('x-user-id');

    if (!userId || !isUUID(userId)) {
      throw new UnauthorizedException('Missing or invalid X-User-Id header');
    }

    await this.users.ensureExists(userId); // first visit: create the user row
    request.userId = userId;
    return true;
  }
}