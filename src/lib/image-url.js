export function isGooglePhotosShareUrl(value) {
  try {
    const url = new URL(String(value || ""));
    const hostname = url.hostname.toLowerCase();
    return url.protocol === "https:" && (
      hostname === "photos.app.goo.gl" ||
      hostname === "photos.google.com"
    );
  } catch {
    return false;
  }
}
