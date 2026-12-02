import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CameraOff,
  CheckCircle2,
  PackageSearch,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Truck
} from 'lucide-react'
import { api } from '../api/client.js'
import { Card, Empty, ErrorBox, Loading, ScreenHeader, StatusPill } from '../components/ui.jsx'
import { useToast } from '../components/Toast.jsx'
import { formatDateTime, formatNumber, formatVND } from '../utils/format.js'
import { navigate } from '../utils/router.js'

const STATUS_LABELS = {
  draft: 'Chưa xác nhận',
  ready: 'Chưa xác nhận',
  pendingapproval: 'Chờ duyệt',
  confirmed: 'Đã xác nhận',
  syncedpos: 'Đã đồng bộ POS',
  shipping: 'Đang vận chuyển',
  received: 'Đã nhận',
  returning: 'Hoàn hàng',
  returned: 'Đã nhận hoàn hàng',
  completed: 'Hoàn thành',
  cancelled: 'Hủy đơn',
  invalid: 'Không hợp lệ'
}

const SCAN_ELEMENT_ID = 'scan-order-region'

/** App nhúng (Zalo/Facebook/Instagram) chặn camera trên iOS — nhắc người dùng mở Safari. */
const inAppBrowserHint = () => {
  const ua = navigator.userAgent || ''
  return /FBAN|FBAV|FB_IAB|Zalo|Instagram|Line\//i.test(ua)
    ? 'Bạn đang mở trong app (Zalo/Facebook/Instagram) — các app này chặn camera, hãy mở bằng Safari.'
    : ''
}

/** Dịch lỗi camera thành hướng dẫn cụ thể (html5-qrcode có lúc reject bằng string). */
const describeCameraError = (err) => {
  const name = err?.name || ''
  const raw = typeof err === 'string' ? err : (err?.message || '')
  const msg = String(raw || '').trim()

  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return 'Trang đang chạy HTTP (không bảo mật) nên trình duyệt chặn camera — hãy mở bằng HTTPS.'
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return `Trình duyệt không hỗ trợ Camera API.${inAppBrowserHint()} Dùng Safari phiên bản mới.`
  }
  if (name === 'NotAllowedError' || name === 'SecurityError' || /permission|denied|not allowed/i.test(msg)) {
    const host = typeof window !== 'undefined' ? window.location.hostname : ''
    const isRawIp = /^(\d{1,3}\.){3}\d{1,3}$/.test(host) && host !== '127.0.0.1'
    const certHint = isRawIp
      ? ' Lưu ý: địa chỉ IP có chứng chỉ tự ký — iOS thường chặn camera dù trang vẫn mở; hãy test qua tunnel HTTPS thật (vd cloudflared/ngrok) hoặc cài & tin cậy chứng chỉ.'
      : ''
    return `Quyền camera đang bị chặn. Trên iPhone: Cài đặt > Safari > Camera > Cho phép (hoặc bấm “aA” trên thanh địa chỉ > Cài đặt trang web > Camera > Cho phép).${certHint}${inAppBrowserHint()}`
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'Không tìm thấy camera trên thiết bị.'
  if (name === 'NotReadableError' || name === 'TrackStartError') return 'Camera đang bị ứng dụng khác chiếm dụng — đóng app camera/Instagram rồi thử lại.'
  if (name === 'OverconstrainedError') return 'Camera không hỗ trợ cấu hình yêu cầu — thử lại (hệ thống sẽ dùng camera trước).'
  return `${msg || name || 'lỗi không xác định'}${inAppBrowserHint()}`
}

/**
 * Chuẩn hoá giá trị vừa quét: QR/barcode có thể chứa URL, nhãn “Mã vận đơn: …”,
 * ký tự xuống dòng/khoảng trắng thừa… — tách ra đúng mã để tra cứu.
 */
