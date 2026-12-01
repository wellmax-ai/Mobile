import { useEffect, useState } from 'react'
import {
  Banknote,
  BellRing,
  CalendarClock,
  CalendarDays,
  Clapperboard,
  ClipboardCheck,
  FileText,
  LogOut,
  PackagePlus,
  Receipt,
  ScanLine,
  Settings,
  Truck
} from 'lucide-react'
import { api, endpoints } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { Sheet } from '../components/ui.jsx'
import { useToast } from '../components/Toast.jsx'
import { navigate } from '../utils/router.js'

const TILES = [
  { label: 'Kiểm kho', desc: 'Quét mã & cân bằng', icon: ClipboardCheck, tone: 'bg-amber-50 text-[#D97706]', to: 'stock-check' },
  { label: 'Nhập kho', desc: 'Tạo phiếu & số lô', icon: PackagePlus, tone: 'bg-brand-50 text-brand-600', to: 'stock-import' },
  { label: 'Hóa đơn VAT', desc: 'Ký số & phát hành', icon: FileText, tone: 'bg-sky-50 text-[#0284C7]', to: 'invoices' },
  { label: 'Bảng lương', desc: 'Thu nhập & khấu trừ', icon: Banknote, tone: 'bg-emerald-50 text-[#16A34A]', to: 'payroll' },
  { label: 'Lịch chấm công', desc: 'Bảng công tháng', icon: CalendarDays, tone: 'bg-teal-50 text-teal-700', to: 'attendance-calendar' },
  { label: 'Quá hạn ship', desc: 'Đơn cần xử lý', icon: Truck, tone: 'bg-red-50 text-[#DC2626]', to: 'overdue' },
  { label: 'Tiến độ video', desc: 'Sản xuất & trạng thái dựng', icon: Clapperboard, tone: 'bg-indigo-50 text-indigo-700', to: 'content-ops-production' },
  { label: 'Chi phí', desc: 'Phiếu chi & duyệt chi', icon: Receipt, tone: 'bg-rose-50 text-rose-700', to: 'expenses' },
  { label: 'Xin phép', desc: 'Nghỉ phép & đi muộn', icon: CalendarClock, tone: 'bg-violet-50 text-violet-700', to: 'leave-requests' },
  { label: 'Quét đơn hàng', desc: 'Quét mã vận đơn / mã đơn', icon: ScanLine, tone: 'bg-cyan-50 text-cyan-700', to: 'scan-order' }
]

export default function MoreScreen() {
  const { user, logout } = useAuth()
  const toast = useToast()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [push, setPush] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api(endpoints.pushStatus).then(setPush).catch(() => {})
  }, [])

  const testPush = async () => {
    setBusy(true)
    try {
      const result = await api(endpoints.pushTest, { method: 'POST' })
      toast(result?.message || 'Đã gửi thử.', result?.ok ? 'success' : 'warning')
    } catch (error) {
      toast(error?.message || 'Không gửi được push.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const confirmLogout = async () => {
    if (!window.confirm('Đăng xuất khỏi Wellmax Brain?')) return
    await logout()
  }

  return (
    <div className="space-y-4 px-4 pb-6 pt-2">
      <h1 className="text-[20px] font-bold text-ink-900">Mở rộng &amp; Hồ sơ</h1>

      <button
        type="button"
        onClick={() => navigate('profile-edit')}
        className="flex w-full items-center gap-3.5 rounded-[20px] border border-slate-100 bg-white p-4 text-left shadow-card active:scale-[0.99]"
      >
        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-teal-700 text-[18px] font-extrabold text-white">
          {user?.avatar ? <img src={user.avatar} alt="" className="h-full w-full object-cover" /> : (user?.name || 'W').slice(0, 2).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[16px] font-bold text-ink-900">{user?.name}</div>
          <div className="truncate text-[12px] text-ink-500">{user?.roleGroup}{user?.department ? ` · ${user.department}` : ''}</div>
          <div className="tabular mt-0.5 text-[11.5px] font-semibold text-brand-600">{user?.phone}</div>
        </div>
        <span className="shrink-0 rounded-lg border border-line px-2 py-1 text-[10.5px] font-semibold text-ink-500">Sửa</span>
      </button>

      <div className="grid grid-cols-2 gap-3">
        {TILES.map(({ label, desc, icon: Icon, tone, to }) => (
          <button
            key={label}
            type="button"
            onClick={() => navigate(to)}
            className="flex flex-col gap-2.5 rounded-2xl border border-slate-100 bg-white p-3.5 text-left shadow-card active:scale-[0.98]"
          >
            <span className={`flex h-10 w-10 items-center justify-center rounded-full ${tone}`}>
              <Icon className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-[13.5px] font-bold text-ink-900">{label}</span>
              <span className="mt-0.5 block text-[11px] text-ink-400">{desc}</span>
            </span>
          </button>
        ))}

        <button type="button" onClick={() => setSettingsOpen(true)} className="flex flex-col gap-2.5 rounded-2xl border border-slate-100 bg-white p-3.5 text-left shadow-card active:scale-[0.98]">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-ink-700">
            <Settings className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-[13.5px] font-bold text-ink-900">Cài đặt</span>
            <span className="mt-0.5 block text-[11px] text-ink-400">Thông báo &amp; Face ID</span>
          </span>
        </button>

        <button type="button" onClick={confirmLogout} className="flex flex-col gap-2.5 rounded-2xl border border-slate-100 bg-white p-3.5 text-left shadow-card active:scale-[0.98]">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-red-50 text-[#DC2626]">
            <LogOut className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-[13.5px] font-bold text-ink-900">Đăng xuất</span>
            <span className="mt-0.5 block text-[11px] text-ink-400">Thoát phiên làm việc</span>
          </span>
        </button>
      </div>

      <div className="pt-2 text-center text-[11px] text-ink-400">Wellmax Brain AI</div>

      <button
        type="button"
        onClick={() => navigate('legal')}
        className="mt-1 block w-full text-center text-[11px] font-semibold text-brand-700 underline"
      >
        Điều khoản sử dụng
      </button>

      <Sheet open={settingsOpen} title="Cài đặt" onClose={() => setSettingsOpen(false)}>
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-xl border border-line p-3">
            <BellRing className="h-4 w-4 text-brand-600" />
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-bold text-ink-900">Thông báo đẩy</p>
              <p className="text-[11px] text-ink-500">
                {push?.configured ? `Đã cấu hình · ${push.devices?.length || 0} thiết bị` : 'Chưa cấu hình Firebase trên server'}
              </p>
            </div>
            <button type="button" onClick={testPush} disabled={busy} className="rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-semibold text-ink-700 disabled:opacity-50">
              {busy ? 'Đang gửi…' : 'Gửi thử'}
            </button>
          </div>
          <p className="text-[11.5px] leading-5 text-ink-500">
            Face ID / vân tay dùng để mở app nhanh trên thiết bị đã đăng nhập. Bật sau khi cài plugin sinh trắc học ở bản native.
          </p>
          <button type="button" onClick={confirmLogout} className="w-full rounded-xl bg-red-50 py-2.5 text-[12.5px] font-bold text-red-600">
            Đăng xuất
          </button>
        </div>
      </Sheet>
    </div>
  )
}
