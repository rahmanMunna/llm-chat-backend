import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity.js';
import { DEV_USER_ID } from './users.constants.js';

@Injectable()
export class UsersService implements OnModuleInit {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  /** Runs once at startup: make sure the temporary dev user exists. */
  async onModuleInit(): Promise<void> {
    await this.ensureExists(DEV_USER_ID);
  }

  /** Create the user if missing. Safe to call many times (idempotent). */
  async ensureExists(id: string): Promise<void> {
    await this.users
      .createQueryBuilder()
      .insert()
      .values({ id })
      .orIgnore() // ON CONFLICT DO NOTHING
      .execute();
  }
}