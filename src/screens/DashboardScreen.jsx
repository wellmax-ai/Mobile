import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowDownRight,
  ArrowUpRight,
  Cake,
  ClipboardCheck,
  MessageCircle,
  PlusCircle,
  RefreshCcw,
  Repeat,
  ScanFace,
  ShoppingBag,
  TrendingUp,
  Truck,
  Wallet
} from 'lucide-react'
import { api, endpoints } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { Card, ErrorBox, Loading, StatusPill } from '../components/ui.jsx'
import NotificationBell from '../components/NotificationBell.jsx'
import { useToast } from '../components/Toast.jsx'
import { formatMillion, formatNumber, formatPercent, formatVND, shiftDays, todayISO } from '../utils/format.js'
import { navigate } from '../utils/router.js'

const PERIODS = [
  { key: 'today', label: 'Hôm nay' },
  { key: 'week', label: 'Tuần' },
  { key: 'month', label: 'Tháng' },
  { key: 'lastmonth', label: 'Tháng trước' }
]

const CHANNEL_COLORS = ['#5A9E06', '#1D6374', '#0284C7', '#D97706', '#7C3AED', '#DC2626', '#0F766E', '#64748B']

const WEEKDAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

function buildRange(period) {
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())

  if (period === 'today') {
    const yesterday = shiftDays(today, -1)
    return { from: todayISO(today), to: todayISO(today), prevFrom: todayISO(yesterday), prevTo: todayISO(yesterday) }
  }

  if (period === 'week') {
    const monday = shiftDays(today, -((today.getDay() + 6) % 7))
    const prevTo = shiftDays(monday, -1)
    return { from: todayISO(monday), to: todayISO(today), prevFrom: todayISO(shiftDays(prevTo, -6)), prevTo: todayISO(prevTo) }
  }

  if (period === 'lastmonth') {
    const first = new Date(today.getFullYear(), today.getMonth() - 1, 1)
    const last = new Date(today.getFullYear(), today.getMonth(), 0)
    const prevFirst = new Date(today.getFullYear(), today.getMonth() - 2, 1)
    const prevLast = new Date(today.getFullYear(), today.getMonth() - 1, 0)
    return { from: todayISO(first), to: todayISO(last), prevFrom: todayISO(prevFirst), prevTo: todayISO(prevLast) }
  }

  const first = new Date(today.getFullYear(), today.getMonth(), 1)
  const prevFirst = new Date(today.getFullYear(), today.getMonth() - 1, 1)
  const prevLastDay = new Date(today.getFullYear(), today.getMonth(), 0).getDate()
  const prevTo = new Date(prevFirst.getFullYear(), prevFirst.getMonth(), Math.min(today.getDate(), prevLastDay))
  return { from: todayISO(first), to: todayISO(today), prevFrom: todayISO(prevFirst), prevTo: todayISO(prevTo) }
}

function Delta({ value }) {
  const number = Number(value ?? 0)
  if (!Number.isFinite(number) || number === 0) return <span className="text-[11px] font-bold text-ink-400">—</span>
  const up = number > 0
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return (
    <span className={`inline-flex items-center text-[11.5px] font-bold ${up ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
      <Icon className="h-3 w-3" />
      {formatPercent(number)}
    </span>
  )
}

function KpiCard({ label, value, delta, icon: Icon, iconClass }) {
  return (
    <div className="min-w-[148px] shrink-0 rounded-2xl border border-slate-100 bg-white p-3.5 shadow-card">
      <div className="flex items-center justify-between">
        <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${iconClass}`}>
          <Icon className="h-4 w-4" />
        </span>
        <Delta value={delta} />
      </div>
      <div className="tabular mt-2.5 text-[20px] font-extrabold leading-tight text-ink-900">{value}</div>
      <div className="mt-0.5 text-[11.5px] text-ink-500">{label}</div>
    </div>
  )
}

function QuickActions() {
  const actions = [
    { label: 'Tạo đơn', icon: PlusCircle, tone: 'bg-brand-50 text-brand-600', to: 'order-create' },
    { label: 'Chấm công', icon: ScanFace, tone: 'bg-teal-50 text-teal-700', to: 'attendance' },
    { label: 'Chat AI', icon: MessageCircle, tone: 'bg-sky-50 text-[#0284C7]', to: 'chat' },
    { label: 'Kiểm kho', icon: ClipboardCheck, tone: 'bg-amber-50 text-[#D97706]', to: 'stock-check' }
  ]
  return (
    <div className="grid grid-cols-4 gap-2 rounded-2xl border border-slate-100 bg-white p-3 shadow-card">
      {actions.map(({ label, icon: Icon, tone, to }) => (
        <button key={label} type="button" onClick={() => navigate(to)} className="flex flex-col items-center gap-1.5 active:scale-95">
          <span className={`flex h-11 w-11 items-center justify-center rounded-full ${tone}`}>
            <Icon className="h-5 w-5" />
          </span>
          <span className="text-[11.5px] font-semibold text-ink-700">{label}</span>
        </button>
      ))}
    </div>
  )
}

