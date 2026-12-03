import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { UserProfileDto } from './user-profile.dto';

const lower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class CreateUserDto extends UserProfileDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsEmail()
  @Transform(lower)
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsString()
  roleKey!: string;

  @IsOptional() @IsBoolean() isActive?: boolean;
}
