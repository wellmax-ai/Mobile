/**
 * Kiểm tra chất lượng ảnh khuôn mặt trước khi dùng làm dữ liệu chấm công.
 * Chạy hoàn toàn trên máy (không gửi ảnh đi đâu) nên phản hồi tức thì khi chụp.
 *
 * Các tiêu chí bám theo yêu cầu nhận diện khuôn mặt:
 * đủ sáng · tương phản · rõ nét (không rung) · khuôn mặt nằm giữa khung · vừa khung.
 * Nếu trình duyệt/thiết bị hỗ trợ `FaceDetector` thì kiểm tra thêm số khuôn mặt + kích thước.
 */

const ANALYSIS_SIZE = 160

const CHECK_META = {
  brightness: { label: 'Đủ ánh sáng', weight: 2 },
  contrast: { label: 'Tương phản rõ', weight: 1 },
  sharpness: { label: 'Ảnh rõ nét (không rung)', weight: 2.5 },
  face: { label: 'Thấy rõ khuôn mặt trong khung', weight: 3 },
  center: { label: 'Khuôn mặt ở giữa khung', weight: 1.5 },
  size: { label: 'Khuôn mặt vừa khung', weight: 1 },
  single: { label: 'Chỉ có 1 khuôn mặt trong khung', weight: 1.5 }
}

const ESSENTIAL = ['brightness', 'sharpness', 'face', 'center']

function sizeOf(source) {
  return {
    width: source?.videoWidth || source?.naturalWidth || source?.width || 0,
    height: source?.videoHeight || source?.naturalHeight || source?.height || 0
  }
}

function drawSquare(source) {
  const { width, height } = sizeOf(source)
  if (!width || !height) return null
  const canvas = document.createElement('canvas')
  canvas.width = ANALYSIS_SIZE
  canvas.height = ANALYSIS_SIZE
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  const side = Math.min(width, height)
  ctx.drawImage(source, (width - side) / 2, (height - side) / 2, side, side, 0, 0, ANALYSIS_SIZE, ANALYSIS_SIZE)
  return { canvas, ctx }
}

function isSkin(r, g, b) {
  const y = 0.299 * r + 0.587 * g + 0.114 * b
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b
  return y > 35 && cb >= 74 && cb <= 133 && cr >= 130 && cr <= 180
}

function buildResult(checks, metrics) {
  const totalWeight = checks.reduce((sum, item) => sum + (CHECK_META[item.id]?.weight || 1), 0)
  const passedWeight = checks
    .filter((item) => item.ok)
    .reduce((sum, item) => sum + (CHECK_META[item.id]?.weight || 1), 0)
  const score = totalWeight ? Math.round((passedWeight / totalWeight) * 100) : 0
  const ok = ESSENTIAL.every((id) => checks.find((item) => item.id === id)?.ok !== false)
  return { ok, score, checks, metrics, failed: checks.filter((item) => !item.ok) }
}

