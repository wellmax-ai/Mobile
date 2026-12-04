import { useEffect, useMemo, useState } from 'react'
import { CalendarCheck, ChevronLeft, ChevronRight, Download, Wallet } from 'lucide-react'
import { api, endpoints } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { Empty, Loading, ScreenHeader, StatusPill } from '../components/ui.jsx'
import { useToast } from '../components/Toast.jsx'
import { formatNumber, formatVND } from '../utils/format.js'
import { navigate } from '../utils/router.js'

const formatRate = (value) => {
  const n = Number(value || 0)
  if (!n) return ''
  const text = Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
  return `${text}%`
}

export default function PayrollScreen({ initialMonth = '' }) {
  const { user } = useAuth()
  const toast = useToast()
  const [items, setItems] = useState([])
  const [index, setIndex] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        const data = await api(endpoints.selfPayroll(user.id))
        if (cancelled) return
        const list = data?.items || []
        setItems(list)
        if (initialMonth) {
          const found = list.findIndex((item) => `${item.year}-${String(item.month).padStart(2, '0')}` === initialMonth)
          if (found >= 0) setIndex(found)
        }
      } catch (error) {
        toast(error?.message || 'Không tải được bảng lương.', 'error')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [user.id, initialMonth, toast])

  const current = items[index]
  const monthLabel = useMemo(() => (current ? `Tháng ${String(current.month).padStart(2, '0')}/${current.year}` : ''), [current])

  if (loading) return <Loading label="Đang tải bảng lương…" />

  if (!items.length) {
    return (
      <div className="px-4 pt-2">
        <ScreenHeader title="Bảng lương của tôi" />
        <Empty icon={Wallet} title="Chưa có bảng lương" description="Kỳ lương của bạn chưa được tính. Liên hệ kế toán/nhân sự nếu cần." />
      </div>
    )
  }

  const allowances = Number(current.responsibilityAllowance || 0) + Number(current.travelAllowance || 0)
    + Number(current.phoneAllowance || 0) + Number(current.concurrentAllowance || 0)

  const personalRate = formatRate(current.personalCommissionRate)
  const teamRate = formatRate(current.teamCommissionRate)
  const incomeRows = [
    ['Lương cứng theo ngày công', current.actualBaseSalary ?? current.baseSalary ?? 0],
    [
      personalRate
        ? `Hoa hồng doanh số (${personalRate} - ${formatNumber(current.personalRevenue)}đ)`
        : `Hoa hồng doanh số (${formatNumber(current.personalRevenue)}đ)`,
      current.personalCommission
    ],
    [
      teamRate
        ? `Hoa hồng team (${teamRate} - ${formatNumber(current.teamRevenue)}đ)`
        : 'Hoa hồng team',
      current.teamCommission
    ],
    ['Lương ngày phép', current.paidLeaveSalary],
    ['Tiền tăng ca', current.overtimeSalary],
    ['Thưởng khác', Number(current.otherBonus || 0) + Number(current.otherAddition || 0)],
    ['Phụ cấp (trách nhiệm, xăng xe, điện thoại, kiêm nhiệm)', allowances]
  ].filter(([, value]) => Number(value || 0) !== 0)

  const deductionRows = [
    ['BHXH, BHYT, BHTN (10,5%)', current.socialInsurance],
    ['Thuế TNCN tạm tính', current.personalIncomeTax],
    ['Phạt đi muộn', current.latePenalty],
    ['Tạm ứng', current.advancePayment],
    ['Khấu trừ khác', current.otherDeduction]
  ].filter(([, value]) => Number(value || 0) !== 0)

  return (
    <div className="space-y-3.5 px-4 pb-6 pt-2">
      <ScreenHeader
        title="Bảng lương của tôi"
        right={<StatusPill status={current.status === 'LOCKED' ? 'Đã chốt' : 'Nháp'} />}
      />

      <div className="flex items-center justify-between rounded-2xl bg-white px-3 py-2 shadow-soft">
        <button type="button" onClick={() => setIndex((value) => Math.min(items.length - 1, value + 1))} disabled={index >= items.length - 1} className="rounded-lg p-1.5 text-ink-600 disabled:opacity-30">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <p className="text-[14px] font-bold text-ink-900">{monthLabel}</p>
        <button type="button" onClick={() => setIndex((value) => Math.max(0, value - 1))} disabled={index <= 0} className="rounded-lg p-1.5 text-ink-600 disabled:opacity-30">
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* Hero teal giống prototype */}
      <div className="space-y-3 rounded-[20px] bg-gradient-to-br from-teal-700 to-teal-800 p-4 text-white shadow-card">
        <div className="flex items-center justify-between text-[11.5px] text-white/80">
          <span>Thực nhận kỳ {monthLabel}</span>
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-semibold">{user.name}</span>
        </div>
        <div className="tabular text-[28px] font-extrabold leading-tight tracking-tight">{formatVND(current.netSalary)}</div>
        <div className="grid grid-cols-2 gap-2 border-t border-white/15 pt-2 text-[11.5px]">
          <div>
            <span className="block text-white/70">Tổng ngày công</span>
            <span className="tabular text-[15px] font-bold">{formatNumber(current.actualWorkDays)} / {formatNumber(current.standardWorkDays)} công</span>
          </div>
          <div>
            <span className="block text-white/70">Nghỉ phép có lương</span>
            <span className="tabular text-[15px] font-bold">{formatNumber(current.paidLeaveDays)} ngày</span>
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-card text-[13px]">
        <div className="text-[11px] font-bold uppercase tracking-wider text-ink-400">
          Thu nhập Gross ({formatVND(current.grossIncome)})
        </div>
        <div className="space-y-2">
          {incomeRows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-2">
              <span className="text-ink-600">{label}</span>
              <span className={`tabular shrink-0 font-bold ${Number(value) > 0 && label.includes('Hoa hồng') ? 'text-[#16A34A]' : 'text-ink-900'}`}>+{formatVND(value)}</span>
            </div>
          ))}
          {incomeRows.length === 0 ? <p className="text-[12px] text-ink-400">Chưa có khoản thu nhập chi tiết.</p> : null}
        </div>

        <div className="border-t border-slate-100 pt-2.5 text-[11px] font-bold uppercase tracking-wider text-ink-400">
          Các khoản khấu trừ ({formatVND(current.totalDeduction)})
        </div>
        <div className="space-y-2">
          {deductionRows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-2">
              <span className="text-ink-600">{label}</span>
              <span className="tabular shrink-0 font-bold text-[#DC2626]">-{formatVND(value)}</span>
            </div>
          ))}
          {deductionRows.length === 0 ? <p className="text-[12px] text-ink-400">Không có khoản khấu trừ.</p> : null}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 pt-3">
          <span className="text-[15px] font-extrabold text-ink-900">Lương thực nhận (Net)</span>
          <span className="tabular text-[18px] font-extrabold text-brand-600">{formatVND(current.netSalary)}</span>
        </div>
      </div>

      {current.note ? <p className="rounded-xl bg-amber-50 p-3 text-[11.5px] text-amber-800">Ghi chú: {current.note}</p> : null}

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => toast('Phiếu lương PDF đang được xuất từ ERP — bản app sẽ bổ sung sau.', 'info')}
          className="flex h-[46px] items-center justify-center gap-1.5 rounded-xl border border-line bg-white text-[12.5px] font-bold text-ink-800"
        >
          <Download className="h-4 w-4 text-teal-700" /> Tải phiếu lương
        </button>
        <button
          type="button"
          onClick={() => navigate(`attendance-calendar?month=${current.year}-${String(current.month).padStart(2, '0')}`)}
          className="flex h-[46px] items-center justify-center gap-1.5 rounded-xl bg-brand-600 text-[12.5px] font-bold text-white"
        >
          <CalendarCheck className="h-4 w-4" /> Xem bảng công
        </button>
      </div>
    </div>
  )
}
