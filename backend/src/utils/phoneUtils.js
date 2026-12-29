/**
 * Indian phone / WhatsApp number utilities.
 *
 * formatIndianWhatsAppNumber('8770915122')      -> '918770915122'
 * formatIndianWhatsAppNumber('+91 87709 15122') -> '918770915122'
 * formatIndianWhatsAppNumber('918770915122')    -> '918770915122'
 * formatIndianWhatsAppNumber('08770915122')     -> '918770915122'
 * formatIndianWhatsAppNumber('+1-555-123-4567') -> '15551234567' (non-Indian passthrough)
 */
export const formatIndianWhatsAppNumber = (rawPhone) => {
    if (!rawPhone) return '';
    let digits = String(rawPhone).replace(/\D/g, '');
    if (!digits) return '';
    // Strip leading trunk zeros (e.g. '08770915122' -> '8770915122')
    digits = digits.replace(/^0+/, '');
    if (digits.length === 10) {
        return `91${digits}`;
    }
    if (digits.length === 12 && digits.startsWith('91')) {
        return digits;
    }
    // Anything else (already fully international, other countries) — return as-is
    return digits;
};

/**
 * Storage form: keeps a readable E.164-style value ('+918770915122').
 * Use this when persisting phone numbers so '8770915122' and '+91 8770915122'
 * always normalize to the identical stored value.
 */
export const normalizePhoneForStorage = (rawPhone) => {
    const digits = formatIndianWhatsAppNumber(rawPhone);
    return digits ? `+${digits}` : '';
};

/**
 * All raw variants a legacy record might have been saved with — used for
 * matching old rows during duplicate lookups.
 */
export const phoneLookupVariants = (rawPhone) => {
    const trimmed = String(rawPhone || '').trim();
    const digits = formatIndianWhatsAppNumber(trimmed);
    const variants = new Set();
    if (trimmed) variants.add(trimmed);
    if (digits) {
        variants.add(digits);
        variants.add(`+${digits}`);
        if (digits.startsWith('91') && digits.length === 12) variants.add(digits.slice(2));
    }
    return [...variants];
};