export default function DashboardScreen() {
  const { user } = useAuth()
  const toast = useToast()
  const [period, setPeriod] = useState('month')
  const [scope, setScope] = useState(null)
  const [data, setData] = useState(null)
  const [chartMode, setChartMode] = useState('revenue')
  const [overdueCount, setOverdueCount] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const range = useMemo(() => buildRange(period), [period])

  const load = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    setError('')
    try {
      const scopeData = await api(endpoints.dashboardScope(user.id))
      setScope(scopeData)

      if (scopeData?.mode === 'company') {
        const company = await api(endpoints.dashboardCompany({ ...range, channel: '' }))
        setData({ mode: 'company', company })
        api(endpoints.overdue({ page: 1, pageSize: 1 }))
          .then((result) => setOverdueCount(result?.summary?.total ?? null))
          .catch(() => setOverdueCount(null))
      } else if (scopeData?.mode === 'personal') {
        const personal = await api(endpoints.dashboardPersonal({ requesterId: user.id, ...range }))
        setData({ mode: 'personal', personal })
      } else {
        setData({ mode: 'none' })
      }
    } catch (err) {
      setError(err?.message || 'Không tải được dashboard.')
    } finally {
      setLoading(false)
    }
  }, [user?.id, range])

  useEffect(() => {
    load()
  }, [load])

  const company = data?.company
  const personal = data?.personal

  const chart = useMemo(() => {
    const rows = personal
      ? (personal.daily || []).slice(-7).map((day) => ({
          label: WEEKDAY_LABELS[new Date(`${day.date}T00:00:00`).getDay()] || day.day,
          revenue: Number(day.revenue || 0),
          orders: Number(day.orders || 0)
        }))
      : (company?.daily || []).slice(-7).map((day) => ({
          label: WEEKDAY_LABELS[new Date(`${day.date}T00:00:00`).getDay()] || day.label,
          revenue: Number(day.revenue || 0),
          orders: Number(day.orders || 0)
        }))

    return rows.map((row) => ({
      label: row.label,
      value: chartMode === 'revenue' ? row.revenue : row.orders,
      display: chartMode === 'revenue' ? formatMillion(row.revenue) : formatNumber(row.orders)
    }))
  }, [personal, company, chartMode])

  const chartMax = Math.max(1, ...chart.map((item) => item.value))

  const channels = useMemo(() => {
    const rows = company?.channelStats || []
    const total = rows.reduce((sum, item) => sum + Number(item.revenue || 0), 0) || 1
    return rows.slice(0, 4).map((item, index) => ({
      ...item,
      color: item.color || CHANNEL_COLORS[index % CHANNEL_COLORS.length],
      percent: Number(item.percent ?? (Number(item.revenue || 0) / total) * 100)
    }))
  }, [company])

  const donutStyle = useMemo(() => {
    if (!channels.length) return { background: '#E2E8F0' }
    let cursor = 0
    const stops = channels.map((item) => {
      const start = cursor
      cursor += Math.max(0, item.percent)
      return `${item.color} ${start}% ${Math.min(100, cursor)}%`
    })
    if (cursor < 100) stops.push(`#E2E8F0 ${cursor}% 100%`)
    return { background: `conic-gradient(${stops.join(', ')})` }
  }, [channels])

  const funnelRows = useMemo(() => {
    if (!company?.funnel) return []
    const total = Math.max(1, company.funnel.total || 1)
    return [
      ['Tổng đơn', company.funnel.total, '#334155'],
      ['Chưa xác nhận', company.funnel.unconfirmed, '#D97706'],
      ['Đã xác nhận', company.funnel.confirmed, '#0284C7'],
      ['Đang giao', company.funnel.shipping, '#1D6374'],
      ['Thành công', company.funnel.success, '#16A34A'],
      ['Hủy / Hoàn', company.funnel.cancelled, '#DC2626']
    ].map(([label, count, color]) => {
      const value = Number(count || 0)
      return { label, count: value, percent: Math.round((value / total) * 100), color }
    })
  }, [company])

  return (
    <div className="space-y-4 px-4 pb-6 pt-2">
      {/* Header giống prototype */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('more')}
            className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-teal-700 text-[13px] font-bold text-white shadow-sm"
          >
            {user?.avatar ? <img src={user.avatar} alt="" className="h-full w-full object-cover" /> : (user?.name || 'W').slice(0, 2).toUpperCase()}
          </button>
          <div>
            <p className="text-[11.5px] capitalize text-ink-500">
              {new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}
            </p>
            <h1 className="text-[17px] font-bold leading-tight text-ink-900">
              Xin chào, {(user?.name || '').split(' ').slice(-2).join(' ')}
            </h1>
          </div>
        </div>
        <NotificationBell />
      </div>
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {PERIODS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setPeriod(item.key)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
              period === item.key ? 'bg-brand-600 text-white shadow-sm' : 'border border-line bg-white text-ink-600'
            }`}
          >
            {item.label}
          </button>
        ))}
        <button type="button" onClick={load} className="ml-auto shrink-0 rounded-full border border-line bg-white p-2 text-ink-500">
          <RefreshCcw className="h-4 w-4" />
        </button>
      </div>

      {loading ? <Loading label="Đang tải số liệu…" /> : null}
      {error ? <ErrorBox message={error} onRetry={load} /> : null}

      {!loading && data?.mode === 'none' ? (
        <Card>
          <p className="text-[13px] font-semibold text-ink-900">Tài khoản chưa có quyền xem báo cáo doanh số</p>
          <p className="mt-1 text-[12px] text-ink-500">Bạn vẫn có thể chấm công, xem lương và chat trong app.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => navigate('attendance')} className="rounded-xl bg-brand-600 py-2.5 text-[12.5px] font-bold text-white">
              Chấm công
            </button>
            <button type="button" onClick={() => navigate('payroll')} className="rounded-xl border border-line py-2.5 text-[12.5px] font-bold text-ink-700">
              Bảng lương
            </button>
          </div>
        </Card>
      ) : null}

      {!loading && company ? (
        <>
          {/* Quick actions */}
          <QuickActions />

          {/* 5 KPI cards — cuộn ngang như prototype */}
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
            <KpiCard label="Doanh số" value={formatMillion(company.kpis?.revenue)} delta={company.kpis?.revenueChange} icon={TrendingUp} iconClass="bg-brand-50 text-brand-600" />
            <KpiCard label="Tổng đơn" value={formatNumber(company.kpis?.orders)} delta={company.kpis?.ordersChange} icon={ShoppingBag} iconClass="bg-teal-50 text-teal-700" />
            <KpiCard label="AOV (TB/đơn)" value={formatMillion(company.kpis?.aov)} delta={company.kpis?.aovChange} icon={Wallet} iconClass="bg-sky-50 text-[#0284C7]" />
            <KpiCard label="Giao thành công" value={`${Number(company.kpis?.successRate ?? 0).toFixed(1)}%`} delta={company.kpis?.successRateChange} icon={Truck} iconClass="bg-amber-50 text-[#D97706]" />
            <KpiCard label="Khách quay lại" value={`${Number(company.kpis?.returningRate ?? 0).toFixed(1)}%`} delta={company.kpis?.returningRateChange} icon={Repeat} iconClass="bg-purple-50 text-[#7C3AED]" />
          </div>

          {/* Bar chart */}
          <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
            <div className="mb-3 flex items-start justify-between">
              <div>
                <h2 className="text-[14.5px] font-bold text-ink-900">Biểu đồ tăng trưởng</h2>
                <p className="text-[11.5px] text-ink-400">7 ngày gần nhất · {chartMode === 'revenue' ? 'Doanh số' : 'Số đơn'}</p>
              </div>
              <div className="flex rounded-full bg-slate-100 p-0.5 text-[11.5px] font-semibold">
                <button type="button" onClick={() => setChartMode('revenue')} className={`rounded-full px-2.5 py-1 ${chartMode === 'revenue' ? 'bg-white text-brand-600 shadow-sm' : 'text-ink-500'}`}>
                  Doanh số
                </button>
                <button type="button" onClick={() => setChartMode('orders')} className={`rounded-full px-2.5 py-1 ${chartMode === 'orders' ? 'bg-white text-brand-600 shadow-sm' : 'text-ink-500'}`}>
                  Số đơn
                </button>
              </div>
            </div>
            <div className="flex h-[135px] items-end justify-between gap-2 px-1 pt-4">
              {chart.map((item, index) => (
                <div key={`${item.label}-${index}`} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="tabular text-[10.5px] font-bold text-ink-600">{item.display}</span>
                  <div className="flex h-[82px] w-full items-end overflow-hidden rounded-t-lg bg-slate-100">
                    <div
                      style={{ height: `${Math.max(4, (item.value / chartMax) * 100)}%` }}
                      className={`w-full rounded-t-lg ${index === chart.length - 1 ? 'bg-brand-600' : 'bg-teal-700/80'}`}
                    />
                  </div>
                  <span className="text-[10.5px] font-medium text-ink-500">{item.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Donut by channel */}
          {channels.length > 0 ? (
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
              <h2 className="mb-3 text-[14.5px] font-bold text-ink-900">Doanh thu theo kênh bán</h2>
              <div className="flex items-center gap-4">
                <div className="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full" style={donutStyle}>
                  <div className="flex h-14 w-14 flex-col items-center justify-center rounded-full bg-white">
                    <span className="tabular text-[12px] font-extrabold text-ink-900">{formatMillion(company.kpis?.revenue)}</span>
                  </div>
                </div>
                <div className="flex-1 space-y-2 text-[11.5px]">
                  {channels.map((item) => (
                    <div key={item.channel} className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5 text-ink-700">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: item.color }} />
                        <span className="truncate">{item.channel || 'Chưa gán kênh'}</span>
                      </span>
                      <span className="tabular shrink-0 font-bold">{Math.round(item.percent)}% · {formatMillion(item.revenue)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {/* Funnel */}
          <div className="space-y-2.5 rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
            <div className="flex items-center justify-between">
              <h2 className="text-[14.5px] font-bold text-ink-900">Phễu trạng thái đơn hàng</h2>
              <button type="button" onClick={() => navigate('overdue')} className="flex items-center gap-1 text-[11.5px] font-semibold text-[#DC2626]">
                {overdueCount != null ? `${formatNumber(overdueCount)} quá hạn` : 'Quá hạn'}
                <span className="text-[10px]">›</span>
              </button>
            </div>
            {funnelRows.map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex justify-between text-[11.5px]">
                  <span className="font-medium text-ink-700">{row.label}</span>
                  <span className="tabular font-bold text-ink-900">
                    {formatNumber(row.count)} <span className="font-normal text-ink-400">({row.percent}%)</span>
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, row.percent)}%`, background: row.color }} />
                </div>
              </div>
            ))}
          </div>

          {/* Top products */}
          {(company.topProducts || []).length > 0 ? (
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
              <h2 className="mb-1 text-[14.5px] font-bold text-ink-900">Top sản phẩm bán chạy</h2>
              <div className="divide-y divide-slate-100">
                {company.topProducts.slice(0, 5).map((item, index) => (
                  <div key={item.sku} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-semibold text-ink-900">{index + 1}. {item.name}</p>
                      <p className="text-[11px] text-ink-400">Đã bán: {formatNumber(item.quantity)}</p>
                    </div>
                    <p className="tabular shrink-0 text-[12px] font-bold text-brand-600">{formatVND(item.revenue)}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Top staff */}
          {(company.topSales || []).length > 0 ? (
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
              <h2 className="mb-2 text-[14.5px] font-bold text-ink-900">Top nhân viên xuất sắc</h2>
              <div className="space-y-2">
                {company.topSales.slice(0, 5).map((item, index) => (
                  <div key={item.name} className="flex items-center justify-between text-[12.5px]">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${index === 0 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-ink-600'}`}>
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-ink-900">{item.name}</p>
                        <p className="mt-0.5 text-[10.5px] text-ink-500">
                          {formatNumber(item.orders)} đơn
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="tabular font-bold text-teal-700">{formatVND(item.revenue)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Birthday */}
          {(company.birthdays || []).length > 0 ? (
            <div className="flex items-center justify-between rounded-2xl border border-brand-600/20 bg-gradient-to-r from-[#F4FAE8] to-white p-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white">
                  <Cake className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[12.5px] font-bold text-ink-900">Sinh nhật tháng {new Date().getMonth() + 1}</p>
                  <p className="truncate text-[11.5px] text-ink-600">
                    {company.birthdays.slice(0, 3).map((item) => `${item.name} (${item.date || item.day})`).join(' · ')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => toast('Đã gửi lời chúc mừng sinh nhật tới nhóm nội bộ!', 'success')}
                className="shrink-0 rounded-xl border border-line bg-white px-3 py-1.5 text-[11.5px] font-bold text-brand-600 shadow-sm"
              >
                Chúc mừng
              </button>
            </div>
          ) : null}
        </>
      ) : null}

      {!loading && personal ? (
        <>
          <QuickActions />

          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
            <KpiCard label="Doanh số" value={formatMillion(personal.current?.revenue)} delta={0} icon={TrendingUp} iconClass="bg-brand-50 text-brand-600" />
            <KpiCard label="Tổng đơn" value={formatNumber(personal.current?.orders)} delta={0} icon={ShoppingBag} iconClass="bg-teal-50 text-teal-700" />
            <KpiCard label="AOV (TB/đơn)" value={formatMillion(personal.current?.aov)} delta={0} icon={Wallet} iconClass="bg-sky-50 text-[#0284C7]" />
            <KpiCard label="Khách mua lần 2" value={formatNumber(personal.current?.repeatCustomers)} delta={0} icon={Repeat} iconClass="bg-purple-50 text-[#7C3AED]" />
            <KpiCard label="Tỷ lệ hoàn hàng" value={`${Number(personal.current?.returnRate ?? 0).toFixed(1)}%`} delta={0} icon={RefreshCcw} iconClass="bg-amber-50 text-[#D97706]" />
          </div>

          <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
            <div className="mb-3 flex items-start justify-between">
              <div>
                <h2 className="text-[14.5px] font-bold text-ink-900">Biểu đồ tăng trưởng</h2>
                <p className="text-[11.5px] text-ink-400">7 ngày gần nhất · {personal.sellerName || ''}</p>
              </div>
              <div className="flex rounded-full bg-slate-100 p-0.5 text-[11.5px] font-semibold">
                <button type="button" onClick={() => setChartMode('revenue')} className={`rounded-full px-2.5 py-1 ${chartMode === 'revenue' ? 'bg-white text-brand-600 shadow-sm' : 'text-ink-500'}`}>
                  Doanh số
                </button>
                <button type="button" onClick={() => setChartMode('orders')} className={`rounded-full px-2.5 py-1 ${chartMode === 'orders' ? 'bg-white text-brand-600 shadow-sm' : 'text-ink-500'}`}>
                  Số đơn
                </button>
              </div>
            </div>
            <div className="flex h-[135px] items-end justify-between gap-2 px-1 pt-4">
              {chart.map((item, index) => (
                <div key={`${item.label}-${index}`} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="tabular text-[10.5px] font-bold text-ink-600">{item.display}</span>
                  <div className="flex h-[82px] w-full items-end overflow-hidden rounded-t-lg bg-slate-100">
                    <div style={{ height: `${Math.max(4, (item.value / chartMax) * 100)}%` }} className={`w-full rounded-t-lg ${index === chart.length - 1 ? 'bg-brand-600' : 'bg-teal-700/80'}`} />
                  </div>
                  <span className="text-[10.5px] font-medium text-ink-500">{item.label}</span>
                </div>
              ))}
            </div>
          </div>

          {personal.attendance ? (
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-[14.5px] font-bold text-ink-900">Chấm công tháng</h2>
                <button type="button" onClick={() => navigate('attendance-calendar')} className="text-[11.5px] font-bold text-brand-600">Lịch công →</button>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  ['Ngày công', personal.attendance.presentDays],
                  ['Đi muộn', personal.attendance.lateCount],
                  ['Nghỉ phép', personal.attendance.paidLeaveDays],
                  ['Tăng ca (h)', personal.attendance.overtimeHours],
                  ['Nghỉ lễ', personal.attendance.holidayDays],
                  ['Nghỉ (trừ lương)', personal.attendance.unpaidDays]
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-slate-50 py-2">
                    <p className="tabular text-[14px] font-bold text-ink-900">{formatNumber(value)}</p>
                    <p className="text-[10.5px] text-ink-500">{label}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {personal.salary ? (
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-[11.5px] text-ink-500">Lương tháng {personal.salary.month || ''} (tạm tính)</p>
                  <p className="tabular text-[21px] font-extrabold text-brand-700">{formatVND(personal.salary.total)}</p>
                  <p className="mt-1 text-[11px] text-ink-500">Doanh số {formatMillion(personal.salary.revenue)} · Hoa hồng {formatVND(personal.salary.commission)}</p>
                </div>
                <button type="button" onClick={() => navigate('payroll')} className="rounded-xl border border-line px-3 py-2 text-[11.5px] font-bold text-ink-700">
                  Chi tiết
                </button>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
