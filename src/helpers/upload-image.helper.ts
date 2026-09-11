/**
 * Helper placeholder cho việc xử lý upload ảnh (Multer / Cloudinary / S3, v.v.)
 */
export class UploadImageHelper {
  static sanitizeFileName(fileName: string): string {
    return fileName.replace(/\s+/g, '-').toLowerCase();
  }
}
