import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, MessageCircle, Search, SlidersHorizontal, Users } from 'lucide-react'
import { api, endpoints } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { Empty, ErrorBox, Loading, Sheet } from '../components/ui.jsx'
import { cls } from '../utils/format.js'
import { navigate } from '../utils/router.js'

const CHANNELS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'internal', label: 'Nội bộ' },
  { key: 'zalo', label: 'Zalo' },
  { key: 'facebook', label: 'Facebook' },
  { key: 'tiktok', label: 'TikTok' }
]

const STATUS_TABS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'unread', label: 'Chưa đọc' },
  { key: 'mine', label: 'Của tôi' },
  { key: 'unassigned', label: 'Chưa gán' }
]

function initials(name) {
  return (name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()
}

function channelKey(item) {
  if (item.kind === 'internal') return 'internal'
  const label = String(item.channel || '').toLowerCase()
  if (label.includes('zalo')) return 'zalo'
  if (label.includes('facebook')) return 'facebook'
  if (label.includes('tiktok')) return 'tiktok'
  return 'other'
}

function channelBadge(item) {
  if (item.kind === 'internal') return { label: 'NB', bg: 'bg-brand-600' }
  const key = channelKey(item)
  if (key === 'facebook') return { label: 'F', bg: 'bg-sky-600' }
  if (key === 'tiktok') return { label: 'T', bg: 'bg-slate-900' }
  return { label: 'Z', bg: 'bg-blue-600' }
}

export default function ChatListScreen() {
  const { user } = useAuth()
  const [channel, setChannel] = useState('all')
  const [statusTab, setStatusTab] = useState('all')
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [bootstrap, setBootstrap] = useState(null)
  const [channels, setChannels] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)
  const [selectedAccounts, setSelectedAccounts] = useState([])
  const [draftAccounts, setDraftAccounts] = useState([])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [omni, internal] = await Promise.all([
        api(endpoints.omniBootstrap(user.id)).catch(() => null),
        api(endpoints.channels(user.id)).catch(() => [])
      ])
      setBootstrap(omni)
      setChannels(Array.isArray(internal) ? internal : [])
    } catch (err) {
      setError(err?.message || 'Không tải được hộp thư.')
    } finally {
      setLoading(false)
    }
  }, [user.id])

  useEffect(() => {
    load()
  }, [load])

  const items = useMemo(() => {
    const omniItems = (bootstrap?.conversations || []).map((item) => ({
      id: item.id,
      kind: 'omni',
      name: item.name,
      channel: item.channel || 'Zalo',
      accountId: item.channelAccountId || '',
      lastMessage: item.lastMessage,
      time: item.time,
      unread: item.unread || 0,
      draftOrders: item.draftOrders || 0,
      aiActive: Boolean(item.aiDraft),
      isGroup: Boolean(item.isGroup),
      membersCount: item.membersCount || (item.isGroup ? 'Nhóm' : ''),
      assignees: (item.assignees || []).map((row) => (typeof row === 'string' ? row : row.id)).filter(Boolean),
      lastMessageAtUnix: item.lastMessageAtUnix || 0
    }))

    const internalItems = (channels || []).map((item) => ({
      id: item.id,
      kind: 'internal',
      name: item.name,
      channel: 'Nội bộ',
      lastMessage: item.lastMessage,
      time: item.lastTime,
      unread: item.unreadCount || 0,
      draftOrders: 0,
      aiActive: false,
      isGroup: true,
      membersCount: (item.members || []).length || '',
      assignees: [item.ownerId, ...(item.deputyIds || [])].filter(Boolean),
      mine: item.ownerId === user.id || (item.members || []).includes(user.id),
      lastMessageAtUnix: item.lastMessageAtUnix || 0
    }))

    return [...omniItems, ...internalItems]
      .filter((item) => {
        if (channel !== 'all' && channelKey(item) !== channel) return false
        if (selectedAccounts.length > 0 && !selectedAccounts.includes(item.accountId)) return false
        if (statusTab === 'unread' && item.unread <= 0) return false
        if (statusTab === 'mine' && !(item.kind === 'internal' ? item.mine : item.assignees.includes(user.id))) return false
        if (statusTab === 'unassigned' && item.kind === 'internal') return false
        if (statusTab === 'unassigned' && item.assignees.length > 0) return false
        const needle = search.trim().toLowerCase()
        if (!needle) return true
        return `${item.name || ''} ${item.lastMessage || ''}`.toLowerCase().includes(needle)
      })
      .sort((a, b) => b.lastMessageAtUnix - a.lastMessageAtUnix)
  }, [bootstrap, channels, channel, statusTab, search, user.id, selectedAccounts])

  // Danh sách tài khoản/page theo từng loại kênh + số tin chưa đọc của mỗi tài khoản.
  const accounts = useMemo(() => {
    const conversations = bootstrap?.conversations || []
    const unreadOf = (accountId) => conversations
      .filter((item) => String(item.channelAccountId || '') === String(accountId))
      .reduce((sum, item) => sum + (item.unread || 0), 0)
    const countOf = (accountId) => conversations
      .filter((item) => String(item.channelAccountId || '') === String(accountId)).length

    if (channel === 'zalo') {
      return (bootstrap?.zaloAccounts || []).map((account) => ({
        id: String(account.id),
        name: account.name || 'Zalo',
        avatar: account.avatarUrl || '',
        count: countOf(account.id),
        unread: unreadOf(account.id)
      }))
    }
    if (channel === 'facebook') {
      return (bootstrap?.facebookPages || []).map((page) => ({
        id: String(page.id),
        name: page.name || 'Fanpage',
        avatar: '',
        count: countOf(page.id),
        unread: unreadOf(page.id)
      }))
    }
    if (channel === 'tiktok') {
      return (bootstrap?.tiktokAccounts || []).map((account) => ({
        id: String(account.id),
        name: account.name || 'TikTok',
        avatar: account.avatarUrl || '',
        count: countOf(account.id),
        unread: unreadOf(account.id)
      }))
    }
    return []
  }, [bootstrap, channel])

  const channelLabel = CHANNELS.find((item) => item.key === channel)?.label || ''
  const channelUnread = useMemo(() => {
    const conversations = bootstrap?.conversations || []
    return conversations
      .filter((item) => channel === 'all' || channelKey({ ...item, kind: 'omni' }) === channel)
      .reduce((sum, item) => sum + (item.unread || 0), 0)
  }, [bootstrap, channel])

  const openFilter = () => {
    setDraftAccounts(selectedAccounts)
    setFilterOpen(true)
  }

  const toggleDraftAccount = (id) => {
    setDraftAccounts((previous) => (
      previous.includes(id) ? previous.filter((value) => value !== id) : [...previous, id]
    ))
  }

  const applyFilter = () => {
    setSelectedAccounts(draftAccounts)
    setFilterOpen(false)
  }

  const totalUnread = (bootstrap?.conversations || []).reduce((sum, item) => sum + (item.unread || 0), 0)
    + (channels || []).reduce((sum, item) => sum + (item.unreadCount || 0), 0)

  return (
    <div className="space-y-3 px-4 pb-6 pt-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h1 className="text-[20px] font-bold text-ink-900">Hộp thư</h1>
          {totalUnread > 0 ? (
            <span className="tabular rounded-full bg-[#DC2626] px-2.5 py-0.5 text-[12px] font-extrabold text-white">{totalUnread}</span>
          ) : null}
        </div>
        <button type="button" onClick={() => setSearchOpen((value) => !value)} className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-white text-ink-700">
          <Search className="h-4 w-4" />
        </button>
      </div>

      {searchOpen ? (
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tìm hội thoại, SĐT, nội dung…"
            className="h-[42px] w-full rounded-xl border border-line bg-white pl-9 pr-3 text-[13px] outline-none focus:border-brand-600"
          />
        </div>
      ) : null}

      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar">
          {CHANNELS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => { setChannel(item.key); setSelectedAccounts([]) }}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[12px] font-semibold transition ${
                channel === item.key ? 'bg-teal-700 text-white' : 'border border-line bg-white text-ink-600'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {['zalo', 'facebook', 'tiktok'].includes(channel) ? (
          <button
            type="button"
            onClick={openFilter}
            title="Lọc nâng cao theo tài khoản"
            className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${
              selectedAccounts.length > 0 ? 'border-teal-700 bg-teal-700 text-white' : 'border-line bg-white text-ink-700'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            {selectedAccounts.length > 0 || channelUnread > 0 ? (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-extrabold text-white ring-2 ring-white">
                {selectedAccounts.length || channelUnread}
              </span>
            ) : null}
          </button>
        ) : null}
      </div>

      {selectedAccounts.length > 0 ? (
        <div className="flex items-center justify-between rounded-xl bg-teal-50 px-3 py-1.5 text-[11px] font-semibold text-teal-800">
          <span className="truncate">
            Đang lọc {selectedAccounts.length} tài khoản {channelLabel}
          </span>
          <button type="button" onClick={() => setSelectedAccounts([])} className="shrink-0 rounded-lg bg-white px-2 py-0.5 text-[10.5px] font-bold text-teal-700">
            Bỏ lọc
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-4 rounded-full bg-slate-200/70 p-1 text-[12px] font-bold">
        {STATUS_TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setStatusTab(item.key)}
            className={`rounded-full py-1.5 transition ${statusTab === item.key ? 'bg-white text-brand-600 shadow-sm' : 'text-ink-600'}`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? <Loading label="Đang tải hộp thư…" /> : null}
      {error ? <ErrorBox message={error} onRetry={load} /> : null}

      {!loading && !error && items.length === 0 ? (
        <Empty icon={MessageCircle} title="Chưa có hội thoại" description="Hội thoại Zalo/Facebook/TikTok và nhóm nội bộ sẽ hiện ở đây." />
      ) : null}

      <div className="space-y-2">
        {items.map((item) => {
          const badge = channelBadge(item)
          const avatarBg = item.kind === 'internal' ? 'bg-brand-600/15 text-brand-800' : 'bg-teal-700/15 text-teal-800'
          return (
            <button
              key={`${item.kind}-${item.id}`}
              type="button"
              onClick={() => navigate(`chat-thread/${item.id}?kind=${item.kind}`)}
              className="flex w-full items-center gap-3 rounded-2xl border border-slate-100 bg-white p-3 text-left shadow-card active:scale-[0.99]"
            >
              <div className="relative h-12 w-12 shrink-0">
                <div className={`flex h-12 w-12 items-center justify-center rounded-full ${avatarBg} text-[15px] font-extrabold`}>
                  {initials(item.name)}
                </div>
                <span className={`absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full ${badge.bg} text-[10px] font-extrabold text-white ring-2 ring-white`}>
                  {badge.label}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <div className="flex min-w-0 items-center gap-1">
                    <span className="truncate text-[14px] font-bold text-ink-900">{item.name}</span>
                    {item.isGroup && item.membersCount ? (
                      <span className="shrink-0 text-[11px] font-normal text-ink-400">({item.membersCount})</span>
                    ) : null}
                  </div>
                  <span className="shrink-0 text-[11px] text-ink-400">{item.time || ''}</span>
                </div>

                <p className={`mt-0.5 truncate text-[12.5px] ${item.unread > 0 ? 'font-semibold text-ink-800' : 'text-ink-500'}`}>
                  {item.lastMessage || 'Chưa có tin nhắn'}
                </p>

                <div className="mt-1.5 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    {item.draftOrders > 0 ? (
                      <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10.5px] font-bold text-brand-700">{item.draftOrders} đơn nháp</span>
                    ) : null}
                    {item.aiActive ? (
                      <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 text-[10.5px] font-bold text-[#7C3AED]">AI bóc đơn</span>
                    ) : null}
                    {item.kind === 'internal' ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-ink-500">
                        <Users className="h-2.5 w-2.5" /> Nội bộ
                      </span>
                    ) : null}
                  </div>
                  {item.unread > 0 ? (
                    <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#DC2626] px-1.5 text-[11px] font-extrabold text-white">
                      {item.unread}
                    </span>
                  ) : null}
                </div>
              </div>
            </button>
          )
        })}
      </div>

      <Sheet open={filterOpen} title={`Lọc nâng cao · ${channelLabel}`} onClose={() => setFilterOpen(false)}>
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setDraftAccounts([])}
            className={`flex w-full items-center gap-2.5 rounded-xl border p-3 text-left ${
              draftAccounts.length === 0 ? 'border-teal-600 bg-teal-50' : 'border-line bg-white'
            }`}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-700/10 text-teal-700">
              <Users className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-bold text-ink-900">Tất cả {channelLabel}</span>
              <span className="block text-[10.5px] text-ink-500">
                {accounts.length} tài khoản · {channelUnread} tin chưa đọc
              </span>
            </span>
            {draftAccounts.length === 0 ? <Check className="h-4 w-4 shrink-0 text-teal-700" /> : null}
          </button>

          <div className="border-t border-slate-100" />

          {accounts.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-3 text-[11px] text-ink-500">
              Chưa cấu hình tài khoản {channelLabel} nào. Vào mục Tích hợp để thêm tài khoản.
            </p>
          ) : (
            accounts.map((account) => {
              const active = draftAccounts.includes(account.id)
              return (
                <button
                  key={account.id}
                  type="button"
                  onClick={() => toggleDraftAccount(account.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl border p-2.5 text-left ${active ? 'border-teal-600 bg-teal-50' : 'border-line bg-white'}`}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-teal-700/10 text-[11px] font-extrabold text-teal-800">
                    {account.avatar ? <img src={account.avatar} alt="" className="h-full w-full object-cover" /> : initials(account.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[12.5px] font-semibold ${active ? 'text-teal-900' : 'text-ink-800'}`}>{account.name}</span>
                    <span className="block text-[10.5px] text-ink-500">{account.count} hội thoại</span>
                  </span>
                  {account.unread > 0 ? (
                    <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#DC2626] px-1.5 text-[10.5px] font-extrabold text-white">
                      {account.unread}
                    </span>
                  ) : null}
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${active ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300'}`}>
                    {active ? <Check className="h-3 w-3" /> : null}
                  </span>
                </button>
              )
            })
          )}

          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setFilterOpen(false)} className="flex-1 rounded-xl border border-line bg-white py-2.5 text-[12px] font-bold text-ink-700">
              Đóng
            </button>
            <button type="button" onClick={applyFilter} className="flex-1 rounded-xl bg-brand-600 py-2.5 text-[12px] font-bold text-white">
              {draftAccounts.length > 0 ? `Áp dụng (${draftAccounts.length})` : 'Áp dụng tất cả'}
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  )
}
