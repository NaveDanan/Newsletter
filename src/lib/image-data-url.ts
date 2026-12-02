/**
 * Shrinks an uploaded image (as a data URL) to at most `maxWidth` pixels wide
 * and re-encodes it, so records that store images inline stay small. SVG, GIF,
 * and anything that would not get smaller come back unchanged.
 */
export async function downscaleImageDataUrl(dataUrl: string, maxWidth = 800, quality = 0.82): Promise<string> {
  if (!/^data:image\/(png|jpe?g|webp);/i.test(dataUrl)) return dataUrl;
  const image = await new Promise<HTMLImageElement | null>((resolve) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => resolve(null);
    element.src = dataUrl;
  });
  if (!image || !image.naturalWidth || !image.naturalHeight) return dataUrl;

  const scale = Math.min(1, maxWidth / image.naturalWidth);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) return dataUrl;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  // Browsers that cannot encode WebP fall back to PNG; keep whichever is smaller.
  const result = canvas.toDataURL('image/webp', quality);
  return result.length < dataUrl.length ? result : dataUrl;
}
