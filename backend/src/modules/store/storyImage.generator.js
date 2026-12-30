import sharp from 'sharp';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../config/logger.js';
import { safeFetch } from '../../security/safeHttpClient.js';

const WIDTH = 1080;
const HEIGHT = 1920;

// Safe zones: top 16% (~310px) and bottom 16% (~310px -> y <= 1610) remain clear
const SAFE_TOP = 312;
const CARD_X = 80;
const CARD_Y = 432;
const CARD_W = 920;
const CARD_H = 700;

export async function fetchImageAsBuffer(url) {
    if (!url || !/^https?:\/\//i.test(url)) return null;
    try {
        // SSRF-hardened fetch (blocks private/link-local targets and unsafe redirects)
        const res = await safeFetch(url, { timeout: 10000 });
        if (!res.ok) return null;
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.startsWith('image/')) return null;
        const buffer = Buffer.from(await res.arrayBuffer());
        if (buffer.length < 64) return null;
        return buffer;
    } catch (err) {
        logger.warn(`Story image asset fetch failed (${url}): ${err.message}`);
        return null;
    }
}

export function escapeXml(value = '') {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

export function wrapText(text, maxCharsPerLine = 26, maxLines = 2) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';
    for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (candidate.length <= maxCharsPerLine) {
            current = candidate;
        } else {
            if (current) lines.push(current);
            current = word.length > maxCharsPerLine ? word.slice(0, maxCharsPerLine - 1) + '…' : word;
        }
        if (lines.length === maxLines) break;
    }
    if (current && lines.length < maxLines) lines.push(current);
    return lines;
}

export function formatPrice(price, currency = 'INR') {
    try {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: currency || 'INR',
            maximumFractionDigits: 0
        }).format(price || 0);
    } catch {
        return `₹${price || 0}`;
    }
}

/**
 * Renders the 1080x1920 (9:16) vertical story image:
 * org logo + shop name top, product image center, product name / price /
 * availability badge, and a bottom CTA banner with the public store link.
 */
export const generateStoryImage = async ({ workspace, product }) => {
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

    // --- Fetch product image & logo ---
    const [productBuffer, logoBuffer] = await Promise.all([
        fetchImageAsBuffer(product.imageUrl),
        fetchImageAsBuffer(storeSettings.logoUrl)
    ]);
    if (!productBuffer && !product.imageUrl) {
        logger.info(`No image URL for product ${product._id}; using placeholder card`);
    }

    // --- Background SVG (within vertical safe zones: 312px .. 1600px) ---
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

    const backgroundSvg = Buffer.from(`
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
        <radialGradient id="glowA" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="#3b82f6" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="glowB" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#8b5cf6" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#8b5cf6" stop-opacity="0"/>
        </radialGradient>
      </defs>

      <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#bgGrad)"/>
      <circle cx="160" cy="660" r="320" fill="url(#glowA)"/>
      <circle cx="940" cy="1340" r="320" fill="url(#glowB)"/>

      <!-- Header placed below top 16% safe zone (~310px) -->
      <text x="190" y="${SAFE_TOP + 48}" font-family="Segoe UI, Arial, sans-serif" font-size="46" font-weight="800" fill="#ffffff">${shopName}</text>
      <text x="191" y="${SAFE_TOP + 86}" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="500" fill="#7dd3fc">Fresh drop • Available on our catalog</text>

      <!-- Product card placeholder outline (image composited inside) -->
      <rect x="${CARD_X}" y="${CARD_Y}" width="${CARD_W}" height="${CARD_H}" rx="44" fill="#0f172a" fill-opacity="0.85" stroke="#334155" stroke-width="3"/>

      <!-- Product name / price / availability -->
      ${productTextSvg}
      <text x="${WIDTH / 2}" y="${priceY}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="70" font-weight="800" fill="#fbbf24">${priceText}</text>

      <rect x="${WIDTH / 2 - 170}" y="${badgeRectY}" width="340" height="58" rx="29" fill="${stockColor}" fill-opacity="0.15" stroke="${stockColor}" stroke-opacity="0.5" stroke-width="2"/>
      <text x="${WIDTH / 2}" y="${badgeTextY}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="28" font-weight="800" fill="${stockColor}" letter-spacing="4">${stockLabel}</text>

      <!-- Bottom CTA banner placed above bottom 16% safe zone (1610px..1920px clear) -->
      <rect x="60" y="1450" width="${WIDTH - 120}" height="150" rx="34" fill="url(#ctaGrad)"/>
      <text x="${WIDTH / 2}" y="1514" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="40" font-weight="800" fill="#ffffff">Order Now &amp; View Full Catalog</text>
      <text x="${WIDTH / 2}" y="1564" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="25" font-weight="600" fill="#dbeafe">Tap Link in Bio or Reply &apos;LINK&apos; for Direct Access 👆</text>
    </svg>
  `);

    const composites = [];

    // --- Product image (fitted inside the card) ---
    if (productBuffer) {
        const innerW = CARD_W - 60;
        const innerH = CARD_H - 60;
        const fitted = await sharp(productBuffer)
            .resize(innerW, innerH, { fit: 'inside', withoutEnlargement: false })
            .toBuffer();
        const meta = await sharp(fitted).metadata();
        composites.push({
            input: fitted,
            left: CARD_X + Math.round((CARD_W - meta.width) / 2),
            top: CARD_Y + Math.round((CARD_H - meta.height) / 2)
        });
    } else {
        const placeholder = Buffer.from(`
      <svg width="${CARD_W - 60}" height="${CARD_H - 60}" xmlns="http://www.w3.org/2000/svg">
        <rect width="100%" height="100%" fill="#131b2e"/>
        <text x="50%" y="47%" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="120" fill="#334155">▦</text>
        <text x="50%" y="56%" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="34" fill="#475569">Product Image</text>
      </svg>
    `);
        composites.push({
            input: placeholder,
            left: CARD_X + 30,
            top: CARD_Y + 30
        });
    }

    // --- Organization logo (below top safe zone, rounded) ---
    if (logoBuffer) {
        try {
            const logoResized = await sharp(logoBuffer)
                .resize(96, 96, { fit: 'cover' })
                .png()
                .toBuffer();
            const roundedLogo = await sharp(logoResized)
                .composite([
                    {
                        input: Buffer.from(
                            '<svg width="96" height="96"><rect width="96" height="96" rx="24"/></svg>'
                        ),
                        blend: 'dest-in'
                    }
                ])
                .png()
                .toBuffer();
            composites.push({ input: roundedLogo, left: 72, top: SAFE_TOP + 6 });
        } catch (err) {
            logger.warn(`Logo composite skipped: ${err.message}`);
        }
    }

    const base = sharp(backgroundSvg).composite(composites);
    return base.jpeg({ quality: 92 }).toBuffer();
};
