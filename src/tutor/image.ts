/** Redimensionne une image (côté max `maxSide`) et la renvoie en JPEG base64, sans en-tête data:. */
export async function toJpegBase64(file: Blob, maxSide = 1024, quality = 0.85): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const dataUrl = canvas.toDataURL("image/jpeg", quality);
  return dataUrl.slice(dataUrl.indexOf(",") + 1);
}

/** Petite vignette (data URL JPEG) pour afficher l'image dans la conversation et la séance. */
export async function toThumbnail(file: Blob): Promise<string> {
  return "data:image/jpeg;base64," + (await toJpegBase64(file, 240, 0.7));
}
