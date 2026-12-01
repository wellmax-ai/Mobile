import { api, endpoints, uploadFile } from '../api/client.js'
import { dataUrlToFile } from '../native/device.js'
import { listPunches, removePunch } from '../offline/attendanceQueue.js'

let syncing = false

export function onOnline(callback) {
  const handler = () => callback()
  window.addEventListener('online', handler)
  return () => window.removeEventListener('online', handler)
}

/**
 * Đồng bộ hàng đợi chấm công: upload ảnh → gọi check-in/out.
 * Trả về { synced, failed, pending }.
 */
export async function syncAttendanceQueue() {
  if (syncing) return { synced: 0, failed: 0, pending: 0, skipped: true }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const pending = (await listPunches().catch(() => [])).length
    return { synced: 0, failed: 0, pending, offline: true }
  }

  syncing = true
  let synced = 0
  let failed = 0

  try {
    const rows = await listPunches()
    for (const row of rows) {
      try {
        const dataUrls = Array.isArray(row.photoDataUrls) && row.photoDataUrls.length > 0
          ? row.photoDataUrls
          : (row.photoDataUrl ? [row.photoDataUrl] : [])

        const faceImages = []
        for (let index = 0; index < dataUrls.length; index++) {
          const file = dataUrlToFile(dataUrls[index], `offline-${row.id}-${index}.jpg`)
          const uploaded = await uploadFile(file, 'hr')
          const url = uploaded?.url || uploaded?.relativeUrl
          if (url) faceImages.push(url)
        }
        const photoUrl = faceImages[0] || null

        await api(row.kind === 'in' ? endpoints.attendanceCheckIn : endpoints.attendanceCheckOut, {
          method: 'POST',
          body: {
            photoUrl,
            faceImages,
            latitude: row.latitude,
            longitude: row.longitude,
            accuracyMeters: row.accuracyMeters,
            address: row.address,
            reason: row.reason,
            clientRequestId: row.id,
            deviceTime: row.deviceTime,
            source: 'mobile-offline'
          },
          timeout: 60000
        })

        await removePunch(row.id)
        synced++
      } catch (error) {
        // Lỗi nghiệp vụ (4xx) → bỏ khỏi hàng đợi để không kẹt; lỗi mạng → giữ lại.
        if (error?.status && error.status >= 400 && error.status < 500) {
          await removePunch(row.id).catch(() => {})
          failed++
        } else {
          break
        }
      }
    }
  } finally {
    syncing = false
  }

  const remaining = (await listPunches().catch(() => [])).length
  return { synced, failed, pending: remaining }
}
