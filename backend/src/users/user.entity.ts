import {
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Conversation } from '../chat/entities/conversation.entity.js';
import { Memory } from '../memory/memory.entity.js';


@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @OneToMany(() => Conversation, (conversation) => conversation.user)
  conversations: Relation<Conversation[]>;

  @OneToMany(() => Memory, (memory) => memory.user)
  memories: Relation<Memory[]>;
}