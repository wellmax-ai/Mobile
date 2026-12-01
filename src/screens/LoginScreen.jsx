import { useState } from 'react'
import { Eye, EyeOff, Fingerprint, Lock, Phone, ShieldCheck } from 'lucide-react'
import { useAuth } from '../auth/AuthContext.jsx'
import { api, endpoints, getToken } from '../api/client.js'
import { Field, PrimaryButton, Sheet, inputClass } from '../components/ui.jsx'
import { useToast } from '../components/Toast.jsx'
import { navigate } from '../utils/router.js'

export default function LoginScreen() {
  const { login, setUser } = useAuth()
  const toast = useToast()
  const savedPhone = localStorage.getItem('wm_phone') || ''

  const [phone, setPhone] = useState(savedPhone)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(Boolean(savedPhone))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const [forgotOpen, setForgotOpen] = useState(false)
  const [otpStep, setOtpStep] = useState('request')
  const [otp, setOtp] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [forgotBusy, setForgotBusy] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    if (!phone.trim() || !password.trim()) {
      setError('Vui lòng nhập số điện thoại và mật khẩu.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await login(phone.trim(), password)
      if (remember) localStorage.setItem('wm_phone', phone.trim())
      else localStorage.removeItem('wm_phone')
      window.location.hash = '#/dashboard'
    } catch (err) {
      setError(err?.message || 'Đăng nhập thất bại.')
    } finally {
      setBusy(false)
    }
  }

  const biometricLogin = async () => {
    try {
      const { Capacitor } = await import('@capacitor/core')
      if (!Capacitor.isNativePlatform()) {
        toast('Sinh trắc học chỉ dùng trên app iOS/Android.', 'info')
        return
      }

      const { BiometricAuth } = await import('@aparajita/capacitor-biometric-auth')
      const info = await BiometricAuth.checkBiometry().catch(() => null)
      if (!info?.isAvailable) {
        toast('Thiết bị chưa cấu hình vân tay/Face ID.', 'warning')
        return
      }

      await BiometricAuth.authenticate({
        reason: 'Đăng nhập Wellmax Brain',
        cancelTitle: 'Huỷ',
        allowDeviceCredential: true
      })

      if (!getToken()) {
        toast('Chưa có phiên đã lưu. Vui lòng đăng nhập bằng mật khẩu một lần.', 'info')
        return
      }

      const data = await api(endpoints.me)
      if (!data?.user) throw new Error('Phiên đăng nhập đã hết hạn.')
      setUser(data.user)
      toast('Đăng nhập thành công.', 'success')
      window.location.hash = '#/dashboard'
    } catch (error) {
      const raw = String(error?.message || '')
      if (/cancel|user cancel|huỷ/i.test(raw)) {
        toast('Đã huỷ xác thực sinh trắc học.', 'info')
      } else {
        toast('Xác thực sinh trắc học không thành công.', 'error')
      }
    }
  }

  const requestOtp = async () => {
    if (!phone.trim()) {
      toast('Nhập số điện thoại trước.', 'warning')
      return
    }
    setForgotBusy(true)
    try {
      const data = await api('/api/auth/forgot-password/request', { method: 'POST', body: { phoneNumber: phone.trim() } })
      toast(data?.message || 'Đã gửi mã OTP qua Zalo.', data?.ok === false ? 'warning' : 'success')
      if (data?.ok !== false) setOtpStep('verify')
    } catch (err) {
      toast(err?.message || 'Không gửi được OTP.', 'error')
    } finally {
      setForgotBusy(false)
    }
  }

  const verifyOtp = async () => {
    setForgotBusy(true)
    try {
      const data = await api('/api/auth/forgot-password/verify', { method: 'POST', body: { phoneNumber: phone.trim(), otp: otp.trim() } })
      if (!data?.ok) {
        toast(data?.message || 'Mã OTP không đúng.', 'warning')
        return
      }
      setResetToken(data.resetToken)
      setOtpStep('reset')
      toast('Xác thực OTP thành công.', 'success')
    } catch (err) {
      toast(err?.message || 'Mã OTP không đúng.', 'error')
    } finally {
      setForgotBusy(false)
    }
  }

  const resetPassword = async () => {
    if (newPassword.trim().length < 6) {
      toast('Mật khẩu mới tối thiểu 6 ký tự.', 'warning')
      return
    }
    setForgotBusy(true)
    try {
      const data = await api('/api/auth/forgot-password/reset', {
        method: 'POST',
        body: { phoneNumber: phone.trim(), resetToken, newPassword: newPassword.trim() }
      })
      toast(data?.message || 'Đã đặt lại mật khẩu.', 'success')
      setForgotOpen(false)
      setOtpStep('request')
      setOtp('')
      setNewPassword('')
    } catch (err) {
      toast(err?.message || 'Không đặt lại được mật khẩu.', 'error')
    } finally {
      setForgotBusy(false)
    }
  }

  return (
    <div className="flex h-full flex-col justify-between bg-gradient-to-b from-[#E9F6D8] via-[#F4FAE8] to-white px-5 pb-8 pt-6 safe-top safe-bottom">
      <div className="mt-6 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-600 text-3xl font-extrabold text-white shadow-lg shadow-brand-600/25">
          W
        </div>
        <div className="mt-3 text-[24px] font-extrabold tracking-tight text-ink-900">
          wellmax <span className="text-brand-600">brain</span>
        </div>
        <p className="mt-1 text-[13px] text-ink-600">Hệ thống điều hành &amp; vận hành toàn diện</p>
      </div>

      <form onSubmit={submit} className="my-auto w-full space-y-4 rounded-[20px] border border-slate-100 bg-white p-5 shadow-card">
        <Field label="Số điện thoại">
          <div className="relative">
            <Phone className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="Nhập số điện thoại"
              className={`${inputClass} pl-10`}
            />
          </div>
        </Field>

        <Field label="Mật khẩu">
          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Nhập mật khẩu"
              className={`${inputClass} pl-10 pr-11`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-ink-400"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </Field>

        {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p> : null}

        <div className="flex items-center justify-between text-[12.5px]">
          <label className="flex items-center gap-2 font-medium text-ink-600">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              className="h-4 w-4 rounded border-line text-brand-600 focus:ring-brand-600"
            />
            Ghi nhớ đăng nhập
          </label>
          <button type="button" onClick={() => setForgotOpen(true)} className="font-semibold text-brand-700">
            Quên mật khẩu?
          </button>
        </div>

        <PrimaryButton type="submit" disabled={busy}>
          {busy ? 'Đang đăng nhập…' : 'Đăng nhập hệ thống'}
        </PrimaryButton>

        <button
          type="button"
          onClick={biometricLogin}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-white py-2.5 text-[13px] font-semibold text-ink-700"
        >
          <Fingerprint className="h-4 w-4 text-brand-600" />
          Đăng nhập bằng Face ID / Vân tay
        </button>
      </form>

      <p className="text-center text-[11.5px] text-ink-400">
        Wellmax Brain Mobile · v1.0.0 · Hỗ trợ: 0888 622 086
      </p>

      <button
        type="button"
        onClick={() => navigate('legal')}
        className="mt-1 block w-full text-center text-[11.5px] font-semibold text-brand-700 underline"
      >
        Điều khoản sử dụng
      </button>

      <Sheet open={forgotOpen} title="Quên mật khẩu" onClose={() => setForgotOpen(false)}>
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-xl bg-brand-50 p-3 text-[12px] text-brand-700">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Mã OTP 6 số gửi qua Zalo (hết hạn 5 phút). Sai 5 lần sẽ khoá 15 phút.</span>
          </div>

          <Field label="Số điện thoại">
            <input value={phone} onChange={(event) => setPhone(event.target.value)} className={inputClass} placeholder="Nhập số điện thoại" />
          </Field>

          {otpStep !== 'request' ? (
            <Field label="Mã OTP">
              <input
                value={otp}
                onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                className={`${inputClass} text-center text-[20px] tracking-[8px]`}
                placeholder="000000"
              />
            </Field>
          ) : null}

          {otpStep === 'reset' ? (
            <Field label="Mật khẩu mới">
              <input
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                className={inputClass}
                placeholder="Tối thiểu 6 ký tự"
              />
            </Field>
          ) : null}

          {otpStep === 'request' ? (
            <PrimaryButton onClick={requestOtp} disabled={forgotBusy}>
              {forgotBusy ? 'Đang gửi…' : 'Gửi mã OTP qua Zalo'}
            </PrimaryButton>
          ) : otpStep === 'verify' ? (
            <PrimaryButton onClick={verifyOtp} disabled={forgotBusy}>
              {forgotBusy ? 'Đang kiểm tra…' : 'Xác nhận OTP'}
            </PrimaryButton>
          ) : (
            <PrimaryButton onClick={resetPassword} disabled={forgotBusy}>
              {forgotBusy ? 'Đang lưu…' : 'Đặt lại mật khẩu'}
            </PrimaryButton>
          )}
        </div>
      </Sheet>
    </div>
  )
}
