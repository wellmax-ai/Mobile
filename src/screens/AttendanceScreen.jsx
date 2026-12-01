import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CalendarDays,
  Camera,
  Check,
  ChevronRight,
  Loader2,
  LogOut,
  MapPin,
  RefreshCcw,
  ShieldAlert,
  ShieldCheck,
  Wallet,
  Zap
} from 'lucide-react'
import { api, endpoints, uploadFile } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { Field, GhostButton, Loading, ScreenHeader, Sheet, StatusPill, inputClass } from '../components/ui.jsx'
import { useToast } from '../components/Toast.jsx'
import { captureSelfieNative, dataUrlToFile, getPosition, isNative, vibrate } from '../native/device.js'
import { analyzeFace } from '../utils/faceQuality.js'
import { MATCH_THRESHOLD, NEAR_THRESHOLD, bestMatchScore, buildReferenceDescriptors, describeFace } from '../utils/faceMatch.js'
import { countPunches, enqueuePunch } from '../offline/attendanceQueue.js'
import { onOnline, syncAttendanceQueue } from '../offline/syncAttendance.js'
import { formatNumber, uuid } from '../utils/format.js'
import { navigate } from '../utils/router.js'

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371000
  const toRad = (deg) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function nearestLocation(locations, position) {
  if (!position || !Array.isArray(locations)) return null
  let best = null
  for (const location of locations) {
    const lat = Number(location.latitude || 0)
    const lon = Number(location.longitude || 0)
    if (!lat || !lon) continue
    const distance = haversine(Number(position.lat), Number(position.lon), lat, lon)
    if (!best || distance < best.distance) best = { ...location, distance }
  }
  return best
}

/** Góc phương vị (0° = Bắc) từ điểm gốc tới vị trí hiện tại — dùng để đặt chấm vị trí trên bản đồ nhỏ. */
function bearingDegrees(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180
  const toDeg = (rad) => (rad * 180) / Math.PI
  const dLon = toRad(lon2 - lon1)
  const y = Math.sin(dLon) * Math.cos(toRad(lat2))
  const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) - Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon)
  return (toDeg(Math.atan2(y, x)) + 360) % 360
}

function initials(name) {
  return (name || 'W').split(/\s+/).filter(Boolean).slice(-2).map((word) => word[0]).join('').toUpperCase()
}