/** Phân tích nhanh một khung hình (video/img/canvas) — dùng cho vòng lặp camera trực tiếp. */
export function analyzeFace(source) {
  const drawn = drawSquare(source)
  if (!drawn) {
    return {
      ok: false,
      score: 0,
      checks: [{ id: 'face', label: CHECK_META.face.label, ok: false, hint: 'Chưa có hình ảnh từ camera.' }],
      metrics: {},
      failed: []
    }
  }

  const { data } = drawn.ctx.getImageData(0, 0, ANALYSIS_SIZE, ANALYSIS_SIZE)
  const total = ANALYSIS_SIZE * ANALYSIS_SIZE
  const gray = new Float32Array(total)

  let sum = 0
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    const value = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
    gray[p] = value
    sum += value
  }
  const mean = sum / total

  let variance = 0
  for (let i = 0; i < total; i += 1) {
    const diff = gray[i] - mean
    variance += diff * diff
  }
  const std = Math.sqrt(variance / total)

  // Độ nét: phương sai Laplacian (ảnh mờ → giá trị thấp).
  let lapSum = 0
  let lapSquare = 0
  let lapCount = 0
  for (let y = 1; y < ANALYSIS_SIZE - 1; y += 1) {
    for (let x = 1; x < ANALYSIS_SIZE - 1; x += 1) {
      const i = y * ANALYSIS_SIZE + x
      const lap = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - ANALYSIS_SIZE] - gray[i + ANALYSIS_SIZE]
      lapSum += lap
      lapSquare += lap * lap
      lapCount += 1
    }
  }
  const lapMean = lapCount ? lapSum / lapCount : 0
  const sharpness = lapCount ? lapSquare / lapCount - lapMean * lapMean : 0

  // Tỉ lệ màu da trong vùng ellipse trung tâm = khuôn mặt có chiếm đủ khung không.
  const cx = ANALYSIS_SIZE / 2
  const cy = ANALYSIS_SIZE / 2
  const rx = ANALYSIS_SIZE * 0.34
  const ry = ANALYSIS_SIZE * 0.44
  let skinCount = 0
  let ellipsePixels = 0
  let skinX = 0
  let skinY = 0
  for (let y = 0; y < ANALYSIS_SIZE; y += 1) {
    for (let x = 0; x < ANALYSIS_SIZE; x += 1) {
      const nx = (x - cx) / rx
      const ny = (y - cy) / ry
      if (nx * nx + ny * ny > 1) continue
      ellipsePixels += 1
      const i = (y * ANALYSIS_SIZE + x) * 4
      if (isSkin(data[i], data[i + 1], data[i + 2])) {
        skinCount += 1
        skinX += x
        skinY += y
      }
    }
  }
  const faceRatio = ellipsePixels ? skinCount / ellipsePixels : 0
  const offset = skinCount
    ? Math.hypot(skinX / skinCount - cx, skinY / skinCount - cy) / (ANALYSIS_SIZE / 2)
    : 1

  const checks = [
    {
      id: 'brightness',
      label: CHECK_META.brightness.label,
      ok: mean >= 55 && mean <= 212,
      hint: mean < 55
        ? 'Ảnh quá tối — bật đèn trợ sáng hoặc ra chỗ sáng hơn.'
        : 'Ảnh bị chói — tránh ánh sáng mạnh chiếu thẳng hoặc ngược sáng.'
    },
    {
      id: 'contrast',
      label: CHECK_META.contrast.label,
      ok: std >= 16,
      hint: 'Ảnh bị xám/đều màu — chỉnh lại ánh sáng và tương phản.'
    },
    {
      id: 'sharpness',
      label: CHECK_META.sharpness.label,
      ok: sharpness >= 42,
      hint: 'Ảnh mờ do rung — giữ máy chắc, đứng yên rồi chụp lại.'
    },
    {
      id: 'face',
      label: CHECK_META.face.label,
      ok: faceRatio >= 0.16,
      hint: 'Đưa khuôn mặt vào giữa khung tròn, bỏ khẩu trang/mũ và nhìn thẳng.'
    },
    {
      id: 'center',
      label: CHECK_META.center.label,
      ok: offset <= 0.24,
      hint: 'Căn khuôn mặt vào giữa khung tròn (không lệch sang một bên).'
    },
    {
      id: 'size',
      label: CHECK_META.size.label,
      ok: faceRatio <= 0.86,
      hint: 'Lùi lại một chút để thấy đủ khuôn mặt (trán đến cằm).'
    }
  ]

  return buildResult(checks, {
    brightness: Math.round(mean),
    contrast: Number(std.toFixed(1)),
    sharpness: Math.round(sharpness),
    faceRatio: Number(faceRatio.toFixed(3)),
    offset: Number(offset.toFixed(3))
  })
}

/** Dò khuôn mặt bằng FaceDetector (nếu thiết bị hỗ trợ). Trả về null khi không hỗ trợ. */
async function detectFaces(canvas) {
  try {
    const Detector = window.FaceDetector
    if (!Detector) return null
    const detector = new Detector({ fastMode: true, maxDetectedFaces: 4 })
    const faces = await detector.detect(canvas)
    return Array.isArray(faces) ? faces : null
  } catch {
    return null
  }
}

function applyDetector(result, faces, canvas) {
  if (!faces) return result
  const size = canvas.width
  const checks = result.checks.filter((item) => item.id !== 'single')

  if (faces.length === 0) {
    const face = checks.find((item) => item.id === 'face')
    if (face) {
      face.ok = false
      face.hint = 'Không thấy khuôn mặt — nhìn thẳng vào camera, bỏ khẩu trang/mũ.'
    }
  } else {
    const box = faces[0].boundingBox || {}
    const faceWidth = Number(box.width || 0)
    const faceHeight = Number(box.height || 0)
    const centerX = Number(box.x || 0) + faceWidth / 2
    const centerY = Number(box.y || 0) + faceHeight / 2
    const offset = Math.hypot(centerX - size / 2, centerY - size / 2) / (size / 2)
    const coverage = (faceWidth * faceHeight) / (size * size)

    const center = checks.find((item) => item.id === 'center')
    if (center) center.ok = offset <= 0.22
    const face = checks.find((item) => item.id === 'face')
    if (face) face.ok = coverage >= 0.1
    const sizeCheck = checks.find((item) => item.id === 'size')
    if (sizeCheck) {
      sizeCheck.ok = coverage >= 0.1 && coverage <= 0.75
      sizeCheck.hint = coverage > 0.75
        ? 'Khuôn mặt quá gần — lùi lại một chút.'
        : 'Đưa khuôn mặt lại gần camera hơn.'
    }

    checks.push({
      id: 'single',
      label: CHECK_META.single.label,
      ok: faces.length === 1,
      hint: 'Chỉ để một mình bạn trong khung khi chụp.'
    })
  }

  return buildResult(checks, { ...result.metrics, faces: faces.length })
}

/** Phân tích ảnh đã chụp (kèm FaceDetector nếu có) — dùng để chặn ảnh không đạt. */
export async function analyzeStill(dataUrl) {
  const image = await new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Không đọc được ảnh vừa chụp.'))
    img.src = dataUrl
  })

  const base = analyzeFace(image)
  const drawn = drawSquare(image)
  if (!drawn) return base
  const faces = await detectFaces(drawn.canvas)
  return applyDetector(base, faces, drawn.canvas)
}
