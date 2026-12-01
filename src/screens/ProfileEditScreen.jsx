import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Camera, Check, Loader2, ShieldCheck, Trash2, UserRound } from 'lucide-react'
import { api, endpoints, uploadFile } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { Field, Loading, ScreenHeader, inputClass } from '../components/ui.jsx'
import { useToast } from '../components/Toast.jsx'
import FaceCaptureSheet from '../components/FaceCaptureSheet.jsx'
import { isNative, pickPhoto } from '../native/device.js'
import { navigate } from '../utils/router.js'

function toDateInput(value) {
  if (!value) return ''
  const text = String(value).trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10)
  const parts = text.split('/')
  if (parts.length === 3) return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`
  return ''
}

export default function ProfileEditScreen() {
  const { user, refreshUser, setUser } = useAuth()
  const toast = useToast()
  const fileRef = useRef(null)

  const [form, setForm] = useState({
    name: '',
    phone: '',
    birthDate: '',
    gender: '',
    identityCard: '',
    identityPlace: '',
    avatar: ''
  })
  const [avatarPreview, setAvatarPreview] = useState('')
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  const [face, setFace] = useState(null)
  const [faceLoading, setFaceLoading] = useState(true)
  const [faceOpen, setFaceOpen] = useState(false)

  const loadFace = useCallback(async () => {
    try {
      const data = await api(endpoints.attendanceFace)
      setFace(data)
    } catch {
      setFace(null)
    } finally {
      setFaceLoading(false)
    }
  }, [])

  useEffect(() => {
    loadFace()
  }, [loadFace])

  const removeFace = async () => {
    if (!window.confirm('Xoá dữ liệu khuôn mặt đã đăng ký? Bạn sẽ cần chụp lại để chấm công.')) return
    try {
      await api(endpoints.attendanceFace, { method: 'DELETE' })
      toast('Đã xoá dữ liệu khuôn mặt.', 'success')
      await loadFace()
    } catch (err) {
      toast(err?.message || 'Không xoá được dữ liệu khuôn mặt.', 'error')
    }
  }

  useEffect(() => {
    if (!user) return
    setForm({
      name: user.name || '',
      phone: user.phone || '',
      birthDate: toDateInput(user.birthDate),
      gender: user.gender || '',
      identityCard: user.identityCard || '',
      identityPlace: user.identityPlace || '',
      avatar: user.avatar || ''
    })
    setAvatarPreview(user.avatar || '')
  }, [user])

  const setField = (key, value) => setForm((previous) => ({ ...previous, [key]: value }))

  const uploadAvatar = async (file) => {
    setUploading(true)
    try {
      const uploaded = await uploadFile(file, 'avatar')
      const url = uploaded?.url || uploaded?.relativeUrl
      if (!url) throw new Error('Máy chủ không trả về URL ảnh.')
      setField('avatar', url)
      setAvatarPreview(url)
      toast('Đã tải ảnh đại diện.', 'success')
    } catch (err) {
      toast(err?.message || 'Không tải được ảnh.', 'error')
    } finally {
      setUploading(false)
    }
  }

  const chooseAvatar = async () => {
    try {
      if (isNative()) {
        const picked = await pickPhoto()
        if (picked?.file) await uploadAvatar(picked.file)
        return
      }
      fileRef.current?.click()
    } catch (err) {
      toast(err?.message || 'Không mở được camera/thư viện.', 'error')
    }
  }

  const save = async () => {
    if (!form.name.trim()) {
      setError('Vui lòng nhập họ tên.')
      return
    }
    if (!/^0\d{8,10}$/.test(form.phone.trim())) {
      setError('Số điện thoại chưa hợp lệ (bắt đầu bằng 0, 9–11 số).')
      return
    }
    if (form.identityCard.trim() && !/^\d{9}(\d{3})?$/.test(form.identityCard.trim())) {
      setError('CCCD/CMND phải là 9 hoặc 12 chữ số.')
      return
    }

    setSaving(true)
    setError('')
    try {
      const result = await api('/api/auth/profile/me', {
        method: 'PUT',
        body: {
          name: form.name.trim(),
          phone: form.phone.trim(),
          avatar: form.avatar || null,
          birthDate: form.birthDate || null,
          gender: form.gender || null,
          identityCard: form.identityCard.trim() || null,
          identityPlace: form.identityPlace.trim() || null
        }
      })
      if (result?.user) setUser(result.user)
      else await refreshUser()
      toast(result?.message || 'Đã cập nhật hồ sơ.', 'success')
      navigate('more')
    } catch (err) {
      setError(err?.message || 'Không lưu được hồ sơ.')
      toast(err?.message || 'Không lưu được hồ sơ.', 'error')
    } finally {
      setSaving(false)
    }
  }

  if (!user) return <Loading />

  return (
    <div className="space-y-3 px-4 pb-6 pt-2">
      <ScreenHeader title="Sửa thông tin cá nhân" onBack={() => navigate('more')} />

      {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[12px] text-red-700">{error}</p> : null}

      <div className="flex flex-col items-center gap-2 rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
        <div className="relative">
          <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-teal-700 text-[22px] font-extrabold text-white">
            {avatarPreview ? <img src={avatarPreview} alt="Ảnh đại diện" className="h-full w-full object-cover" /> : <UserRound className="h-8 w-8" />}
          </div>
          <button
            type="button"
            onClick={chooseAvatar}
            disabled={uploading}
            className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-brand-600 text-white shadow disabled:opacity-60"
            title="Chụp hoặc chọn ảnh đại diện"
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
          </button>
        </div>
        <p className="text-[12px] font-semibold text-ink-700">Ảnh chân dung</p>
        <p className="text-[10.5px] text-ink-500">Chụp trực tiếp hoặc chọn ảnh từ thư viện (≤ 50MB).</p>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) uploadAvatar(file)
            event.target.value = ''
          }}
        />
      </div>

      <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[12.5px] font-bold text-ink-900">Ảnh khuôn mặt chấm công</p>
              <p className="text-[10.5px] text-ink-500">Dùng làm dữ liệu đối chiếu khi check-in/check-out bằng camera.</p>
            </div>
          </div>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
              face?.registered ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
            }`}
          >
            {face?.registered ? 'Đã đăng ký' : 'Chưa đăng ký'}
          </span>
        </div>

        {faceLoading ? (
          <p className="text-[11px] text-ink-500">Đang kiểm tra dữ liệu khuôn mặt…</p>
        ) : face?.registered ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {(face.photoUrls || []).map((url, index) => (
                <img
                  key={`${url}-${index}`}
                  src={url}
                  alt={`Ảnh khuôn mặt ${index + 1}`}
                  className="h-16 w-16 rounded-xl border border-emerald-200 object-cover"
                />
              ))}
              <div className="text-[10.5px] text-ink-500">
                <p className="font-semibold text-emerald-700">
                  <Check className="mr-1 inline h-3 w-3" />
                  Đủ điều kiện nhận diện
                </p>
                <p>{(face.photoUrls || []).length}/{face.requiredPhotos || 2} ảnh</p>
                {face.registeredAt ? <p>Cập nhật: {new Date(face.registeredAt).toLocaleDateString('vi-VN')}</p> : null}
                {face.qualityScore ? <p>Chất lượng: {Math.round(face.qualityScore)}%</p> : null}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFaceOpen(true)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-line bg-white py-2.5 text-[12px] font-bold text-ink-700"
              >
                <Camera className="h-3.5 w-3.5" /> Chụp lại
              </button>
              <button
                type="button"
                onClick={removeFace}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[12px] font-bold text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" /> Xoá
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="flex items-start gap-1.5 rounded-xl bg-amber-50 p-2.5 text-[10.5px] text-amber-800">
              <AlertTriangle className="mt-[1px] h-3.5 w-3.5 shrink-0" />
              Chưa có ảnh khuôn mặt nên chưa thể đối chiếu khi chấm công. Chụp {face?.requiredPhotos || 2} ảnh theo hướng dẫn: nhìn thẳng,
              đủ sáng, không khẩu trang, mặt nằm giữa khung.
            </p>
            <button
              type="button"
              onClick={() => setFaceOpen(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 py-2.5 text-[12.5px] font-bold text-white"
            >
              <Camera className="h-4 w-4" /> Chụp ảnh khuôn mặt
            </button>
          </>
        )}
      </div>

      <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
        <Field label="Họ và tên *">
          <input value={form.name} onChange={(event) => setField('name', event.target.value)} className={inputClass} placeholder="Nguyễn Văn A" />
        </Field>

        <Field label="Số điện thoại *">
          <input value={form.phone} onChange={(event) => setField('phone', event.target.value)} inputMode="tel" className={inputClass} placeholder="09xxxxxxxx" />
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Field label="Ngày sinh">
            <input type="date" value={form.birthDate} onChange={(event) => setField('birthDate', event.target.value)} className={inputClass} />
          </Field>
          <Field label="Giới tính">
            <select value={form.gender} onChange={(event) => setField('gender', event.target.value)} className={inputClass}>
              <option value="">Chưa chọn</option>
              <option value="Nam">Nam</option>
              <option value="Nữ">Nữ</option>
              <option value="Khác">Khác</option>
            </select>
          </Field>
        </div>

        <Field label="Số CCCD / CMND" hint="9 số (CMND cũ) hoặc 12 số (CCCD).">
          <input value={form.identityCard} onChange={(event) => setField('identityCard', event.target.value.replace(/\D/g, '').slice(0, 12))} inputMode="numeric" className={inputClass} placeholder="001234567890" />
        </Field>

        <Field label="Nơi cấp">
          <input value={form.identityPlace} onChange={(event) => setField('identityPlace', event.target.value)} className={inputClass} placeholder="VD: Cục Cảnh sát QLHC về TTXH" />
        </Field>

        <p className="text-[10.5px] text-ink-500">
          Họ tên, SĐT dùng để đăng nhập và hiển thị trên báo cáo. Ảnh chân dung hiển thị trong app và bảng chấm công.
        </p>
      </div>

      <button
        type="button"
        onClick={save}
        disabled={saving}
        className="flex h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-[14px] font-bold text-white disabled:opacity-60"
      >
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
      </button>

      <FaceCaptureSheet
        open={faceOpen}
        onClose={() => setFaceOpen(false)}
        requiredPhotos={face?.requiredPhotos || 2}
        onSaved={loadFace}
      />
    </div>
  )
}
