import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Bot,
  CalendarClock,
  Check,
  CircleUserRound,
  Copy,
  ImagePlus,
  Info,
  Loader2,
  Paperclip,
  Pin,
  Reply,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Smile,
  Sparkles,
  Trash2,
  Users,
  X
} from 'lucide-react'
import { api, endpoints, uploadFile } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { Card, Empty, Field, GhostButton, Loading, Sheet, StatusPill, inputClass } from '../components/ui.jsx'
import { useToast } from '../components/Toast.jsx'
import { isNative, pickPhoto } from '../native/device.js'
import { connectChatHub, joinChannel, joinOmni, joinUser } from '../realtime/chatHub.js'
import { formatTime, formatVND } from '../utils/format.js'
import { navigate } from '../utils/router.js'
import AiDraftCard from './chat/AiDraftCard.jsx'

const ZALO_REACTIONS = [  { key: 'like', icon: '👍', label: 'Thích' },
  { key: 'heart', icon: '❤️', label: 'Yêu' },
  { key: 'rose', icon: '🌹', label: 'Hoa' },
  { key: 'thanks', icon: '🙏', label: 'Cảm ơn' },
  { key: 'ok', icon: '👌', label: 'OK' },
  { key: 'no', icon: '🙅', label: 'Không' }
]

const CHAT_EMOJIS = [
  '😀', '😁', '😂', '🤣', '😃', '😄', '😅', '😆',
  '😉', '😊', '😋', '😎', '😍', '😘', '🥰', '😗',
  '🙂', '🤗', '🤔', '😐', '😑', '😶', '🙄', '😏',
  '😴', '😌', '😛', '😜', '🤤', '😒', '😔', '😕',
  '😢', '😭', '😤', '😠', '😡', '🤬', '😱', '😳',
  '🥳', '🥺', '🤠', '🤡', '😈', '👻', '💀', '🤖',
  '👍', '👎', '👌', '✌️', '🤞', '🤟', '🤘', '🤙',
  '👋', '🙏', '💪', '❤️', '🧡', '💛', '💚', '💙',
  '💜', '🖤', '💔', '💯', '🔥', '🎉', '🎁', '🌹'
]

function initials(name) {
  return (name || '?').split(/\s+/).filter(Boolean).slice(-2).map((word) => word[0]).join('').toUpperCase()
}

