// Compress photos before upload so mobile uploads stay fast and under the 5 MB limit (Section 3 & 8).
import imageCompression from 'browser-image-compression'

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_IMAGE_SIZE_MB = 5
export const MAX_IMAGES_PER_ITEM = 5

export function isSupportedImage(file: File): boolean {
  return ALLOWED_IMAGE_TYPES.includes(file.type)
}

export async function compressImage(file: File): Promise<File> {
  // Already small enough and reasonable dimensions: still cap dimensions/size safely.
  const compressed = await imageCompression(file, {
    maxSizeMB: 1.5,
    maxWidthOrHeight: 1600,
    useWebWorker: true,
    fileType: file.type === 'image/png' ? 'image/jpeg' : file.type || 'image/jpeg',
  })
  // Preserve a sensible filename so multipart uploads always have an extension.
  const name = file.name && /\.(jpe?g|png|webp)$/i.test(file.name) ? file.name : 'photo.jpg'
  return new File([compressed], name, { type: compressed.type || 'image/jpeg' })
}
