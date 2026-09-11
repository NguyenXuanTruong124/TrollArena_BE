"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UploadImageHelper = void 0;
class UploadImageHelper {
    static sanitizeFileName(fileName) {
        return fileName.replace(/\s+/g, '-').toLowerCase();
    }
}
exports.UploadImageHelper = UploadImageHelper;
//# sourceMappingURL=upload-image.helper.js.map