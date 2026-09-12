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
    description: 'Thành phần ứng dụng (client, launcher, game...)',
    default: 'client',
  })
  @IsString({ message: 'component phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'component không được để trống' })
  component: string;

  @ApiProperty({
    example: 'all',
    description: 'Hệ điều hành / Nền tảng (all, android, windows, ios...)',
    required: false,
    default: 'all',
  })
  @IsString({ message: 'platform phải là chuỗi ký tự' })
  @IsOptional()
  platform?: string;

  @ApiProperty({
    example: '1.0.1',
    description: 'Mã số phiên bản (Version Code)',
  })
  @IsString({ message: 'versionCode phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'versionCode không được để trống' })
  versionCode: string;

  @ApiProperty({
    example: true,
    description: 'Bắt buộc cập nhật để vào game hay không (Force update)',
    required: false,
    default: true,
  })
  @IsBoolean({ message: 'isMandatoryUpdate phải là kiểu boolean (true/false)' })
  @IsOptional()
  isMandatoryUpdate?: boolean;

  @ApiProperty({
    example: 'https://storage.trollarena.com/builds/v1.0.1.apk',
    description: 'Đường dẫn tải file cài đặt hoặc bản vá',
    required: false,
  })
  @IsString({ message: 'downloadUrl phải là chuỗi ký tự' })
  @IsOptional()
  downloadUrl?: string;

  @ApiProperty({
    example: 'active',
    description: 'Trạng thái phiên bản',
    required: false,
    default: 'active',
    enum: ['active', 'deprecated', 'beta'],
  })
  @IsString({ message: 'status phải là chuỗi ký tự' })
  @IsIn(['active', 'deprecated', 'beta'], {
    message: 'status chỉ có thể là: active, deprecated, beta',
  })
  @IsOptional()
  status?: string;

  @ApiProperty({
    example: 'Cập nhật thêm Map Đấu trường Cổ Đại, sửa lỗi kết nối',
    description: 'Ghi chú nội dung bản cập nhật',
    required: false,
  })
  @IsString({ message: 'releaseNotes phải là chuỗi ký tự' })
  @IsOptional()
  releaseNotes?: string;
}
