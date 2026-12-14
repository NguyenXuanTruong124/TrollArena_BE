export class UploadImageHelper {
  static sanitizeFileName(fileName: string): string {
    return fileName.replace(/\s+/g, '-').toLowerCase();
  }
}
