import { PartialType } from '@nestjs/swagger';
import { CreateGemPackageDto } from './create-gem-package.dto';

export class UpdateGemPackageDto extends PartialType(CreateGemPackageDto) {}