export default function ChatThreadScreen({ conversationId, kind = 'omni' }) {
  const { user } = useAuth()
  const toast = useToast()
  const [meta, setMeta] = useState(null)
  const [messages, setMessages] = useState([])
  const [hasMore, setHasMore] = useState(false)
  const [oldestUnix, setOldestUnix] = useState(null)
  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [sending, setSending] = useState(false)
  const [aiDraft, setAiDraft] = useState(null)
  const [ordersOpen, setOrdersOpen] = useState(false)
  const [orders, setOrders] = useState(null)
  const [orderBusy, setOrderBusy] = useState(false)
  const [actionMessage, setActionMessage] = useState(null)

  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searching, setSearching] = useState(false)

  const [suggestions, setSuggestions] = useState([])
  const [suggestionBusy, setSuggestionBusy] = useState(false)

  const [infoOpen, setInfoOpen] = useState(false)
  const [users, setUsers] = useState([])
  const [assigneeIds, setAssigneeIds] = useState([])
  const [notes, setNotes] = useState([])
  const [noteText, setNoteText] = useState('')
  const [infoBusy, setInfoBusy] = useState(false)

  // Gợi ý khi gõ "@" trong ô nhập (AI + thành viên hội thoại)
  const [mentionMembers, setMentionMembers] = useState([])
  const [mentionIndex, setMentionIndex] = useState(0)
  const [mentionLoaded, setMentionLoaded] = useState(false)
  const [quickReplies, setQuickReplies] = useState([])
  const [slashIndex, setSlashIndex] = useState(0)
  const [uploadingImage, setUploadingImage] = useState(false)
  const imageRef = useRef(null)
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [reminderOpen, setReminderOpen] = useState(false)
  const [reminderBusy, setReminderBusy] = useState(false)
  const [reminderForm, setReminderForm] = useState({ title: '', date: '', time: '', location: '' })

  const listRef = useRef(null)
  const connectionRef = useRef(null)

  const isOmni = kind === 'omni'
  const incomingIsGroup = Boolean(meta?.isGroup)
  const currentAssigneeIds = useMemo(
    () => (meta?.assignees || []).map((item) => (typeof item === 'string' ? item : item.id)).filter(Boolean),
    [meta]
  )

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      const element = listRef.current
      if (element) element.scrollTop = element.scrollHeight
    })
  }, [])

  const loadMessages = useCallback(async (beforeUnix = null) => {
    if (beforeUnix) setLoadingMore(true)
    else setLoading(true)
    try {
      if (isOmni) {
        const data = await api(endpoints.omniMessages(conversationId, { requesterId: user.id, limit: 30, beforeUnix }))
        const items = data?.items || []
        setMessages((previous) => (beforeUnix ? [...items, ...previous] : items))
        setHasMore(Boolean(data?.hasMore))
        setOldestUnix(items[0]?.createdAtUnix ?? data?.oldestUnix ?? null)
        api(endpoints.omniRead(conversationId), { method: 'PUT', body: { requesterId: user.id } }).catch(() => {})
      } else {
        const data = await api(endpoints.channelMessages(conversationId, { requesterId: user.id, limit: 20, beforeUnix }))
        const items = data?.items || []
        setMessages((previous) => (beforeUnix ? [...items, ...previous] : items))
        setHasMore(Boolean(data?.hasMore))
        setOldestUnix(items[0]?.createdAtUnix ?? null)
        api(endpoints.channelRead(conversationId), { method: 'POST', body: { userId: user.id } }).catch(() => {})
      }
    } catch (error) {
      toast(error?.message || 'Không tải được tin nhắn.', 'error')
    } finally {
      setLoading(false)
      setLoadingMore(false)
      if (!beforeUnix) scrollToBottom()
    }
  }, [conversationId, isOmni, user.id, toast, scrollToBottom])

  const loadSuggestions = useCallback(async () => {
    if (!isOmni) return
    try {
      const data = await api(endpoints.omniSuggestions(conversationId, { requesterId: user.id, status: 'pending' }))
      setSuggestions(data?.items || [])
    } catch {
      setSuggestions([])
    }
  }, [conversationId, isOmni, user.id])

  // Nạp thông tin hội thoại + tin nhắn + gợi ý AI
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        if (isOmni) {
          const bootstrap = await api(endpoints.omniBootstrap(user.id)).catch(() => null)
          const found = (bootstrap?.conversations || []).find((item) => item.id === conversationId) || null
          if (!cancelled) {
            setMeta(found)
            setAiDraft(found?.aiDraft || null)
            setQuickReplies(Array.isArray(bootstrap?.quickReplies) ? bootstrap.quickReplies : [])
          }
        } else {
          const channels = await api(endpoints.channels(user.id)).catch(() => [])
          const found = (Array.isArray(channels) ? channels : []).find((item) => item.id === conversationId) || null
          if (!cancelled) setMeta(found)
        }
      } catch {
        /* im lặng */
      }
      if (!cancelled) {
        await loadMessages()
        await loadSuggestions()
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [conversationId, isOmni, user.id, loadMessages, loadSuggestions])

  // Realtime
  useEffect(() => {
    let disposed = false
    const start = async () => {
      try {
        const connection = await connectChatHub({
          ...(isOmni
            ? {
                OmniMessageReceived: (dto) => {
                  if (!dto || dto.conversationId !== conversationId) return
                  setMessages((previous) => (previous.some((item) => item.id === dto.id) ? previous : [...previous, dto]))
                  scrollToBottom()
                },
                OmniConversationUpdated: (dto) => {
                  if (dto?.id === conversationId) setMeta((previous) => ({ ...(previous || {}), ...dto }))
                },
                OmniAiSuggestion: (dto) => {
                  if (dto?.conversationId === conversationId) loadSuggestions()
                },
                OmniReactionUpdated: (dto) => {
                  if (dto?.conversationId !== conversationId) return
                  setMessages((previous) => previous.map((item) => (item.id === dto.messageId ? { ...item, reactions: dto.reactions } : item)))
                }
              }
            : {
                ReceiveMessage: (dto) => {
                  if (!dto || String(dto.channelId).toLowerCase() !== String(conversationId).toLowerCase()) return
                  setMessages((previous) => (previous.some((item) => item.id === dto.id) ? previous : [...previous, dto]))
                  scrollToBottom()
                },
                ReactionUpdated: (dto) => {
                  if (String(dto?.channelId).toLowerCase() !== String(conversationId).toLowerCase()) return
                  setMessages((previous) => previous.map((item) => (item.id === dto.messageId ? { ...item, reactions: dto.reactions } : item)))
                }
              })
        })
        if (disposed) {
          await connection.stop()
          return
        }
        connectionRef.current = connection
        await joinUser(connection, user.id)
        if (isOmni) await joinOmni(connection, conversationId)
        else await joinChannel(connection, conversationId)
      } catch {
        /* realtime là tuỳ chọn */
      }
    }
    start()
    return () => {
      disposed = true
      connectionRef.current?.stop().catch(() => {})
      connectionRef.current = null
    }
  }, [conversationId, isOmni, user.id, scrollToBottom, loadSuggestions])

  const send = async () => {
    const content = text.trim()
    if (!content || sending) return
    setSending(true)
    try {
      if (isOmni) {
        const result = await api(endpoints.omniSend(conversationId), {
          method: 'POST',
          body: { requesterId: user.id, text: content, replyToMessageId: replyTo?.id || null }
        })
        if (result?.message) {
          setMessages((previous) => (previous.some((item) => item.id === result.message.id) ? previous : [...previous, result.message]))
        }
      } else {
        const result = await api(endpoints.sendInternal, {
          method: 'POST',
          body: {
            channelId: conversationId,
            senderId: user.id,
            senderName: user.name,
            senderAvatar: user.avatar,
            text: content,
            replyToId: replyTo?.id || null,
            replyToText: replyTo?.text || null,
            replyToSenderName: replyTo?.senderName || null
          }
        })
        if (result?.id) {
          setMessages((previous) => (previous.some((item) => item.id === result.id) ? previous : [...previous, result]))
        }
      }
      setText('')
      setReplyTo(null)
      scrollToBottom()
    } catch (error) {
      toast(error?.message || 'Không gửi được tin nhắn.', 'error')
    } finally {
      setSending(false)
    }
  }

  const copyMessage = async (message) => {
    try {
      await navigator.clipboard.writeText(message.text || '')
      toast('Đã sao chép tin nhắn.', 'success')
    } catch {
      toast('Không sao chép được.', 'warning')
    }
  }

  const react = async (icon) => {
    const message = actionMessage
    if (!message) return
    setActionMessage(null)
    try {
      if (isOmni) {
        await api(endpoints.omniReaction(message.id), { method: 'POST', body: { requesterId: user.id, icon } })
      } else {
        await api(endpoints.internalReaction(message.id), { method: 'POST', body: { reactionType: icon, userId: user.id } })
      }
      await loadMessages()
    } catch (error) {
      toast(error?.message || 'Không thả cảm xúc được.', 'error')
    }
  }

  const pinMessage = async () => {
    const message = actionMessage
    if (!message) return
    setActionMessage(null)
    try {
      if (isOmni) await api(endpoints.omniPin(message.id), { method: 'POST', body: { requesterId: user.id } })
      else await api(endpoints.internalPin(message.id, user.id), { method: 'POST' })
      toast('Đã ghim tin nhắn.', 'success')
      await loadMessages()
    } catch (error) {
      toast(error?.message || 'Không ghim được.', 'error')
    }
  }

  const revokeMessage = async () => {
    const message = actionMessage
    if (!message) return
    setActionMessage(null)
    if (!window.confirm('Thu hồi tin nhắn này?')) return
    try {
      if (isOmni) await api(endpoints.omniRevoke(message.id), { method: 'POST', body: { requesterId: user.id } })
      else await api(endpoints.internalRevoke(message.id, user.id), { method: 'DELETE' })
      toast('Đã thu hồi tin nhắn.', 'success')
      await loadMessages()
    } catch (error) {
      toast(error?.message || 'Không thu hồi được (quá 24h hoặc kênh không hỗ trợ).', 'error')
    }
  }

  const startReply = () => {
    const message = actionMessage
    if (!message) return
    setReplyTo({ id: message.id, text: message.text || message.attachment?.name || 'Tệp đính kèm', senderName: message.senderName || (isOmni ? 'Khách' : '') })
    setActionMessage(null)
  }

  const runSearch = async () => {
    const query = searchQuery.trim()
    if (!query) return
    setSearching(true)
    try {
      const data = isOmni
        ? await api(endpoints.omniSearch(conversationId, { query, requesterId: user.id }))
        : await api(endpoints.internalSearch(conversationId, { query, requesterId: user.id }))
      setSearchResults(data?.items || [])
      if (!(data?.items || []).length) toast('Không tìm thấy tin nhắn.', 'info')
    } catch (error) {
      toast(error?.message || 'Không tìm kiếm được.', 'error')
    } finally {
      setSearching(false)
    }
  }

  const jumpToMessage = (messageId) => {
    setSearchOpen(false)
    const element = document.getElementById(`msg-${messageId}`)
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' })
      element.classList.add('ring-2', 'ring-brand-400')
      setTimeout(() => element.classList.remove('ring-2', 'ring-brand-400'), 2000)
    } else {
      toast('Tin nhắn cũ chưa tải — cuộn lên để tải thêm.', 'info')
    }
  }

  const useSuggestion = async (suggestion, edit = false) => {
    if (edit) {
      setText(suggestion.text)
      await dismissSuggestion(suggestion)
      return
    }
    setSuggestionBusy(true)
    try {
      const result = await api(endpoints.omniSuggestionUse(suggestion.id), { method: 'POST', body: { requesterId: user.id } })
      if (result?.message) {
        setMessages((previous) => (previous.some((item) => item.id === result.message.id) ? previous : [...previous, result.message]))
      }
      toast('Đã gửi gợi ý AI.', 'success')
      await loadSuggestions()
      scrollToBottom()
    } catch (error) {
      toast(error?.message || 'Không gửi được gợi ý.', 'error')
    } finally {
      setSuggestionBusy(false)
    }
  }

  const dismissSuggestion = async (suggestion) => {
    try {
      await api(endpoints.omniSuggestionDismiss(suggestion.id), { method: 'POST', body: { requesterId: user.id } })
      setSuggestions((previous) => previous.filter((item) => item.id !== suggestion.id))
    } catch {
      /* bỏ qua */
    }
  }

  const openInfo = async () => {
    setInfoOpen(true)
    setAssigneeIds(currentAssigneeIds)
    try {
      const [allUsers, noteList] = await Promise.all([
        api(endpoints.users).catch(() => []),
        api(endpoints.omniNotes(conversationId, { requesterId: user.id })).catch(() => [])
      ])
      setUsers((Array.isArray(allUsers) ? allUsers : []).filter((item) => item.isSales && item.isActive !== false))
      setNotes(Array.isArray(noteList) ? noteList : [])
    } catch {
      /* im lặng */
    }
  }

  const toggleAssignee = (id) => {
    setAssigneeIds((previous) => (previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id]))
  }

  const saveAssignees = async () => {
    setInfoBusy(true)
    try {
      await api(endpoints.omniAssignees(conversationId), { method: 'PUT', body: { requesterId: user.id, assigneeIds } })
      toast('Đã cập nhật người phụ trách.', 'success')
      setMeta((previous) => ({ ...(previous || {}), assignees: users.filter((item) => assigneeIds.includes(item.id)) }))
    } catch (error) {
      toast(error?.message || 'Không cập nhật được.', 'error')
    } finally {
      setInfoBusy(false)
    }
  }

  const addNote = async () => {
    if (!noteText.trim()) return
    setInfoBusy(true)
    try {
      await api(endpoints.omniNotes(conversationId), { method: 'POST', body: { requesterId: user.id, content: noteText.trim() } })
      const list = await api(endpoints.omniNotes(conversationId, { requesterId: user.id })).catch(() => [])
      setNotes(Array.isArray(list) ? list : [])
      setNoteText('')
      toast('Đã thêm ghi chú.', 'success')
    } catch (error) {
      toast(error?.message || 'Không thêm được ghi chú.', 'error')
    } finally {
      setInfoBusy(false)
    }
  }

  const loadOrders = async () => {
    setOrdersOpen(true)
    if (orders) return
    try {
      setOrders(await api(endpoints.omniOrders(conversationId, { requesterId: user.id, pageSize: 10 })))
    } catch (error) {
      toast(error?.message || 'Không tải được đơn của hội thoại.', 'error')
    }
  }

  const pushDraft = async () => {
    setOrderBusy(true)
    try {
      const result = await api(endpoints.omniSyncDraft(conversationId), { method: 'POST', body: { requesterId: user.id } })
      toast(result?.message || 'Đã đẩy đơn sang POS.', 'success')
      setAiDraft((previous) => (previous ? { ...previous, status: 'synced' } : previous))
      setOrders(null)
    } catch (error) {
      toast(error?.message || 'Không đẩy được đơn sang POS.', 'error')
    } finally {
      setOrderBusy(false)
    }
  }

  /** Xóa đơn nháp AI của hội thoại (chỉ đơn nháp mới xóa được). */
  const deleteDraft = async () => {
    if (!aiDraft?.orderId) {
      toast('Không xác định được đơn nháp để xóa.', 'warning')
      return
    }
    if (!window.confirm('Xóa đơn nháp này? Thao tác không thể hoàn tác.')) return
    setOrderBusy(true)
    try {
      await api(`/api/orders/${aiDraft.orderId}?requesterId=${user.id}`, { method: 'DELETE' })
      toast('Đã xóa đơn nháp.', 'success')
      setAiDraft(null)
      setOrders(null)
      await loadOrders()
    } catch (error) {
      toast(error?.payload?.message || error?.message || 'Không xóa được đơn nháp.', 'error')
    } finally {
      setOrderBusy(false)
    }
  }

  const pushOrder = async (order) => {
    setOrderBusy(true)
    try {
      const result = await api(endpoints.orderSyncPos(order.id, user.id), { method: 'PUT' })
      toast(result?.message || 'Đã đẩy đơn sang POS.', 'success')
      setOrders(null)
      await loadOrders()
    } catch (error) {
      toast(error?.message || 'Không đẩy được đơn.', 'error')
    } finally {
      setOrderBusy(false)
    }
  }

  /** Xóa đơn trong hội thoại (đơn nháp / đơn hủy chưa có vận đơn — backend kiểm tra). */
  const deleteOrder = async (order) => {
    if (!window.confirm(`Xóa đơn ${order.code || order.orderCode}? Thao tác không thể hoàn tác.`)) return
    setOrderBusy(true)
    try {
      await api(`/api/orders/${order.id}?requesterId=${user.id}`, { method: 'DELETE' })
      toast('Đã xóa đơn.', 'success')
      if (aiDraft?.orderId === order.id) setAiDraft(null)
      setOrders(null)
      await loadOrders()
    } catch (error) {
      toast(error?.payload?.message || error?.message || 'Không xóa được đơn.', 'error')
    } finally {
      setOrderBusy(false)
    }
  }

  const title = meta?.name || (isOmni ? 'Hội thoại' : 'Nhóm chat')

  // Gợi ý @: phát hiện token "@..." ở cuối nội dung đang gõ.
  const mentionMatch = /(^|[\s])@([^\s@]*)$/.exec(text)
  const mentionQuery = mentionMatch ? mentionMatch[2] : null
  const mentionOpen = mentionQuery !== null

  useEffect(() => {
    if (!mentionOpen || mentionLoaded) return
    let cancelled = false
    const loadMembers = async () => {
      try {
        if (isOmni) {
          const data = await api(endpoints.omniMembers(conversationId, { requesterId: user.id }))
          const rows = data?.members || data?.items || []
          if (!cancelled && rows.length > 0) {
            setMentionMembers(rows.map((row) => ({ id: row.id, name: row.name || row.fullName })))
          } else {
            // Connector Zalo có thể offline → fallback danh sách nhân viên sale để vẫn tag được người.
            const all = await api(endpoints.users).catch(() => [])
            if (!cancelled) {
              setMentionMembers((Array.isArray(all) ? all : [])
                .filter((u) => u.isSales && u.isActive !== false)
                .map((u) => ({ id: u.id, name: u.name })))
            }
          }
        } else {
          const all = await api(endpoints.users)
          const memberIds = new Set((meta?.members || []).map((m) => (typeof m === 'string' ? m : m.id)))
          if (!cancelled) {
            setMentionMembers((Array.isArray(all) ? all : [])
              .filter((u) => memberIds.has(u.id))
              .map((u) => ({ id: u.id, name: u.name })))
          }
        }
      } catch {
        /* im lặng: chỉ còn gợi ý @AI */
      } finally {
        if (!cancelled) setMentionLoaded(true)
      }
    }
    loadMembers()
    return () => { cancelled = true }
  }, [mentionOpen, mentionLoaded, isOmni, conversationId, user.id, meta])

  const mentionOptions = useMemo(() => {
    const query = (mentionQuery || '').toLowerCase()
    const options = [{
      id: 'ai',
      name: 'AI',
      sub: 'Hỏi nội bộ — không gửi khách',
      value: '@AI ',
      badge: 'AI',
      tone: 'bg-[#F3E8FF] text-[#7C3AED]'
    }]
    for (const member of mentionMembers) {
      const name = member?.name || ''
      if (!name) continue
      if (query && !name.toLowerCase().includes(query)) continue
      options.push({
        id: member.id,
        name,
        sub: 'Thành viên hội thoại',
        value: `@${name} `,
        badge: initials(name),
        tone: 'bg-teal-50 text-teal-700'
      })
    }
    return options
  }, [mentionMembers, mentionQuery])

  const applyMention = (option) => {
    if (!option) return
    setText((previous) => previous.replace(/@[^\s@]*$/, option.value))
    setMentionIndex(0)
  }

  // Gợi ý "/" — trả lời nhanh (shortcut + nội dung).
  const slashMatch = /(^|[\s])\/([^\s/]*)$/.exec(text)
  const slashQuery = slashMatch ? slashMatch[2] : null
  const slashOpen = slashQuery !== null && quickReplies.length > 0

  const slashOptions = useMemo(() => {
    const query = (slashQuery || '').toLowerCase()
    return quickReplies
      .filter((item) => {
        if (!query) return true
        return `${item.shortcut || ''} ${item.title || ''}`.toLowerCase().includes(query)
      })
      .slice(0, 12)
  }, [quickReplies, slashQuery])

  const applyQuickReply = (item) => {
    if (!item) return
    setText((previous) => previous.replace(/\/[^\s/]*$/, item.content || ''))
    setSlashIndex(0)
  }

  /** Gửi ảnh: upload rồi gửi kèm tin nhắn (đa kênh dùng attachment, nội bộ dùng imageUrl). */
  const sendImage = async (file) => {
    if (!file) return
    setUploadingImage(true)
    try {
      const uploaded = await uploadFile(file, 'chat')
      const url = uploaded?.url || uploaded?.relativeUrl
      if (!url) throw new Error('Máy chủ không trả về URL ảnh.')

      if (isOmni) {
        const result = await api(endpoints.omniSend(conversationId), {
          method: 'POST',
          body: {
            requesterId: user.id,
            text: '',
            attachmentUrl: url,
            attachmentName: file.name || 'image.jpg',
            attachmentType: 'image',
            replyToMessageId: replyTo?.id || null
          }
        })
        if (result?.message) {
          setMessages((previous) => (previous.some((item) => item.id === result.message.id) ? previous : [...previous, result.message]))
        }
      } else {
        const result = await api(endpoints.sendInternal, {
          method: 'POST',
          body: {
            channelId: conversationId,
            senderId: user.id,
            senderName: user.name,
            senderAvatar: user.avatar,
            text: '',
            imageUrl: url,
            replyToId: replyTo?.id || null,
            replyToText: replyTo?.text || null,
            replyToSenderName: replyTo?.senderName || null
          }
        })
        if (result?.id) {
          setMessages((previous) => (previous.some((item) => item.id === result.id) ? previous : [...previous, result]))
        }
      }

      setReplyTo(null)
      scrollToBottom()
      toast('Đã gửi ảnh.', 'success')
    } catch (error) {
      toast(error?.message || 'Không gửi được ảnh.', 'error')
    } finally {
      setUploadingImage(false)
    }
  }

  const chooseImage = async () => {
    try {
      if (isNative()) {
        const picked = await pickPhoto()
        if (picked?.file) await sendImage(picked.file)
        return
      }
      imageRef.current?.click()
    } catch (error) {
      toast(error?.message || 'Không mở được thư viện ảnh.', 'error')
    }
  }

  const openReminder = () => {
    const next = new Date()
    next.setHours(next.getHours() + 1, 0, 0, 0)
    const pad = (value) => String(value).padStart(2, '0')
    const date = `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`
    setReminderForm({ title: '', date, time: `${pad(next.getHours())}:${pad(next.getMinutes())}`, location: '' })
    setReminderOpen(true)
  }

  const saveReminder = async () => {
    if (!reminderForm.title.trim()) {
      toast('Vui lòng nhập nội dung nhắc hẹn.', 'warning')
      return
    }
    const scheduledAt = new Date(`${reminderForm.date}T${reminderForm.time || '00:00'}:00`)
    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) {
      toast('Thời gian nhắc hẹn phải ở tương lai.', 'warning')
      return
    }

    setReminderBusy(true)
    try {
      const scheduledAtUtc = scheduledAt.toISOString()
      if (isOmni) {
        await api(endpoints.omniReminder(conversationId), {
          method: 'POST',
          body: {
            requesterId: user.id,
            title: reminderForm.title.trim(),
            content: reminderForm.title.trim(),
            location: reminderForm.location.trim() || null,
            scheduledAtUtc
          }
        })
      } else {
        await api(endpoints.internalReminder, {
          method: 'POST',
          body: {
            channelId: conversationId,
            createdByUserId: user.id,
            title: reminderForm.title.trim(),
            content: reminderForm.title.trim(),
            location: reminderForm.location.trim() || null,
            scheduledAtUtc
          }
        })
      }
      toast('Đã tạo nhắc hẹn. Hệ thống sẽ nhắn khi đến giờ.', 'success')
      setReminderOpen(false)
    } catch (error) {
      toast(error?.payload?.message || error?.message || 'Không tạo được nhắc hẹn.', 'error')
    } finally {
      setReminderBusy(false)
    }
  };

  const channelLabel = {
    zalo_personal: 'Zalo cá nhân',
    zalo_oa: 'Zalo OA',
    facebook: 'Facebook',
    tiktok: 'TikTok'
  }[String(meta?.channel || '').toLowerCase()] || meta?.channel || ''
  const subtitle = isOmni
    ? [channelLabel, meta?.phone].filter(Boolean).join(' · ') || 'Đang hoạt động'
    : `${(meta?.members || []).length || ''} thành viên`

  return (
    <div className="flex h-full flex-col">
      {/* Header teal giống Zalo/prototype */}
      <div className="flex shrink-0 items-center justify-between gap-2 bg-teal-700 px-3.5 py-2.5 text-white shadow-sm">
        <div className="flex min-w-0 items-center gap-2">
          <button type="button" onClick={() => navigate('chat')} className="rounded-full p-1 hover:bg-white/10">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <button type="button" onClick={() => navigate(`chat-info/${conversationId}?kind=${kind}`)} className="flex min-w-0 items-center gap-2.5 text-left">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/20 text-[12px] font-bold">
              {meta?.avatarUrl ? <img src={meta.avatarUrl} alt="" className="h-full w-full object-cover" /> : initials(title)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[14.5px] font-bold">{title}{meta?.isGroup && meta?.membersCount ? ` (${meta.membersCount})` : ''}</p>
              <p className="flex items-center gap-1 truncate text-[11px] text-white/80">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#6AB708]" />
                {subtitle || 'Đang hoạt động'}
              </p>
            </div>
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" onClick={() => setSearchOpen(true)} className="rounded-full p-2 hover:bg-white/10">
            <Search className="h-4 w-4" />
          </button>
          {isOmni ? (
            <>
              <button type="button" onClick={openInfo} className="rounded-full p-2 hover:bg-white/10">
                <Info className="h-4 w-4" />
              </button>
              <button type="button" onClick={loadOrders} className="rounded-full p-2 hover:bg-white/10">
                <ShoppingBag className="h-4 w-4" />
              </button>
            </>
          ) : null}
        </div>
      </div>

      {aiDraft && !messages.some((message) => message.aiOrderId === aiDraft.orderId) ? (
        <div className="px-3 pt-2">
          <AiDraftCard aiDraft={aiDraft} busy={orderBusy} onPush={pushDraft} onOrders={loadOrders} onDelete={deleteDraft} />
        </div>
      ) : null}

      <div ref={listRef} className="flex-1 space-y-2 overflow-y-auto bg-[#E8EEF3] p-3">
        {loading ? <Loading label="Đang tải tin nhắn…" /> : null}
        <div className="text-center">
          <span className="rounded-full bg-black/15 px-3 py-1 text-[11px] font-medium text-white/95">
            Hôm nay, {new Date().toLocaleDateString('vi-VN')}
          </span>
        </div>
        {hasMore ? (
          <button
            type="button"
            onClick={() => loadMessages(oldestUnix)}
            disabled={loadingMore}
            className="mx-auto block rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-ink-600 shadow-soft"
          >
            {loadingMore ? 'Đang tải…' : 'Tải tin nhắn cũ hơn'}
          </button>
        ) : null}

        {!loading && messages.length === 0 ? <Empty title="Chưa có tin nhắn" description="Gửi tin nhắn đầu tiên để bắt đầu." /> : null}

        {messages.filter((message) => !message.isDeleted).map((message) => {
          const outgoing = isOmni ? message.from === 'agent' : String(message.senderId || '').toLowerCase() === String(user.id).toLowerCase()
          const isBot = isOmni ? message.from === 'ai' || message.from === 'system' : message.isBot
          const body = message.text || ''
          const imageUrl = isOmni ? message.attachment?.type === 'image' && message.attachment?.url : message.imageUrl
          const fileUrl = isOmni ? (message.attachment && message.attachment.type !== 'image' ? message.attachment.url : null) : message.fileUrl
          const fileName = isOmni ? message.attachment?.name : message.fileName
          const reactions = message.reactions && typeof message.reactions === 'object' ? Object.entries(message.reactions).filter(([, count]) => Number(count) > 0) : []

          return (
            <div key={message.id} id={`msg-${message.id}`} className={`flex gap-1.5 rounded-xl ${outgoing ? 'justify-end' : 'justify-start'}`}>
              {!outgoing ? (
                <div className="mt-auto flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-300 text-[9px] font-bold text-white">
                  {message.senderAvatar ? <img src={message.senderAvatar} alt="" className="h-full w-full object-cover" /> : initials(message.senderName)}
                </div>
              ) : null}

              <div className={`flex max-w-[80%] flex-col ${outgoing ? 'items-end' : 'items-start'}`}>
                {!outgoing && (incomingIsGroup || isBot) ? (
                  <span className="mb-0.5 ml-1 text-[10px] font-semibold text-ink-500">{message.senderName || (isBot ? 'Wellmax AI' : '')}</span>
                ) : null}

                <button
                  type="button"
                  onClick={() => setActionMessage(message)}
                  className={`px-3 py-2 text-left text-[12.5px] leading-5 shadow-sm ${
                    outgoing ? 'bubble-out bg-teal-700 text-white' : 'bubble-in bg-white text-ink-900'
                  }`}
                >
                  {message.replyTo?.text ? (
                    <div className={`mb-1 rounded-lg border-l-2 px-2 py-1 text-[10.5px] ${outgoing ? 'border-white/60 bg-white/10 text-white/85' : 'border-teal-600 bg-slate-50 text-ink-600'}`}>
                      <p className="font-semibold">{message.replyTo.senderName || ''}</p>
                      <p className="line-clamp-2">{message.replyTo.text}</p>
                    </div>
                  ) : null}

                  {body ? <span className="block whitespace-pre-wrap">{body}</span> : null}
                  {imageUrl ? <img src={imageUrl} alt="Ảnh" className="mt-1 max-h-56 rounded-lg object-cover" /> : null}
                  {fileUrl ? (
                    <span className="mt-1 flex items-center gap-1 underline">
                      <Paperclip className="h-3.5 w-3.5" /> {fileName || 'Tệp đính kèm'}
                    </span>
                  ) : null}

                  <span className={`mt-1 flex items-center justify-end gap-1 text-[9.5px] ${outgoing ? 'text-white/70' : 'text-ink-400'}`}>
                    {message.internalOnly ? (
                      <span className={`inline-flex items-center gap-0.5 rounded px-1 ${outgoing ? 'bg-white/15' : 'bg-amber-50 text-amber-700'}`}>
                        <ShieldCheck className="h-2.5 w-2.5" /> Nội bộ
                      </span>
                    ) : null}
                    {isBot && !outgoing ? <Bot className="h-3 w-3" /> : null}
                    <span>{formatTime(message.createdAtUnix ? new Date(message.createdAtUnix) : null) || message.time || ''}</span>
                  </span>
                </button>

                {reactions.length > 0 ? (
                  <div className="-mt-1 flex flex-wrap gap-0.5 rounded-full bg-white px-1.5 py-0.5 text-[10px] shadow-soft">
                    {reactions.map(([key, count]) => (
                      <span key={key}>{ZALO_REACTIONS.find((item) => item.key === key)?.icon || key} {count}</span>
                    ))}
                  </div>
                ) : null}

                {aiDraft && message.aiOrderId && message.aiOrderId === aiDraft.orderId ? (
                  <div className="mt-1.5 w-full">
                    <AiDraftCard aiDraft={aiDraft} busy={orderBusy} onPush={pushDraft} onOrders={loadOrders} onDelete={deleteDraft} />
                  </div>
                ) : null}
              </div>

              {outgoing ? (
                <div className="mt-auto flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-600 text-[9px] font-bold text-white">
                  {user.avatar ? <img src={user.avatar} alt="" className="h-full w-full object-cover" /> : <CircleUserRound className="h-4 w-4" />}
                </div>
              ) : null}
            </div>
          )
        })}
      </div>

      {suggestions.length > 0 ? (
        <div className="mt-2 rounded-2xl border border-indigo-200 bg-indigo-50 p-2.5">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-indigo-700" />
            <p className="text-[11.5px] font-bold text-indigo-800">Gợi ý trả lời AI ({suggestions.length})</p>
            <button type="button" onClick={() => setSuggestions([])} className="ml-auto text-indigo-500"><X className="h-3.5 w-3.5" /></button>
          </div>
          <p className="mt-1 line-clamp-3 text-[11.5px] text-indigo-900">{suggestions[0].text}</p>
          <div className="mt-1.5 flex gap-1.5">
            <button
              type="button"
              disabled={suggestionBusy}
              onClick={() => useSuggestion(suggestions[0])}
              className="rounded-lg bg-indigo-700 px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-50"
            >
              Dùng
            </button>
            <button
              type="button"
              onClick={() => useSuggestion(suggestions[0], true)}
              className="rounded-lg border border-indigo-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700"
            >
              Sửa & gửi
            </button>
            <button
              type="button"
              onClick={() => dismissSuggestion(suggestions[0])}
              className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-indigo-500"
            >
              Bỏ
            </button>
          </div>
        </div>
      ) : null}

      {replyTo ? (
        <div className="mt-2 flex items-start gap-2 rounded-xl border-l-4 border-teal-600 bg-white px-2.5 py-2 text-[11px] shadow-soft">
          <div className="min-w-0 flex-1">
            <p className="font-bold text-teal-700">Trả lời {replyTo.senderName}</p>
            <p className="line-clamp-1 text-ink-500">{replyTo.text}</p>
          </div>
          <button type="button" onClick={() => setReplyTo(null)} className="p-1 text-ink-400"><X className="h-3.5 w-3.5" /></button>
        </div>
      ) : null}

      {/* Gợi ý "/" — trả lời nhanh */}
      {slashOpen ? (
        <div className="mx-3 mb-1 max-h-44 shrink-0 overflow-y-auto rounded-xl border border-line bg-white py-1 shadow-lg">
          <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-ink-400">
            Trả lời nhanh {slashQuery ? `“/${slashQuery}”` : '— chọn mẫu để chèn'}
          </div>
          {slashOptions.map((item, index) => (
            <button
              key={item.id || `${item.shortcut}-${index}`}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => applyQuickReply(item)}
              className={`flex w-full items-start gap-2 px-3 py-2 text-left ${index === slashIndex ? 'bg-brand-50' : 'hover:bg-slate-50'}`}
            >
              <span className="mt-0.5 shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-ink-600">
                /{item.shortcut || 'mau'}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px] font-semibold text-ink-900">{item.title || item.shortcut}</span>
                <span className="block line-clamp-1 text-[10px] text-ink-500">{item.content}</span>
              </span>
            </button>
          ))}
          {slashOptions.length === 0 ? <p className="px-3 py-2 text-[11px] text-ink-400">Không có mẫu phù hợp.</p> : null}
        </div>
      ) : null}

      {/* Gợi ý tag khi gõ @ */}
      {!slashOpen && mentionOpen && mentionOptions.length > 0 ? (
        <div className="mx-3 mb-1 max-h-44 shrink-0 overflow-y-auto rounded-xl border border-line bg-white py-1 shadow-lg">
          <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-ink-400">
            Gợi ý tag {mentionQuery ? `“@${mentionQuery}”` : '(@AI hoặc tên thành viên)'}
          </div>
          {mentionOptions.map((option, index) => (
            <button
              key={option.id}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => applyMention(option)}
              className={`flex w-full items-center gap-2 px-3 py-2 text-left ${index === mentionIndex ? 'bg-brand-50' : 'hover:bg-slate-50'}`}
            >
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9.5px] font-extrabold ${option.tone}`}>
                {option.badge}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-semibold text-ink-900">@{option.name}</span>
                <span className="block truncate text-[10px] text-ink-500">{option.sub}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}

      <div className="shrink-0 space-y-1.5 border-t border-line bg-white px-3 py-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button type="button" onClick={() => setText('@AI kiểm tra tồn kho ')} className="shrink-0 rounded-full bg-[#F3E8FF] px-2.5 py-0.5 text-[11px] font-bold text-[#7C3AED]">@AI Hỏi nội bộ</button>
          <button type="button" onClick={() => setText('@SP ')} className="shrink-0 rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700">@SP Chèn sản phẩm</button>
          <button type="button" onClick={() => setText('/')} className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-ink-700">/ Trả lời nhanh</button>
        </div>
        {emojiOpen ? (
          <div className="max-h-32 shrink-0 overflow-y-auto rounded-xl bg-slate-50 p-2">
            <div className="grid grid-cols-8 gap-1">
              {CHAT_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setText((previous) => previous + emoji)}
                  className="rounded-lg py-1 text-[18px] leading-none hover:bg-white"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <div className="flex items-end gap-1.5">
          {!text.trim() ? (
            <>
              <button
                type="button"
                onClick={chooseImage}
                disabled={uploadingImage}
                title="Gửi ảnh"
                className="flex h-10 w-8 shrink-0 items-center justify-center text-ink-500 disabled:opacity-50"
              >
                {uploadingImage ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
              </button>
              <button
                type="button"
                onClick={() => setEmojiOpen((value) => !value)}
                title="Gửi icon/cảm xúc"
                className={`flex h-10 w-8 shrink-0 items-center justify-center ${emojiOpen ? 'text-brand-600' : 'text-ink-500'}`}
              >
                <Smile className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={openReminder}
                title="Tạo nhắc hẹn"
                className="flex h-10 w-8 shrink-0 items-center justify-center text-ink-500"
              >
                <CalendarClock className="h-5 w-5" />
              </button>
            </>
          ) : null}
          <input
            ref={imageRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) sendImage(file)
              event.target.value = ''
            }}
          />
          <textarea
            value={text}
            onChange={(event) => { setText(event.target.value); setMentionIndex(0); setSlashIndex(0) }}
            onKeyDown={(event) => {
              if (slashOpen && slashOptions.length > 0) {
                if (event.key === 'ArrowDown') {
                  event.preventDefault()
                  setSlashIndex((value) => Math.min(slashOptions.length - 1, value + 1))
                  return
                }
                if (event.key === 'ArrowUp') {
                  event.preventDefault()
                  setSlashIndex((value) => Math.max(0, value - 1))
                  return
                }
                if (event.key === 'Enter' || event.key === 'Tab') {
                  event.preventDefault()
                  applyQuickReply(slashOptions[Math.min(slashIndex, slashOptions.length - 1)])
                  return
                }
                if (event.key === 'Escape') {
                  event.preventDefault()
                  setText((previous) => previous.replace(/\/[^\s/]*$/, ''))
                  return
                }
              }
              if (mentionOpen && mentionOptions.length > 0) {
                if (event.key === 'ArrowDown') {
                  event.preventDefault()
                  setMentionIndex((value) => Math.min(mentionOptions.length - 1, value + 1))
                  return
                }
                if (event.key === 'ArrowUp') {
                  event.preventDefault()
                  setMentionIndex((value) => Math.max(0, value - 1))
                  return
                }
                if (event.key === 'Enter' || event.key === 'Tab') {
                  event.preventDefault()
                  applyMention(mentionOptions[Math.min(mentionIndex, mentionOptions.length - 1)])
                  return
                }
                if (event.key === 'Escape') {
                  event.preventDefault()
                  setText((previous) => previous.replace(/@[^\s@]*$/, ''))
                  return
                }
              }
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                send()
              }
            }}
            rows={1}
            placeholder="Nhắn tin"
            className="max-h-24 min-h-[40px] flex-1 resize-none rounded-full bg-slate-100 px-3.5 py-2 text-[13.5px] outline-none focus:bg-white focus:ring-1 focus:ring-brand-600"
          />
          {text.trim() ? (
            <button
              type="button"
              onClick={send}
              disabled={sending}
              title="Gửi tin nhắn"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white disabled:opacity-50"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          ) : null}
        </div>
      </div>

      {/* Thao tác tin nhắn */}
      <Sheet open={Boolean(actionMessage)} title="Thao tác tin nhắn" onClose={() => setActionMessage(null)}>
        {actionMessage ? (
          <div className="space-y-3">
            <div className="flex justify-between rounded-xl bg-slate-50 px-2 py-1.5">
              {(isOmni ? ZALO_REACTIONS : ZALO_REACTIONS.map((item) => ({ ...item, key: item.icon }))).map((item) => (
                <button key={item.key} type="button" onClick={() => react(item.key)} className="rounded-lg px-2 py-1 text-[20px]">
                  {item.icon}
                </button>
              ))}
            </div>

            <button type="button" onClick={startReply} className="flex w-full items-center gap-2 rounded-xl border border-line px-3 py-2.5 text-left text-[13px] font-semibold text-ink-700">
              <Reply className="h-4 w-4 text-teal-700" /> Trả lời {isOmni ? '(quote Zalo)' : 'tin nhắn'}
            </button>
            <button type="button" onClick={() => { copyMessage(actionMessage); setActionMessage(null) }} className="flex w-full items-center gap-2 rounded-xl border border-line px-3 py-2.5 text-left text-[13px] font-semibold text-ink-700">
              <Copy className="h-4 w-4 text-ink-500" /> Sao chép nội dung
            </button>
            <button type="button" onClick={pinMessage} className="flex w-full items-center gap-2 rounded-xl border border-line px-3 py-2.5 text-left text-[13px] font-semibold text-ink-700">
              <Pin className="h-4 w-4 text-amber-600" /> Ghim tin nhắn
            </button>
            <button type="button" onClick={revokeMessage} className="flex w-full items-center gap-2 rounded-xl border border-red-200 px-3 py-2.5 text-left text-[13px] font-semibold text-red-600">
              <Trash2 className="h-4 w-4" /> Thu hồi (trong 24h)
            </button>
          </div>
        ) : null}
      </Sheet>

      {/* Tìm kiếm trong hội thoại */}
      <Sheet open={searchOpen} title="Tìm trong hội thoại" onClose={() => setSearchOpen(false)} full>
        <div className="space-y-3">
          <div className="flex gap-2">
            <input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') runSearch() }}
              placeholder="Nhập từ khoá…"
              className={inputClass}
            />
            <button type="button" onClick={runSearch} disabled={searching} className="rounded-xl bg-brand-600 px-3 text-[12px] font-bold text-white">
              {searching ? '…' : 'Tìm'}
            </button>
          </div>
          <div className="space-y-2">
            {searchResults.map((item) => (
              <button key={item.id} type="button" onClick={() => jumpToMessage(item.id)} className="w-full rounded-xl border border-line bg-white p-2.5 text-left">
                <div className="flex items-center justify-between text-[11px] text-ink-500">
                  <span className="font-semibold">{item.senderName || item.senderType || ''}</span>
                  <span>{formatTime(item.createdAtUnix ? new Date(item.createdAtUnix) : null)}</span>
                </div>
                <p className="mt-0.5 line-clamp-2 text-[12px] text-ink-800">{item.text}</p>
              </button>
            ))}
            {!searching && searchResults.length === 0 ? <p className="py-6 text-center text-[12px] text-ink-400">Nhập từ khoá và bấm Tìm.</p> : null}
          </div>
        </div>
      </Sheet>

      {/* Thông tin hội thoại: người phụ trách + ghi chú */}
      <Sheet open={infoOpen} title="Thông tin hội thoại" onClose={() => setInfoOpen(false)} full>
        <div className="space-y-4">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-[13px] font-bold text-ink-900">{title}</p>
            <p className="text-[11.5px] text-ink-500">{meta?.channel} {meta?.phone ? `· ${meta.phone}` : ''}</p>
            {meta?.lastMessage ? <p className="mt-1 line-clamp-2 text-[11px] text-ink-500">{meta.lastMessage}</p> : null}
          </div>

          <div>
            <p className="mb-1.5 text-[12.5px] font-bold text-ink-900">Người phụ trách</p>
            <div className="max-h-40 space-y-1 overflow-y-auto">
              {users.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleAssignee(item.id)}
                  className={`flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left ${
                    assigneeIds.includes(item.id) ? 'border-brand-500 bg-brand-50' : 'border-line bg-white'
                  }`}
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-ink-600">
                    {initials(item.name)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-ink-800">{item.name}</span>
                  {assigneeIds.includes(item.id) ? <Check className="h-4 w-4 text-brand-600" /> : null}
                </button>
              ))}
              {users.length === 0 ? <p className="text-[11.5px] text-ink-400">Không tải được danh sách nhân viên sale.</p> : null}
            </div>
            <button
              type="button"
              onClick={saveAssignees}
              disabled={infoBusy}
              className="mt-2 w-full rounded-xl bg-brand-600 py-2.5 text-[12.5px] font-bold text-white disabled:opacity-50"
            >
              {infoBusy ? 'Đang lưu…' : 'Lưu người phụ trách'}
            </button>
          </div>

          <div>
            <p className="mb-1.5 text-[12.5px] font-bold text-ink-900">Ghi chú nội bộ</p>
            <div className="space-y-1.5">
              {notes.map((note) => (
                <div key={note.id} className="rounded-xl bg-amber-50 p-2 text-[11.5px] text-amber-900">
                  <p>{note.content}</p>
                  <p className="mt-0.5 text-[10px] text-amber-700">{note.createdByName || ''} · {formatTime(note.createdAt ? new Date(note.createdAt) : null)}</p>
                </div>
              ))}
            </div>
            <Field label="">
              <textarea value={noteText} onChange={(event) => setNoteText(event.target.value)} rows={2} placeholder="Thêm ghi chú cho hội thoại…" className={inputClass} />
            </Field>
            <button
              type="button"
              onClick={addNote}
              disabled={infoBusy || !noteText.trim()}
              className="mt-1.5 w-full rounded-xl border border-line bg-white py-2.5 text-[12.5px] font-semibold text-ink-700 disabled:opacity-50"
            >
              Thêm ghi chú
            </button>
          </div>
        </div>
      </Sheet>

      {/* Tạo nhắc hẹn */}
      <Sheet open={reminderOpen} title="Tạo nhắc hẹn" onClose={() => setReminderOpen(false)}>
        <div className="space-y-3">
          <Field label="Nội dung nhắc hẹn *">
            <input
              value={reminderForm.title}
              onChange={(event) => setReminderForm({ ...reminderForm, title: event.target.value })}
              placeholder="VD: Gọi xác nhận địa chỉ chị Thuỷ Triều"
              className={inputClass}
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Ngày *">
              <input
                type="date"
                value={reminderForm.date}
                onChange={(event) => setReminderForm({ ...reminderForm, date: event.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Giờ *">
              <input
                type="time"
                value={reminderForm.time}
                onChange={(event) => setReminderForm({ ...reminderForm, time: event.target.value })}
                className={inputClass}
              />
            </Field>
          </div>
          <Field label="Địa điểm">
            <input
              value={reminderForm.location}
              onChange={(event) => setReminderForm({ ...reminderForm, location: event.target.value })}
              placeholder="VD: Phòng khám Bs Ngọc / Trực tuyến"
              className={inputClass}
            />
          </Field>
          <p className="rounded-xl bg-teal-50 p-2.5 text-[11px] text-teal-800">
            Khi đến giờ, AI sẽ nhắn nhắc vào nhóm Chat nội bộ (không gửi cho khách).
          </p>
          <div className="flex gap-2">
            <GhostButton className="flex-1" onClick={() => setReminderOpen(false)}>Hủy</GhostButton>
            <button
              type="button"
              onClick={saveReminder}
              disabled={reminderBusy || !reminderForm.title.trim()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-600 py-2.5 text-[13px] font-bold text-white disabled:opacity-50"
            >
              {reminderBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {reminderBusy ? 'Đang tạo…' : 'Tạo nhắc hẹn'}
            </button>
          </div>
        </div>
      </Sheet>

      {/* Đơn hàng trong hội thoại */}
      <Sheet open={ordersOpen} title="Đơn hàng trong hội thoại" onClose={() => setOrdersOpen(false)} full>
        {!orders ? <Loading /> : (orders.items || []).length === 0 ? (
          <Empty icon={ShoppingBag} title="Chưa có đơn" description="Đơn AI bóc tách từ hội thoại này sẽ hiện ở đây." />
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11.5px] text-ink-500">
                {orders.total || 0} đơn · {orders.draftCount || 0} đơn nháp · Tổng chi {formatVND(orders.totalSpent)}
              </p>
              <button
                type="button"
                onClick={() => { setOrdersOpen(false); navigate('order-create') }}
                className="shrink-0 rounded-lg bg-brand-600 px-2.5 py-1 text-[11px] font-bold text-white"
              >
                + Thêm đơn
              </button>
            </div>
            {orders.items.map((order) => (
              <Card key={order.id}>
                <button
                  type="button"
                  onClick={() => { setOrdersOpen(false); navigate(`order/${order.id}`) }}
                  className="w-full text-left"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-bold text-ink-900">{order.code || order.orderCode}</p>
                      <p className="text-[11px] text-ink-600">{order.customerName} · {order.phone}</p>
                      <p className="truncate text-[10.5px] text-ink-500">{order.items}</p>
                    </div>
                    <StatusPill status={order.status} />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between">
                    <p className="tabular text-[13px] font-extrabold text-ink-900">{formatVND(order.totalAmount)}</p>
                    <span className="text-[10.5px] font-semibold text-teal-700">Xem chi tiết →</span>
                  </div>
                </button>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {order.canSync ? (
                    <button
                      type="button"
                      onClick={() => pushOrder(order)}
                      disabled={orderBusy}
                      className="rounded-lg bg-brand-600 px-2.5 py-1.5 text-[11px] font-bold text-white disabled:opacity-50"
                    >
                      Đẩy POS
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => { setOrdersOpen(false); navigate(`order/${order.id}`) }}
                    className="rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-bold text-ink-700"
                  >
                    Xem
                  </button>
                  {order.canEdit ? (
                    <button
                      type="button"
                      onClick={() => { setOrdersOpen(false); navigate(`order-edit/${order.id}`) }}
                      className="rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-bold text-ink-700"
                    >
                      Sửa
                    </button>
                  ) : null}
                  {order.canDelete ? (
                    <button
                      type="button"
                      onClick={() => deleteOrder(order)}
                      disabled={orderBusy}
                      className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-red-600 disabled:opacity-60"
                    >
                      Xóa
                    </button>
                  ) : null}
                </div>
              </Card>
            ))}
          </div>
        )}
      </Sheet>
    </div>
  )
}
