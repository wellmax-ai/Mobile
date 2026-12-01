import { Capacitor } from '@capacitor/core'

export const isNative = () => Capacitor.isNativePlatform()
export const platform = () => Capacitor.getPlatform()

export async function getPosition() {
  if (isNative()) {
    const { Geolocation } = await import('@capacitor/geolocation')
    const perm = await Geolocation.checkPermissions()
    if (perm.location !== 'granted') await Geolocation.requestPermissions()
    const position = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0
    })
    return {
      lat: position.coords.latitude,
      lon: position.coords.longitude,
      accuracy: Math.round(position.coords.accuracy || 0)
    }
  }

  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Thiết bị không hỗ trợ định vị.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({
        lat: position.coords.latitude,
        lon: position.coords.longitude,
        accuracy: Math.round(position.coords.accuracy || 0)
      }),
      (error) => reject(new Error(error.message || 'Không lấy được toạ độ GPS.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    )
  })
}

/** Chụp ảnh selfie bằng camera mặt trước (native). Web dùng video preview + canvas trong màn Chấm công. */
export async function captureSelfieNative() {
  if (!isNative()) return null
  const { Camera, CameraResultType, CameraSource, CameraDirection } = await import('@capacitor/camera')

  const permission = await Camera.checkPermissions()
  if (permission.camera !== 'granted') await Camera.requestPermissions({ permissions: ['camera'] })

  const photo = await Camera.getPhoto({
    quality: 78,
    allowEditing: false,
    resultType: CameraResultType.DataUrl,
    source: CameraSource.Camera,
    direction: CameraDirection.Front,
    width: 1280,
    height: 1280,
    saveToGallery: false
  })

  return { file: dataUrlToFile(photo.dataUrl, `checkin-${Date.now()}.jpg`), dataUrl: photo.dataUrl }
}

export function dataUrlToFile(dataUrl, fileName = 'photo.jpg') {
  const [meta, base64] = dataUrl.split(',')
  const mime = /:(.*?);/.exec(meta)?.[1] || 'image/jpeg'
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new File([bytes], fileName, { type: mime })
}

/** Chọn/chụp ảnh từ thư viện hoặc camera (native). Web dùng input file. */
export async function pickPhoto() {
  if (!isNative()) return null
  const { Camera, CameraResultType, CameraSource } = await import('@capacitor/camera')

  const permission = await Camera.checkPermissions()
  if (permission.camera !== 'granted' || permission.photos !== 'granted') {
    await Camera.requestPermissions({ permissions: ['camera', 'photos'] })
  }

  const photo = await Camera.getPhoto({
    quality: 80,
    allowEditing: true,
    resultType: CameraResultType.DataUrl,
    source: CameraSource.Prompt,
    promptLabelHeader: 'Ảnh chân dung',
    promptLabelPhoto: 'Chọn từ thư viện',
    promptLabelPicture: 'Chụp ảnh',
    width: 1024,
    height: 1024,
    saveToGallery: false
  })

  if (!photo?.dataUrl) return null
  return { file: dataUrlToFile(photo.dataUrl, `avatar-${Date.now()}.jpg`), dataUrl: photo.dataUrl }
}

export async function vibrate() {
  try {
    if (isNative()) {
      const { Haptics, ImpactStyle } = await import('@capacitor/haptics')
      await Haptics.impact({ style: ImpactStyle.Light })
    } else if (navigator.vibrate) {
      navigator.vibrate(12)
    }
  } catch {
    /* bỏ qua */
  }
}
