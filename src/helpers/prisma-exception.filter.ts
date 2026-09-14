import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { Prisma } from '@prisma/client';

@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('PrismaExceptionFilter');

  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Lỗi cơ sở dữ liệu';

    this.logger.error(`[DB-ERROR ${exception.code}] ${exception.message}`);

    switch (exception.code) {
      // 1. Trùng lặp dữ liệu (Unique constraint violation)
      case 'P2002': {
        status = HttpStatus.CONFLICT;
        const target = (exception.meta?.target as string[])?.join(', ') || 'trường dữ liệu';
        message = `Dữ liệu đã tồn tại trong hệ thống (trùng lặp: ${target})`;
        break;
      }

      // 2. Không tìm thấy khoá ngoại liên kết (Foreign key constraint violation)
      case 'P2003': {
        status = HttpStatus.BAD_REQUEST;
        const fieldName = String(exception.meta?.field_name || '');
        if (fieldName.includes('category_id') || exception.message.includes('items_category_id_fkey')) {
          message = 'Không tìm thấy categoryId (Danh mục không tồn tại)';
        } else if (fieldName.includes('server_id') || exception.message.includes('server_id_fkey')) {
          message = 'Không tìm thấy gameServerId (Máy chủ game không tồn tại)';
        } else if (fieldName.includes('map_id') || exception.message.includes('map_id_fkey')) {
          message = 'Không tìm thấy mapId (Bản đồ không tồn tại)';
        } else if (fieldName.includes('user_id') || exception.message.includes('user_id_fkey')) {
          message = 'Không tìm thấy userId (Người dùng không tồn tại)';
        } else {
          message = `Dữ liệu liên kết không tồn tại hoặc không hợp lệ (${fieldName || 'khóa ngoại'})`;
        }
        break;
      }

      // 3. Sai định dạng dữ liệu cột (vd: UUID không hợp lệ)
      case 'P2023': {
        status = HttpStatus.BAD_REQUEST;
        message = 'Định dạng mã ID không hợp lệ (yêu cầu định dạng UUID)';
        break;
      }

      // 4. Không tìm thấy bản ghi để update/delete
      case 'P2025': {
        status = HttpStatus.NOT_FOUND;
        message = (exception.meta?.cause as string) || 'Không tìm thấy bản ghi yêu cầu';
        break;
      }

      // 5. Giá trị vượt quá độ dài cột
      case 'P2000': {
        status = HttpStatus.BAD_REQUEST;
        message = 'Giá trị nhập vào vượt quá độ dài tối đa cho phép của cột dữ liệu';
        break;
      }

      default: {
        status = HttpStatus.INTERNAL_SERVER_ERROR;
        // Loại bỏ các đường dẫn file nội bộ (C:\Users\...) để trả về lỗi gọn gàng, an toàn
        const cleanMsg = exception.message
          .split('\n')
          .filter((line) => !line.trim().startsWith('in ') && !line.includes('\\src\\') && !line.includes('/src/'))
          .join(' ')
          .trim();
        message = cleanMsg || 'Lỗi cơ sở dữ liệu không xác định';
        break;
      }
    }

    response.status(status).json({
      statusCode: status,
      message,
      errorCode: exception.code,
      timestamp: new Date().toISOString(),
    });
  }
}
