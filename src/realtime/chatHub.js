import { HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr'
import { HUB_BASE, getToken } from '../api/client.js'

export async function connectChatHub(handlers = {}) {
  const connection = new HubConnectionBuilder()
    .withUrl(`${HUB_BASE}/hubs/chat`, {
      accessTokenFactory: () => getToken(),
      withCredentials: false
    })
    .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
    .configureLogging(LogLevel.None)
    .build()

  Object.entries(handlers).forEach(([event, handler]) => connection.on(event, handler))

  await connection.start()
  return connection
}

export async function joinOmni(connection, conversationId) {
  if (!connection || connection.state !== HubConnectionState.Connected) return
  await connection.invoke('JoinOmni', String(conversationId)).catch(() => {})
}

export async function joinChannel(connection, channelId) {
  if (!connection || connection.state !== HubConnectionState.Connected) return
  await connection.invoke('JoinChannel', String(channelId)).catch(() => {})
}

export async function joinUser(connection, userId) {
  if (!connection || connection.state !== HubConnectionState.Connected) return
  await connection.invoke('JoinUser', String(userId)).catch(() => {})
}
