import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity.js';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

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