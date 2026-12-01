import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Camera, CameraOff, CheckCircle2, PackageSearch, Search, Truck } from 'lucide-react'
import { Html5Qrcode } from 'html5-qrcode'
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

export default function ScanOrderScreen() {
  const toast = useToast()
  const [code, setCode] = useState('')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [scanning, setScanning] = useState(false)
  const [history, setHistory] = useState([])
  const scannerRef = useRef(null)
  const busyRef = useRef(false)

  const stopScanner = async () => {
    const scanner = scannerRef.current
    scannerRef.current = null
    setScanning(false)
    if (!scanner) return
    try {
      await scanner.stop()
      await scanner.clear()
    } catch {
      /* đã dừng */
    }
  }

  useEffect(() => () => { stopScanner() }, [])

  const lookup = async (rawCode) => {
    const value = String(rawCode || '').trim()
    if (value.length < 3) {
      toast('Mã quét chưa hợp lệ (tối thiểu 3 ký tự).', 'warning')
      return
    }
    if (busyRef.current) return
    busyRef.current = true
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const data = await api(`/api/erp/orders/scan/${encodeURIComponent(value)}`)
      setResult(data)
      setCode(data?.orderCode || value)
      setHistory((previous) => [
        { code: data?.orderCode || value, at: Date.now() },
        ...previous.filter((item) => item.code !== (data?.orderCode || value))
      ].slice(0, 8))
      toast(`Tìm thấy đơn ${data?.orderCode || value}.`, 'success')
    } catch (err) {
      setError(err?.status === 404 ? 'Không tìm thấy đơn hàng với mã này.' : err?.message || 'Không tra cứu được đơn hàng.')
    } finally {
      setLoading(false)
      busyRef.current = false
    }
  }

  const startScanner = async () => {
    if (scanning) {
      await stopScanner()
      return
    }
    try {
      setScanning(true)
      const scanner = new Html5Qrcode('scan-order-region', { verbose: false })
      scannerRef.current = scanner
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 160 } },
        async (decoded) => {
          await stopScanner()
          lookup(decoded)
        },
        () => {}
      )
    } catch (err) {
      setScanning(false)
      scannerRef.current = null
      toast(err?.message || 'Không mở được camera quét mã. Kiểm tra quyền camera.', 'error')
    }
  }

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
            className={`flex h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl text-[12px] font-bold ${scanning ? 'bg-red-50 text-red-600' : 'bg-teal-700 text-white'}`}
          >
            {scanning ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
            {scanning ? 'Tắt camera' : 'Quét bằng camera'}
          </button>
          <button
            type="button"
            onClick={() => { setCode(''); setResult(null); setError('') }}
            className="h-[38px] rounded-xl border border-line px-3 text-[11.5px] font-semibold text-ink-600"
          >
            Xoá
          </button>
        </div>

        <div id="scan-order-region" className={`overflow-hidden rounded-xl bg-slate-900 ${scanning ? 'h-[210px]' : 'hidden'}`} />
        {scanning ? <p className="text-center text-[10.5px] text-ink-500">Đưa mã vận đơn vào giữa khung để quét…</p> : null}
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
