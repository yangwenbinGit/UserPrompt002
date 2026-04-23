import { useState, useEffect, useContext, useCallback } from 'react'
import { WebSocketContext, AuthContext } from '../App'
import StockTable from '../components/StockTable'
import TradeModal from '../components/TradeModal'
import tradeAPI from '../api/trade'

function Notification({ message, type, onClose }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 3500)
    return () => clearTimeout(timer)
  }, [onClose])

  return (
    <div className={`notification ${type}`}>
      {message}
    </div>
  )
}

function Dashboard({ onDataUpdate }) {
  const { stockPrices, lastUpdate } = useContext(WebSocketContext)
  const { token } = useContext(AuthContext)
  
  const [holdings, setHoldings] = useState([])
  const [balance, setBalance] = useState(0)
  const [loading, setLoading] = useState(true)
  const [notification, setNotification] = useState(null)
  
  const [modalOpen, setModalOpen] = useState(false)
  const [modalData, setModalData] = useState({
    symbol: '',
    price: 0,
    orderType: 'buy',
    holdingQuantity: 0,
  })

  const showNotification = useCallback((message, type) => {
    setNotification({ message, type })
  }, [])

  const loadAccountData = useCallback(async () => {
    try {
      const data = await tradeAPI.getAccount()
      setBalance(data.balance)
      setHoldings(data.holdings)
      onDataUpdate?.(data)
    } catch (error) {
      console.error('Failed to load account:', error)
    } finally {
      setLoading(false)
    }
  }, [onDataUpdate])

  useEffect(() => {
    tradeAPI.setToken(token)
    loadAccountData()
  }, [token, loadAccountData])

  const handleBuy = (symbol, price) => {
    const holding = holdings.find(h => h.symbol === symbol)
    setModalData({
      symbol,
      price,
      orderType: 'buy',
      holdingQuantity: holding?.quantity || 0,
    })
    setModalOpen(true)
  }

  const handleSell = (symbol, price) => {
    const holding = holdings.find(h => h.symbol === symbol)
    setModalData({
      symbol,
      price,
      orderType: 'sell',
      holdingQuantity: holding?.quantity || 0,
    })
    setModalOpen(true)
  }

  const handleTradeSubmit = async (symbol, quantity, orderType) => {
    try {
      const result = orderType === 'buy'
        ? await tradeAPI.buy(symbol, quantity)
        : await tradeAPI.sell(symbol, quantity)

      if (result.success) {
        showNotification(result.message, 'success')
        await loadAccountData()
      } else {
        showNotification(result.message, 'error')
      }

      return result
    } catch (error) {
      showNotification(error.message || '交易失败', 'error')
      throw error
    }
  }

  if (loading) {
    return (
      <div className="loading">
        <div className="loading-spinner"></div>
        <div>加载中...</div>
      </div>
    )
  }

  return (
    <div>
      {notification && (
        <Notification
          message={notification.message}
          type={notification.type}
          onClose={() => setNotification(null)}
        />
      )}

      <div className="card balance-card">
        <h2 className="card-title">账户余额</h2>
        <div className="balance-display">
          ¥{balance.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">实时行情</h2>
        <StockTable
          stocks={stockPrices}
          holdings={holdings}
          onBuy={handleBuy}
          onSell={handleSell}
          lastUpdate={lastUpdate}
        />
      </div>

      <TradeModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        symbol={modalData.symbol}
        price={modalData.price}
        orderType={modalData.orderType}
        holdingQuantity={modalData.holdingQuantity}
        onSubmit={handleTradeSubmit}
      />
    </div>
  )
}

export default Dashboard
