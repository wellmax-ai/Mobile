import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Camera, Check, Image as ImageIcon, Loader2, RefreshCcw, Trash2, X } from 'lucide-react'
import { api, endpoints, uploadFile } from '../api/client.js'
import { useToast } from './Toast.jsx'
import { captureSelfieNative, isNative, vibrate } from '../native/device.js'
import { analyzeFace, analyzeStill } from '../utils/faceQuality.js'
import { compressImageFile, dataUrlToFile, resizeDataUrl, FACE_MAX_DIMENSION } from '../utils/imageTools.js'

const POSES = [
  { title: 'Chính diện', hint: 'Nhìn thẳng vào camera, mắt mở, không cười.' },
  { title: 'Quay nhẹ sang trái', hint: 'Giữ đầu thẳng, quay mặt khoảng 15° sang trái.' },
  { title: 'Chính diện (lần 2)', hint: 'Nhìn thẳng, giữ nguyên tư thế như ảnh đầu.' }
]

const GUIDES = [
  'Bỏ khẩu trang, mũ, kính đen; không để tóc che mặt',
  'Đứng nơi đủ sáng, tránh ngược sáng',
  'Giữ mặt trong khung tròn, cách camera 40–60 cm',
  'Nhìn thẳng vào camera, chỉ một mình trong khung'
]

/**
 * Chụp + kiểm tra chất lượng ảnh khuôn mặt để làm dữ liệu chấm công.
 * Web: camera trực tiếp + chấm điểm liên tục. Native: mở camera hệ thống rồi chấm điểm ảnh vừa chụp.
 */
