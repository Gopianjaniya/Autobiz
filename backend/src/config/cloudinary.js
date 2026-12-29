import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/AppError.js';

function getCredentials() {
    return {
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME || env.CLOUDINARY_CLOUD_NAME || '',
        api_key: process.env.CLOUDINARY_API_KEY || env.CLOUDINARY_API_KEY || '',
        api_secret: process.env.CLOUDINARY_API_SECRET || env.CLOUDINARY_API_SECRET || ''
    };
}

function configureIfReady() {
    const creds = getCredentials();
    if (!creds.cloud_name || !creds.api_key || !creds.api_secret) {
        return false;
    }
    cloudinary.config({
        cloud_name: creds.cloud_name,
        api_key: creds.api_key,
        api_secret: creds.api_secret,
        secure: true
    });
    return true;
}

// Initial configuration on boot (silent no-op if unconfigured)
configureIfReady();

function buildUploadOptions({ folder, publicId, resourceType = 'image', format = 'jpg' } = {}) {
    const options = {
        resource_type: resourceType,
        format,
        overwrite: true,
        quality: 'auto'
    };
    if (folder) options.folder = folder;
    if (publicId) options.public_id = publicId;
    return options;
}

function assertConfigured() {
    if (!cloudinaryService.isCloudinaryConfigured()) {
        throw new AppError(
            'Cloudinary image storage is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET or provide an imageUrl.',
            503
        );
    }
}

export const cloudinaryService = {
    isCloudinaryConfigured: () => configureIfReady(),

    uploadImageBuffer: async (buffer, { folder, publicId } = {}) => {
        assertConfigured();
        if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
            throw new AppError('Image file buffer is empty or invalid.', 400);
        }

        const options = buildUploadOptions({ folder, publicId });
        return new Promise((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream(options, (error, result) => {
                if (error || !result?.secure_url) {
                    logger.warn('Cloudinary buffer upload failed', {
                        folder,
                        error: error?.message || 'Missing secure_url'
                    });
                    return reject(
                        new AppError(error?.message || 'Failed to upload image to Cloudinary', 502)
                    );
                }
                return resolve({
                    secureUrl: result.secure_url,
                    publicId: result.public_id
                });
            });
            stream.end(buffer);
        });
    },

    uploadImageFile: async (localPath, { folder, publicId } = {}) => {
        assertConfigured();
        if (!localPath) {
            throw new AppError('Local image path is required.', 400);
        }

        const options = buildUploadOptions({ folder, publicId });
        try {
            const result = await cloudinary.uploader.upload(localPath, options);
            if (!result?.secure_url) {
                throw new AppError('Cloudinary upload did not return a secure URL', 502);
            }
            return {
                secureUrl: result.secure_url,
                publicId: result.public_id
            };
        } catch (error) {
            if (error instanceof AppError) throw error;
            logger.warn('Cloudinary file upload failed', {
                folder,
                error: error?.message || 'Upload error'
            });
            throw new AppError(error?.message || 'Failed to upload image file to Cloudinary', 502);
        }
    },

    uploadVideoFile: async (localPath, { folder, publicId } = {}) => {
        assertConfigured();
        if (!localPath) {
            throw new AppError('Local video path is required.', 400);
        }

        const options = buildUploadOptions({
            folder,
            publicId,
            resourceType: 'video',
            format: 'mp4'
        });
        try {
            const result = await cloudinary.uploader.upload(localPath, options);
            if (!result?.secure_url) {
                throw new AppError('Cloudinary video upload did not return a secure URL', 502);
            }
            return {
                secureUrl: result.secure_url,
                publicId: result.public_id
            };
        } catch (error) {
            if (error instanceof AppError) throw error;
            logger.warn('Cloudinary video upload failed', {
                folder,
                error: error?.message || 'Video upload error'
            });
            throw new AppError(error?.message || 'Failed to upload video file to Cloudinary', 502);
        }
    },

    deleteImage: async (publicId) => {
        if (!publicId || !cloudinaryService.isCloudinaryConfigured()) {
            return false;
        }
        try {
            await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
            return true;
        } catch (error) {
            logger.warn('Cloudinary image deletion failed (best-effort)', {
                publicId,
                error: error?.message
            });
            return false;
        }
    }
};

export const isCloudinaryConfigured = (...args) => cloudinaryService.isCloudinaryConfigured(...args);
export const uploadImageBuffer = (...args) => cloudinaryService.uploadImageBuffer(...args);
export const uploadImageFile = (...args) => cloudinaryService.uploadImageFile(...args);
export const uploadVideoFile = (...args) => cloudinaryService.uploadVideoFile(...args);
export const deleteImage = (...args) => cloudinaryService.deleteImage(...args);
