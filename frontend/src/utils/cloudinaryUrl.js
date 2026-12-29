/**
 * Inserts Cloudinary on-the-fly thumbnail transformations (`c_fill,w_600,q_auto,f_auto`)
 * for Cloudinary delivery URLs. Non-Cloudinary URLs are returned unchanged.
 */
export function toProductThumbUrl(url, transform = "c_fill,w_600,q_auto,f_auto") {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed.includes("res.cloudinary.com") || !trimmed.includes("/upload/")) {
    return trimmed;
  }
  return trimmed.replace(/\/upload\/(?!(?:[^/]*,)?(?:w_|c_))/, `/upload/${transform}/`);
}
