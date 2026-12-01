/**
 * Hàng đợi chấm công offline (IndexedDB).
 * - Lưu ảnh (dataURL) + toạ độ + thời gian + clientRequestId để đồng bộ lại khi có mạng.
 * - Backend đã có idempotency theo clientRequestId nên gửi lặp không tạo trùng.
 */
const DB_NAME = 'wm_offline'
const DB_VERSION = 1
const STORE = 'attendance'

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Thiết bị không hỗ trợ lưu offline.'))
      return
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('Không mở được kho offline.'))
  })
}

async function withStore(mode, run) {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const store = tx.objectStore(STORE)
    let result
    try {
      result = run(store)
    } catch (error) {
      reject(error)
      return
    }
    tx.oncomplete = () => resolve(result)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export async function enqueuePunch(item) {
  const record = {
    id: item.clientRequestId,
    kind: item.kind,
    photoDataUrl: item.photoDataUrl || null,
    photoDataUrls: Array.isArray(item.photoDataUrls) ? item.photoDataUrls : (item.photoDataUrl ? [item.photoDataUrl] : []),
    latitude: item.latitude,
    longitude: item.longitude,
    accuracyMeters: item.accuracyMeters ?? null,
    address: item.address || '',
    reason: item.reason || '',
    deviceTime: item.deviceTime,
    createdAt: Date.now(),
    attempts: 0
  }
  await withStore('readwrite', (store) => store.put(record))
  return record
}

export async function listPunches() {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const request = tx.objectStore(STORE).getAll()
    request.onsuccess = () => resolve(request.result || [])
    request.onerror = () => reject(request.error)
  })
}

export async function removePunch(id) {
  await withStore('readwrite', (store) => store.delete(id))
}

export async function countPunches() {
  const rows = await listPunches().catch(() => [])
  return rows.length
}

export async function clearPunches() {
  await withStore('readwrite', (store) => store.clear())
}
