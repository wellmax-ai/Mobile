import { ShieldCheck } from 'lucide-react'
import { useAuth } from '../auth/AuthContext.jsx'
import { ScreenHeader } from '../components/ui.jsx'
import { navigate } from '../utils/router.js'

const EFFECTIVE_DATE = '01/12/2026'

const SECTIONS = [
  {
    title: '1. Thông tin chúng tôi thu thập',
    intro: 'Để phục vụ nghiệp vụ quản trị nhân sự, điều hành và chăm sóc khách hàng nội bộ, ứng dụng chỉ thu thập các nhóm dữ liệu cần thiết sau khi có sự cho phép của người dùng:',
    items: [
      {
        label: 'Thông tin định danh & tài khoản nội bộ',
        text: 'Họ tên, mã nhân viên, email công ty, số điện thoại, chức vụ, phòng ban và phân quyền truy cập được cấp bởi quản trị viên doanh nghiệp.'
      },
      {
        label: 'Dữ liệu Vị trí (GPS)',
        text: 'Tọa độ địa lý chính xác tại thời điểm người dùng chủ động bấm thao tác Chấm công Giờ vào / Giờ về nhằm xác thực địa điểm làm việc. Ứng dụng không theo dõi vị trí ngầm khi người dùng không thực hiện chấm công.'
      },
      {
        label: 'Hình ảnh từ Camera',
        sub: [
          'Camera trước: Ảnh chụp khuôn mặt tại thời điểm chấm công để đối chiếu xác thực nhân sự.',
          'Camera sau: Dữ liệu hình ảnh quét mã QR trên vận đơn để giải mã thông tin giao hàng (hình ảnh quét QR được xử lý trực tiếp trên thiết bị và không lưu trữ dưới dạng ảnh cá nhân).'
        ]
      },
      {
        label: 'Tệp đính kèm hội thoại',
        text: 'Hình ảnh/tài liệu do người dùng chủ động tải lên trong tính năng Chat nội bộ và Chăm sóc khách hàng.'
      },
      {
        label: 'Dữ liệu nghiệp vụ & nhật ký hoạt động',
        text: 'Lịch sử chấm công, bảng công, dữ liệu tính lương/KPI, nội dung trao đổi công việc/chăm sóc khách hàng và lịch sử tra cứu vận đơn.'
      }
    ]
  },
  {
    title: '2. Mục đích sử dụng thông tin',
    intro: 'Dữ liệu thu thập được sử dụng duy nhất cho mục đích vận hành nội bộ của doanh nghiệp:',
    items: [
      { text: 'Xác thực danh tính đăng nhập và phân quyền truy cập đúng vai trò công việc.' },
      { text: 'Ghi nhận thời gian làm việc, tổng hợp bảng chấm công và tính toán lương, thưởng KPI minh bạch.' },
      { text: 'Hỗ trợ giao tiếp nội bộ, tư vấn khách hàng đa kênh và theo dõi trạng thái xử lý đơn hàng/vận đơn.' },
      { text: 'Đảm bảo an toàn hệ thống, phát hiện truy cập trái phép và cải thiện hiệu năng ứng dụng.' }
    ]
  },
  {
    title: '3. Chia sẻ và Tiết lộ dữ liệu',
    items: [
      {
        label: 'Không bán dữ liệu',
        text: 'Chúng tôi không bán, cho thuê hoặc trao đổi dữ liệu cá nhân của người dùng cho bất kỳ bên thứ ba nào vì mục đích quảng cáo hay thương mại.'
      },
      {
        label: 'Phạm vi chia sẻ nội bộ & hạ tầng kỹ thuật',
        text: 'Dữ liệu chỉ được truy cập bởi bộ phận Nhân sự, Kế toán và Quản lý có thẩm quyền trong công ty theo đúng phân quyền, hoặc được xử lý thông qua các nhà cung cấp hạ tầng máy chủ đám mây bảo mật (Cloud Hosting / Storage) tuân thủ tiêu chuẩn an toàn thông tin.'
      }
    ]
  },
  {
    title: '4. Lưu trữ và Bảo mật dữ liệu',
    items: [
      { text: 'Mọi kết nối giữa ứng dụng và máy chủ đều được mã hóa thông qua giao thức HTTPS / SSL-TLS.' },
      { text: 'Mật khẩu và các mã xác thực phiên làm việc (Token) được băm/mã hóa an toàn theo tiêu chuẩn bảo mật hiện hành.' },
      { text: 'Dữ liệu chấm công, bảng lương và hồ sơ nhân sự được lưu trữ trên hệ thống máy chủ bảo mật với cơ chế phân quyền chặt chẽ và sao lưu định kỳ.' }
    ]
  },
  {
    title: '5. Quyền của người dùng & Xóa dữ liệu',
    items: [
      { text: 'Người dùng có quyền xem lại nhật ký chấm công, ảnh chụp chấm công, bảng công và bảng lương của mình trực tiếp trên ứng dụng.' },
      { text: 'Khi có nhu cầu cập nhật thông tin cá nhân hoặc yêu cầu vô hiệu hóa tài khoản / xóa dữ liệu theo quy định của pháp luật và nội quy lao động, người dùng có thể liên hệ trực tiếp Bộ phận Nhân sự hoặc Quản trị viên hệ thống của Wellmax.' }
    ]
  },
  {
    title: '6. Quyền riêng tư của trẻ em',
    paragraphs: [
      'Ứng dụng Wellmax Brain AI được thiết kế dành riêng cho người lao động và nhân sự doanh nghiệp từ 18 tuổi trở lên, không hướng tới và không cố ý thu thập dữ liệu của trẻ em dưới 18 tuổi.'
    ]
  },
  {
    title: '7. Thay đổi Chính sách & Thông tin Liên hệ',
    paragraphs: [
      'Chúng tôi có thể cập nhật Chính sách Quyền riêng tư này khi bổ sung tính năng mới hoặc theo yêu cầu pháp lý. Mọi thắc mắc về bảo mật dữ liệu xin vui lòng liên hệ:'
    ],
    contact: [
      { label: 'Đơn vị quản lý', value: 'Bộ phận Quản trị Hệ thống ID & Nhân sự — Wellmax' },
      { label: 'Email hỗ trợ', value: 'info@wellmax.vn', href: 'mailto:info@wellmax.vn' },
      { label: 'Website', value: 'https://wellmax.vn', href: 'https://wellmax.vn' }
    ]
  }
]

