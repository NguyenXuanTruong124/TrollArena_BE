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
    let message = 'Database error occurred';

    this.logger.error(`[DB-ERROR ${exception.code}] ${exception.message}`);

    switch (exception.code) {
      // 1. Unique constraint violation
      case 'P2002': {
        status = HttpStatus.CONFLICT;
        const target = (exception.meta?.target as string[])?.join(', ') || 'field';
        message = `Data already exists in the system (duplicate: ${target})`;
        break;
      }

      // 2. Foreign key constraint violation
      case 'P2003': {
        status = HttpStatus.BAD_REQUEST;
        const fieldName = String(exception.meta?.field_name || '');
        if (fieldName.includes('category_id') || exception.message.includes('items_category_id_fkey')) {
          message = 'Category not found (categoryId does not exist)';
        } else if (fieldName.includes('server_id') || exception.message.includes('server_id_fkey')) {
          message = 'Game server not found (gameServerId does not exist)';
        } else if (fieldName.includes('map_id') || exception.message.includes('map_id_fkey')) {
          message = 'Map not found (mapId does not exist)';
        } else if (fieldName.includes('user_id') || exception.message.includes('user_id_fkey')) {
          message = 'User not found (userId does not exist)';
        } else {
          message = `Referenced entity does not exist or is invalid (${fieldName || 'foreign key'})`;
        }
        break;
      }

      // 3. Invalid UUID or column data format
      case 'P2023': {
        status = HttpStatus.BAD_REQUEST;
        message = 'Invalid ID format (valid UUID required)';
        break;
      }

      // 4. Record not found to update/delete
      case 'P2025': {
        status = HttpStatus.NOT_FOUND;
        message = (exception.meta?.cause as string) || 'Requested record not found';
        break;
      }

      // 5. Value exceeds maximum column length
      case 'P2000': {
        status = HttpStatus.BAD_REQUEST;
        message = 'Input value exceeds maximum allowed column length';
        break;
      }

      default: {
        status = HttpStatus.INTERNAL_SERVER_ERROR;
        // Strip internal file paths for clean error messages
        const cleanMsg = exception.message
          .split('\n')
          .filter((line) => !line.trim().startsWith('in ') && !line.includes('\\src\\') && !line.includes('/src/'))
          .join(' ')
          .trim();
        message = cleanMsg || 'Unknown database error';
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