const normalizeScanValue = (raw) => {
  let value = String(raw || '').trim()
  if (!value) return ''

  // 1) Tem SPX thường in kèm URL/thông tin khác — lấy đúng cụm SPX...
  const spxAnywhere = value.match(/SPX[A-Z0-9]{8,}/i)
  if (spxAnywhere) return spxAnywhere[0].toUpperCase()

  // 2) QR dạng URL: ưu tiên tham số code/tracking/order, không có thì lấy đoạn mã cuối đường dẫn.
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value)
      const param = ['code', 'tracking', 'trackingCode', 'order', 'orderCode']
        .map((key) => url.searchParams.get(key))
        .find((item) => item && item.trim())
      if (param) {
        value = param.trim()
      } else {
        const skip = new Set(['track', 'tracking', 'order', 'orders', 'index', 'v'])
        const parts = url.pathname.split('/').filter(Boolean)
        const candidate = [...parts].reverse().find((part) => part.length >= 4 && !skip.has(part.toLowerCase()))
        if (candidate) value = candidate
      }
    } catch {
      /* không phải URL hợp lệ — giữ nguyên */
    }
  }

  // 3) Bỏ nhãn đứng trước mã, ví dụ "Mã vận đơn: SPX...", "Tracking code - SPX..."
  value = value.replace(
    /^(mã\s*(vận\s*đơn|đơn\s*hàng|đơn)|tracking(\s*(code|number|no))?|order(\s*(code|number|no))?|barcode)\s*[:#\-–]?\s*/i,
    ''
  )
  value = value.replace(/[\s\u200b\u00a0]+/g, '')
  value = value.replace(/[),.;"']+$/g, '')

  return value
}

/**
 * Mở camera NGAY trong cú chạm: iOS/Safari chỉ cho getUserMedia khi còn "user gesture".
 * Nếu đợi import thư viện / render khung quét xong mới mở thì bị chặn dù đã cấp quyền.
 */
const prewarmCamera = async () => {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('navigator.mediaDevices không khả dụng')
  const attempts = [
    { video: { facingMode: { ideal: 'environment' } }, audio: false },
    { video: { facingMode: 'environment' }, audio: false },
    { video: true, audio: false }
  ]
  let lastError = null
  for (const constraints of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints)
      stream.getTracks().forEach((track) => track.stop())
      return true
    } catch (error) {
      lastError = error
    }
  }
  throw lastError || new Error('Không mở được camera')
}

/** Chờ khung quét được render & có kích thước thật (React commit) rồi mới khởi tạo thư viện. */
const waitForElement = (id, timeoutMs = 2500) => new Promise((resolve) => {
  const startedAt = Date.now()
  const tick = () => {
    const el = document.getElementById(id)
    if (el && el.offsetWidth > 0 && el.offsetHeight > 0) { resolve(true); return }
    if (Date.now() - startedAt > timeoutMs) { resolve(!!el); return }
    requestAnimationFrame(tick)
  }
  tick()
})

const PERMISSION_LABELS = {
  granted: 'Đã cho phép',
  denied: 'Đã chặn',
  prompt: 'Chưa hỏi / sẽ hỏi'
}