export default function FaceCaptureSheet({ open, onClose, requiredPhotos = 2, onSaved }) {
  const toast = useToast()
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const fileRef = useRef(null)

  const total = Math.min(3, Math.max(1, Number(requiredPhotos) || 2))

  const [shots, setShots] = useState([])
  const [live, setLive] = useState(null)
  const [failed, setFailed] = useState(null)
  const [cameraReady, setCameraReady] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [progress, setProgress] = useState('')

  const reset = useCallback(() => {
    setShots([])
    setFailed(null)
    setLive(null)
    setProgress('')
  }, [])

  useEffect(() => {
    if (!open) {
      reset()
      return undefined
    }
    if (isNative()) return undefined

    let cancelled = false
    const start = async () => {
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
        setCameraError('')
        setCameraReady(true)
      } catch {
        if (!cancelled) {
          setCameraReady(false)
          setCameraError('Không mở được camera trước. Kiểm tra quyền camera hoặc dùng ảnh từ thư viện.')
        }
      }
    }
    start()

    return () => {
      cancelled = true
      setCameraReady(false)
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }, [open, reset])

  // Chấm điểm liên tục khi camera đang chạy để hướng dẫn người dùng chỉnh tư thế.
  useEffect(() => {
    if (!open || isNative() || !cameraReady) return undefined
    let stopped = false
    const tick = () => {
      if (stopped) return
      const video = videoRef.current
      if (video && video.readyState >= 2) setLive(analyzeFace(video))
      timer = setTimeout(tick, 450)
    }
    let timer = setTimeout(tick, 300)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [open, cameraReady])

  const addShot = (shot, quality) => {
    setShots((previous) => [...previous, { ...shot, quality }])
    setFailed(null)
    vibrate()
  }

  const takePhoto = async () => {
    if (busy || saving) return
    if (shots.length >= total) return
    setBusy(true)
    setFailed(null)
    try {
      let shot = null
      if (isNative()) {
        const captured = await captureSelfieNative()
        if (!captured?.file) return
        shot = captured
      } else {
        const video = videoRef.current
        if (!video || !video.videoWidth) throw new Error('Camera chưa sẵn sàng, vui lòng thử lại.')
        const side = Math.min(video.videoWidth, video.videoHeight)
        const dimension = Math.min(FACE_MAX_DIMENSION, side)
        const canvas = document.createElement('canvas')
        canvas.width = dimension
        canvas.height = dimension
        const context = canvas.getContext('2d')
        context.drawImage(
          video,
          (video.videoWidth - side) / 2,
          (video.videoHeight - side) / 2,
          side,
          side,
          0,
          0,
          dimension,
          dimension
        )
        const dataUrl = canvas.toDataURL('image/jpeg', 0.86)
        shot = { dataUrl, file: dataUrlToFile(dataUrl, `face-${Date.now()}.jpg`) }
      }

      const quality = await analyzeStill(shot.dataUrl)
      if (!quality.ok) {
        setFailed({ shot, quality })
        toast('Ảnh chưa đạt yêu cầu nhận diện — xem gợi ý bên dưới.', 'warning')
        return
      }
      addShot(shot, quality)
      toast(`Ảnh ${shots.length + 1}/${total} đạt yêu cầu.`, 'success')
    } catch (error) {
      toast(error?.message || 'Không chụp được ảnh.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const pickFromLibrary = async () => {
    fileRef.current?.click()
  }

  const onPickFile = async (file) => {
    if (!file) return
    setBusy(true)
    setFailed(null)
    try {
      const compressed = await compressImageFile(file, FACE_MAX_DIMENSION, 0.86)
      const quality = await analyzeStill(compressed.dataUrl)
      if (!quality.ok) {
        setFailed({ shot: compressed, quality })
        toast('Ảnh chọn chưa đạt yêu cầu nhận diện — xem gợi ý bên dưới.', 'warning')
        return
      }
      addShot(compressed, quality)
    } catch (error) {
      toast(error?.message || 'Không đọc được ảnh.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const useFailedShot = async () => {
    if (!failed) return
    const shot = failed.shot
    const quality = failed.quality
    // Ảnh từ thư viện cần thu nhỏ trước khi dùng.
    try {
      const dataUrl = await resizeDataUrl(shot.dataUrl, FACE_MAX_DIMENSION, 0.86)
      addShot({ dataUrl, file: dataUrlToFile(dataUrl, `face-${Date.now()}.jpg`) }, { ...quality, overridden: true })
    } catch {
      addShot(shot, { ...quality, overridden: true })
    }
  }

  const removeShot = (index) => {
    setShots((previous) => previous.filter((_, position) => position !== index))
  }

  const save = async () => {
    if (saving || shots.length < total) return
    setSaving(true)
    try {
      const urls = []
      for (let i = 0; i < shots.length; i += 1) {
        setProgress(`Đang tải ảnh ${i + 1}/${shots.length}…`)
        const uploaded = await uploadFile(shots[i].file, 'face')
        const url = uploaded?.url || uploaded?.relativeUrl
        if (!url) throw new Error('Máy chủ không trả về đường dẫn ảnh.')
        urls.push(url)
      }
      const scores = shots.map((shot) => Number(shot.quality?.score) || 0)
      const qualityScore = Math.round(scores.reduce((sum, value) => sum + value, 0) / (scores.length || 1))
      setProgress('Đang lưu dữ liệu khuôn mặt…')
      const result = await api(endpoints.attendanceFace, {
        method: 'POST',
        body: { photoUrls: urls, qualityScore }
      })
      toast(result?.message || 'Đã lưu dữ liệu khuôn mặt cho chấm công.', 'success')
      onSaved?.(result)
      onClose?.()
    } catch (error) {
      toast(error?.message || 'Không lưu được dữ liệu khuôn mặt.', 'error')
    } finally {
      setSaving(false)
      setProgress('')
    }
  }

  if (!open) return null

  const pose = POSES[Math.min(shots.length, POSES.length - 1)]
  const analysis = failed?.quality || live || (shots.length ? shots[shots.length - 1].quality : null)
  const checks = analysis?.checks || []
  const blocking = isNative() ? null : live
  const shutterDisabled = busy || saving || shots.length >= total || (!isNative() && !cameraReady)

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-slate-950 text-white">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="min-w-0">
          <p className="text-[14px] font-extrabold">Dữ liệu khuôn mặt chấm công</p>
          <p className="text-[11px] text-slate-300">
            Ảnh {Math.min(shots.length + 1, total)}/{total} · {pose.title}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white disabled:opacity-50"
          title="Đóng"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-4">
        {/* Khung camera */}
        <div className="relative mx-auto mt-3 aspect-square w-full max-w-[360px] overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-slate-900 to-slate-800">
          {isNative() ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-6 text-center">
              {failed ? (
                <img src={failed.shot.dataUrl} alt="Ảnh vừa chụp" className="h-full w-full object-cover" />
              ) : shots.length > 0 ? (
                <img src={shots[shots.length - 1].dataUrl} alt="Ảnh đã chụp" className="h-full w-full object-cover" />
              ) : (
                <>
                  <Camera className="h-10 w-10 text-brand-400" />
                  <p className="text-[12px] font-semibold text-slate-200">Bấm nút bên dưới để mở camera trước</p>
                  <p className="text-[11px] text-slate-400">Giữ mặt trong khung tròn khi chụp</p>
                </>
              )}
            </div>
          ) : (
            <>
              <video ref={videoRef} playsInline muted className={`h-full w-full object-cover ${cameraReady ? '' : 'hidden'}`} />
              {!cameraReady ? (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-6 text-center">
                  <Camera className="h-10 w-10 text-slate-500" />
                  <p className="text-[11.5px] text-slate-300">{cameraError || 'Đang mở camera…'}</p>
                </div>
              ) : null}
              {failed ? <img src={failed.shot.dataUrl} alt="Ảnh vừa chụp" className="absolute inset-0 h-full w-full object-cover" /> : null}
            </>
          )}

          {/* Khung định vị khuôn mặt */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div
              className={`h-[76%] w-[62%] rounded-[50%] border-[3px] transition-colors ${
                analysis && analysis.ok ? 'border-emerald-400' : 'border-white/70'
              }`}
              style={{ boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.45)' }}
            />
          </div>
          {!failed && analysis && !analysis.ok ? (
            <div className="animate-scan pointer-events-none absolute inset-x-8 top-1/2 h-[2px] bg-gradient-to-r from-transparent via-brand-500 to-transparent" />
          ) : null}

          {shots.length > 0 ? (
            <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1.5">
              {Array.from({ length: total }).map((_, index) => (
                shots[index] ? (
                  <img key={index} src={shots[index].dataUrl} alt={`Ảnh ${index + 1}`} className="h-10 w-10 rounded-lg border border-emerald-400 object-cover" />
                ) : (
                  <span key={index} className="flex h-10 w-10 items-center justify-center rounded-lg border border-dashed border-white/40 text-[10.5px] font-bold text-white/60">
                    {index + 1}
                  </span>
                )
              ))}
            </div>
          ) : null}
        </div>

        {/* Hướng dẫn tư thế */}
        <div className="mt-3 rounded-2xl bg-white/[0.06] p-3">
          <p className="text-[12px] font-bold text-white">Tư thế ảnh {Math.min(shots.length + 1, total)}: {pose.title}</p>
          <p className="mt-0.5 text-[11px] text-slate-300">{pose.hint}</p>
          <ul className="mt-2 space-y-1">
            {GUIDES.map((guide) => (
              <li key={guide} className="flex items-start gap-1.5 text-[10.5px] text-slate-300">
                <Check className="mt-[1px] h-3 w-3 shrink-0 text-brand-400" />
                <span>{guide}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Kết quả kiểm tra */}
        <div className="mt-3 rounded-2xl bg-white/[0.06] p-3">
          <div className="flex items-center justify-between">
            <p className="text-[11.5px] font-bold text-white">
              {failed ? 'Ảnh này chưa đạt' : analysis?.ok ? 'Đủ điều kiện nhận diện' : 'Đang kiểm tra…'}
            </p>
            {analysis ? (
              <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${analysis.ok ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                {analysis.score}% đạt
              </span>
            ) : null}
          </div>

          <div className="mt-2 grid gap-1.5">
            {(checks.length ? checks : [{ id: 'pending', label: 'Đang chấm chất lượng ảnh…', ok: null }]).map((item) => (
              <div key={item.id} className="flex items-start gap-1.5">
                <span
                  className={`mt-[1px] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full text-[9px] font-black ${
                    item.ok === true ? 'bg-emerald-500 text-slate-950' : item.ok === false ? 'bg-amber-500 text-slate-950' : 'bg-white/20 text-white/70'
                  }`}
                >
                  {item.ok === true ? '✓' : item.ok === false ? '!' : '…'}
                </span>
                <div className="min-w-0">
                  <p className={`text-[11px] font-semibold ${item.ok === false ? 'text-amber-300' : 'text-slate-200'}`}>{item.label}</p>
                  {item.ok === false && item.hint ? <p className="text-[10.5px] text-amber-200/80">{item.hint}</p> : null}
                </div>
              </div>
            ))}
          </div>

          {failed ? (
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => setFailed(null)}
                className="flex-1 rounded-xl bg-white/10 py-2 text-[11.5px] font-bold text-white"
              >
                Chụp lại (khuyên dùng)
              </button>
              <button
                type="button"
                onClick={useFailedShot}
                className="flex-1 rounded-xl border border-amber-400/50 py-2 text-[11.5px] font-bold text-amber-200"
              >
                Vẫn dùng ảnh này
              </button>
            </div>
          ) : null}
        </div>

        {shots.length > 0 ? (
          <div className="mt-3 rounded-2xl bg-white/[0.06] p-3">
            <p className="text-[11px] font-bold text-white">Ảnh đã đạt ({shots.length}/{total})</p>
            <div className="mt-2 space-y-1.5">
              {shots.map((shot, index) => (
                <div key={`${shot.dataUrl.slice(-16)}-${index}`} className="flex items-center gap-2 rounded-xl bg-black/30 p-1.5">
                  <img src={shot.dataUrl} alt={`Ảnh ${index + 1}`} className="h-10 w-10 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-white">
                      {POSES[Math.min(index, POSES.length - 1)].title}
                      {shot.quality?.overridden ? ' · đã bỏ qua cảnh báo' : ''}
                    </p>
                    <p className="text-[10.5px] text-slate-400">Chất lượng {shot.quality?.score || 0}%</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeShot(index)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-rose-300"
                    title="Xoá ảnh"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {progress ? <p className="mt-2 text-center text-[11px] text-slate-300">{progress}</p> : null}
      </div>

      <div className="border-t border-white/10 px-4 py-3">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) onPickFile(file)
            event.target.value = ''
          }}
        />

        {shots.length >= total ? (
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="flex h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-[14px] font-bold text-white disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {saving ? 'Đang lưu…' : 'Lưu dữ liệu khuôn mặt'}
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={pickFromLibrary}
              disabled={busy || saving}
              className="flex h-[48px] w-[52px] shrink-0 items-center justify-center rounded-xl bg-white/10 text-white disabled:opacity-50"
              title="Chọn ảnh từ thư viện"
            >
              <ImageIcon className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={takePhoto}
              disabled={shutterDisabled}
              className={`flex h-[48px] flex-1 items-center justify-center gap-2 rounded-xl text-[14px] font-bold text-white disabled:opacity-60 ${
                blocking?.ok === false ? 'bg-amber-600' : 'bg-brand-600'
              }`}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {failed ? <RefreshCcw className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
              {busy ? 'Đang kiểm tra…' : `Chụp ảnh ${Math.min(shots.length + 1, total)}`}
            </button>
          </div>
        )}

        {!isNative() && live && !live.ok ? (
          <p className="mt-2 flex items-start gap-1 text-[10.5px] text-amber-300">
            <AlertTriangle className="mt-[1px] h-3 w-3 shrink-0" />
            {live.failed?.[0]?.hint || 'Chỉnh lại tư thế/ánh sáng để ảnh đủ điều kiện nhận diện.'}
          </p>
        ) : null}
        {shots.length > 0 && shots.length < total ? (
          <button
            type="button"
            onClick={reset}
            className="mt-2 w-full rounded-xl py-1.5 text-[11px] font-semibold text-slate-400"
          >
            Xoá tất cả và chụp lại từ đầu
          </button>
        ) : null}
      </div>
    </div>
  )
}
