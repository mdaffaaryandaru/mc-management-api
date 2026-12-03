import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  MESSAGE_TEMPLATE_TYPES,
  type MessageTemplateType,
} from '../entities/message-template.entity';

export class CreateMessageTemplateDto {
  @IsOptional()
  @IsIn(MESSAGE_TEMPLATE_TYPES)
  type?: MessageTemplateType;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  title!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  content!: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateMessageTemplateDto {
  @IsOptional()
  @IsIn(MESSAGE_TEMPLATE_TYPES)
  type?: MessageTemplateType;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  content?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class QueryMessageTemplateDto {
  @IsOptional()
  @IsIn(MESSAGE_TEMPLATE_TYPES)
  type?: MessageTemplateType;

  @IsOptional()
  @IsIn(['true', 'false'])
  activeOnly?: 'true' | 'false';
}
