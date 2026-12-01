import { useCallback, useEffect, useMemo, useState } from 'react'
import { ClipboardList, Plus, Search, Trash2 } from 'lucide-react'
import { api, endpoints } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { Card, Empty, ErrorBox, Loading, ScreenHeader, Sheet, StatusPill, inputClass } from '../components/ui.jsx'
import { useToast } from '../components/Toast.jsx'
import { formatNumber, todayISO, uuid } from '../utils/format.js'
import { digitsOnly, groupDigits } from '../utils/number.js'

export default function StockCheckScreen() {
  const { user } = useAuth()
  const toast = useToast()
  const [mode, setMode] = useState('list')
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)

  // Tạo phiếu kiểm
  const [rows, setRows] = useState([])
  const [pickerOpen, setPickerOpen] = useState(false)
  const [productSearch, setProductSearch] = useState('')
  const [products, setProducts] = useState([])
  const [loadingProducts, setLoadingProducts] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 350)
    return () => clearTimeout(timer)
  }, [search])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setData(await api(endpoints.stockChecks({ search: debounced, page: 1, pageSize: 30 })))
    } catch (err) {
      setError(err?.message || 'Không tải được phiếu kiểm kho.')
    } finally {
      setLoading(false)
    }
  }, [debounced])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!pickerOpen) return undefined
    const timer = setTimeout(async () => {
      setLoadingProducts(true)
      try {
        const result = await api(endpoints.products({ search: productSearch.trim(), page: 1, pageSize: 20 }))
        setProducts(result?.items || [])
      } catch {
        setProducts([])
      } finally {
        setLoadingProducts(false)
      }
    }, 350)
    return () => clearTimeout(timer)
  }, [pickerOpen, productSearch])

  const openDetail = async (id) => {
    setDetailLoading(true)
    setDetail({ id })
    try {
      setDetail(await api(`/api/erp/stock-checks/${id}`))
    } catch {
      setDetail(null)
    } finally {
      setDetailLoading(false)
    }
  }

  const addProduct = async (product) => {
    setPickerOpen(false)
    setProductSearch('')
    const lots = await api(endpoints.lots(product.sku)).catch(() => [])
    setRows((previous) => [
      ...previous,
      {
        key: uuid(),
        productId: product.id,
        sku: product.sku,
        name: product.productName || product.name,
        image: product.image,
        lots: (Array.isArray(lots) ? lots : [])
          .filter((lot) => lot.id)
          .map((lot) => ({
            lotId: lot.id,
            lotNo: lot.lotNo,
            expiryDate: lot.expiryDate,
            systemQty: Number(lot.qty || 0),
            actualQty: Number(lot.qty || 0),
            note: ''
          }))
      }
    ])
  }

  const updateLot = (rowKey, lotId, patch) => {
    setRows((previous) => previous.map((row) => (
      row.key === rowKey
        ? { ...row, lots: row.lots.map((lot) => (lot.lotId === lotId ? { ...lot, ...patch } : lot)) }
        : row
    )))
  }

  const totalDiff = useMemo(
    () => rows.reduce((sum, row) => sum + row.lots.reduce((inner, lot) => inner + (Number(lot.actualQty) - Number(lot.systemQty)), 0), 0),
    [rows]
  )

  const save = async (complete) => {
    if (rows.length === 0) {
      toast('Vui lòng thêm sản phẩm cần kiểm.', 'warning')
      return
    }
    setSaving(true)
    try {
      const body = {
        code: `KK-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        checkDate: todayISO(),
        checkerName: user.name,
        warehouse: 'Kho Wellmax',
        note: '',
        status: 'Đang kiểm',
        adjusted: false,
        products: rows.map((row) => ({
          productId: row.productId,
          sku: row.sku,
          name: row.name,
          image: row.image,
          lots: row.lots.map((lot) => ({
            lotId: lot.lotId,
            lotNo: lot.lotNo,
            expiryDate: lot.expiryDate,
            systemQty: lot.systemQty,
            actualQty: Number(lot.actualQty),
            note: lot.note
          }))
        }))
      }

      const created = await api('/api/erp/stock-checks', { method: 'POST', body })
      const id = created?.id
      if (complete && id) {
        await api(`/api/erp/stock-checks/${id}/apply`, { method: 'POST' })
        toast('Đã hoàn tất kiểm kho & cân bằng tồn!', 'success')
      } else {
        toast('Đã lưu nháp phiếu kiểm kho.', 'info')
      }
      setMode('list')
      setRows([])
      await load()
    } catch (err) {
      toast(err?.payload?.message || err?.message || 'Không lưu được phiếu kiểm.', 'error')
    } finally {
      setSaving(false)
    }
  }

  if (mode === 'create') {
    return (
      <div className="space-y-3 px-4 pb-28 pt-2">
        <ScreenHeader
          title="Kiểm kho"
          subtitle="Kho tổng Wellmax Hà Nội"
          right={<span className="rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-700">Phiếu mới</span>}
          onBack={() => { setMode('list'); setRows([]) }}
        />

        <div className="space-y-2.5">
          {rows.map((row) => (
            <div key={row.key} className="space-y-2.5 rounded-2xl border border-slate-100 bg-white p-3.5 shadow-card">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-bold text-ink-900">{row.name}</p>
                  <p className="tabular text-[11px] text-ink-400">SKU: {row.sku}</p>
                </div>
                <button type="button" onClick={() => setRows((previous) => previous.filter((item) => item.key !== row.key))} className="rounded-lg p-1 text-red-500">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              {row.lots.map((lot) => {
                const diff = Number(lot.actualQty) - Number(lot.systemQty)
                return (
                  <div key={lot.lotId} className="grid grid-cols-2 items-center gap-2 rounded-xl bg-slate-50 p-2.5">
                    <div>
                      <p className="text-[10.5px] text-ink-500">Lô {lot.lotNo || '---'} · HSD {lot.expiryDate || '—'}</p>
                      <p className="tabular text-[13px] font-bold text-ink-900">Tồn hệ thống: {formatNumber(lot.systemQty)}</p>
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[10.5px] font-semibold text-ink-600">Thực tế kiểm đếm</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={groupDigits(lot.actualQty)}
                        onChange={(event) => updateLot(row.key, lot.lotId, { actualQty: Number(digitsOnly(event.target.value) || 0) })}
                        className="h-[40px] w-full rounded-lg border-2 border-brand-600/40 px-2.5 text-right text-[15px] font-extrabold text-ink-900 outline-none focus:border-brand-600"
                      />
                      <p className={`mt-0.5 text-right text-[10.5px] font-bold ${diff === 0 ? 'text-ink-400' : diff > 0 ? 'text-sky-600' : 'text-red-600'}`}>
                        Lệch: {diff > 0 ? '+' : ''}{formatNumber(diff)}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          ))}

          <button type="button" onClick={() => setPickerOpen(true)} className="flex h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-brand-600 bg-brand-50/40 text-[12.5px] font-bold text-brand-600">
            <Plus className="h-4 w-4" /> Thêm sản phẩm kiểm kho
          </button>
        </div>

        <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-lg border-t border-line bg-white/95 px-4 py-2.5 backdrop-blur">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] text-ink-500">Tổng chênh lệch</p>
              <p className={`tabular text-[16px] font-extrabold ${totalDiff < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
                {totalDiff > 0 ? '+' : ''}{formatNumber(totalDiff)} sản phẩm
              </p>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => save(false)} disabled={saving} className="h-[44px] rounded-xl border border-line px-3.5 text-[12.5px] font-bold text-ink-700 disabled:opacity-60">
                Lưu nháp
              </button>
              <button type="button" onClick={() => save(true)} disabled={saving} className="h-[44px] rounded-xl bg-brand-600 px-4 text-[12.5px] font-bold text-white disabled:opacity-60">
                {saving ? 'Đang lưu…' : 'Hoàn tất kiểm'}
              </button>
            </div>
          </div>
        </div>

        <Sheet open={pickerOpen} title="Thêm sản phẩm kiểm kho" onClose={() => setPickerOpen(false)} full>
          <div className="relative mb-2">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input value={productSearch} onChange={(event) => setProductSearch(event.target.value)} placeholder="Tìm tên sản phẩm hoặc SKU…" className={`${inputClass} pl-9`} />
          </div>
          {loadingProducts ? <Loading label="Đang tìm sản phẩm…" /> : (
            <div className="space-y-1.5">
              {products.map((product) => (
                <button key={product.id} type="button" onClick={() => addProduct(product)} className="flex w-full items-center gap-2 rounded-xl border border-line bg-white p-2.5 text-left">
                  <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                    {product.image ? <img src={product.image} alt="" className="h-full w-full object-cover" /> : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-semibold text-ink-900">{product.productName || product.name}</p>
                    <p className="text-[10.5px] text-ink-500">{product.sku} · Tồn {formatNumber(product.stock)}</p>
                  </div>
                </button>
              ))}
              {products.length === 0 && !loadingProducts ? <p className="py-6 text-center text-[12px] text-ink-400">Không tìm thấy sản phẩm.</p> : null}
            </div>
          )}
        </Sheet>
      </div>
    )
  }

  return (
    <div className="space-y-3 px-4 pb-24 pt-2">
      <ScreenHeader
        title="Kiểm kho"
        subtitle="Danh sách phiếu kiểm"
        right={<button type="button" onClick={() => setMode('create')} className="rounded-xl bg-brand-600 px-3 py-1.5 text-[11.5px] font-bold text-white">Tạo phiếu</button>}
      />

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Mã phiếu, người kiểm, kho…" className={`${inputClass} h-[42px] pl-9 py-0`} />
      </div>

      {loading ? <Loading label="Đang tải phiếu kiểm kho…" /> : null}
      {error ? <ErrorBox message={error} onRetry={load} /> : null}

      {!loading && !error && (data?.items || []).length === 0 ? (
        <Empty icon={ClipboardList} title="Chưa có phiếu kiểm kho" description="Bấm “Tạo phiếu” để kiểm kho ngay trên app." />
      ) : null}

      <div className="space-y-2.5">
        {(data?.items || []).map((item) => (
          <Card key={item.id} onClick={() => openDetail(item.id)} className="space-y-2 p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-extrabold text-ink-900">{item.code}</p>
                <p className="text-[11.5px] text-ink-600">{item.date || item.dateISO} · {item.warehouse || 'Kho'}</p>
                <p className="text-[11px] text-ink-500">Người kiểm: {item.checker || '---'}</p>
              </div>
              <StatusPill status={item.status || 'Đang kiểm'} />
            </div>
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-ink-500">{formatNumber(item.productCount)} sản phẩm</span>
              <span className={`font-bold ${Number(item.totalDiff || 0) === 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                Lệch {Number(item.totalDiff || 0) > 0 ? '+' : ''}{formatNumber(item.totalDiff)}
              </span>
            </div>
          </Card>
        ))}
      </div>

      <Sheet open={Boolean(detail)} title={detail?.code ? `Phiếu ${detail.code}` : 'Chi tiết phiếu kiểm'} onClose={() => setDetail(null)} full>
        {detailLoading ? <Loading /> : detail ? (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-slate-50 py-2">
                <p className="tabular text-[14px] font-bold">{formatNumber(detail.totalSystem)}</p>
                <p className="text-[10.5px] text-ink-500">Tồn hệ thống</p>
              </div>
              <div className="rounded-xl bg-slate-50 py-2">
                <p className="tabular text-[14px] font-bold">{formatNumber(detail.totalActual)}</p>
                <p className="text-[10.5px] text-ink-500">Thực tế</p>
              </div>
              <div className="rounded-xl bg-slate-50 py-2">
                <p className={`tabular text-[14px] font-bold ${Number(detail.totalDiff || 0) === 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                  {Number(detail.totalDiff || 0) > 0 ? '+' : ''}{formatNumber(detail.totalDiff)}
                </p>
                <p className="text-[10.5px] text-ink-500">Chênh lệch</p>
              </div>
            </div>
            {(detail.products || []).map((product) => (
              <div key={product.productId || product.sku} className="rounded-xl border border-line p-3">
                <p className="text-[12.5px] font-bold text-ink-900">{product.name}</p>
                <p className="text-[11px] text-ink-500">{product.sku}</p>
                <div className="mt-2 space-y-1">
                  {(product.lots || []).map((lot) => (
                    <div key={lot.lotId || lot.lotNo} className="flex items-center justify-between text-[11.5px]">
                      <span className="text-ink-600">Lô {lot.lotNo || '---'} {lot.expiryDate ? `· HSD ${lot.expiryDate}` : ''}</span>
                      <span className="tabular">
                        {formatNumber(lot.systemQty)} → {formatNumber(lot.actualQty)}
                        {Number(lot.diff || 0) !== 0 ? <span className="font-bold text-red-600"> ({Number(lot.diff) > 0 ? '+' : ''}{formatNumber(lot.diff)})</span> : null}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </Sheet>
    </div>
  )
}
