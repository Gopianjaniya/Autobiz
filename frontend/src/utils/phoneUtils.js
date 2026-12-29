/**
 * Indian phone / WhatsApp number utilities (frontend mirror of backend utils/phoneUtils.js).
 *
 * formatIndianWhatsAppNumber('8770915122')      -> '918770915122'
 * formatIndianWhatsAppNumber('+91 87709 15122') -> '918770915122'
 * formatIndianWhatsAppNumber('918770915122')    -> '918770915122'
 * formatIndianWhatsAppNumber('08770915122')     -> '918770915122'
 */
export const formatIndianWhatsAppNumber = (rawPhone) => {
  if (!rawPhone) return "";
  let digits = String(rawPhone).replace(/\D/g, "");
  if (!digits) return "";
  digits = digits.replace(/^0+/, "");
  if (digits.length === 10) {
    return `91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits;
  }
  return digits;
};

/** Pretty display form: '+91 87709 15122' style for the UI. */
export const prettyIndianPhone = (rawPhone) => {
  const digits = formatIndianWhatsAppNumber(rawPhone);
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return rawPhone || "";
};