export default function AttendanceScreen() {
  const { user } = useAuth()
  const toast = useToast()

  const [today, setToday] = useState(null)
  const [position, setPosition] = useState(null)
  const [positionError, setPositionError] = useState('')
  const [photos, setPhotos] = useState([])
  const [busy, setBusy] = useState(false)
  const [reasonOpen, setReasonOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [clock, setClock] = useState(new Date())
  const [cameraReady, setCameraReady] = useState(false)
  const [flash, setFlash] = useState(false)
  const [pendingCount, setPendingCount] = useState(0)
  const [syncing, setSyncing] = useState(false)
  const [faceRefs, setFaceRefs] = useState([])
  const [match, setMatch] = useState({ state: 'idle', score: 0, name: '' })

  const videoRef = useRef(null)
  const streamRef = useRef(null)

  const load = useCallback(async () => {
    try {
      setToday(await api(endpoints.attendanceToday))
    } catch (error) {
      toast(error?.message || 'Không tải được dữ liệu chấm công.', 'error')
    }
  }, [toast])

  const refreshPosition = useCallback(async () => {
    setPositionError('')
    try {
      const pos = await getPosition()
      setPosition(pos)
      return pos
    } catch (error) {
      const raw = error?.message || ''
      const denied = /denied|permission|User denied/i.test(raw)
      setPositionError(denied
        ? 'Bạn chưa cho phép định vị. Vào Cài đặt → Ứng dụng → Wellmax Brain → Quyền vị trí → “Cho phép”.'
        : raw || 'Không lấy được GPS.')
      return null
    }
  }, [])

  // Nạp ảnh khuôn mặt đã đăng ký để đối chiếu ngay trên máy (không gửi ảnh lên server).
  useEffect(() => {
    let cancelled = false
    if (!today?.faceRegistered) {
      setFaceRefs([])
      return undefined
    }
    api(endpoints.attendanceFace)
      .then((data) => buildReferenceDescriptors(data?.photoUrls || []))
      .then((list) => { if (!cancelled) setFaceRefs(list) })
      .catch(() => { if (!cancelled) setFaceRefs([]) })
    return () => { cancelled = true }
  }, [today?.faceRegistered])

  const evaluateSource = useCallback((source) => {
    if (!faceRefs.length) return null
    const analysis = analyzeFace(source)
    if (!analysis.ok) {
      setMatch({ state: 'noface', score: 0, name: '' })
      return null
    }
    const descriptor = describeFace(source)
    const score = bestMatchScore(descriptor, faceRefs)
    if (score >= MATCH_THRESHOLD) {
      setMatch({ state: 'matched', score, name: user?.name || '' })
      return true
    }
    if (score >= NEAR_THRESHOLD) {
      setMatch({ state: 'near', score, name: '' })
      return false
    }
    setMatch({ state: 'mismatch', score, name: '' })
    return false
  }, [faceRefs, user?.name])

  const evaluateDataUrl = useCallback(async (dataUrl) => {
    if (!dataUrl || !faceRefs.length) return null
    const image = await new Promise((resolve) => {
      const element = new Image()
      element.onload = () => resolve(element)
      element.onerror = () => resolve(null)
      element.src = dataUrl
    })
    if (!image) return null
    const ok = evaluateSource(image)
    if (ok) toast(`Xin chào ${user?.name || ''} — đã nhận diện khuôn mặt.`, 'success')
    return ok
  }, [evaluateSource, faceRefs.length, toast, user?.name])

  const runSync = useCallback(async (silent = false) => {
    setSyncing(true)
    try {
      const result = await syncAttendanceQueue()
      setPendingCount(result.pending || 0)
      if (result.synced > 0) {
        toast(`Đã đồng bộ ${result.synced} lượt chấm công offline.`, 'success')
        await load()
      } else if (!silent && result.pending > 0) {
        toast(result.offline ? 'Chưa có mạng — sẽ tự đồng bộ khi có mạng.' : `Còn ${result.pending} lượt chờ đồng bộ.`, 'info')
      }
    } catch (error) {
      if (!silent) toast(error?.message || 'Không đồng bộ được hàng đợi.', 'warning')
    } finally {
      setSyncing(false)
    }
  }, [load, toast])

  useEffect(() => {
    load()
    refreshPosition()
    countPunches().then(setPendingCount).catch(() => {})
    const timer = setInterval(() => setClock(new Date()), 1000)
    return () => clearInterval(timer)
  }, [load, refreshPosition])

  useEffect(() => {
    const off = onOnline(() => runSync(true))
    return off
  }, [runSync])

  // Camera trước: native dùng camera hệ thống, web dùng live preview trong khung mặt.
  useEffect(() => {
    let cancelled = false
    const start = async () => {
      if (isNative()) return
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 960 } },
          audio: false
        })
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play().catch(() => {})
        }
        setCameraReady(true)
      } catch {
        setCameraReady(false)
      }
    }
    start()
    return () => {
      cancelled = true
      setCameraReady(false)
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }, [])

  // Nhận diện liên tục khi đang mở camera trước (chỉ khi đã có ảnh khuôn mặt đăng ký).
  useEffect(() => {
    if (isNative() || !cameraReady || photos.length > 0 || faceRefs.length === 0) return undefined
    let stopped = false
    let timer = null
    const tick = () => {
      if (stopped) return
      const video = videoRef.current
      if (video && video.readyState >= 2) evaluateSource(video)
      timer = setTimeout(tick, 700)
    }
    timer = setTimeout(tick, 500)
    return () => {
      stopped = true
      if (timer) clearTimeout(timer)
    }
  }, [cameraReady, photos.length, faceRefs.length, evaluateSource])

  const captureWeb = () => {
    const video = videoRef.current
    if (!video || !video.videoWidth) return null
    const size = Math.min(video.videoWidth, video.videoHeight)
    const canvas = document.createElement('canvas')
    canvas.width = 720
    canvas.height = 720
    const context = canvas.getContext('2d')
    context.drawImage(video, (video.videoWidth - size) / 2, (video.videoHeight - size) / 2, size, size, 0, 0, 720, 720)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82)
    return { dataUrl, file: dataUrlToFile(dataUrl, `checkin-${Date.now()}.jpg`) }
  }

  const captureSingle = async () => {
    if (isNative()) {
      const result = await captureSelfieNative()
      if (!result?.file) return null
      const captured = { dataUrl: result.dataUrl, file: result.file }
      setPhotos((previous) => [...previous, captured])
      vibrate()
      await evaluateDataUrl(result.dataUrl)
      return captured
    }
    const captured = captureWeb()
    if (!captured) {
      toast('Camera chưa sẵn sàng. Vui lòng thử lại.', 'warning')
      return null
    }
    setPhotos((previous) => [...previous, captured])
    vibrate()
    await evaluateDataUrl(captured.dataUrl)
    return captured
  }

  const toggleCapture = async () => {
    if (photos.length > 0) {
      setPhotos([])
      return
    }
    try {
      await captureSingle()
    } catch (error) {
      toast(error?.message || 'Không mở được camera.', 'error')
    }
  }

  const submitPunch = async (kind, punchReason = '', shotsOverride = null) => {
    const shots = (shotsOverride && shotsOverride.length ? shotsOverride : photos).filter((shot) => shot?.file)
    if (shots.length === 0) {
      toast('Vui lòng chụp ảnh khuôn mặt trước khi chấm công.', 'warning')
      return
    }
    const pos = position || (await refreshPosition())
    if (!pos) {
      toast(positionError || 'Không lấy được GPS. Bật định vị rồi thử lại.', 'warning')
      return
    }

    const clientRequestId = uuid()
    const deviceTime = new Date().toISOString()
    const address = `${pos.lat.toFixed(6)}, ${pos.lon.toFixed(6)}`
    const queueOffline = async () => {
      await enqueuePunch({
        clientRequestId,
        kind,
        photoDataUrls: shots.map((shot) => shot.dataUrl).filter(Boolean),
        latitude: pos.lat,
        longitude: pos.lon,
        accuracyMeters: pos.accuracy,
        address,
        reason: punchReason || '',
        deviceTime
      })
      setPendingCount(await countPunches().catch(() => 0))
      setPhotos([])
      setReason('')
      setReasonOpen(false)
      toast('Đã lưu offline. Hệ thống sẽ tự đồng bộ khi có mạng.', 'info')
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setBusy(true)
      try {
        await queueOffline()
      } finally {
        setBusy(false)
      }
      return
    }

    setBusy(true)
    try {
      const faceImages = []
      for (const shot of shots) {
        const uploaded = await uploadFile(shot.file, 'hr')
        const url = uploaded?.url || uploaded?.relativeUrl
        if (url) faceImages.push(url)
      }

      const body = {
        photoUrl: faceImages[0] || null,
        faceImages,
        latitude: pos.lat,
        longitude: pos.lon,
        accuracyMeters: pos.accuracy,
        address,
        reason: punchReason || '',
        clientRequestId,
        deviceTime,
        source: 'mobile'
      }
      const result = await api(kind === 'in' ? endpoints.attendanceCheckIn : endpoints.attendanceCheckOut, {
        method: 'POST',
        body
      })
      toast(result?.message || 'Đã ghi nhận chấm công.', result?.record?.punchStatus === 'Pending' ? 'warning' : 'success')
      setPhotos([])
      setReason('')
      setReasonOpen(false)
      await load()
      await refreshPosition()
      vibrate()
    } catch (error) {
      if (!error?.status) {
        try {
          await queueOffline()
        } catch (queueError) {
          toast(queueError?.message || 'Không lưu được offline.', 'error')
        }
      } else {
        toast(error?.message || 'Chấm công thất bại.', 'error')
      }
    } finally {
      setBusy(false)
    }
  }

  const startPunch = async (kind) => {
    // Quét mặt: cấu hình bắt buộc bao nhiêu ảnh thì chụp đủ bấy nhiêu (mặc định 2).
    const required = today?.faceRequired ? Math.max(1, Number(today?.facePhotoCount) || 2) : 1
    const shots = photos.filter((shot) => shot?.file)

    while (shots.length < required) {
      if (shots.length > 0) {
        toast(`Chụp thêm ảnh xác thực khuôn mặt (${shots.length + 1}/${required})…`, 'info')
      }
      const captured = await captureSingle()
      if (!captured) return
      shots.push(captured)
      if (shots.length < required) await new Promise((resolve) => setTimeout(resolve, 900))
    }

    const near = nearestLocation(today?.locations, position)
    const outside = near ? near.distance > Number(near.radiusMeters || 100) : false
    if (outside) {
      setReasonOpen(true)
      window._wmPunchKind = kind
      window._wmPunchPhoto = shots
      return
    }
    await submitPunch(kind, '', shots)
  }

  const state = today?.state || 'not_checked_in'
  const photo = photos[0] || null
  const faceRequired = today?.faceRequired !== false
  const facePhotoCount = Math.max(1, Number(today?.facePhotoCount) || 2)
  const requiredPhotos = faceRequired ? facePhotoCount : 1
  const record = today?.record
  const near = nearestLocation(today?.locations, position)
  const outside = near ? near.distance > Number(near.radiusMeters || 100) : false
  const shift = today?.shift
  const locationName = near?.name || today?.locations?.[0]?.name || ''
  const locationAddress = near?.address || today?.locations?.[0]?.address || ''
  const displayLocation = locationAddress && locationAddress !== locationName
    ? `${locationName} — ${locationAddress}`
    : (locationName || 'Chưa cấu hình điểm chấm công')

  const fenceRadius = Number(near?.radiusMeters || 100)
  const distanceMeters = near ? Math.max(0, Number(near.distance || 0)) : 0
  const locationConfigured = Array.isArray(today?.locations)
    && today.locations.some((item) => Number(item.latitude) && Number(item.longitude))
  const mapDot = (() => {
    if (!position || !near) return null
    const centerLat = Number(near.latitude || 0)
    const centerLon = Number(near.longitude || 0)
    if (!centerLat || !centerLon) return null
    const ratio = fenceRadius > 0 ? distanceMeters / fenceRadius : 0
    const radiusPx = Math.min(56, 44 * ratio)
    const rad = (bearingDegrees(centerLat, centerLon, Number(position.lat), Number(position.lon)) * Math.PI) / 180
    const leftPct = ((168 + radiusPx * Math.sin(rad)) / 360) * 100
    const topPct = ((60 - radiusPx * Math.cos(rad)) / 120) * 100
    return {
      left: `${Math.min(96, Math.max(4, leftPct))}%`,
      top: `${Math.min(92, Math.max(8, topPct))}%`
    }
  })()
  const googleMapUrl = position
    ? `https://www.google.com/maps?q=${Number(position.lat).toFixed(6)},${Number(position.lon).toFixed(6)}`
    : ''

  const checkInTime = record?.checkInAt ? new Date(record.checkInAt) : null
  const checkOutTime = record?.checkOutAt ? new Date(record.checkOutAt) : null
  const workedMinutes = checkInTime && checkOutTime
    ? Math.max(0, Math.round((checkOutTime.getTime() - checkInTime.getTime()) / 60000))
    : 0
  const workedText = `${Math.floor(workedMinutes / 60)} giờ ${String(workedMinutes % 60).padStart(2, '0')} phút`

  return (
    <div className="flex flex-col gap-2.5 px-3.5 pb-4 pt-1">
      {/* 1. Header */}
      <div className="flex shrink-0 items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[18px] font-extrabold tracking-tight text-ink-900">Chấm công hôm nay</h1>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-ink-500">
            <span>{clock.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}</span>
            <span>•</span>
            <span className="tabular rounded-full bg-teal-50 px-2 py-0.5 font-semibold text-teal-700">
              {shift ? `Ca ${shift.startTime || '--'}–${shift.endTime || '--'}` : 'Chưa cấu hình ca'}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => navigate('attendance-calendar')}
            title="Lịch chấm công tháng"
            className="flex items-center gap-1 rounded-xl border border-line bg-white px-2.5 py-1.5 text-[12px] font-bold text-ink-700 shadow-soft active:scale-95"
          >
            <CalendarDays className="h-3.5 w-3.5 text-teal-700" /> Lịch
          </button>
          <button
            type="button"
            onClick={() => navigate('payroll')}
            title="Bảng lương của tôi"
            className="flex items-center gap-1 rounded-xl border border-line bg-white px-2.5 py-1.5 text-[12px] font-bold text-ink-700 shadow-soft active:scale-95"
          >
            <Wallet className="h-3.5 w-3.5 text-brand-600" /> Lương
          </button>
        </div>
      </div>

      {/* 2. Camera trước */}
      <div className="relative h-[218px] shrink-0 overflow-hidden rounded-[20px] border border-slate-700/70 bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900 p-3 text-white shadow-card">
        <div
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{ backgroundImage: 'radial-gradient(#94A3B8 1px, transparent 1px)', backgroundSize: '16px 16px' }}
        />

        <div className="relative z-10 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/55 px-2.5 py-1 text-[11.5px] font-semibold backdrop-blur-md">
            <span
              className={`h-2 w-2 rounded-full ${
                state !== 'not_checked_in'
                  ? 'bg-emerald-400'
                  : match.state === 'matched'
                    ? 'bg-emerald-400'
                    : match.state === 'mismatch'
                      ? 'bg-amber-400'
                      : 'bg-brand-500 animate-pulse'
              }`}
            />
            {state === 'checked_out'
              ? 'Đã lưu đủ 2 ảnh ca'
              : state === 'checked_in'
                ? 'Ảnh vào ca đã lưu'
                : match.state === 'matched'
                  ? `Xin chào ${match.name || user?.name || ''}`
                  : match.state === 'near'
                    ? 'Khuôn mặt gần khớp — chỉnh lại'
                    : match.state === 'mismatch'
                      ? 'Khuôn mặt chưa khớp dữ liệu'
                      : match.state === 'noface'
                        ? 'Đưa khuôn mặt vào khung'
                        : 'Camera trước • Sẵn sàng'}
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => { setFlash((value) => !value); toast(flash ? 'Đã tắt đèn trợ sáng' : 'Đã bật đèn trợ sáng màn hình', 'info') }}
              className={`flex h-8 w-8 items-center justify-center rounded-full border border-white/10 ${flash ? 'bg-amber-400 text-slate-950' : 'bg-black/50 text-white'}`}
              title="Đèn trợ sáng"
            >
              <Zap className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={toggleCapture}
              title="Chụp thử / Chụp lại"
              className="flex h-8 items-center gap-1 rounded-full border border-white/10 bg-black/50 px-2.5 text-[11.5px] font-semibold text-white hover:bg-black/70"
            >
              <RefreshCcw className="h-3.5 w-3.5" />
              {photo ? 'Chụp lại' : 'Chụp thử'}
            </button>
          </div>
        </div>

        <div className="relative z-10 my-1 flex flex-1 flex-col items-center justify-center">
          <div className={`relative flex h-[132px] w-[116px] flex-col items-center justify-center overflow-hidden rounded-[60px] border-[3px] ${state === 'checked_out' || photo ? 'border-emerald-400' : 'border-brand-500'} bg-slate-800/90 shadow-lg`}>
            {photo ? (
              <img src={photo.dataUrl} alt="Ảnh chấm công" className="h-full w-full object-cover" />
            ) : isNative() ? (
              <>
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-700 text-[17px] font-extrabold text-slate-200 shadow-inner">
                  {initials(user?.name)}
                </div>
                <div className="mt-1.5 h-11 w-20 rounded-t-full bg-slate-700/70" />
              </>
            ) : (
              <>
                <video ref={videoRef} playsInline muted className={`h-full w-full object-cover ${cameraReady ? '' : 'hidden'}`} />
                {!cameraReady ? (
                  <>
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-700 text-[17px] font-extrabold text-slate-200 shadow-inner">
                      {initials(user?.name)}
                    </div>
                    <div className="mt-1.5 h-11 w-20 rounded-t-full bg-slate-700/70" />
                  </>
                ) : null}
              </>
            )}

            {flash ? <div className="pointer-events-none absolute inset-0 bg-white/25" /> : null}

            {!photo ? (
              <div className="animate-scan absolute inset-x-2 h-[2px] bg-gradient-to-r from-transparent via-brand-500 to-transparent" />
            ) : (
              <div className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#16A34A] text-white shadow">
                <Check className="h-3 w-3" />
              </div>
            )}
          </div>
        </div>

        <div className="relative z-10 text-center">
          <span className="rounded-full bg-black/50 px-3 py-0.5 text-[11.5px] font-medium text-slate-200">
            {photos.length > 0
              ? `Đã chụp ${photos.length}/${requiredPhotos} ảnh khuôn mặt • ${user?.name || ''}`
              : match.state === 'matched'
                ? `✓ Đã nhận diện: ${match.name || user?.name || ''} — bấm Check-in để lưu`
                : match.state === 'near'
                  ? 'Khuôn mặt gần khớp ảnh đã đăng ký — chỉnh lại tư thế/ánh sáng'
                  : match.state === 'mismatch'
                    ? 'Khuôn mặt chưa khớp ảnh đã đăng ký — chỉnh lại tư thế/ánh sáng'
                    : 'Đưa khuôn mặt vào giữa khung tròn để nhận diện'}
          </span>
        </div>
      </div>

      {/* Số ảnh khuôn mặt đã chụp */}
      <div className="flex items-center justify-between rounded-xl bg-white px-3 py-1.5 shadow-soft">
        <div className="flex items-center gap-1">
          {Array.from({ length: requiredPhotos }).map((_, index) => (
            photos[index] ? (
              <img key={index} src={photos[index].dataUrl} alt={`Ảnh ${index + 1}`} className="h-8 w-8 rounded-md border border-emerald-300 object-cover" />
            ) : (
              <span key={index} className="flex h-8 w-8 items-center justify-center rounded-md border border-dashed border-slate-300 text-[9px] font-bold text-slate-400">
                {index + 1}
              </span>
            )
          ))}
        </div>
        <span className={`text-[10.5px] font-semibold ${photos.length >= requiredPhotos ? 'text-emerald-600' : 'text-amber-600'}`}>
          {faceRequired ? `Bắt buộc ${requiredPhotos} ảnh khuôn mặt` : 'Ảnh khuôn mặt không bắt buộc'}
          {' · '}{photos.length}/{requiredPhotos}
        </span>
      </div>

      {/* Nhắc đăng ký dữ liệu khuôn mặt */}
      {today && today.faceRequired && today.faceRegistered === false ? (
        <button
          type="button"
          onClick={() => navigate('profile-edit')}
          className="flex w-full items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-left"
        >
          <ShieldAlert className="mt-[1px] h-4 w-4 shrink-0 text-amber-600" />
          <span className="min-w-0 flex-1 text-[10.5px] text-amber-800">
            <span className="font-bold">Chưa đăng ký ảnh khuôn mặt chấm công.</span> Vào Hồ sơ cá nhân để chụp — hệ thống cần ảnh này để đối chiếu khi check-in/check-out.
          </span>
          <ChevronRight className="mt-[1px] h-3.5 w-3.5 shrink-0 text-amber-600" />
        </button>
      ) : null}

      <div className={`shrink-0 rounded-[18px] border bg-white p-3 shadow-card ${outside ? 'border-[#DC2626]/40' : 'border-slate-100'}`}>
        <div className="relative h-[108px] overflow-hidden rounded-[14px] border border-slate-200/80 bg-[#EBF3EE]">
          <svg viewBox="0 0 360 120" className="h-full w-full">
            <rect x="0" y="0" width="360" height="120" fill="#EEF4F0" />
            <rect x="18" y="12" width="88" height="40" rx="6" fill="#DCEAD8" />
            <rect x="235" y="68" width="110" height="42" rx="6" fill="#DCEAD8" />
            <rect x="240" y="10" width="95" height="36" rx="6" fill="#E2E8F0" opacity="0.6" />
            <path d="M0 60 L360 60" stroke="#FFFFFF" strokeWidth="11" />
            <path d="M0 60 L360 60" stroke="#CBD5E1" strokeWidth="1" strokeDasharray="4 4" />
            <path d="M168 0 L168 120" stroke="#FFFFFF" strokeWidth="12" />
            <path d="M168 0 L168 120" stroke="#CBD5E1" strokeWidth="1" strokeDasharray="4 4" />
            <path d="M60 0 L125 120" stroke="#FFFFFF" strokeWidth="6" />
            <text x="22" y="57" fontSize="8.5" fontWeight="700" fill="#64748B" fontFamily="Inter, sans-serif">TRẦN THÁI TÔNG</text>
            <text x="176" y="22" fontSize="8.5" fontWeight="700" fill="#64748B" fontFamily="Inter, sans-serif">DUY TÂN</text>
            <circle cx="168" cy="60" r="44" fill={outside ? 'rgba(220,38,38,0.08)' : 'rgba(90,158,6,0.14)'} stroke={outside ? '#DC2626' : '#5A9E06'} strokeWidth="1.5" strokeDasharray="4 3" />
            <circle cx="168" cy="60" r="6" fill="#1D6374" stroke="#FFFFFF" strokeWidth="2" />
          </svg>

          <div className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-500" style={mapDot || { left: '48%', top: '52%' }}>
            {position ? <span className={`absolute -inset-2.5 animate-radar rounded-full ${outside ? 'bg-[#DC2626]/40' : 'bg-[#0284C7]/40'}`} /> : null}
            <div className={`relative h-4 w-4 rounded-full border-2 border-white shadow-md ${outside ? 'bg-[#DC2626]' : 'bg-[#0284C7]'}`} />
          </div>

          <div className="absolute left-2 top-2">
            {!locationConfigured && today?.locations?.length ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7]/95 px-2.5 py-0.5 text-[10.5px] font-bold text-[#B45309] shadow-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-[#B45309]" /> Điểm chấm công chưa có toạ độ
              </span>
            ) : outside ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEE2E2]/95 px-2.5 py-0.5 text-[10.5px] font-bold text-[#DC2626] shadow-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-[#DC2626]" /> Ngoài phạm vi (+{near ? Math.round(near.distance - near.radiusMeters) : 0}m)
              </span>
            ) : position ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5]/95 px-2.5 py-0.5 text-[10.5px] font-bold text-[#16A34A] shadow-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                Độ chính xác: {position.accuracy}m • Hợp lệ
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7]/95 px-2.5 py-0.5 text-[10.5px] font-bold text-[#D97706] shadow-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
                {positionError ? 'Chưa có GPS • Cần bật định vị' : 'Đang lấy GPS…'}
              </span>
            )}
          </div>

          <button type="button" onClick={refreshPosition} title="Làm mới toạ độ GPS" className="absolute bottom-2 right-2 flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-ink-700 shadow active:scale-90">
            <RefreshCcw className="h-3.5 w-3.5 text-teal-700" />
          </button>
        </div>

        <div className="mt-2 flex items-start justify-between gap-2 text-[11.5px]">
          <div className="min-w-0">
            <div className="flex items-center gap-1 truncate font-bold text-ink-900">
              <MapPin className={`h-3.5 w-3.5 shrink-0 ${outside ? 'text-[#DC2626]' : 'text-brand-600'}`} />
              <span className="truncate">{displayLocation}</span>
            </div>
            <div className="tabular mt-0.5 space-y-0.5 pl-4 text-[10.5px] text-ink-500">
              {!locationConfigured && today?.locations?.length ? (
                <div className="rounded-lg bg-amber-50 px-2 py-1 font-semibold text-amber-700">
                  Điểm chấm công chưa cấu hình toạ độ (kinh độ = 0) nên chưa kiểm tra được khoảng cách — báo quản trị cập nhật tại “Quản lý ca → Địa điểm”.
                </div>
              ) : null}
              {position ? (
                <>
                  <div>Toạ độ: {Number(position.lat).toFixed(6)}, {Number(position.lon).toFixed(6)}</div>
                  <div>
                    Sai số GPS: ±{Math.round(Number(position.accuracy || 0))} m
                    {near ? ` · Cách điểm chấm công ${Math.round(distanceMeters)} m (bán kính ${fenceRadius} m)` : ''}
                  </div>
                  <a href={googleMapUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand-600">
                    <MapPin className="h-3 w-3" /> Mở vị trí trên Google Maps
                  </a>
                </>
              ) : (positionError || 'Bật định vị để kiểm tra khoảng cách')}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Giờ & nút chấm công */}
      <div className="shrink-0 rounded-[20px] border border-slate-100 bg-white p-3.5 shadow-card">
        {state === 'not_checked_in' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[12px] font-medium text-ink-500">Thời gian hiện tại</div>
                <div className="tabular text-[26px] font-extrabold leading-tight tracking-tight text-ink-900">
                  {clock.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </div>
              </div>
              <StatusPill status="Chưa xác nhận" />
            </div>

            <button
              type="button"
              onClick={() => startPunch('in')}
              disabled={busy}
              className="flex h-[48px] w-full items-center justify-center gap-2 rounded-[14px] bg-brand-600 text-[15px] font-bold text-white shadow-md shadow-brand-600/25 active:bg-brand-700 disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}
              {busy ? 'Đang chấm công…' : match.state === 'matched' ? 'Check-in' : 'Chụp ảnh & Check-in'}
            </button>
          </div>
        ) : state === 'checked_in' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-brand-600/20 bg-brand-50/80 px-3 py-2">
              <div className="flex items-center gap-2.5">
                <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-[11px] font-bold text-white">
                  {initials(user?.name)}
                  <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#16A34A] text-white ring-2 ring-white">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                </div>
                <div>
                  <div className="text-[11.5px] font-medium text-ink-600">Đã Check-in vào ca</div>
                  <div className="tabular text-[15px] font-extrabold text-[#16A34A]">
                    {checkInTime ? checkInTime.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '--:--'}
                    <span className="ml-1 text-[11.5px] font-semibold text-ink-500">• Đúng giờ</span>
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-ink-400">Giờ hiện tại</div>
                <div className="tabular text-[16px] font-extrabold text-ink-900">
                  {clock.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => startPunch('out')}
              disabled={busy}
              className="flex h-[48px] w-full items-center justify-center gap-2 rounded-[14px] bg-teal-700 text-[15px] font-bold text-white shadow-md shadow-teal-700/25 active:bg-teal-800 disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <LogOut className="h-5 w-5" />}
              {busy ? 'Đang chấm công…' : 'Chụp ảnh & Check-out'}
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-bold text-ink-900">Kết quả chấm công hôm nay</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11.5px] font-bold text-[#16A34A]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" /> Hoàn tất chấm công
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex items-center gap-2.5 rounded-2xl border border-line bg-slate-50 p-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-[11px] font-bold text-white">
                  {initials(user?.name)}
                </div>
                <div>
                  <div className="text-[11.5px] font-medium text-ink-500">Giờ Check-in</div>
                  <div className="tabular text-[17px] font-extrabold leading-tight text-[#16A34A]">
                    {checkInTime ? checkInTime.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '--:--'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-2xl border border-line bg-slate-50 p-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-[11px] font-bold text-white">
                  {initials(user?.name)}
                </div>
                <div>
                  <div className="text-[11.5px] font-medium text-ink-500">Giờ Check-out</div>
                  <div className="tabular text-[17px] font-extrabold leading-tight text-teal-700">
                    {checkOutTime ? checkOutTime.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '--:--'}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1 text-[11.5px]">
              <span className="text-ink-600">Tổng thời gian làm việc: <strong className="tabular text-ink-900">{workedText}</strong></span>
              <button type="button" onClick={() => navigate('attendance-calendar')} className="font-bold text-brand-600 hover:underline">
                Lịch công →
              </button>
            </div>
          </div>
        )}

        {record?.punchStatus && record.punchStatus !== 'None' && record.punchStatus !== 'Approved' ? (
          <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5">
            <ShieldCheck className="h-4 w-4 text-amber-500" />
            <div className="min-w-0 flex-1">
              <StatusPill status={record.punchStatus === 'Rejected' ? 'Từ chối' : 'Chờ duyệt chấm công'} />
              {record.punchReason ? <p className="mt-1 truncate text-[11px] text-ink-500">{record.punchReason}</p> : null}
            </div>
          </div>
        ) : null}
      </div>

      {pendingCount > 0 ? (
        <button
          type="button"
          onClick={() => runSync(false)}
          disabled={syncing}
          className="flex w-full items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-left text-[12px] text-amber-800"
        >
          <RefreshCcw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
          <span className="flex-1"><b>{pendingCount}</b> lượt chấm công đang chờ đồng bộ (đã lưu ảnh + GPS + giờ).</span>
          <span className="font-bold">{syncing ? 'Đang gửi…' : 'Đồng bộ'}</span>
        </button>
      ) : null}

      <Sheet open={reasonOpen} title="Chấm công ngoài vùng" onClose={() => setReasonOpen(false)}>
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-[12px] text-amber-700">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Vị trí hiện tại cách điểm chấm công {near ? Math.round(near.distance) : '?'}m (bán kính {near?.radiusMeters || 100}m). Vẫn có thể chấm công, nhưng cần lý do để quản lý duyệt.
            </span>
          </div>
          <Field label="Lý do (bắt buộc)">
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
              className={inputClass}
              placeholder="VD: Đi gặp khách hàng tại Quận 7…"
            />
          </Field>
          <div className="flex gap-2">
            <GhostButton className="flex-1" onClick={() => setReasonOpen(false)}>Huỷ</GhostButton>
            <button
              type="button"
              disabled={busy || !reason.trim()}
              onClick={() => submitPunch(window._wmPunchKind || 'in', reason.trim(), window._wmPunchPhoto || null)}
              className="flex-1 rounded-xl bg-brand-600 text-[13px] font-bold text-white disabled:opacity-50"
            >
              {busy ? 'Đang gửi…' : 'Chấm công & gửi duyệt'}
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  )
}
