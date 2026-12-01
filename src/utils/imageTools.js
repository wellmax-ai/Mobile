/**
 * Tiện ích ảnh dùng chung cho app mobile.
 * - Ảnh chứng từ / nội dung: tối đa 1600px.
 * - Ảnh chấm công / khuôn mặt: tối đa 1000px (đủ để nhận diện, nhẹ để tải nhanh).
 */

export const DOC_MAX_DIMENSION = 1600
export const FACE_MAX_DIMENSION = 1000

export function dataUrlToFile(dataUrl, fileName = 'photo.jpg') {
  const [meta, base64] = String(dataUrl).split(',')
  const mime = /:(.*?);/.exec(meta)?.[1] || 'image/jpeg'
  const binary = atob(base64 || '')
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new File([bytes], fileName, { type: mime })
}

export function readImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Không đọc được ảnh.'))
    image.src = source
  })
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'))
    reader.readAsDataURL(file)
  })
}

/** Thu nhỏ ảnh giữ tỉ lệ, cạnh dài nhất ≤ maxDimension. */
export async function resizeDataUrl(dataUrl, maxDimension = DOC_MAX_DIMENSION, quality = 0.85) {
  const image = await readImage(dataUrl)
  const width = image.naturalWidth || image.width
  const height = image.naturalHeight || image.height
  if (!width || !height) throw new Error('Ảnh không hợp lệ.')

  const scale = Math.min(1, maxDimension / Math.max(width, height))
  const targetWidth = Math.max(1, Math.round(width * scale))
  const targetHeight = Math.max(1, Math.round(height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = targetWidth
  canvas.height = targetHeight
  const context = canvas.getContext('2d')
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, targetWidth, targetHeight)
  return canvas.toDataURL('image/jpeg', quality)
}

/** Nén + thu nhỏ ảnh trước khi tải lên (mặc định 1600px; khuôn mặt dùng 1000px). */
export async function compressImageFile(file, maxDimension = DOC_MAX_DIMENSION, quality = 0.85) {
  const dataUrl = await fileToDataUrl(file)
  const resized = await resizeDataUrl(dataUrl, maxDimension, quality)
  const baseName = String(file?.name || 'photo').replace(/\.[^.]+$/, '')
  return { dataUrl: resized, file: dataUrlToFile(resized, `${baseName}.jpg`) }
}
