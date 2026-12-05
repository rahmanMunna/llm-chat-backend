import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class ChatRequestDto {
  @ApiProperty({
    description: 'What the user typed. Leading/trailing spaces are removed.',
    example: 'My name is Oni. I am learning NestJS.',
    maxLength: 4000,
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  message: string;

  @ApiPropertyOptional({
    description:
      'Leave out on the first message. To continue a chat, send back the conversation_id from the previous reply.',
    format: 'uuid',
    example: '3f1c2b9e-8a4d-4c2e-9b1a-7d6e5f4a3b2c',
  })
  @IsOptional()
  @IsUUID()
  conversation_id?: string;
  
}
