// Shrinks a photo in the browser before uploading it: big enough to look good on a phone,
// small enough not to fill the server (a 12 MP phone photo of ~4 MB ends up around 150 KB).
// Drawing it on a canvas also drops the EXIF metadata, GPS location included.

const MAX_SIDE = 1280
const MAX_BYTES = 400 * 1024 // same limit the server enforces

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

export async function compressPhoto(file: File): Promise<Blob> {
  // createImageBitmap applies the EXIF rotation, so portrait photos stay upright.
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)

  const canvas = document.createElement('canvas')
  // Lower the quality first, then the size, until it fits.
  for (const [quality, shrink] of [[0.78, 1], [0.65, 1], [0.6, 0.8], [0.55, 0.6]] as const) {
    canvas.width = Math.round(w * shrink)
    canvas.height = Math.round(h * shrink)
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    // Safari before 17 can't encode WebP and silently returns PNG: fall back to JPEG then.
    let blob = await toBlob(canvas, 'image/webp', quality)
    if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', quality)
    if (blob && blob.size <= MAX_BYTES) {
      bitmap.close()
      return blob
    }
  }
  bitmap.close()
  throw new Error('photo_too_big')
}
