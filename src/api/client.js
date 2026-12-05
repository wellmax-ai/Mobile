const RAW_BASE = (import.meta.env.VITE_API_BASE ?? 'http://localhost:54723').replace(/\/+$/, '')
export const API_BASE = RAW_BASE
export const HUB_BASE = RAW_BASE

const TOKEN_KEY = 'wm_token'
const USER_KEY = 'wm_user'

export const getToken = () => localStorage.getItem(TOKEN_KEY) || ''
export const setToken = (token) => {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}
export const getStoredUser = () => {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}
export const setStoredUser = (user) => {
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user))
  else localStorage.removeItem(USER_KEY)
}

export class ApiError extends Error {
  constructor(message, status, payload) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.payload = payload
  }
}

export async function api(path, options = {}) {
  const { method = 'GET', body, form, headers = {}, timeout = 40000 } = options
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)

  const finalHeaders = { ...headers }
  if (body !== undefined && !form) finalHeaders['Content-Type'] = 'application/json'
  const token = getToken()
  if (token) finalHeaders.Authorization = `Bearer ${token}`

  let response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: finalHeaders,
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
      signal: controller.signal,
      credentials: 'include'
    })
  } catch (error) {
    const message = error?.name === 'AbortError'
      ? 'Máy chủ không phản hồi. Vui lòng thử lại.'
      : 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'
    throw new ApiError(message, 0, null)
  } finally {
    clearTimeout(timer)
  }

  const text = await response.text()
  let data = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }

  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/api/auth')) {
      setToken('')
      window.dispatchEvent(new Event('wm:logout'))
    }
    const message = data?.message || data?.title || (typeof data === 'string' ? data : '') || `Lỗi ${response.status}`
    throw new ApiError(message, response.status, data)
  }

  return data
}

export async function uploadFile(file, type = 'hr') {
  const formData = new FormData()
  formData.append('file', file)
  return api(`/api/upload?type=${encodeURIComponent(type)}`, { method: 'POST', form: formData, timeout: 120000 })
}