export default function ScanOrderScreen() {
  const toast = useToast()
  const [code, setCode] = useState('')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [scanError, setScanError] = useState('')
  const [scanning, setScanning] = useState(false)
  const [starting, setStarting] = useState(false)
  const [history, setHistory] = useState([])
  const [scanned, setScanned] = useState(null)
  const [diag, setDiag] = useState(null)
  const [diagOpen, setDiagOpen] = useState(false)
  const [diagBusy, setDiagBusy] = useState(false)
  const scannerRef = useRef(null)
  const busyRef = useRef(false)
  const handlingRef = useRef(false)

  const stopScanner = async () => {
    const scanner = scannerRef.current
    scannerRef.current = null
    setScanning(false)
    handlingRef.current = false
    if (!scanner) return
    try {
      await scanner.stop()
    } catch {
      /* đã dừng */
    }
    try {
      scanner.clear()
    } catch {
      /* ignore */
    }
  }

  useEffect(() => () => { stopScanner() }, [])

  // Kiểm tra quyền camera ngay khi mở màn (chỉ đọc trạng thái, không bật camera/hỏi quyền).
  useEffect(() => {
    let cancelled = false
    const init = async () => {
      let permission = 'không rõ'
      try {
        if (navigator.permissions?.query) {
          const status = await navigator.permissions.query({ name: 'camera' })
          permission = status.state
        }
      } catch {
        permission = 'không hỗ trợ'
      }
      if (cancelled) return
      setDiag({
        secure: typeof window !== 'undefined' ? !!window.isSecureContext : false,
        hasApi: !!navigator.mediaDevices?.getUserMedia,
        permission,
        test: null,
        at: Date.now()
      })
    }
    init()
    return () => { cancelled = true }
  }, [])

  const runCameraCheck = async (openCameraTest) => {
    setDiagBusy(true)
    let permission = 'không rõ'
    try {
      if (navigator.permissions?.query) {
        const status = await navigator.permissions.query({ name: 'camera' })
        permission = status.state
      }
    } catch {
      permission = 'không hỗ trợ'
    }
    const secure = typeof window !== 'undefined' ? !!window.isSecureContext : false
    const hasApi = !!navigator.mediaDevices?.getUserMedia

    let test = null
    if (openCameraTest) {
      if (secure && hasApi) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
          stream.getTracks().forEach((track) => track.stop())
          test = { ok: true }
        } catch (err) {
          test = { ok: false, name: err?.name || 'Error', message: err?.message || String(err) }
        }
      } else {
        test = { ok: false, name: 'Không thể kiểm tra', message: 'Trang chưa chạy HTTPS hoặc thiếu Camera API.' }
      }
    }

    setDiag({ secure, hasApi, permission, test, at: Date.now() })
    setDiagBusy(false)
    return { secure, hasApi, permission, test }
  }

  const lookup = async (rawCode, options = {}) => {
    const fromScan = !!options.fromScan
    const raw = String(rawCode || '').trim()
    const value = fromScan ? normalizeScanValue(raw) : raw
    if (value.length < 3) {
      toast('Mã quét chưa hợp lệ (tối thiểu 3 ký tự).', 'warning')
      if (raw) {
        setScanned({ raw, value: raw, status: 'invalid', at: Date.now() })
        setError(`Không đọc được mã đơn hàng từ “${raw}”.`)
      }
      return
    }
    if (busyRef.current) return
    busyRef.current = true
    setLoading(true)
    setError('')
    setResult(null)
    // Hiện ngay mã vừa đọc để người dùng biết hệ thống đã nhận đúng mã.
    setCode(value)
    setScanned({ raw, value, status: 'checking', at: Date.now() })
    try {
      const data = await api(`/api/erp/orders/scan/${encodeURIComponent(value)}`)
      setResult(data)
      setCode(data?.orderCode || value)
      setScanned({ raw, value, orderCode: data?.orderCode, status: 'found', at: Date.now() })
      setHistory((previous) => [
        { code: data?.orderCode || value, at: Date.now() },
        ...previous.filter((item) => item.code !== (data?.orderCode || value))
      ].slice(0, 8))
      toast(`Tìm thấy đơn ${data?.orderCode || value}.`, 'success')
    } catch (err) {
      const notFound = err?.status === 404
      setScanned({ raw, value, status: notFound ? 'notfound' : 'error', at: Date.now() })
      setError(
        notFound
          ? `Không tìm thấy đơn hàng với mã “${value}”.`
          : err?.message || 'Không tra cứu được đơn hàng.'
      )
    } finally {
      setLoading(false)
      busyRef.current = false
    }
  }

  const handleDecoded = (decoded) => {
    if (handlingRef.current) return
    handlingRef.current = true
    // Tra cứu ngay; dừng camera sau (không await) để iOS không nuốt kết quả quét.
    lookup(decoded, { fromScan: true })
    stopScanner().catch(() => {})
  }

  const startScanner = async () => {
    if (scanning) {
      await stopScanner()
      return
    }
    if (starting) return
    setError('')
    setScanError('')
    setStarting(true)
    handlingRef.current = false

    // 1) Mở camera ngay trong cú chạm để Safari/iOS giữ "user gesture".
    try {
      await prewarmCamera()
    } catch (err) {
      setStarting(false)
      setScanError(`Không mở được camera. ${describeCameraError(err)}`)
      await runCameraCheck(false)
      setDiagOpen(true)
      return
    }

    setScanning(true)

    let scanner = null
    try {
      // 2) Nạp thư viện quét (đã tải trước ở effect bên dưới) + chờ khung quét hiển thị.
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode')
      const elementReady = await waitForElement(SCAN_ELEMENT_ID)
      if (!elementReady) throw new Error('Không tìm thấy khung quét trên trang (thử tải lại trang).')

      // Giống hệt bản web (Frontend/src/apps/erp/ScanOrderPage.jsx): camera sau → camera trước,
      // fps 10, khung quét 260×170, không tự phóng to (zoom).
      const cameraAttempts = [{ facingMode: 'environment' }, { facingMode: 'user' }]
      let lastError = null

      for (const cameraConfig of cameraAttempts) {
        scanner = new Html5Qrcode(SCAN_ELEMENT_ID, {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.QR_CODE,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.CODE_93,
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.ITF
          ],
          verbose: false
        })
        scannerRef.current = scanner
        try {
          await scanner.start(
            cameraConfig,
            {
              fps: 10,
              // Vùng quét vuông ~80% khung: QR trên tem vận đơn thường cao, khung 260×170
              // của bản web dễ cắt mất mép QR khiến không đọc được.
              qrbox: (viewW, viewH) => {
                const min = Math.min(viewW, viewH)
                const size = Math.max(160, Math.floor(min * 0.8))
                return { width: size, height: size }
              }
            },
            handleDecoded,
            () => { /* bỏ qua lỗi từng frame */ }
          )
          setStarting(false)
          return
        } catch (startError) {
          lastError = startError
          try { await scanner.stop() } catch { /* ignore */ }
          try { scanner.clear() } catch { /* ignore */ }
          scannerRef.current = null
        }
      }

      throw lastError || new Error('Không mở được camera')
    } catch (err) {
      setScanning(false)
      scannerRef.current = null
      setStarting(false)
      setScanError(`Không mở được camera. ${describeCameraError(err)}`)
      await runCameraCheck(false)
      setDiagOpen(true)
    }
  }

  // Tải trước thư viện để lần bấm quét đầu tiên không bị trễ.
  useEffect(() => { import('html5-qrcode').catch(() => {}) }, [])

  const statusLabel = STATUS_LABELS[String(result?.status || '').toLowerCase()] || result?.status || '—'
  const items = result?.items || []

  return (
    <div className="space-y-3 px-4 pb-6 pt-2">
      <ScreenHeader title="Quét đơn hàng" subtitle="Quét mã vận đơn hoặc nhập mã đơn" />

      <div className="space-y-2 rounded-2xl border border-slate-100 bg-white p-3 shadow-card">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input
              value={code}
              onChange={(event) => setCode(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') lookup(code) }}
              placeholder="Mã vận đơn / mã đơn (VD: SPX…)"
              className="h-[42px] w-full rounded-xl border border-line bg-slate-50 pl-9 pr-3 text-[12.5px] outline-none focus:border-brand-600 focus:bg-white"
            />
          </div>
          <button type="button" onClick={() => lookup(code)} disabled={loading} className="rounded-xl bg-brand-600 px-3.5 text-[12px] font-bold text-white disabled:opacity-60">
            {loading ? '…' : 'Tra cứu'}
          </button>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={startScanner}
            disabled={starting}
            className={`flex h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl text-[12px] font-bold disabled:opacity-60 ${scanning ? 'bg-red-50 text-red-600' : 'bg-teal-700 text-white'}`}
          >
            {scanning ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
            {scanning ? 'Tắt camera' : starting ? 'Đang mở camera…' : 'Quét bằng camera'}
          </button>
          <button
            type="button"
            onClick={() => { setCode(''); setResult(null); setError(''); setScanError(''); setScanned(null) }}
            className="h-[38px] rounded-xl border border-line px-3 text-[11.5px] font-semibold text-ink-600"
          >
            Xoá
          </button>
        </div>

        {scanned ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            <div className="flex items-start gap-2">
              <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-ink-500" />
              <div className="min-w-0 flex-1">
                <p className="text-[10.5px] font-bold uppercase tracking-wide text-ink-400">Mã vừa quét</p>
                <p className="tabular break-all text-[12.5px] font-bold text-ink-900">{scanned.value}</p>
                {scanned.raw && scanned.raw !== scanned.value ? (
                  <p className="break-all text-[10.5px] text-ink-500">Nội dung trên tem: {scanned.raw}</p>
                ) : null}
                {scanned.orderCode && scanned.orderCode !== scanned.value ? (
                  <p className="text-[10.5px] text-emerald-700">Thuộc đơn {scanned.orderCode}</p>
                ) : null}
              </div>
              <ScanStatusPill status={scanned.status} />
            </div>
          </div>
        ) : null}

        {scanError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-[11px] text-rose-700">
            <div className="flex items-start gap-1.5">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 flex-1">{scanError}</span>
            </div>
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={startScanner}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[10.5px] font-bold text-rose-700"
              >
                <RefreshCw className="h-3 w-3" /> Thử lại
              </button>
            </div>
          </div>
        ) : null}

        <div className="relative">
          {/* Giống web: khung quét cao tối thiểu 240px và giãn theo video — KHÔNG cố định chiều cao,
              vì cắt bớt video sẽ làm vùng quét (qrbox) lệch khỏi mã và không đọc được. */}
          <div id={SCAN_ELEMENT_ID} className={`w-full overflow-hidden rounded-xl bg-black ${scanning ? 'min-h-[240px]' : 'hidden'}`} />
          {scanning ? (
            <>
              <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-xl">
                <div className="absolute inset-0 rounded-xl ring-2 ring-emerald-400/60" />
                <span className="absolute left-3 top-3 h-6 w-6 rounded-tl-lg border-l-2 border-t-2 border-emerald-400" />
                <span className="absolute right-3 top-3 h-6 w-6 rounded-tr-lg border-r-2 border-t-2 border-emerald-400" />
                <span className="absolute bottom-3 left-3 h-6 w-6 rounded-bl-lg border-b-2 border-l-2 border-emerald-400" />
                <span className="absolute bottom-3 right-3 h-6 w-6 rounded-br-lg border-b-2 border-r-2 border-emerald-400" />
                <div className="animate-scan absolute inset-x-4 h-[2px] bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_10px_2px_rgba(16,185,129,0.85)]" />
              </div>
              <p className="mt-1 text-center text-[10.5px] text-ink-500">Giữ mã trong khung, cách camera 15–25 cm.</p>
            </>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => {
            setDiagOpen((value) => !value)
            if (!diag) runCameraCheck(false)
          }}
          className="flex w-full items-center justify-center gap-1 text-[10.5px] font-semibold text-ink-500"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Kiểm tra quyền camera
        </button>

        {diagOpen && diag ? (
          <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[10.5px] text-ink-600">
            <DiagRow label="HTTPS (bắt buộc)" ok={diag.secure} value={diag.secure ? 'Có' : 'Không'} />
            <DiagRow label="Camera API" ok={diag.hasApi} value={diag.hasApi ? 'Có' : 'Không'} />
            <DiagRow
              label="Quyền camera"
              ok={diag.permission === 'granted'}
              warn={diag.permission === 'prompt' || diag.permission === 'không rõ' || diag.permission === 'không hỗ trợ'}
              value={PERMISSION_LABELS[diag.permission] || diag.permission}
            />
            {diag.test ? (
              <DiagRow
                label="Mở thử camera"
                ok={diag.test.ok}
                value={diag.test.ok ? 'Thành công' : diag.test.name}
              />
            ) : null}

            {diag.test && !diag.test.ok ? (
              <p className="pt-0.5 text-rose-600">{describeCameraError(diag.test)}</p>
            ) : null}
            {inAppBrowserHint() ? <p className="pt-0.5 text-amber-700">{inAppBrowserHint()}</p> : null}
            {diag.permission === 'denied' ? (
              <p className="pt-0.5 text-rose-600">
                Vào Cài đặt &gt; Safari &gt; Camera &gt; Cho phép, rồi tải lại trang. Nếu đang dùng “Thêm vào Màn hình chính”
                thì cấp quyền ở Cài đặt &gt; Wellmax Brain &gt; Camera.
              </p>
            ) : null}

            <button
              type="button"
              onClick={() => runCameraCheck(true)}
              disabled={diagBusy}
              className="mt-1 flex h-[32px] w-full items-center justify-center gap-1 rounded-lg bg-teal-700 text-[10.5px] font-bold text-white disabled:opacity-60"
            >
              <Camera className="h-3.5 w-3.5" />
              {diagBusy ? 'Đang kiểm tra…' : 'Mở thử camera (cấp quyền)'}
            </button>
          </div>
        ) : null}
      </div>

      {loading ? <Loading label="Đang tra cứu đơn…" /> : null}
      {error ? <ErrorBox message={error} onRetry={() => lookup(code)} /> : null}

      {result ? (
        <Card className="space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="tabular text-[14px] font-extrabold text-ink-900">{result.orderCode}</p>
              <p className="text-[11px] text-ink-500">Tạo {formatDateTime(result.createdAt)}</p>
            </div>
            <StatusPill status={statusLabel} />
          </div>

          <div className="space-y-0.5 text-[12px]">
            <p className="font-bold text-ink-900">{result.customerName} · {result.phone}</p>
            <p className="text-[11.5px] text-ink-600">{result.address}</p>
            {result.note ? <p className="rounded-lg bg-amber-50 p-2 text-[11px] text-amber-800">📝 {result.note}</p> : null}
          </div>

          {result.trackingCode ? (
            <div className="flex items-center gap-1.5 rounded-xl bg-slate-50 p-2 text-[11.5px]">
              <Truck className="h-3.5 w-3.5 text-teal-700" />
              <span className="font-bold text-ink-800">{result.carrier}</span>
              <a
                href={`https://spx.vn/track?${result.trackingCode}`}
                target="_blank"
                rel="noreferrer"
                className="ml-auto font-semibold text-brand-600"
              >
                {result.trackingCode}
              </a>
            </div>
          ) : null}

          <div className="divide-y divide-slate-100">
            {items.map((item, index) => (
              <div key={`${item.sku}-${index}`} className="flex items-center justify-between gap-2 py-1.5 text-[11.5px]">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink-800">{item.fullName || item.name}</p>
                  <p className="tabular text-[10.5px] text-ink-500">{item.sku} · {formatNumber(item.qty)} × {formatVND(item.unitPrice)}</p>
                </div>
                <span className="tabular shrink-0 font-bold text-ink-900">{formatVND(Number(item.qty || 0) * Number(item.unitPrice || 0))}</span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-2">
            <span className="text-[12px] font-semibold text-ink-600">Tổng tiền</span>
            <span className="tabular text-[15px] font-extrabold text-brand-600">{formatVND(result.totalAmount)}</span>
          </div>

          {result.id ? (
            <button
              type="button"
              onClick={() => navigate(`order/${result.id}`)}
              className="flex h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-brand-600 text-[12.5px] font-bold text-white"
            >
              Mở chi tiết đơn <ArrowRight className="h-4 w-4" />
            </button>
          ) : null}
        </Card>
      ) : null}

      {!result && !loading && !error ? (
        <Empty icon={PackageSearch} title="Chưa quét mã nào" description="Quét mã vận đơn hoặc nhập mã đơn để xem nhanh thông tin." />
      ) : null}

      {history.length > 0 ? (
        <div className="rounded-2xl border border-slate-100 bg-white p-3 shadow-card">
          <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-400">Đã quét gần đây</p>
          <div className="flex flex-wrap gap-1.5">
            {history.map((item) => (
              <button
                key={item.code}
                type="button"
                onClick={() => { setCode(item.code); lookup(item.code) }}
                className="flex items-center gap-1 rounded-full border border-line bg-slate-50 px-2.5 py-1 text-[10.5px] font-semibold text-ink-700"
              >
                <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                {item.code}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}

const SCAN_STATUS = {
  checking: { label: 'Đang kiểm tra', className: 'bg-amber-100 text-amber-700' },
  found: { label: 'Tìm thấy đơn', className: 'bg-emerald-100 text-emerald-700' },
  notfound: { label: 'Không tìm thấy', className: 'bg-rose-100 text-rose-700' },
  error: { label: 'Lỗi tra cứu', className: 'bg-rose-100 text-rose-700' },
  invalid: { label: 'Mã không hợp lệ', className: 'bg-rose-100 text-rose-700' }
}

function ScanStatusPill({ status }) {
  const config = SCAN_STATUS[status] || SCAN_STATUS.checking
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold ${config.className}`}>
      {config.label}
    </span>
  )
}

function DiagRow({ label, ok, warn, value }) {
  const tone = ok ? 'text-emerald-600' : warn ? 'text-amber-600' : 'text-rose-600'
  return (
    <div className="flex items-center justify-between gap-2">
      <span>{label}</span>
      <span className={`font-bold ${tone}`}>{value}</span>
    </div>
  )
}
