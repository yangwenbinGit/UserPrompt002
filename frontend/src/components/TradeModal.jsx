import { useState, useEffect } from 'react'

function TradeModal({ isOpen, onClose, symbol, price, orderType, holdingQuantity, onSubmit }) {
  const [quantity, setQuantity] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (isOpen) {
      setQuantity('')
      setError('')
      setLoading(false)
    }
  }, [isOpen, symbol, orderType])

  const qty = parseInt(quantity) || 0
  const total = qty * price

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!quantity || qty <= 0) {
      setError('请输入有效的数量')
      return
    }

    if (orderType === 'sell' && qty > holdingQuantity) {
      setError(`持仓数量不足。当前持有: ${holdingQuantity} 股`)
      return
    }

    setLoading(true)
    try {
      const result = await onSubmit(symbol, qty, orderType)
      if (result?.success) {
        onClose()
      } else {
        setError(result?.message || '交易失败')
      }
    } catch (err) {
      setError(err.message || '交易失败')
    } finally {
      setLoading(false)
    }
  }

  if (!isOpen) return null

  const title = orderType === 'buy' ? '买入股票' : '卖出股票'
  const buttonText = orderType === 'buy' ? '确认买入' : '确认卖出'
  const buttonClass = orderType === 'buy' ? 'btn-success' : 'btn-danger'
  const amountLabel = orderType === 'buy' ? '所需金额' : '所得金额'

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">股票代码</label>
            <div className="info-box" style={{ fontSize: '18px', fontWeight: '700' }}>
              {symbol}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">当前价格</label>
            <div className="info-box" style={{ fontSize: '18px', fontWeight: '700' }}>
              ¥{price.toFixed(2)}
            </div>
          </div>

          {orderType === 'sell' && (
            <div className="form-group">
              <label className="form-label">可卖数量</label>
              <div className="info-box">
                <strong>{holdingQuantity}</strong> 股
              </div>
            </div>
          )}

          <div className="form-group">
            <label className="form-label">交易数量</label>
            <input
              type="number"
              className="form-input"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              min="1"
              max={orderType === 'sell' ? holdingQuantity : undefined}
              placeholder="请输入数量"
              required
              disabled={loading}
            />
          </div>

          {qty > 0 && (
            <div className="total-box">
              <div className="total-label">{amountLabel}</div>
              <div className="total-amount">¥{total.toFixed(2)}</div>
            </div>
          )}

          {error && <div className="error-text">{error}</div>}

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={loading}
            >
              取消
            </button>
            <button
              type="submit"
              className={`btn ${buttonClass}`}
              disabled={loading}
            >
              {loading ? '处理中...' : buttonText}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default TradeModal
