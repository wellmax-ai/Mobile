import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'

/**
 * Đọc safe-area-inset của thiết bị (tai thỏ / thanh home).
 * Một số bản WebView iOS trả env() = 0 → fallback theo kích thước màn hình
 * để nội dung không bị thanh trạng thái che.
 */
export function readSafeArea() {
  if (typeof document === 'undefined') return { top: 0, bottom: 0 }

  const probeTop = document.createElement('div')
  probeTop.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none;'
  const probeBottom = document.createElement('div')
  probeBottom.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none;'
  document.body.append(probeTop, probeBottom)
  const envTop = probeTop.getBoundingClientRect().height || 0
  const envBottom = probeBottom.getBoundingClientRect().height || 0
  probeTop.remove()
  probeBottom.remove()

  const isIOS = Capacitor.getPlatform() === 'ios'
  const screenHeight = typeof window !== 'undefined' ? window.screen?.height || 0 : 0
  // iPhone từ X trở lên cao ≥ 812pt; dòng 14 Pro/15 (Dynamic Island) cao ≥ 852pt
  // cần chừa 59pt cho thanh trạng thái, dòng tai thỏ 47–50pt.
  const fallbackTop = isIOS ? (screenHeight >= 852 ? 59 : screenHeight >= 812 ? 50 : 20) : 0
  const fallbackBottom = isIOS ? (screenHeight >= 812 ? 34 : 0) : 0

  return {
    top: envTop > 0 ? envTop : fallbackTop,
    bottom: envBottom > 0 ? envBottom : fallbackBottom
  }
}

/** Hook trả về { top, bottom } và tự cập nhật khi xoay màn hình. */
export function useSafeArea() {
  const [insets, setInsets] = useState({ top: 0, bottom: 0 })

  useEffect(() => {
    const update = () => setInsets(readSafeArea())
    update()
    // iOS cập nhật safe area sau khi thanh trạng thái ổn định.
    const timer = setTimeout(update, 350)
    window.addEventListener('resize', update)
    window.addEventListener('orientationchange', update)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('resize', update)
      window.removeEventListener('orientationchange', update)
    }
  }, [])

  return insets
}
