import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const TARGET_ACTIONS = {
  CLIENT: ['Branches', 'Build'],
  GAME: [
    'Branches',
    'Build',
    'Deploy',
    'Backup',
    'Rollback',
    'Probe',
    'SaveBackendConfig',
  ],
  BE: ['Branches', 'Deploy', 'Rollback', 'Status', 'SaveEnv'],
  FE: ['Branches', 'Deploy', 'Rollback', 'Status', 'SaveEnv'],
} as const;

export class ManagerJobDto {
  @ApiProperty({ enum: Object.keys(TARGET_ACTIONS) })
  @IsIn(Object.keys(TARGET_ACTIONS))
  target: keyof typeof TARGET_ACTIONS;

  @ApiProperty({ enum: [...new Set(Object.values(TARGET_ACTIONS).flat())] })
  @IsIn([...new Set(Object.values(TARGET_ACTIONS).flat())])
  action: string;

  @ApiPropertyOptional({ example: 'develop' })
  @IsOptional()
  @IsString()
  @Matches(/^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,150}$/)
  branch?: string;

  @ApiPropertyOptional({ example: 720, minimum: 30, maximum: 7200 })
  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(7200)
  duration?: number;

  @ApiPropertyOptional({
    description: 'Version identifier returned by overview',
  })
  @IsOptional()
  @IsString()
  @Matches(/^[a-zA-Z0-9_-]{1,90}$/)
  version?: string;

  @ApiPropertyOptional({
    description: 'Environment file content. Admin-only; never logged.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64000)
  env?: string;

  @ApiPropertyOptional({ example: 'http://127.0.0.1:3000' })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  backendUrl?: string;

  @ApiPropertyOptional({
    description: 'Empty keeps the existing token',
    format: 'password',
  })
  @IsOptional()
  @IsString()
  @Matches(/^(?:[a-zA-Z0-9._~+/=-]{8,512})?$/)
  serverToken?: string;
}
