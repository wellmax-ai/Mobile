/**
 * Đối chiếu khuôn mặt ngay trên máy (không gửi ảnh lên server).
 *
 * Cách làm: cắt vùng khuôn mặt → chuẩn hoá 64×64 → mô tả bằng histogram hướng cạnh
 * (HOG-lite 8×8 ô × 9 hướng) nên ít phụ thuộc màu da/ánh sáng → so sánh cosine
 * với các ảnh khuôn mặt đã đăng ký trong Hồ sơ cá nhân.
 *
 * Lưu ý: đây là đối chiếu sơ bộ trên thiết bị, dùng để xác nhận "đúng người đang đăng nhập"
 * trước khi bấm Check-in. Muốn nhận diện sinh trắc học chính xác cao cần mô hình embedding
 * (face-api/ONNX) — khi nâng cấp chỉ cần thay hàm describeFace().
 */

const SIZE = 64
const CELLS = 8
const BINS = 9
const MIN_GRADIENT = 6

const descriptorCache = new Map()

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Không tải được ảnh khuôn mặt.'))
    image.src = source
  })
}

function sourceSize(source) {
  return {
    width: source?.videoWidth || source?.naturalWidth || source?.width || 0,
    height: source?.videoHeight || source?.naturalHeight || source?.height || 0
  }
}

/** Véc-tơ đặc trưng (576 chiều, đã chuẩn hoá) của vùng khuôn mặt. */
export function describeFace(source, box = null) {
  const { width, height } = sourceSize(source)
  if (!width || !height) return null

  let sx
  let sy
  let sw
  let sh
  if (box && box.width > 0 && box.height > 0) {
    const padX = box.width * 0.15
    const padY = box.height * 0.15
    sx = Math.max(0, box.x - padX)
    sy = Math.max(0, box.y - padY)
    sw = Math.min(width - sx, box.width + padX * 2)
    sh = Math.min(height - sy, box.height + padY * 2)
  } else {
    // Không có box: lấy hình vuông ở giữa (khung chấm công luôn hướng mặt vào giữa).
    const side = Math.min(width, height)
    sx = (width - side) / 2
    sy = (height - side) / 2
    sw = side
    sh = side
  }
  if (sw <= 0 || sh <= 0) return null

  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, SIZE, SIZE)

  const { data } = ctx.getImageData(0, 0, SIZE, SIZE)
  const gray = new Float32Array(SIZE * SIZE)
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    gray[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
  }

  const cellSize = SIZE / CELLS
  const vector = new Float32Array(CELLS * CELLS * BINS)
  for (let cy = 0; cy < CELLS; cy += 1) {
    for (let cx = 0; cx < CELLS; cx += 1) {
      const base = (cy * CELLS + cx) * BINS
      for (let y = 1; y < cellSize - 1; y += 1) {
        for (let x = 1; x < cellSize - 1; x += 1) {
          const px = Math.floor(cx * cellSize + x)
          const py = Math.floor(cy * cellSize + y)
          const gx = gray[py * SIZE + px + 1] - gray[py * SIZE + px - 1]
          const gy = gray[(py + 1) * SIZE + px] - gray[(py - 1) * SIZE + px]
          const magnitude = Math.hypot(gx, gy)
          if (magnitude < MIN_GRADIENT) continue
          const angle = (Math.atan2(gy, gx) + Math.PI) / (2 * Math.PI)
          const bin = Math.min(BINS - 1, Math.floor(angle * BINS))
          vector[base + bin] += magnitude
        }
      }
    }
  }

  let norm = 0
  for (let i = 0; i < vector.length; i += 1) norm += vector[i] * vector[i]
  norm = Math.sqrt(norm) || 1
  for (let i = 0; i < vector.length; i += 1) vector[i] /= norm
  return vector
}

export async function describeFaceFromUrl(url) {
  if (!url) return null
  if (descriptorCache.has(url)) return descriptorCache.get(url)
  try {
    const image = await loadImage(url)
    const descriptor = describeFace(image)
    descriptorCache.set(url, descriptor)
    return descriptor
  } catch {
    descriptorCache.set(url, null)
    return null
  }
}

/** Tạo danh sách véc-tơ từ các ảnh khuôn mặt đã đăng ký. */
export async function buildReferenceDescriptors(urls) {
  const list = []
  for (const url of urls || []) {
    const descriptor = await describeFaceFromUrl(url)
    if (descriptor) list.push(descriptor)
  }
  return list
}

export function similarity(a, b) {
  if (!a || !b || a.length !== b.length) return 0
  let dot = 0
  for (let i = 0; i < a.length; i += 1) dot += a[i] * b[i]
  return dot
}

/** Điểm khớp cao nhất với dữ liệu đã đăng ký (0..1). */
export function bestMatchScore(descriptor, references) {
  if (!descriptor || !references?.length) return 0
  let best = 0
  for (const reference of references) {
    const score = similarity(descriptor, reference)
    if (score > best) best = score
  }
  return best
}

/** Khớp rõ ràng (hiển thị "Xin chào …"). */
export const MATCH_THRESHOLD = 0.94
/** Gần khớp: hiển thị nhắc chỉnh tư thế/ánh sáng thay vì chào tên. */
export const NEAR_THRESHOLD = 0.88
