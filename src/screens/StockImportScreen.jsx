import { useCallback, useEffect, useState } from 'react'
import { PackageCheck, Plus, Search, Trash2 } from 'lucide-react'
import { api, endpoints } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { Card, Empty, ErrorBox, Loading, ScreenHeader, Sheet, StatusPill, inputClass } from '../components/ui.jsx'
import { useToast } from '../components/Toast.jsx'
import { formatNumber, formatVND, todayISO, uuid } from '../utils/format.js'
import { digitsOnly, groupDigits } from '../utils/number.js'

export default function StockImportScreen() {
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

  // Tạo phiếu nhập
  const [suppliers, setSuppliers] = useState([])
  const [supplier, setSupplier] = useState('')
  const [lines, setLines] = useState([])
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
      setData(await api(endpoints.stockImports({ search: debounced, page: 1, pageSize: 30 })))
    } catch (err) {
      setError(err?.message || 'Không tải được phiếu nhập kho.')
    } finally {
      setLoading(false)
    }
  }, [debounced])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    api('/api/erp/suppliers').then((rows) => setSuppliers(Array.isArray(rows) ? rows : [])).catch(() => {})
  }, [])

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
      setDetail(await api(`/api/erp/stock-imports/${id}`))
    } catch {
      setDetail(null)
    } finally {
      setDetailLoading(false)
    }
  }

  const addProduct = (product) => {
    setPickerOpen(false)
    setProductSearch('')
    setLines((previous) => [
      ...previous,
      {
        key: uuid(),
        productId: product.id,
        sku: product.sku,
        name: product.productName || product.name,
        qty: 1,
        cost: Number(product.importPrice || 0),
        lotNo: '',
        expiryDate: ''
      }
    ])
  }

  const updateLine = (key, patch) => setLines((previous) => previous.map((line) => (line.key === key ? { ...line, ...patch } : line)))
  const total = lines.reduce((sum, line) => sum + Number(line.qty || 0) * Number(line.cost || 0), 0)

  const save = async () => {
    if (!supplier) {
      toast('Vui lòng chọn nhà cung cấp.', 'warning')
      return
    }
    if (lines.length === 0) {
      toast('Vui lòng thêm sản phẩm nhập kho.', 'warning')
      return
    }
    setSaving(true)
    try {
      const body = {
        code: `NK-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        importDate: todayISO(),
        supplier,
        warehouse: 'Kho Wellmax',
        note: '',
        status: 'Đã nhập kho',
        createdByName: user.name,
        lines: lines.map((line) => ({
          productId: line.productId,
          sku: line.sku,
          name: line.name,
          lotNo: line.lotNo || null,
          mfgDate: null,
          expiryDate: line.expiryDate || null,
          qty: Number(line.qty || 0),
          cost: Number(line.cost || 0)
        }))
      }
      const created = await api('/api/erp/stock-imports', { method: 'POST', body })
      const id = created?.id
      if (id) {
        await api(`/api/erp/stock-imports/${id}/complete`, { method: 'POST' })
        toast('Đã nhập kho thành công!', 'success')
      } else {
        toast('Đã tạo phiếu nhập kho.', 'success')
      }
      setMode('list')
      setLines([])
      setSupplier('')
      await load()
    } catch (err) {
      toast(err?.payload?.message || err?.message || 'Không lưu được phiếu nhập.', 'error')
    } finally {
      setSaving(false)
    }
  }

  if (mode === 'create') {
    return (
      <div className="space-y-3 px-4 pb-28 pt-2">
        <ScreenHeader
          title="Phiếu nhập kho"
          subtitle={`Mã phiếu mới · ${supplier || 'Chưa chọn NCC'}`}
          onBack={() => { setMode('list'); setLines([]) }}
        />

        <Card className="grid grid-cols-2 gap-2.5 text-[12.5px]">
          <div>
            <span className="block text-[11px] text-ink-400">Nhà cung cấp</span>
            <select value={supplier} onChange={(event) => setSupplier(event.target.value)} className="mt-1 h-[40px] w-full rounded-lg border border-line bg-slate-50 px-2 text-[12.5px] font-semibold">
              <option value="">Chọn NCC</option>
              {suppliers.map((item) => (
                <option key={item.id} value={item.name}>{item.name}</option>
              ))}
            </select>
          </div>
          <div>
            <span className="block text-[11px] text-ink-400">Kho nhập &amp; Ngày</span>
            <span className="mt-1 block font-bold text-ink-900">Kho Wellmax · {todayISO()}</span>
          </div>
        </Card>

        <div className="space-y-2.5">
          {lines.map((line) => (
            <div key={line.key} className="space-y-2 rounded-2xl border border-slate-100 bg-white p-3.5 shadow-card">
              <div className="flex items-start justify-between">
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-bold text-ink-900">{line.name}</p>
                  <p className="tabular text-[11px] text-ink-400">SKU: {line.sku}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="tabular text-[13px] font-extrabold text-brand-600">{formatVND(Number(line.qty || 0) * Number(line.cost || 0))}</span>
                  <button type="button" onClick={() => setLines((previous) => previous.filter((item) => item.key !== line.key))} className="rounded-lg p-1 text-red-500">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10.5px] text-ink-500">Số lượng</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={groupDigits(line.qty)}
                    onChange={(event) => updateLine(line.key, { qty: Number(digitsOnly(event.target.value) || 0) })}
                    className="mt-0.5 h-[38px] w-full rounded-lg border border-line px-2 text-right text-[13px] font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] text-ink-500">Giá nhập</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={groupDigits(line.cost)}
                    onChange={(event) => updateLine(line.key, { cost: digitsOnly(event.target.value) })}
                    className="mt-0.5 h-[38px] w-full rounded-lg border border-line px-2 text-right text-[13px] font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] text-ink-500">Số lô</label>
                  <input
                    value={line.lotNo}
                    onChange={(event) => updateLine(line.key, { lotNo: event.target.value })}
                    placeholder="Để trống = tự sinh"
                    className="mt-0.5 h-[38px] w-full rounded-lg border border-line px-2 text-[12px] font-semibold text-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] text-ink-500">Hạn sử dụng</label>
                  <input
                    type="date"
                    value={line.expiryDate}
                    onChange={(event) => updateLine(line.key, { expiryDate: event.target.value })}
                    className="mt-0.5 h-[38px] w-full rounded-lg border border-line px-2 text-[12px]"
                  />
                </div>
              </div>
            </div>
          ))}

          <button type="button" onClick={() => setPickerOpen(true)} className="flex h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-brand-600 bg-brand-50/40 text-[12.5px] font-bold text-brand-600">
            <Plus className="h-4 w-4" /> Thêm dòng sản phẩm nhập kho
          </button>
        </div>

        <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-lg border-t border-line bg-white/95 px-4 py-2.5 backdrop-blur">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] text-ink-500">Tổng giá trị nhập</p>
              <p className="tabular text-[16px] font-extrabold text-brand-600">{formatVND(total)}</p>
            </div>
            <button type="button" onClick={save} disabled={saving} className="h-[44px] rounded-xl bg-brand-600 px-5 text-[13px] font-bold text-white disabled:opacity-60">
              {saving ? 'Đang nhập…' : 'Xác nhận nhập kho'}
            </button>
          </div>
        </div>

        <Sheet open={pickerOpen} title="Thêm sản phẩm nhập kho" onClose={() => setPickerOpen(false)} full>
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
                    <p className="text-[10.5px] text-ink-500">{product.sku} · Giá nhập {formatVND(product.importPrice)}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Sheet>
      </div>
    )
  }

  return (
    <div className="space-y-3 px-4 pb-24 pt-2">
      <ScreenHeader
        title="Nhập kho"
        subtitle="Danh sách phiếu nhập"
        right={<button type="button" onClick={() => setMode('create')} className="rounded-xl bg-brand-600 px-3 py-1.5 text-[11.5px] font-bold text-white">Tạo phiếu</button>}
      />

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Mã phiếu, NCC, sản phẩm…" className={`${inputClass} h-[42px] pl-9 py-0`} />
      </div>

      {loading ? <Loading label="Đang tải phiếu nhập kho…" /> : null}
      {error ? <ErrorBox message={error} onRetry={load} /> : null}

      {!loading && !error && (data?.items || []).length === 0 ? (
        <Empty icon={PackageCheck} title="Chưa có phiếu nhập kho" description="Bấm “Tạo phiếu” để nhập kho ngay trên app." />
      ) : null}

      <div className="space-y-2.5">
        {(data?.items || []).map((item) => (
          <Card key={item.id} onClick={() => openDetail(item.id)} className="space-y-2 p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-extrabold text-ink-900">{item.code}</p>
                <p className="text-[11.5px] text-ink-600">{item.importDate || item.date || item.dateISO} · {item.supplier || 'NCC'}</p>
                <p className="text-[11px] text-ink-500">{item.warehouse || 'Kho Wellmax'}</p>
              </div>
              <StatusPill status={item.status || 'Đã nhập kho'} />
            </div>
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-ink-500">{formatNumber(item.items ?? item.lines?.length ?? item.qty)} dòng</span>
              <span className="tabular font-bold text-ink-900">{formatVND(item.total ?? item.totalAmount)}</span>
            </div>
          </Card>
        ))}
      </div>

      <Sheet open={Boolean(detail)} title={detail?.code ? `Phiếu ${detail.code}` : 'Chi tiết phiếu nhập'} onClose={() => setDetail(null)} full>
        {detailLoading ? <Loading /> : detail ? (
          <div className="space-y-3">
            <div className="rounded-xl bg-slate-50 p-3 text-[12px]">
              <p><span className="text-ink-500">Nhà cung cấp:</span> <span className="font-semibold text-ink-900">{detail.supplier}</span></p>
              <p><span className="text-ink-500">Kho:</span> <span className="font-semibold text-ink-900">{detail.warehouse}</span></p>
              <p><span className="text-ink-500">Ngày nhập:</span> <span className="font-semibold text-ink-900">{detail.importDate || detail.date}</span></p>
            </div>
            {(detail.lines || []).map((line) => (
              <div key={line.key || `${line.sku}-${line.lotNo}`} className="rounded-xl border border-line p-3">
                <p className="text-[12.5px] font-bold text-ink-900">{line.name}</p>
                <p className="text-[11px] text-ink-500">{line.sku} · Lô {line.lotNo || '---'} {line.expiryDate ? `· HSD ${line.expiryDate}` : ''}</p>
                <div className="mt-1 flex items-center justify-between text-[11.5px]">
                  <span className="text-ink-600">SL {formatNumber(line.qty)} × {formatVND(line.cost)}</span>
                  <span className="tabular font-bold text-ink-900">{formatVND(Number(line.qty || 0) * Number(line.cost || 0))}</span>
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between rounded-xl bg-brand-50 px-3 py-2.5">
              <span className="text-[12.5px] font-semibold text-brand-800">Tổng tiền nhập</span>
              <span className="tabular text-[15px] font-extrabold text-brand-700">{formatVND(detail.total ?? detail.totalAmount)}</span>
            </div>
          </div>
        ) : null}
      </Sheet>
    </div>
  )
}
