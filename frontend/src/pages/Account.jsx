import { useState, useEffect, useContext } from 'react'
import { AuthContext } from '../App'
import tradeAPI from '../api/trade'

function formatDate(dateString) {
  const date = new Date(dateString)
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

function Account({ accountData }) {
  const { token } = useContext(AuthContext)
  
  const [account, setAccount] = useState(null)
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const pageSize = 10

  const loadAccount = async () => {
    try {
      const data = await tradeAPI.getAccount()
      setAccount(data)
    } catch (error) {
      console.error('Failed to load account:', error)
    }
  }

  const loadOrders = async (p = page) => {
    try {
      const data = await tradeAPI.getOrders(p, pageSize)
      setOrders(data.orders)
      setTotal(data.total)
      setPage(data.page)
    } catch (error) {
      console.error('Failed to load orders:', error)
    }
  }

  useEffect(() => {
    tradeAPI.setToken(token)
    const loadAll = async () => {
      setLoading(true)
      await Promise.all([loadAccount(), loadOrders(1)])
      setLoading(false)
    }
    loadAll()
  }, [token])

  useEffect(() => {
    if (accountData) {
      setAccount(accountData)
    }
  }, [accountData])

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= Math.ceil(total / pageSize)) {
      loadOrders(newPage)
    }
  }

  const totalPages = Math.ceil(total / pageSize)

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
      <div className="card balance-card">
        <h2 className="card-title">账户概览</h2>
        <div className="balance-display">
          可用余额: ¥{account?.balance?.toLocaleString('zh-CN', { 
            minimumFractionDigits: 2, 
            maximumFractionDigits: 2 
          }) || '0.00'}
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">持仓明细</h2>
        {account?.holdings?.length > 0 ? (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>股票代码</th>
                  <th>持有数量</th>
                </tr>
              </thead>
              <tbody>
                {account.holdings.map(holding => (
                  <tr key={holding.symbol}>
                    <td>
                      <span className="stock-symbol">{holding.symbol}</span>
                    </td>
                    <td>
                      <strong>{holding.quantity}</strong> 股
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <div className="empty-state-icon">📊</div>
            <div>暂无持仓</div>
          </div>
        )}
      </div>

      <div className="card">
        <h2 className="card-title">最近订单</h2>
        {orders.length > 0 ? (
          <>
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>订单ID</th>
                    <th>股票代码</th>
                    <th>类型</th>
                    <th>价格</th>
                    <th>数量</th>
                    <th>状态</th>
                    <th>时间</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map(order => (
                    <tr key={order.id}>
                      <td>#{order.id}</td>
                      <td>
                        <span className="stock-symbol">{order.symbol}</span>
                      </td>
                      <td>
                        <span className={`order-type order-type-${order.order_type}`}>
                          {order.order_type === 'buy' ? '买入' : '卖出'}
                        </span>
                      </td>
                      <td>¥{order.price.toFixed(2)}</td>
                      <td>{order.quantity}</td>
                      <td>
                        {order.status === 'filled' ? '已成交' : order.status}
                      </td>
                      <td>{formatDate(order.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            
            {totalPages > 1 && (
              <div className="pagination">
                <button
                  className="btn btn-outline"
                  onClick={() => handlePageChange(page - 1)}
                  disabled={page <= 1}
                >
                  上一页
                </button>
                <span>
                  第 {page} 页 / 共 {totalPages} 页 (共 {total} 条)
                </span>
                <button
                  className="btn btn-outline"
                  onClick={() => handlePageChange(page + 1)}
                  disabled={page >= totalPages}
                >
                  下一页
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="empty-state">
            <div className="empty-state-icon">📋</div>
            <div>暂无订单记录</div>
          </div>
        )}
      </div>
    </div>
  )
}

export default Account
