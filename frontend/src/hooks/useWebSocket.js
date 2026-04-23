import { useState, useEffect, useRef, useCallback } from 'react'

function useWebSocket(token) {
  const [status, setStatus] = useState('disconnected')
  const [stockPrices, setStockPrices] = useState({})
  const [lastUpdate, setLastUpdate] = useState(null)
  
  const wsRef = useRef(null)
  const reconnectTimeoutRef = useRef(null)
  const reconnectAttemptsRef = useRef(0)
  const tokenRef = useRef(token)
  const isManualCloseRef = useRef(false)

  useEffect(() => {
    tokenRef.current = token
  }, [token])

  const getWsUrl = useCallback(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${protocol}//${window.location.host}/ws`
  }, [])

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return
    }

    if (!tokenRef.current) {
      return
    }

    isManualCloseRef.current = false

    try {
      setStatus('connecting')
      const ws = new WebSocket(getWsUrl())
      wsRef.current = ws

      ws.onopen = () => {
        setStatus('connected')
        reconnectAttemptsRef.current = 0
        console.log('WebSocket connected')
      }

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data)
          if (data.symbol && data.price !== undefined) {
            setStockPrices(prev => ({
              ...prev,
              [data.symbol]: {
                symbol: data.symbol,
                price: data.price,
                change: data.change || 0,
                changePercent: data.change_percent || 0,
                prevPrice: prev[data.symbol]?.price,
                timestamp: data.timestamp,
              }
            }))
            setLastUpdate(new Date())
          }
        } catch (e) {
          console.error('Failed to parse WebSocket message:', e)
        }
      }

      ws.onclose = (event) => {
        console.log('WebSocket closed:', event.code, event.reason)
        setStatus('disconnected')
        
        if (!isManualCloseRef.current && tokenRef.current) {
          scheduleReconnect()
        }
      }

      ws.onerror = (error) => {
        console.error('WebSocket error:', error)
        setStatus('disconnected')
      }
    } catch (error) {
      console.error('Failed to create WebSocket:', error)
      setStatus('disconnected')
    }
  }, [getWsUrl])

  const scheduleReconnect = useCallback(() => {
    const maxDelay = 30000
    const baseDelay = 1000
    const delay = Math.min(
      baseDelay * Math.pow(2, reconnectAttemptsRef.current),
      maxDelay
    )

    console.log(`Scheduling reconnect in ${delay}ms (attempt ${reconnectAttemptsRef.current + 1})`)
    setStatus('reconnecting')

    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current)
    }

    reconnectTimeoutRef.current = setTimeout(() => {
      reconnectAttemptsRef.current++
      connect()
    }, delay)
  }, [connect])

  const disconnect = useCallback(() => {
    isManualCloseRef.current = true

    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current)
      reconnectTimeoutRef.current = null
    }
    reconnectAttemptsRef.current = 0

    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }
    setStatus('disconnected')
  }, [])

  useEffect(() => {
    if (token) {
      connect()
    } else {
      disconnect()
    }

    return () => {
      disconnect()
    }
  }, [token, connect, disconnect])

  return {
    status,
    stockPrices,
    lastUpdate,
    connect,
    disconnect,
  }
}

export default useWebSocket
