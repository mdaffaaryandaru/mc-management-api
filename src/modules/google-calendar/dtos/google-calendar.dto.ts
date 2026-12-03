import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class GoogleCalendarAuthUrlQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  frontendOrigin?: string;

  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value === 'boolean') return value;
    if (value === 'true' || value === '1') return true;
    if (value === 'false' || value === '0') return false;
    return undefined;
  })
  @IsBoolean()
  popup?: boolean;
}

export class UpdateGoogleCalendarSettingsDto {
  @IsOptional()
  @IsBoolean()
  twoWayEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  autoPushEvents?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  calendarId?: string;
}
