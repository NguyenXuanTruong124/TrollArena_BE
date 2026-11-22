import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateAppVersionDto {
  @ApiProperty({
    example: 'client',
    description: 'Application component (client, launcher, game...)',
    default: 'client',
  })
  @IsString({ message: 'component must be a string' })
  @IsNotEmpty({ message: 'component cannot be empty' })
  component: string;

  @ApiProperty({
    example: 'all',
    description: 'Operating system / Platform (all, android, windows, ios...)',
    required: false,
    default: 'all',
  })
  @IsString({ message: 'platform must be a string' })
  @IsOptional()
  platform?: string;

  @ApiProperty({
    example: '1.0.1',
    description: 'Version Code',
  })
  @IsString({ message: 'versionCode must be a string' })
  @IsNotEmpty({ message: 'versionCode cannot be empty' })
  versionCode: string;

  @ApiProperty({
    example: true,
    description: 'Whether update is mandatory (Force update)',
    required: false,
    default: true,
  })
  @IsBoolean({ message: 'isMandatoryUpdate must be a boolean (true/false)' })
  @IsOptional()
  isMandatoryUpdate?: boolean;

  @ApiProperty({
    example: 'https://storage.trollarena.com/builds/v1.0.1.apk',
    description: 'Download URL for installer or patch',
    required: false,
  })
  @IsString({ message: 'downloadUrl must be a string' })
  @IsOptional()
  downloadUrl?: string;

  @ApiProperty({
    example: 'active',
    description: 'Version status',
    required: false,
    default: 'active',
    enum: ['active', 'deprecated', 'beta'],
  })
  @IsString({ message: 'status must be a string' })
  @IsIn(['active', 'deprecated', 'beta'], {
    message: 'status can only be: active, deprecated, beta',
  })
  @IsOptional()
  status?: string;

  @ApiProperty({
    example: 'Added Ancient Arena map, connection bug fixes',
    description: 'Release notes',
    required: false,
  })
  @IsString({ message: 'releaseNotes must be a string' })
  @IsOptional()
  releaseNotes?: string;
}
