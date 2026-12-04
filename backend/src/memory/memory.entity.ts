import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Conversation } from '../chat/entities/conversation.entity.js';
import { User } from '../users/user.entity.js';

@Entity('memories')
@Index(['userId'])
export class Memory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, (user) => user.memories, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<User>;

  /** One fact, in plain words: "Name is Munna" */
  @Column({ type: 'text' })
  content: string;

  // Which chat this fact came from. If that chat is deleted, keep the fact.
  @Column({ name: 'source_conversation_id', type: 'uuid', nullable: true })
  sourceConversationId: string | null;

  @ManyToOne(() => Conversation, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'source_conversation_id' })
  sourceConversation: Relation<Conversation> | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}