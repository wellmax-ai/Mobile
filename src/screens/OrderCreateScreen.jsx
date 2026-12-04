import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Gift, Loader2, Minus, Package, Plus, RefreshCcw, Search, Trash2, User, Wallet, X } from 'lucide-react'
import { api, endpoints } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { Card, Field, GhostButton, Loading, Sheet, StatusPill, inputClass } from '../components/ui.jsx'
import { useToast } from '../components/Toast.jsx'
import { getWards, PROVINCES } from '../data/vnAddress.js'
import { getDistricts3, getProvinces3, getWards3, loadVnLocations } from '../data/vnLocations.js'
import { formatNumber, formatVND, todayISO, uuid, ERP_STATUS } from '../utils/format.js'
import { digitsOnly, groupDigits } from '../utils/number.js'
import { navigate } from '../utils/router.js'

const STEPS = [
  { key: 1, label: 'Người nhận' },
  { key: 2, label: 'Phân loại' },
  { key: 3, label: 'Sản phẩm' },
  { key: 4, label: 'Bưu gửi' }
]

const CARRIERS = ['Qua SPX', 'Viettel Post', 'J&T', 'Qua nhà xe', 'Tự vận chuyển', 'Khách tự qua lấy']
const PAYMENTS = ['COD', 'Chuyển khoản', 'Tiền mặt', 'Công nợ']

