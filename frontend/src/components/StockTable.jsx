const STOCK_SYMBOLS = [
  'AAPL', 'GOOGL', 'MSFT', 'AMZN', 'TSLA',
  'META', 'NVDA', 'JPM', 'V', 'WMT'
]

function StockTable({ stocks, holdings, onBuy, onSell, lastUpdate }) {
  const getHoldingQuantity = (symbol) => {
    const holding = holdings.find(h => h.symbol === symbol)
    return holding ? holding.quantity : 0
  }

  const getPriceClass = (stock) => {
    if (stock.change > 0) return 'price-up'
    if (stock.change < 0) return 'price-down'
    return 'price-neutral'
  }

  const formatTime = (timestamp) => {
    if (!timestamp) return '--'
    const date = new Date(timestamp)
    return date.toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })
  }

  const getDefaultStocks = () => {
    return STOCK_SYMBOLS.map(symbol => ({
      symbol,
      price: stocks[symbol]?.price ?? 100.0,
      change: stocks[symbol]?.change ?? 0,
      changePercent: stocks[symbol]?.changePercent ?? 0,
      timestamp: stocks[symbol]?.timestamp,
    }))
  }

  const displayStocks = Object.keys(stocks).length > 0 
    ? getDefaultStocks()
    : STOCK_SYMBOLS.map(symbol => ({
        symbol,
        price: 100.0,
        change: 0,
        changePercent: 0,
        timestamp: null,
      }))

  return (
    <div className="table-container">
      <table className="table">
        <thead>
          <tr>
            <th>股票代码</th>
            <th>当前价格</th>
            <th>涨跌额</th>
            <th>涨跌幅</th>
            <th>持有数量</th>
            <th>更新时间</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {displayStocks.map(stock => {
            const quantity = getHoldingQuantity(stock.symbol)
            const priceClass = getPriceClass(stock)
            const changeSign = stock.change > 0 ? '+' : ''
            
            return (
              <tr key={stock.symbol}>
                <td>
                  <span className="stock-symbol">{stock.symbol}</span>
                </td>
                <td>
                  <span className={`stock-price ${priceClass}`}>
                    ¥{stock.price.toFixed(2)}
                  </span>
                </td>
                <td>
                  <span className={priceClass}>
                    {stock.change !== 0 ? `${changeSign}${stock.change.toFixed(2)}` : '--'}
                  </span>
                </td>
                <td>
                  <span className={priceClass}>
                    {stock.changePercent !== 0 
                      ? `${changeSign}${stock.changePercent.toFixed(2)}%` 
                      : '--'}
                  </span>
                </td>
                <td>
                  <strong>{quantity}</strong>
                </td>
                <td>
                  <span className="update-time">{formatTime(stock.timestamp)}</span>
                </td>
                <td>
                  <div className="btn-group">
                    <button
                      className="btn btn-success btn-small"
                      onClick={() => onBuy(stock.symbol, stock.price)}
                    >
                      买入
                    </button>
                    {quantity > 0 && (
                      <button
                        className="btn btn-danger btn-small"
                        onClick={() => onSell(stock.symbol, stock.price)}
                      >
                        卖出
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {lastUpdate && (
        <div style={{ marginTop: '12px', textAlign: 'right', color: '#6c757d', fontSize: '13px' }}>
          最后更新: {lastUpdate.toLocaleTimeString('zh-CN')}
        </div>
      )}
    </div>
  )
}

export default StockTable
