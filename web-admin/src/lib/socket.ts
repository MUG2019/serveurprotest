/**
 * Socket.io Client
 * Real-time communication with server
 */

import { io, Socket } from 'socket.io-client'
import type { SocketEvents } from '@/types'

type SocketEventKey = keyof SocketEvents
type SocketCallback<K extends SocketEventKey> = (data: SocketEvents[K]) => void

class SocketManager {
  private socket: Socket | null = null
  private listeners: Map<string, Set<(data: unknown) => void>> = new Map()
  private connected = false
  private restaurantId: string | null = null
  private licenseKey: string | null = null

  /**
   * Initialize and connect to the socket server
   */
  connect(serverUrl?: string) {
    if (this.socket?.connected) {
      console.log('[Socket] Already connected')
      return
    }

    const url = serverUrl || import.meta.env.VITE_SOCKET_URL || ''

    this.restaurantId = localStorage.getItem('restaurant_id')
    this.licenseKey = localStorage.getItem('license_key')

    this.socket = io(url, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 10000,
      timeout: 45000,
      path: this.licenseKey ? '/cloud-socket' : '/socket.io',
    })

    this.setupEventHandlers()
  }

  /**
   * Setup core event handlers
   */
  private setupEventHandlers() {
    if (!this.socket) return

    this.socket.on('connect', () => {
      console.log('[Socket] Connected')
      this.connected = true
      this.registerDevice()
      this.emit('connected', { timestamp: Date.now() })
    })

    this.socket.on('disconnect', (reason) => {
      console.log(`[Socket] Disconnected: ${reason}`)
      this.connected = false
      this.emit('disconnected', { reason, timestamp: Date.now() })
    })

    this.socket.on('connect_error', (error) => {
      console.error('[Socket] Connection error:', error.message)
      this.emit('connection_error', { error: error.message, timestamp: Date.now() })
    })

    // Forward all app events to local listeners
    const events: SocketEventKey[] = [
      'order_created',
      'order_updated',
      'menu_updated',
      'menu_item_created',
      'menu_item_deleted',
      'table_updated',
      'tables_reset',
      'zone_created',
      'zone_updated',
      'zone_deleted',
      'bill_session_created',
      'bill_session_updated',
      'bill_session_closed',
      'bill_session_paid',
      'stock_updated',
      'device_list_updated',
    ]

    events.forEach((event) => {
      this.socket!.on(event, (data) => {
        console.log(`[Socket] ${event}:`, data)
        this.emit(event, data)
      })
    })

    // Device registration confirmation
    this.socket.on('device_registered', (data) => {
      console.log('[Socket] Device registered:', data)
      this.emit('device_registered', data)
    })

    // Sync data received
    this.socket.on('sync_data', (data) => {
      console.log('[Socket] Sync data received')
      this.emit('sync_data', data)
    })
  }

  /**
   * Register this device with the server
   */
  private registerDevice() {
    if (!this.socket) return

    const deviceId = this.getOrCreateDeviceId()

    const registrationData = {
      deviceId,
      deviceName: 'Web Admin',
      deviceType: 'admin',
      ...(this.licenseKey && { licenseKey: this.licenseKey }),
      ...(this.restaurantId && { restaurantId: this.restaurantId }),
    }

    console.log('[Socket] Registering device:', registrationData)
    this.socket.emit('register_device', registrationData)
  }

  /**
   * Get or create a unique device ID
   */
  private getOrCreateDeviceId(): string {
    let deviceId = localStorage.getItem('device_id')
    if (!deviceId) {
      deviceId = `web-admin-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 9)}`
      localStorage.setItem('device_id', deviceId)
    }
    return deviceId
  }

  /**
   * Request a full sync from server
   */
  requestSync() {
    if (!this.connected || !this.socket) {
      console.log('[Socket] Cannot sync - not connected')
      return
    }
    this.socket.emit('request_sync')
  }

  /**
   * Send an event to the server
   */
  send(event: string, data?: unknown) {
    if (!this.socket?.connected) {
      console.warn('[Socket] Cannot send - not connected')
      return
    }
    this.socket.emit(event, data)
  }

  /**
   * Subscribe to an event
   */
  on<K extends SocketEventKey>(event: K, callback: SocketCallback<K>): () => void
  on(event: string, callback: (data: unknown) => void): () => void
  on(event: string, callback: (data: unknown) => void) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set())
    }
    this.listeners.get(event)!.add(callback)

    // Return unsubscribe function
    return () => {
      this.listeners.get(event)?.delete(callback)
    }
  }

  /**
   * Unsubscribe from an event
   */
  off(event: string, callback: (data: unknown) => void) {
    this.listeners.get(event)?.delete(callback)
  }

  /**
   * Emit event to local listeners
   */
  private emit(event: string, data: unknown) {
    this.listeners.get(event)?.forEach((callback) => {
      try {
        callback(data)
      } catch (error) {
        console.error(`[Socket] Listener error for ${event}:`, error)
      }
    })
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    return this.connected && !!this.socket?.connected
  }

  /**
   * Disconnect from server
   */
  disconnect() {
    if (this.socket) {
      this.socket.disconnect()
      this.socket = null
      this.connected = false
    }
  }
}

// Export singleton instance
export const socketManager = new SocketManager()
export default socketManager