export function absoluteUrl(url) {
  if (!url) return ''
  if (/^https?:\/\//i.test(url)) return url
  return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`
}

export function withQuery(path, params = {}) {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') search.set(key, value)
  })
  const qs = search.toString()
  return qs ? `${path}?${qs}` : path
}

export const endpoints = {
  login: '/api/auth/mobile-login',
  me: '/api/auth/me',
  logout: '/api/auth/logout',
  dashboardScope: (requesterId) => withQuery('/api/erp/sales-dashboard/scope', { requesterId }),
  dashboardCompany: (params) => withQuery('/api/erp/sales-dashboard', params),
  dashboardPersonal: (params) => withQuery('/api/erp/sales-dashboard/personal', params),
  orders: (params) => withQuery('/api/erp/orders/search', params),
  orderAccessScope: '/api/erp/orders/access-scope',
  createOrder: '/api/erp/orders',
  order: (id) => `/api/erp/orders/${id}`,
  orderStatus: (id) => `/api/erp/orders/${id}/status`,
  orderSyncPos: (id, requesterId) => withQuery(`/api/orders/${id}/sync-pos`, { requesterId }),
  overdue: (params) => withQuery('/api/erp/overdue-shipping', params),
  overdueSync: '/api/erp/overdue-shipping/sync-spx',
  invoices: (params) => withQuery('/api/erp/invoices', params),
  invoicePdf: (id) => `/api/erp/invoices/${id}/pdf`,
  channelsConfig: '/api/erp/sales-config/channels',
  priceListOptions: (params) => withQuery('/api/erp/price-lists/options', params),
  priceListResolve: (params) => withQuery('/api/erp/price-lists/resolve', params),
  products: (params) => withQuery('/api/erp/products/search', params),
  lots: (sku) => withQuery('/api/erp/lots', { sku }),
  stockChecks: (params) => withQuery('/api/erp/stock-checks/search', params),
  stockImports: (params) => withQuery('/api/erp/stock-imports/search', params),
  attendanceToday: '/api/attendance/me/today',
  attendanceCheckIn: '/api/attendance/me/check-in',
  attendanceCheckOut: '/api/attendance/me/check-out',
  attendanceMonth: (month) => withQuery('/api/attendance/me/month', { month }),
  attendancePending: (params) => withQuery('/api/attendance/pending', params),
  attendanceReview: (id) => `/api/attendance/records/${id}/review`,
  attendanceFace: '/api/attendance/me/face',
  leaveMine: '/api/leave-requests/mine',
  leaveInbox: (params) => withQuery('/api/leave-requests/inbox', params),
  leaveSummary: '/api/leave-requests/summary',
  leaveAnnualBalance: (params) => withQuery('/api/leave-requests/annual-balance', params),
  leaveCreate: '/api/leave-requests',
  leaveApprove: (id) => `/api/leave-requests/${id}/approve`,
  leaveReject: (id) => `/api/leave-requests/${id}/reject`,
  leaveCancel: (id) => `/api/leave-requests/${id}/cancel`,
  selfAttendance: (params) => withQuery('/api/erp/sales-dashboard/self-attendance', params),
  selfPayroll: (requesterId) => withQuery('/api/erp/sales-dashboard/self-payroll', { requesterId }),
  selfAttendanceFeedback: '/api/erp/sales-dashboard/self-attendance-feedback',
  pushRegister: '/api/push/register',
  pushUnregister: '/api/push/unregister',
  pushStatus: '/api/push/status',
  pushTest: '/api/push/test',
  omniBootstrap: (requesterId) => withQuery('/api/omni/bootstrap', { requesterId }),
  omniMessages: (id, params) => withQuery(`/api/omni/conversations/${id}/messages`, params),
  omniSend: (id) => `/api/omni/conversations/${id}/messages`,
  omniRead: (id) => `/api/omni/conversations/${id}/read`,
  omniOrders: (id, params) => withQuery(`/api/omni/conversations/${id}/orders`, params),
  omniSyncDraft: (id) => `/api/omni/conversations/${id}/sync-draft`,
  omniStatus: (id) => `/api/omni/conversations/${id}/status`,
  omniAssignees: (id) => `/api/omni/conversations/${id}/assignees`,
  omniNotes: (id, params) => withQuery(`/api/omni/conversations/${id}/notes`, params),
  omniSearch: (id, params) => withQuery(`/api/omni/conversations/${id}/messages/search`, params),
  omniMembers: (id, params) => withQuery(`/api/omni/conversations/${id}/members`, params),
  omniReminder: (id) => `/api/omni/conversations/${id}/reminders`,
  internalReminder: '/api/reminders',
  omniReaction: (messageId) => `/api/omni/messages/${messageId}/reaction`,
  omniPin: (messageId) => `/api/omni/messages/${messageId}/pin`,
  omniRevoke: (messageId) => `/api/omni/messages/${messageId}/revoke`,
  omniSuggestions: (id, params) => withQuery(`/api/omni/conversations/${id}/suggestions`, params),
  omniSuggestionUse: (suggestionId) => `/api/omni/suggestions/${suggestionId}/use`,
  omniSuggestionDismiss: (suggestionId) => `/api/omni/suggestions/${suggestionId}/dismiss`,
  internalSearch: (id, params) => withQuery(`/api/messages/channel/${id}/search`, params),
  internalReaction: (messageId) => `/api/messages/${messageId}/reaction`,
  internalPin: (messageId, userId) => withQuery(`/api/messages/${messageId}/pin`, { userId }),
  internalRevoke: (messageId, senderId) => withQuery(`/api/messages/${messageId}/revoke`, { senderId }),
  users: '/api/auth/users',
  videoProductions: (params) => withQuery('/api/content-ops/video-productions', params),
  videoProductionCandidates: '/api/content-ops/video-productions/candidates',
  videoProductionPatch: (id) => `/api/content-ops/video-productions/${id}/fields`,
  videoProductionNoteHistory: (id) => `/api/content-ops/video-productions/${id}/note-history`,
  expenses: (params) => withQuery('/api/erp/expenses', params),
  channels: (userId) => withQuery('/api/channels', { userId }),
  channelMessages: (id, params) => withQuery(`/api/messages/channel/${id}`, params),
  sendInternal: '/api/messages',
  channelRead: (id) => `/api/channels/${id}/read`,
  notifications: (userId) => withQuery('/api/notifications', { userId }),
  unreadCount: (userId) => withQuery('/api/notifications/unread-count', { userId })
}
