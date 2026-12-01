import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, endpoints, getStoredUser, getToken, setStoredUser, setToken } from '../api/client.js'
import { isNative } from '../native/device.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(getStoredUser())
  const [loading, setLoading] = useState(Boolean(getToken() && !getStoredUser()))

  const logout = useCallback(async () => {
    try {
      await api(endpoints.logout, { method: 'POST' })
    } catch {
      /* token hết hạn vẫn phải đăng xuất được */
    }
    try {
      const token = localStorage.getItem('wm_push_token')
      if (token) await api(endpoints.pushUnregister, { method: 'POST', body: { token } })
    } catch {
      /* bỏ qua */
    }
    localStorage.removeItem('wm_push_token')
    setToken('')
    setStoredUser(null)
    setUser(null)
    window.location.hash = '#/login'
  }, [])

  const login = useCallback(async (phoneNumber, password) => {
    const data = await api(endpoints.login, { method: 'POST', body: { phoneNumber, password } })
    if (!data?.token) throw new Error('Máy chủ không trả về token đăng nhập.')
    setToken(data.token)
    setStoredUser(data.user)
    setUser(data.user)
    return data.user
  }, [])

  const refreshUser = useCallback(async () => {
    const data = await api(endpoints.me)
    if (data?.user) {
      setStoredUser(data.user)
      setUser(data.user)
    }
    return data?.user
  }, [])

  useEffect(() => {
    let cancelled = false
    const bootstrap = async () => {
      if (!getToken()) {
        setLoading(false)
        return
      }
      try {
        const data = await api(endpoints.me)
        if (!cancelled && data?.user) {
          setStoredUser(data.user)
          setUser(data.user)
        }
      } catch {
        if (!cancelled) {
          setToken('')
          setStoredUser(null)
          setUser(null)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    bootstrap()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const handler = () => {
      setToken('')
      setStoredUser(null)
      setUser(null)
    }
    window.addEventListener('wm:logout', handler)
    return () => window.removeEventListener('wm:logout', handler)
  }, [])

  useEffect(() => {
    if (!user) return
    let cancelled = false
    const register = async () => {
      if (!isNative()) return
      try {
        const { PushNotifications } = await import('@capacitor/push-notifications')
        let permission = await PushNotifications.checkPermissions()
        if (permission.receive !== 'granted') permission = await PushNotifications.requestPermissions()
        if (permission.receive !== 'granted') return

        PushNotifications.removeAllListeners()
        PushNotifications.addListener('registration', async (token) => {
          if (cancelled) return
          localStorage.setItem('wm_push_token', token.value)
          try {
            await api(endpoints.pushRegister, {
              method: 'POST',
              body: {
                token: token.value,
                platform: isNative() ? (await import('@capacitor/core')).Capacitor.getPlatform() : 'web'
              }
            })
          } catch {
            /* không chặn app khi đăng ký push lỗi */
          }
        })
        PushNotifications.addListener('registrationError', () => {})
        await PushNotifications.register()
      } catch {
        /* thiếu quyền hoặc plugin chưa cấu hình */
      }
    }
    register()
    return () => {
      cancelled = true
    }
  }, [user])

  const value = useMemo(() => ({ user, loading, login, logout, refreshUser, setUser }), [user, loading, login, logout, refreshUser])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth phải dùng trong AuthProvider')
  return context
}