export default function LegalScreen() {
  const { user } = useAuth()

  const goBack = () => {
    if (window.history.length > 1) window.history.back()
    else navigate(user ? 'more' : 'login')
  }

  return (
    <div className={`min-h-full bg-appbg px-4 pb-10 pt-2 ${user ? '' : 'safe-top'}`}>
      <ScreenHeader title="Điều khoản sử dụng" onBack={goBack} />

      <div className="mt-1 rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
        <div className="flex items-start gap-2">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h1 className="text-[14px] font-extrabold uppercase leading-snug text-ink-900">
              Chính sách quyền riêng tư — Ứng dụng Wellmax Brain AI
            </h1>
            <p className="mt-1 text-[10.5px] text-ink-500">Ngày có hiệu lực: {EFFECTIVE_DATE}</p>
          </div>
        </div>

        <div className="mt-3 space-y-1 rounded-xl bg-slate-50 p-3 text-[11.5px] leading-relaxed text-ink-700">
          <p>
            <span className="font-bold text-ink-900">Đơn vị vận hành:</span> Hệ thống Quản trị Doanh nghiệp Wellmax (“Chúng tôi”)
          </p>
          <p>
            Chính sách Quyền riêng tư này mô tả cách ứng dụng Wellmax Brain AI thu thập, sử dụng, lưu trữ và bảo vệ dữ liệu cá nhân
            của người dùng (cán bộ nhân viên và nhân sự được ủy quyền) khi sử dụng ứng dụng trên nền tảng iOS và Android.
          </p>
        </div>

        <div className="mt-4 space-y-4">
          {SECTIONS.map((section) => (
            <section key={section.title}>
              <h2 className="text-[12.5px] font-extrabold text-ink-900">{section.title}</h2>

              {section.intro ? (
                <p className="mt-1 text-[11.5px] leading-relaxed text-ink-700">{section.intro}</p>
              ) : null}

              {(section.paragraphs || []).map((text) => (
                <p key={text} className="mt-1 text-[11.5px] leading-relaxed text-ink-700">{text}</p>
              ))}

              {section.items ? (
                <ul className="mt-1.5 space-y-1.5">
                  {section.items.map((item, index) => (
                    <li key={`${section.title}-${index}`} className="flex gap-1.5 text-[11.5px] leading-relaxed text-ink-700">
                      <span className="mt-[3px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" />
                      <span className="min-w-0">
                        {item.label ? <span className="font-bold text-ink-900">{item.label}: </span> : null}
                        {item.text}
                        {item.sub ? (
                          <span className="mt-1 block space-y-1">
                            {item.sub.map((line) => (
                              <span key={line} className="block pl-2 text-[11px] text-ink-600">– {line}</span>
                            ))}
                          </span>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}

              {section.contact ? (
                <div className="mt-2 space-y-1 rounded-xl border border-slate-100 bg-slate-50 p-3 text-[11.5px] text-ink-700">
                  {section.contact.map((row) => (
                    <p key={row.label}>
                      <span className="font-bold text-ink-900">{row.label}: </span>
                      {row.href ? (
                        <a href={row.href} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 underline">
                          {row.value}
                        </a>
                      ) : (
                        row.value
                      )}
                    </p>
                  ))}
                </div>
              ) : null}
            </section>
          ))}
        </div>

        <p className="mt-5 border-t border-slate-100 pt-3 text-center text-[10.5px] text-ink-400">
          Wellmax Brain AI · Cập nhật lần cuối {EFFECTIVE_DATE}
        </p>
      </div>
    </div>
  )
}
