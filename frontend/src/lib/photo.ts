const MAX_SIDE = 1600

/** The size that fits inside MAX_SIDE with the same shape. Never bigger than the original. */
export function fit(width: number, height: number, most = MAX_SIDE) {
  const k = Math.min(1, most / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) }
}

/**
 * A smaller JPEG, made on the phone, so less data is sent and hidden data such as the place is gone.
 * If this browser cannot open the photo (HEIC on many phones), the original is sent and the server opens it.
 */
export async function shrink(file: File): Promise<Blob> {
  try {
    const picture = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const size = fit(picture.width, picture.height)
    const canvas = Object.assign(document.createElement('canvas'), size)
    const pen = canvas.getContext('2d')
    if (!pen) return file
    pen.fillStyle = '#fff' // a see-through PNG would become black
    pen.fillRect(0, 0, size.width, size.height)
    pen.drawImage(picture, 0, 0, size.width, size.height)
    picture.close()
    return (await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85))) ?? file
  } catch {
    return file
  }
}
