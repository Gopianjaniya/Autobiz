import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import sharp from 'sharp';
import ffmpegPath from 'ffmpeg-static';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../config/logger.js';
import { fetchImageAsBuffer, escapeXml, wrapText, formatPrice } from './storyImage.generator.js';

const execFileAsync = promisify(execFile);

const WIDTH = 1080;
const HEIGHT = 1920;
const SAFE_TOP = 312;
const CARD_X = 80;
const CARD_Y = 432;
const CARD_W = 920;
const CARD_H = 700;
const DURATION_SECONDS = 6;
const FPS = 25;
const TOTAL_FRAMES = DURATION_SECONDS * FPS;

/**
 * Generates a 6-second 1080x1920 H.264 vertical product Reel (.mp4) with
 * smooth zoom/pan animation on the product image, INR price, availability badge,
 * and bottom CTA bar ("Comment 'LINK' or check Bio for Full Catalog").
 */
export const generateReelVideo = async ({ workspace, product, outputPath }) => {
    if (!ffmpegPath) {
        throw new AppError('FFmpeg binary is not available on this server', 500);
    }

    const storeSettings = workspace.storeSettings || {};
    const shopName = escapeXml(workspace.name || 'Our Store');
    const productNameLines = wrapText(product.name, 26, 2);
    const priceText = escapeXml(formatPrice(product.price, product.currency));
    const stockLabel =
        product.stockStatus === 'out_of_stock' ? 'OUT OF STOCK' :
        product.stockStatus === 'preorder' ? 'PRE-ORDER NOW' : 'AVAILABLE NOW';
    const stockColor =
        product.stockStatus === 'out_of_stock' ? '#f43f5e' :
        product.stockStatus === 'preorder' ? '#f59e0b' : '#10b981';

    const [productBuffer, logoBuffer] = await Promise.all([
        fetchImageAsBuffer(product.imageUrl),
        fetchImageAsBuffer(storeSettings.logoUrl)
    ]);

    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'autobiz-reel-'));
    const productFramePath = path.join(tmpDir, 'product.png');
    const overlayFramePath = path.join(tmpDir, 'overlay.png');
    const targetPath = outputPath || path.join(tmpDir, 'reel.mp4');

    try {
        // 1. Prepare crisp product canvas (920x700) for zoom/pan
        if (productBuffer) {
            await sharp(productBuffer)
                .resize(CARD_W, CARD_H, {
                    fit: 'contain',
                    background: { r: 15, g: 23, b: 42, alpha: 1 }
                })
                .png()
                .toFile(productFramePath);
        } else {
            const placeholderSvg = Buffer.from(`
              <svg width="${CARD_W}" height="${CARD_H}" xmlns="http://www.w3.org/2000/svg">
                <rect width="100%" height="100%" fill="#131b2e"/>
                <text x="50%" y="47%" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="110" fill="#334155">▦</text>
                <text x="50%" y="58%" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="34" fill="#64748b">${escapeXml(product.name || 'Featured Product')}</text>
              </svg>
            `);
            await sharp(placeholderSvg).png().toFile(productFramePath);
        }

        // 2. Build transparent-cutout 1080x1920 overlay with safe-zone branding, title, INR price, badge & CTA bar
        const titleStartY = 1192;
        const lineHeight = 58;
        const productTextSvg = productNameLines
            .map(
                (line, i) =>
                    `<text x="${WIDTH / 2}" y="${titleStartY + i * lineHeight}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="48" font-weight="700" fill="#ffffff">${escapeXml(line)}</text>`
            )
            .join('\n');
        const priceY = titleStartY + productNameLines.length * lineHeight + 24;
        const badgeRectY = priceY + 24;
        const badgeTextY = badgeRectY + 40;

        const overlaySvg = Buffer.from(`
          <svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#090d16"/>
                <stop offset="55%" stop-color="#0c1430"/>
                <stop offset="100%" stop-color="#141b38"/>
              </linearGradient>
              <linearGradient id="ctaGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#2563eb"/>
                <stop offset="50%" stop-color="#4f46e5"/>
                <stop offset="100%" stop-color="#7c3aed"/>
              </linearGradient>
              <mask id="cardWindow">
                <rect width="${WIDTH}" height="${HEIGHT}" fill="#ffffff"/>
                <rect x="${CARD_X}" y="${CARD_Y}" width="${CARD_W}" height="${CARD_H}" rx="44" fill="#000000"/>
              </mask>
            </defs>

            <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#bgGrad)" mask="url(#cardWindow)"/>
            <rect x="${CARD_X}" y="${CARD_Y}" width="${CARD_W}" height="${CARD_H}" rx="44" fill="none" stroke="#334155" stroke-width="3"/>

            <!-- Header below top safe zone -->
            <text x="190" y="${SAFE_TOP + 48}" font-family="Segoe UI, Arial, sans-serif" font-size="46" font-weight="800" fill="#ffffff">${shopName}</text>
            <text x="191" y="${SAFE_TOP + 86}" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="600" fill="#f472b6">NEW ARRIVAL REEL • TAP TO EXPLORE</text>

            <!-- Product name / INR price / AVAILABLE NOW badge -->
            ${productTextSvg}
            <text x="${WIDTH / 2}" y="${priceY}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="70" font-weight="800" fill="#fbbf24">${priceText}</text>

            <rect x="${WIDTH / 2 - 170}" y="${badgeRectY}" width="340" height="58" rx="29" fill="${stockColor}" fill-opacity="0.18" stroke="${stockColor}" stroke-opacity="0.55" stroke-width="2"/>
            <text x="${WIDTH / 2}" y="${badgeTextY}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="28" font-weight="800" fill="${stockColor}" letter-spacing="4">${stockLabel}</text>

            <!-- Bottom CTA bar above bottom safe zone -->
            <rect x="60" y="1450" width="${WIDTH - 120}" height="150" rx="34" fill="url(#ctaGrad)"/>
            <text x="${WIDTH / 2}" y="1514" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="36" font-weight="800" fill="#ffffff">Comment &apos;LINK&apos; or check Bio for Full Catalog</text>
            <text x="${WIDTH / 2}" y="1564" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="25" font-weight="600" fill="#dbeafe">Instant Direct Product Link in Your DM 👆</text>
          </svg>
        `);

        const overlayComposites = [];
        if (logoBuffer) {
            try {
                const logoResized = await sharp(logoBuffer)
                    .resize(96, 96, { fit: 'cover' })
                    .png()
                    .toBuffer();
                const roundedLogo = await sharp(logoResized)
                    .composite([
                        {
                            input: Buffer.from('<svg width="96" height="96"><rect width="96" height="96" rx="24"/></svg>'),
                            blend: 'dest-in'
                        }
                    ])
                    .png()
                    .toBuffer();
                overlayComposites.push({ input: roundedLogo, left: 72, top: SAFE_TOP + 6 });
            } catch (err) {
                logger.warn(`Reel logo composite skipped: ${err.message}`);
            }
        }

        await sharp(overlaySvg)
            .composite(overlayComposites)
            .png()
            .toFile(overlayFramePath);

        await fs.mkdir(path.dirname(targetPath), { recursive: true });

        // 3. Render 6s vertical H.264 MP4 with smooth zoom/pan on the product image
        const filterComplex = [
            `color=c=#090d16:s=${WIDTH}x${HEIGHT}:d=${DURATION_SECONDS}:r=${FPS}[base]`,
            `[0:v]scale=1150:875:force_original_aspect_ratio=increase,crop=1150:875,zoompan=z='min(zoom+0.0012,1.16)':x='iw/2-(iw/zoom/2)+sin(on/${FPS})*15':y='ih/2-(ih/zoom/2)':d=${TOTAL_FRAMES}:s=${CARD_W}x${CARD_H}:fps=${FPS}[prod]`,
            `[base][prod]overlay=${CARD_X}:${CARD_Y}:shortest=1[withprod]`,
            `[withprod][1:v]overlay=0:0:shortest=1,format=yuv420p[out]`
        ].join(';');

        await execFileAsync(
            ffmpegPath,
            [
                '-y',
                '-loop', '1', '-framerate', String(FPS), '-i', productFramePath,
                '-loop', '1', '-framerate', String(FPS), '-i', overlayFramePath,
                '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
                '-filter_complex', filterComplex,
                '-map', '[out]',
                '-map', '2:a',
                '-t', String(DURATION_SECONDS),
                '-c:v', 'libx264',
                '-threads', '1',
                '-rc-lookahead', '10',
                '-preset', 'ultrafast',
                '-tune', 'stillimage',
                '-pix_fmt', 'yuv420p',
                '-c:a', 'aac',
                '-b:a', '64k',
                '-movflags', '+faststart',
                '-shortest',
                targetPath
            ],
            { timeout: 45000 }
        );

        return targetPath;
    } finally {
        await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
};
