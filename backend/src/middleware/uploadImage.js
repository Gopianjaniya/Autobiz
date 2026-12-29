import multer from 'multer';
import { AppError } from '../utils/AppError.js';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: MAX_IMAGE_BYTES
    },
    fileFilter: (_req, file, cb) => {
        if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
            return cb(
                new AppError('Invalid image format. Only JPG, PNG, and WEBP images are allowed.', 400),
                false
            );
        }
        return cb(null, true);
    }
});

const singleImageHandler = upload.single('image');

export const uploadImage = (req, res, next) => {
    singleImageHandler(req, res, (err) => {
        if (!err) return next();

        if (err instanceof AppError) {
            return next(err);
        }

        if (err instanceof multer.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
                return next(new AppError('Image file size must be 5 MB or less.', 400));
            }
            if (err.code === 'LIMIT_UNEXPECTED_FILE') {
                return next(new AppError('Unexpected file field. Upload the image using the "image" field.', 400));
            }
            return next(new AppError(`Image upload error: ${err.message}`, 400));
        }

        return next(new AppError(err.message || 'Invalid image upload', 400));
    });
};