export default function OrderCreateScreen({ orderId = '' }) {
  const { user } = useAuth()
  const toast = useToast()
  const isEdit = Boolean(orderId)

  const [step, setStep] = useState(1)
  const [customer, setCustomer] = useState({ name: '', phone: '', address: '', province: '', district: '', ward: '', note: '' })
  const [addressLevel, setAddressLevel] = useState(2)
  const [locations3, setLocations3] = useState(null)
  const [channel, setChannel] = useState(null)
  const [staff, setStaff] = useState(null)
  const [priceList, setPriceList] = useState(null)
  const [priceOptions, setPriceOptions] = useState([])
  const [priceMap, setPriceMap] = useState({})
  const [items, setItems] = useState([])

  const [carrier, setCarrier] = useState('Qua SPX')
  const [trackingCode, setTrackingCode] = useState('')
  const [orderStatusLabel, setOrderStatusLabel] = useState('')
  const [orderStatusCode, setOrderStatusCode] = useState(null)
  const [statusOpen, setStatusOpen] = useState(false)
  const [statusSaving, setStatusSaving] = useState(false)
  const [spxItemName, setSpxItemName] = useState('')
  const [shipperNote, setShipperNote] = useState('')
  const [spxSyncing, setSpxSyncing] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState('COD')
  const [shippingFee, setShippingFee] = useState('')
  const [discount, setDiscount] = useState('')
  const [paid, setPaid] = useState('')

  const [channels, setChannels] = useState([])
  const [users, setUsers] = useState([])
  const [picker, setPicker] = useState(null)
  const [search, setSearch] = useState('')
  const [productResults, setProductResults] = useState([])
  const [loadingProducts, setLoadingProducts] = useState(false)
  const [lotTarget, setLotTarget] = useState(null)
  const [lots, setLots] = useState([])
  const [loadingLots, setLoadingLots] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api(endpoints.channelsConfig).then((data) => setChannels(Array.isArray(data) ? data : [])).catch(() => {})
    api(endpoints.users)
      .then((data) => setUsers((Array.isArray(data) ? data : []).filter((item) => item.isSales && item.isActive !== false)))
      .catch(() => {})
  }, [])

  // Chế độ sửa: nạp đơn hiện có vào wizard.
  useEffect(() => {
    if (!orderId) return
    let cancelled = false
    api(endpoints.order(orderId))
      .then((order) => {
        if (cancelled || !order) return
        const level = Number(order.addressLevel) === 3 ? 3 : 2
        setAddressLevel(level)
        if (level === 3) {
          loadVnLocations().then((rows) => { if (!cancelled) setLocations3(rows) }).catch(() => {})
        }
        setCustomer({
          name: order.customer || '',
          phone: order.phone || '',
          address: order.address || '',
          province: order.province || '',
          district: level === 3 ? (order.district || '') : '',
          ward: order.ward || (level === 2 ? order.district : '') || '',
          note: order.note || ''
        })
        setChannel(order.salesChannelId
          ? { id: order.salesChannelId, name: order.channel }
          : (order.channel ? { id: null, name: order.channel } : null))
        setStaff(order.staff ? { id: null, name: order.staff } : null)
        setPriceList(order.items?.[0]?.priceListId ? { id: order.items[0].priceListId, name: 'Bảng giá của đơn' } : null)
        setCarrier(order.carrier || 'Qua SPX')
        setTrackingCode(order.tracking || '')
        setOrderStatusLabel(Number(order.statusCode) === 3 ? 'Đã đồng bộ ERP' : (order.statusLabel || ''))
        setOrderStatusCode(Number(order.statusCode ?? -1))
        setSpxItemName(order.spxItemName || '')
        setShipperNote(order.shipperNote || '')
        setPaymentMethod(order.paymentMethod || 'COD')
        setShippingFee(String(order.shippingFee || ''))
        setDiscount(String(order.discountAmount || ''))
        setPaid(String(order.paidAmount || ''))
        setItems((order.items || []).map((item) => ({
          key: item.id || uuid(),
          itemId: item.id,
          productId: item.productId,
          sku: item.sku,
          name: item.name,
          qty: item.qty,
          price: item.price,
          isGift: item.isGift,
          preferredLotId: null,
          lotLabel: 'Giữ lô đã xuất',
          stock: null
        })))
      })
      .catch((err) => toast(err?.message || 'Không tải được đơn để sửa.', 'error'))
    return () => {
      cancelled = true
    }
  }, [orderId, toast])

  // Bảng giá gợi ý theo khách/kênh
  useEffect(() => {
    if (!channel) return
    api(endpoints.priceListOptions({ phone: customer.phone, channel: channel.name, date: todayISO() }))
      .then((data) => {
        const lists = data?.lists || []
        setPriceOptions(lists)
        setPriceList((current) => {
          if (current && lists.some((item) => item.id === current.id)) return current
          return lists.find((item) => item.id === data?.recommendedId) || lists[0] || null
        })
      })
      .catch(() => setPriceOptions([]))
  }, [channel, customer.phone])

  // Giá theo bảng giá đang chọn
  useEffect(() => {
    if (!priceList || !channel) return
    api(endpoints.priceListResolve({ channel: channel.name, priceListId: priceList.id, phone: customer.phone, date: todayISO() }))
      .then((data) => {
        const map = {}
        for (const item of data?.items || []) map[item.sku] = item.price
        setPriceMap(map)
      })
      .catch(() => setPriceMap({}))
  }, [priceList, channel, customer.phone])

  const loadProducts = useCallback(async (keyword) => {
    setLoadingProducts(true)
    try {
      const data = await api(endpoints.products({ search: keyword, page: 1, pageSize: 20 }))
      setProductResults(data?.items || [])
    } catch {
      setProductResults([])
    } finally {
      setLoadingProducts(false)
    }
  }, [])

  useEffect(() => {
    if (picker !== 'product') return undefined
    const timer = setTimeout(() => loadProducts(search.trim()), 350)
    return () => clearTimeout(timer)
  }, [picker, search, loadProducts])

  const total = useMemo(() => items.reduce((sum, item) => sum + Number(item.qty || 0) * Number(item.price || 0), 0), [items])
  const payable = Math.max(0, total + Number(shippingFee || 0) - Number(discount || 0) - Number(paid || 0))

  const addProduct = (product) => {
    const price = Number(priceMap[product.sku] ?? product.salePrice ?? product.basePrice ?? 0)
    setItems((previous) => {
      const existing = previous.find((item) => item.sku === product.sku)
      if (existing) {
        return previous.map((item) => (item.sku === product.sku ? { ...item, qty: item.qty + 1 } : item))
      }
      return [
        ...previous,
        {
          key: uuid(),
          productId: product.id,
          sku: product.sku,
          name: product.productName || product.name,
          qty: 1,
          price,
          isGift: false,
          preferredLotId: null,
          lotLabel: 'FEFO tự động',
          stock: product.stock
        }
      ]
    })
    setPicker(null)
    setSearch('')
  }

  const updateItem = (key, patch) => setItems((previous) => previous.map((item) => (item.key === key ? { ...item, ...patch } : item)))
  const removeItem = (key) => setItems((previous) => previous.filter((item) => item.key !== key))

  const openLots = async (item) => {
    setLotTarget(item)
    setLoadingLots(true)
    try {
      const rows = await api(endpoints.lots(item.sku))
      setLots((Array.isArray(rows) ? rows : []).filter((lot) => Number(lot.qty) > 0))
    } catch {
      setLots([])
    } finally {
      setLoadingLots(false)
    }
  }

  const chooseLot = (lot) => {
    if (!lotTarget) return
    updateItem(lotTarget.key, {
      preferredLotId: lot.id || null,
      lotLabel: lot.lotNo ? `${lot.lotNo} · HSD ${lot.expiryDate || '—'}` : 'FEFO tự động'
    })
    setLotTarget(null)
    setLots([])
  }

  const validate = (targetStep) => {
    if (targetStep >= 1) {
      if (String(customer.phone).replace(/\D/g, '').length < 10) return 'Số điện thoại chưa hợp lệ (tối thiểu 10 số).'
      if (!customer.name.trim()) return 'Vui lòng nhập tên khách hàng.'
      if (!customer.address.trim()) return 'Vui lòng nhập địa chỉ chi tiết.'
      if (!customer.province) return 'Vui lòng chọn Tỉnh/Thành phố.'
      if (addressLevel === 3 && !customer.district) return 'Vui lòng chọn Quận/Huyện.'
      if (!customer.ward) return 'Vui lòng chọn Xã/Phường.'
    }
    if (targetStep >= 2) {
      if (!channel) return 'Vui lòng chọn kênh bán.'
      if (!staff) return 'Vui lòng chọn nhân viên sale.'
    }
    if (targetStep >= 3 && items.length === 0) return 'Vui lòng thêm ít nhất 1 sản phẩm.'
    return ''
  }

  const next = () => {
    const message = validate(step)
    if (message) {
      setError(message)
      toast(message, 'warning')
      return
    }
    setError('')
    setStep((value) => Math.min(4, value + 1))
  }

  const syncSpxShipment = async () => {
    if (!orderId) return
    setSpxSyncing(true)
    try {
      const result = await api(`/api/erp/orders/${orderId}/spx-sync`, { method: 'POST' })
      if (result?.trackingCode) {
        setTrackingCode(result.trackingCode)
        toast(result.message || `Đã tạo vận đơn SPX ${result.trackingCode}.`, 'success')
      } else {
        toast(result?.message || 'Chưa tạo được vận đơn SPX.', 'warning')
      }
    } catch (error) {
      toast(error?.payload?.message || error?.message || 'Đồng bộ đơn sang SPX thất bại.', 'error')
    } finally {
      setSpxSyncing(false)
    }
  }

  const changeStatus = async (key) => {
    if (!orderId || statusSaving) return
    setStatusSaving(true)
    try {
      const result = await api(endpoints.orderStatus(orderId), { method: 'PUT', body: { status: key } })
      const option = ERP_STATUS.find((item) => item.key === key)
      setOrderStatusLabel(result?.statusLabel || option?.label || key)
      setOrderStatusCode(Number(result?.statusCode ?? key))
      if (result?.tracking) setTrackingCode(result.tracking)
      setStatusOpen(false)
      if (result?.shippingError) toast(result.shippingError, 'warning')
      else toast('Đã cập nhật trạng thái đơn.', 'success')
    } catch (error) {
      toast(error?.payload?.message || error?.message || 'Không cập nhật được trạng thái.', 'error')
    } finally {
      setStatusSaving(false)
    }
  }

  const save = async (thenPush = false) => {
    for (const target of [1, 2, 3]) {
      const message = validate(target)
      if (message) {
        setError(message)
        toast(message, 'warning')
        setStep(target)
        return
      }
    }

    setSaving(true)
    setError('')
    try {
      let savedId = orderId

      if (isEdit) {
        await api(endpoints.order(orderId), {
          method: 'PUT',
          body: {
            customerName: customer.name.trim(),
            phone: customer.phone.replace(/\D/g, ''),
            address: customer.address.trim(),
            province: customer.province,
            district: addressLevel === 3 ? customer.district : customer.ward,
            ward: customer.ward,
            addressLevel,
            note: customer.note || '',
            shipperNote: shipperNote || '',
            spxItemName: spxItemName || '',
            paymentMethod,
            staff: staff?.name || '',
            channel: channel?.name || '',
            carrier,
            trackingCode: trackingCode.trim() || null,
            shippingFee: Number(shippingFee || 0),
            discountAmount: Number(discount || 0),
            paidAmount: Number(paid || 0),
            channelId: channel?.id || null,
            items: items.map((item) => ({
              id: item.itemId || null,
              sku: item.sku,
              price: item.isGift ? 0 : Number(item.price || 0),
              preferredLotId: item.preferredLotId || null
            }))
          }
        })
      } else {
        const body = {
          date: todayISO(),
          customerName: customer.name.trim(),
          phone: customer.phone.replace(/\D/g, ''),
          address: customer.address.trim(),
          province: customer.province,
          ward: customer.ward,
          district: addressLevel === 3 ? customer.district : customer.ward,
          addressLevel,
          channel: channel?.name || '',
          channelId: channel?.id || null,
          staff: staff?.name || '',
          status: 'Ready',
          note: customer.note || '',
          shipping: {
            itemName: spxItemName || '',
            shipperNote: shipperNote || ''
          },
          paymentMethod,
          carrier,
          trackingCode: trackingCode.trim() || null,
          shippingFee: Number(shippingFee || 0),
          discountAmount: Number(discount || 0),
          paidAmount: Number(paid || 0),
          source: 'erp',
          items: items.map((item) => ({
            productId: item.productId,
            sku: item.sku,
            name: item.name,
            qty: Number(item.qty || 0),
            price: item.isGift ? 0 : Number(item.price || 0),
            priceListId: priceList?.id || null,
            priceSource: priceList ? 'manual' : 'product_fallback',
            preferredLotId: item.preferredLotId || null
          }))
        }

        const result = await api(endpoints.createOrder, { method: 'POST', body })
        savedId = result?.id || result?.order?.id
        if (result?.shippingError) toast(result.shippingError, 'warning')
      }

      if (thenPush && savedId) {
        const pushed = await api(endpoints.orderSyncPos(savedId, user.id), { method: 'PUT' })
        toast(pushed?.message || 'Đã lưu & đẩy đơn sang POS!', 'success')
        if (pushed?.shippingError) toast(pushed.shippingError, 'warning')
      } else {
        toast(isEdit ? 'Đã cập nhật đơn hàng.' : 'Đã lưu đơn hàng.', 'success')
      }

      if (savedId) navigate(`order/${savedId}`)
      else navigate('orders')
    } catch (err) {
      setError(err?.message || 'Không lưu được đơn hàng.')
      toast(err?.payload?.message || err?.message || 'Không lưu được đơn hàng.', 'error')
      if (err?.payload?.warnings?.length) toast(err.payload.warnings[0], 'warning')
    } finally {
      setSaving(false)
    }
  }

  const provinceOptions = addressLevel === 3 ? getProvinces3(locations3) : PROVINCES
  const districtOptions = addressLevel === 3 ? getDistricts3(locations3, customer.province) : []
  const wardOptions = addressLevel === 3
    ? getWards3(locations3, customer.province, customer.district)
    : (customer.province ? getWards(customer.province) : [])

  const filteredChannels = channels.filter((item) => !search.trim() || item.name.toLowerCase().includes(search.trim().toLowerCase()))
  const filteredUsers = users.filter((item) => !search.trim() || item.name.toLowerCase().includes(search.trim().toLowerCase()))
  const filteredProvinces = provinceOptions.filter((item) => !search.trim() || item.toLowerCase().includes(search.trim().toLowerCase()))
  const filteredDistricts = districtOptions.filter((item) => !search.trim() || item.toLowerCase().includes(search.trim().toLowerCase()))
  const filteredWards = wardOptions.filter((item) => !search.trim() || item.toLowerCase().includes(search.trim().toLowerCase()))

  return (
    <div className="pb-24">
      {/* Header riêng giống prototype */}
      <div className="flex items-center justify-between border-b border-line bg-white px-4 py-2.5">
        <button type="button" onClick={() => window.history.back()} className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-ink-700">
          <X className="h-4 w-4" />
        </button>
        <h1 className="text-[16px] font-bold text-ink-900">{isEdit ? 'Sửa đơn hàng' : 'Tạo / Sửa đơn hàng'}</h1>
        <span className="text-[12px] font-bold text-brand-600">Bước {step}/4</span>
      </div>

      <div className="flex items-center gap-1 overflow-x-auto border-b border-line bg-white px-4 py-2.5 no-scrollbar">
        {STEPS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => { if (item.key < step || !validate(item.key - 1)) setStep(item.key) }}
            className={`shrink-0 rounded-full px-2.5 py-1.5 text-[12px] font-bold transition ${
              step === item.key ? 'bg-brand-600 text-white' : step > item.key ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-ink-500'
            }`}
          >
            {item.key}. {item.label}
          </button>
        ))}
      </div>

      <div className="space-y-3.5 p-4">
      {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[12px] text-red-700">{error}</p> : null}

      {step === 1 ? (
        <Card>
          <Field label="Số điện thoại *">
            <input value={customer.phone} onChange={(event) => setCustomer({ ...customer, phone: event.target.value })} inputMode="tel" placeholder="09xxxxxxxx" className={inputClass} />
          </Field>
          <div className="mt-2">
            <Field label="Tên khách hàng *">
              <input value={customer.name} onChange={(event) => setCustomer({ ...customer, name: event.target.value })} placeholder="VD: Nguyễn Thị A" className={inputClass} />
            </Field>
          </div>
          <div className="mt-2">
            <Field label="Địa chỉ chi tiết *">
              <input value={customer.address} onChange={(event) => setCustomer({ ...customer, address: event.target.value })} placeholder="Số nhà, đường, thôn/xóm…" className={inputClass} />
            </Field>
          </div>
          <div className="mt-2 flex rounded-xl bg-slate-100 p-1 text-[11.5px] font-bold">
            <button
              type="button"
              onClick={() => {
                if (addressLevel === 2) return
                setAddressLevel(2)
                setCustomer((previous) => ({ ...previous, province: '', district: '', ward: '' }))
              }}
              className={`flex-1 rounded-lg py-1.5 ${addressLevel === 2 ? 'bg-white text-brand-600 shadow-sm' : 'text-ink-500'}`}
            >
              Địa chỉ 2 cấp
            </button>
            <button
              type="button"
              onClick={() => {
                if (addressLevel === 3) return
                setAddressLevel(3)
                setCustomer((previous) => ({ ...previous, province: '', district: '', ward: '' }))
                if (!locations3) loadVnLocations().then(setLocations3).catch(() => {})
              }}
              className={`flex-1 rounded-lg py-1.5 ${addressLevel === 3 ? 'bg-white text-brand-600 shadow-sm' : 'text-ink-500'}`}
            >
              Địa chỉ 3 cấp
            </button>
          </div>
          <p className="mt-1 text-[10.5px] text-ink-500">
            {addressLevel === 3 ? '3 cấp: Tỉnh/Thành phố → Quận/Huyện → Xã/Phường' : '2 cấp: Tỉnh/Thành phố → Xã/Phường'}
          </p>

          <div className="mt-2 grid grid-cols-2 gap-2">
            <Field label="Tỉnh/Thành phố *">
              <button type="button" onClick={() => { setPicker('province'); setSearch('') }} className={`${inputClass} truncate text-left`}>
                {customer.province || 'Chọn tỉnh/thành'}
              </button>
            </Field>
            {addressLevel === 3 ? (
              <Field label="Quận/Huyện *">
                <button
                  type="button"
                  disabled={!customer.province}
                  onClick={() => { setPicker('district'); setSearch('') }}
                  className={`${inputClass} truncate text-left disabled:opacity-60`}
                >
                  {customer.district || 'Chọn quận/huyện'}
                </button>
              </Field>
            ) : null}
            <Field label="Xã/Phường *">
              <button
                type="button"
                disabled={!customer.province || (addressLevel === 3 && !customer.district)}
                onClick={() => { setPicker('ward'); setSearch('') }}
                className={`${inputClass} truncate text-left disabled:opacity-60`}
              >
                {customer.ward || 'Chọn xã/phường'}
              </button>
            </Field>
          </div>
        </Card>
      ) : null}

      {step === 2 ? (
        <Card>
          <Field label="Kênh bán *">
            <button type="button" onClick={() => { setPicker('channel'); setSearch('') }} className={`${inputClass} truncate text-left`}>
              {channel?.name || 'Chọn kênh bán'}
            </button>
          </Field>
          <div className="mt-2">
            <Field label="Nhân viên sale *">
              <button type="button" onClick={() => { setPicker('staff'); setSearch('') }} className={`${inputClass} truncate text-left`}>
                {staff?.name || 'Chọn nhân viên'}
              </button>
            </Field>
          </div>
          <div className="mt-2">
            <Field label="Bảng giá áp dụng" hint="Hệ thống tự gợi ý theo khách/kênh; sản phẩm không có trong bảng giá dùng giá bán lẻ.">
              <button type="button" onClick={() => { setPicker('price'); setSearch('') }} className={`${inputClass} truncate text-left`}>
                {priceList?.name || 'Chọn bảng giá'}
              </button>
            </Field>
          </div>
          <div className="mt-2 rounded-xl bg-slate-50 p-2.5 text-[11.5px] text-ink-600">
            Địa chỉ: {customer.address}, {addressLevel === 3 && customer.district ? `${customer.district}, ` : ''}{customer.ward}, {customer.province}
          </div>
        </Card>
      ) : null}

      {step === 3 ? (
        <>
          <div className="flex gap-2">
            <button type="button" onClick={() => { setPicker('product'); setSearch('') }} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand-600 py-3 text-[13px] font-bold text-white">
              <Plus className="h-4 w-4" /> Thêm sản phẩm
            </button>
            <button
              type="button"
              onClick={() => toast('Quét mã vạch dùng camera trên app bản native; tạm thời tìm theo SKU.', 'info')}
              className="flex w-[46px] items-center justify-center rounded-xl bg-teal-700 text-white"
              aria-label="Quét mã"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M7 8v8M10 8v8M13 8v8M16 8v8" /></svg>
            </button>
          </div>

          {items.length === 0 ? (
            <Card>
              <div className="flex flex-col items-center gap-1 py-4 text-center">
                <Package className="h-8 w-8 text-ink-300" />
                <p className="text-[12.5px] font-semibold text-ink-600">Chưa có sản phẩm</p>
                <p className="text-[11px] text-ink-500">Bấm “Thêm sản phẩm” để tìm theo tên/SKU.</p>
              </div>
            </Card>
          ) : null}

          <div className="space-y-2">
            {items.map((item) => (
              <Card key={item.key}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-bold text-ink-900">{item.name}</p>
                    <p className="text-[11px] text-ink-500">{item.sku} · Tồn {formatNumber(item.stock)}</p>
                  </div>
                  <button type="button" onClick={() => removeItem(item.key)} className="rounded-lg p-1 text-red-500"><Trash2 className="h-4 w-4" /></button>
                </div>

                <div className="mt-2 flex items-center gap-2">
                  <div className="flex items-center rounded-xl border border-line">
                    <button type="button" onClick={() => updateItem(item.key, { qty: Math.max(1, item.qty - 1) })} className="px-2.5 py-1.5 text-ink-600"><Minus className="h-3.5 w-3.5" /></button>
                    <span className="tabular w-8 text-center text-[12.5px] font-bold">{item.qty}</span>
                    <button type="button" onClick={() => updateItem(item.key, { qty: item.qty + 1 })} className="px-2.5 py-1.5 text-ink-600"><Plus className="h-3.5 w-3.5" /></button>
                  </div>
                  <input
                    value={groupDigits(item.price)}
                    onChange={(event) => updateItem(item.key, { price: digitsOnly(event.target.value) })}
                    inputMode="numeric"
                    disabled={item.isGift}
                    className={`${inputClass} flex-1 py-2 text-right disabled:bg-slate-100`}
                  />
                  <button
                    type="button"
                    onClick={() => updateItem(item.key, { isGift: !item.isGift, price: !item.isGift ? 0 : Number(priceMap[item.sku] ?? item.price ?? 0) })}
                    className={`rounded-xl border px-2 py-1.5 text-[11px] font-semibold ${item.isGift ? 'border-violet-400 bg-violet-50 text-violet-700' : 'border-line text-ink-500'}`}
                  >
                    <Gift className="inline h-3.5 w-3.5" /> Tặng
                  </button>
                </div>

                <div className="mt-1.5 flex items-center justify-between">
                  <button type="button" onClick={() => openLots(item)} className="text-[11px] font-semibold text-sky-700">
                    Lô xuất: {item.lotLabel}
                  </button>
                  <span className="tabular text-[12.5px] font-bold text-ink-900">{formatVND(item.qty * item.price)}</span>
                </div>
              </Card>
            ))}
          </div>

          {items.length > 0 ? (
            <Card>
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-semibold text-ink-700">Tổng tiền hàng</span>
                <span className="tabular font-extrabold text-brand-700">{formatVND(total)}</span>
              </div>
            </Card>
          ) : null}
        </>
      ) : null}

      {step === 4 ? (
        <>
          <Card>
            {isEdit ? (
              <button
                type="button"
                onClick={() => setStatusOpen(true)}
                className="mb-3 flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left active:bg-slate-100"
              >
                <span className="text-[11.5px] font-semibold text-ink-600">Trạng thái đơn</span>
                <span className="flex items-center gap-1">
                  <StatusPill status={orderStatusLabel || 'Đang tải'} />
                  <ChevronRight className="h-4 w-4 text-ink-400" />
                </span>
              </button>
            ) : null}

            <Field label="Đơn vị vận chuyển">
              <div className="flex flex-wrap gap-1.5">
                {CARRIERS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setCarrier(item)}
                    className={`rounded-full px-3 py-1.5 text-[11.5px] font-semibold ${carrier === item ? 'bg-brand-600 text-white' : 'bg-slate-100 text-ink-600'}`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </Field>

            <div className="mt-3">
              <Field label="Mã vận đơn">
                <div className="flex gap-2">
                  <input
                    value={trackingCode}
                    onChange={(event) => setTrackingCode(event.target.value.trim())}
                    placeholder={String(carrier).toUpperCase().includes('SPX') ? 'Chưa có mã vận đơn SPX' : 'Mã vận đơn (nếu có)'}
                    className={inputClass}
                  />
                  {isEdit && !trackingCode.trim() && String(carrier).toUpperCase().includes('SPX') ? (
                    <button
                      type="button"
                      onClick={syncSpxShipment}
                      disabled={spxSyncing}
                      title="Đồng bộ đơn hàng sang SPX"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white disabled:opacity-60"
                    >
                      {spxSyncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCcw className="h-4 w-4" />}
                    </button>
                  ) : null}
                </div>
                {isEdit && !trackingCode.trim() && String(carrier).toUpperCase().includes('SPX') ? (
                  <p className="mt-1 text-[10.5px] text-ink-500">Bấm nút đồng bộ để tạo mã vận đơn SPX và điền vào ô này.</p>
                ) : null}
              </Field>
            </div>

            <div className="mt-3">
              <Field label="Hình thức thanh toán">
                <div className="flex flex-wrap gap-1.5">
                  {PAYMENTS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setPaymentMethod(item)}
                      className={`rounded-full px-3 py-1.5 text-[11.5px] font-semibold ${paymentMethod === item ? 'bg-teal-700 text-white' : 'bg-slate-100 text-ink-600'}`}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </Field>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <Field label="Phí ship">
                <input value={groupDigits(shippingFee)} onChange={(event) => setShippingFee(digitsOnly(event.target.value))} inputMode="numeric" placeholder="0" className={`${inputClass} text-right`} />
              </Field>
              <Field label="Giảm giá">
                <input value={groupDigits(discount)} onChange={(event) => setDiscount(digitsOnly(event.target.value))} inputMode="numeric" placeholder="0" className={`${inputClass} text-right`} />
              </Field>
              <Field label="Đã thanh toán">
                <input value={groupDigits(paid)} onChange={(event) => setPaid(digitsOnly(event.target.value))} inputMode="numeric" placeholder="0" className={`${inputClass} text-right`} />
              </Field>
            </div>

            <div className="mt-3">
              <Field label="Tên sản phẩm (in trên bill SPX)">
                <input
                  value={spxItemName}
                  onChange={(event) => setSpxItemName(event.target.value)}
                  placeholder="VD: Mỹ phẩm chăm sóc da"
                  maxLength={120}
                  className={inputClass}
                />
              </Field>
            </div>

            <div className="mt-3">
              <Field label="Ghi chú đơn hàng">
                <textarea
                  value={customer.note}
                  onChange={(event) => setCustomer({ ...customer, note: event.target.value })}
                  rows={2}
                  placeholder="VD: Gửi kèm hóa đơn VAT, xuất kho…"
                  className={inputClass}
                />
              </Field>
            </div>

            <div className="mt-3">
              <Field label="Ghi chú cho shipper">
                <textarea
                  value={shipperNote}
                  onChange={(event) => setShipperNote(event.target.value)}
                  rows={2}
                  placeholder="VD: Gọi trước khi giao, giao ngoài giờ…"
                  className={inputClass}
                />
              </Field>
            </div>
          </Card>

          <Card>
            <p className="text-[12.5px] font-bold text-ink-900">Xác nhận đơn hàng</p>
            <div className="mt-1.5 space-y-1 text-[11.5px] text-ink-600">
              <p className="flex items-start gap-1.5"><User className="mt-0.5 h-3.5 w-3.5" /> {customer.name} · {customer.phone}</p>
              <p>{customer.address}, {customer.ward}, {customer.province}</p>
              <p>{channel?.name} · {staff?.name}</p>
              <p>{items.length} sản phẩm · {carrier} · {paymentMethod}</p>
            </div>
            <div className="mt-2 space-y-1 border-t border-line pt-2 text-[12px]">
              <div className="flex justify-between"><span className="text-ink-500">Tiền hàng</span><span className="tabular">{formatVND(total)}</span></div>
              <div className="flex justify-between"><span className="text-ink-500">Phí ship</span><span className="tabular">{formatVND(shippingFee || 0)}</span></div>
              <div className="flex justify-between"><span className="text-ink-500">Giảm giá</span><span className="tabular">-{formatVND(discount || 0)}</span></div>
              <div className="flex justify-between"><span className="text-ink-500">Đã thanh toán</span><span className="tabular">{formatVND(paid || 0)}</span></div>
              <div className="flex justify-between border-t border-line pt-1.5 text-[13px]"><span className="font-bold">Còn phải thu</span><span className="tabular font-extrabold text-brand-700">{formatVND(payable)}</span></div>
            </div>
          </Card>
        </>
      ) : null}

      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-lg border-t border-line bg-white/95 px-4 py-2.5 backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] text-ink-400">Tổng thanh toán</p>
            <p className="tabular text-[17px] font-extrabold text-brand-600">{formatVND(payable)}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {step > 1 ? (
              <GhostButton onClick={() => setStep((value) => value - 1)} className="h-[44px] px-3">
                <ChevronLeft className="h-4 w-4" />
              </GhostButton>
            ) : null}
            {step < 4 ? (
              <button type="button" onClick={next} className="h-[44px] rounded-xl bg-brand-600 px-5 text-[13px] font-bold text-white">
                Tiếp tục
              </button>
            ) : isEdit ? (
              <button
                type="button"
                onClick={() => save(false)}
                disabled={saving}
                className="flex h-[44px] min-w-[120px] items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-5 text-[13px] font-bold text-white disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {saving ? 'Đang lưu…' : 'Lưu'}
              </button>
            ) : (
              <>
                <button type="button" onClick={() => save(false)} disabled={saving} className="h-[44px] rounded-xl border border-line px-3.5 text-[13px] font-bold text-ink-700 disabled:opacity-60">
                  Lưu
                </button>
                <button type="button" onClick={() => save(true)} disabled={saving} className="flex h-[44px] items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-[13px] font-bold text-white disabled:opacity-60">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {saving ? 'Đang lưu…' : 'Đẩy POS'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Picker tổng hợp */}
      <Sheet
        open={Boolean(picker)}
        title={
          picker === 'channel' ? 'Chọn kênh bán'
            : picker === 'staff' ? 'Chọn nhân viên sale'
              : picker === 'price' ? 'Chọn bảng giá'
                : picker === 'province' ? 'Chọn tỉnh/thành phố'
                  : picker === 'district' ? 'Chọn quận/huyện'
                    : picker === 'ward' ? 'Chọn xã/phường'
                      : 'Tìm sản phẩm'
        }
        onClose={() => { setPicker(null); setSearch('') }}
        full={picker === 'product' || picker === 'province' || picker === 'district' || picker === 'ward'}
      >
        <div className="space-y-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm kiếm…"
              className={`${inputClass} pl-9`}
            />
          </div>

          {picker === 'product' ? (
            loadingProducts ? <Loading label="Đang tìm sản phẩm…" /> : (
              <div className="space-y-1.5">
                {productResults.map((product) => (
                  <button key={product.id} type="button" onClick={() => addProduct(product)} className="flex w-full items-center gap-2 rounded-xl border border-line bg-white p-2.5 text-left">
                    <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                      {product.image ? <img src={product.image} alt="" className="h-full w-full object-cover" /> : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-semibold text-ink-900">{product.productName || product.name}</p>
                      <p className="text-[10.5px] text-ink-500">{product.sku} · Tồn {formatNumber(product.stock)}</p>
                    </div>
                    <span className="tabular text-[12px] font-bold text-ink-900">{formatVND(priceMap[product.sku] ?? product.salePrice)}</span>
                  </button>
                ))}
                {productResults.length === 0 && !loadingProducts ? <p className="py-6 text-center text-[12px] text-ink-400">Không tìm thấy sản phẩm.</p> : null}
              </div>
            )
          ) : null}

          {picker === 'channel' ? (
            <div className="space-y-1.5">
              {filteredChannels.map((item) => (
                <button key={item.id} type="button" onClick={() => { setChannel(item); setPicker(null); setSearch('') }} className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left ${channel?.id === item.id ? 'border-brand-500 bg-brand-50' : 'border-line bg-white'}`}>
                  <span className="text-[12.5px] font-semibold text-ink-800">{item.name}</span>
                  <span className="text-[10.5px] text-ink-500">{item.platform || ''}</span>
                </button>
              ))}
            </div>
          ) : null}

          {picker === 'staff' ? (
            <div className="space-y-1.5">
              {filteredUsers.map((item) => (
                <button key={item.id} type="button" onClick={() => { setStaff(item); setPicker(null); setSearch('') }} className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left ${staff?.id === item.id ? 'border-brand-500 bg-brand-50' : 'border-line bg-white'}`}>
                  <span className="text-[12.5px] font-semibold text-ink-800">{item.name}</span>
                  <span className="text-[10.5px] text-ink-500">{item.phone || ''}</span>
                </button>
              ))}
            </div>
          ) : null}

          {picker === 'price' ? (
            <div className="space-y-1.5">
              {priceOptions.map((item) => (
                <button key={item.id} type="button" onClick={() => { setPriceList(item); setPicker(null); setSearch('') }} className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left ${priceList?.id === item.id ? 'border-brand-500 bg-brand-50' : 'border-line bg-white'}`}>
                  <span className="text-[12.5px] font-semibold text-ink-800">{item.name}</span>
                  <span className="text-[10.5px] text-ink-500">{item.type === 'wholesale' ? 'Sỉ' : 'Lẻ'}</span>
                </button>
              ))}
              {priceOptions.length === 0 ? <p className="py-6 text-center text-[12px] text-ink-400">Chọn kênh bán để tải bảng giá.</p> : null}
            </div>
          ) : null}

          {picker === 'province' ? (
            <div className="space-y-1.5">
              {filteredProvinces.map((item) => (
                <button key={item} type="button" onClick={() => { setCustomer({ ...customer, province: item, district: '', ward: '' }); setPicker(null); setSearch('') }} className={`w-full rounded-xl border px-3 py-2.5 text-left text-[12.5px] font-semibold ${customer.province === item ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-line bg-white text-ink-800'}`}>
                  {item}
                </button>
              ))}
            </div>
          ) : null}

          {picker === 'district' ? (
            <div className="space-y-1.5">
              {filteredDistricts.map((item) => (
                <button key={item} type="button" onClick={() => { setCustomer({ ...customer, district: item, ward: '' }); setPicker(null); setSearch('') }} className={`w-full rounded-xl border px-3 py-2.5 text-left text-[12.5px] font-semibold ${customer.district === item ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-line bg-white text-ink-800'}`}>
                  {item}
                </button>
              ))}
              {filteredDistricts.length === 0 ? <p className="py-6 text-center text-[12px] text-ink-400">Chọn tỉnh/thành trước.</p> : null}
            </div>
          ) : null}

          {picker === 'ward' ? (
            <div className="space-y-1.5">
              {filteredWards.map((item) => (
                <button key={item} type="button" onClick={() => { setCustomer({ ...customer, ward: item }); setPicker(null); setSearch('') }} className={`w-full rounded-xl border px-3 py-2.5 text-left text-[12.5px] font-semibold ${customer.ward === item ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-line bg-white text-ink-800'}`}>
                  {item}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </Sheet>

      {/* Chọn lô FEFO */}
      <Sheet open={Boolean(lotTarget)} title={`Lô xuất · ${lotTarget?.name || ''}`} onClose={() => { setLotTarget(null); setLots([]) }}>
        {loadingLots ? <Loading label="Đang tải lô…" /> : (
          <div className="space-y-1.5">
            <button type="button" onClick={() => chooseLot({ id: null })} className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-left text-[12.5px] font-semibold text-ink-800">
              FEFO tự động (hệ thống chọn lô cận hạn trước)
            </button>
            {lots.map((lot) => (
              <button key={lot.id || lot.lotNo} type="button" onClick={() => chooseLot(lot)} className="flex w-full items-center justify-between rounded-xl border border-line bg-white px-3 py-2.5 text-left">
                <div>
                  <p className="text-[12.5px] font-semibold text-ink-800">Lô {lot.lotNo || '—'}</p>
                  <p className="text-[10.5px] text-ink-500">HSD {lot.expiryDate || '—'} · {lot.warehouse || 'Kho'}</p>
                </div>
                <span className="tabular text-[12px] font-bold text-ink-900">Còn {formatNumber(lot.qty)}</span>
              </button>
            ))}
            {lots.length === 0 && !loadingLots ? <p className="py-6 text-center text-[12px] text-ink-400">Sản phẩm chưa có lô còn tồn.</p> : null}
          </div>
        )}
      </Sheet>

      <Sheet open={statusOpen} title="Cập nhật trạng thái đơn" onClose={() => setStatusOpen(false)}>
        <div className="space-y-1.5">
          {ERP_STATUS.map((item) => (
            <button
              key={item.key}
              type="button"
              disabled={statusSaving}
              onClick={() => changeStatus(item.key)}
              className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-[12.5px] font-semibold disabled:opacity-60 ${
                orderStatusLabel === item.label
                  ? 'border-brand-500 bg-brand-50 text-brand-800'
                  : 'border-line bg-white text-ink-800'
              }`}
            >
              <span>{item.label}</span>
              {statusSaving && orderStatusLabel === item.label ? <Loader2 className="h-4 w-4 animate-spin text-brand-600" /> : null}
              {!statusSaving && (orderStatusLabel === item.label) ? <Check className="h-4 w-4 text-brand-600" /> : null}
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  )
}
