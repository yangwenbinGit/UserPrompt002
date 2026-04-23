import { BrowserRouter as Router, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom'
import { useState, useEffect, createContext, useContext } from 'react'
import Dashboard from './pages/Dashboard'
import Account from './pages/Account'
import WebSocketStatus from './components/WebSocketStatus'
import useWebSocket from './hooks/useWebSocket'
import tradeAPI from './api/trade'

const AuthContext = createContext(null)
const WebSocketContext = createContext(null)

function LoginPage({ onLogin, onSwitchToRegister }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const data = await tradeAPI.login(username, password)
      onLogin(data.access_token, data.username || username)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h2>欢迎回来</h2>
        <p className="auth-subtitle">登录您的交易账户</p>
        
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">用户名</label>
            <input
              type="text"
              className="form-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">密码</label>
            <input
              type="password"
              className="form-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              required
            />
          </div>
          {error && <div className="error-text">{error}</div>}
          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', padding: '14px', fontSize: '16px', marginTop: '8px' }}
            disabled={loading}
          >
            {loading ? '登录中...' : '登录'}
          </button>
        </form>
        <div className="auth-switch">
          <span>还没有账户？</span>
          <button onClick={onSwitchToRegister}>立即注册</button>
        </div>
      </div>
    </div>
  )
}

function RegisterPage({ onRegister, onSwitchToLogin }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const data = await tradeAPI.register(username, password)
      onRegister(data.access_token, data.username || username)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h2>创建账户</h2>
        <p className="auth-subtitle">注册新账户开始交易</p>
        
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">用户名</label>
            <input
              type="text"
              className="form-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">密码</label>
            <input
              type="password"
              className="form-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              required
            />
          </div>
          {error && <div className="error-text">{error}</div>}
          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', padding: '14px', fontSize: '16px', marginTop: '8px' }}
            disabled={loading}
          >
            {loading ? '注册中...' : '注册'}
          </button>
        </form>
        <div className="auth-switch">
          <span>已有账户？</span>
          <button onClick={onSwitchToLogin}>立即登录</button>
        </div>
      </div>
    </div>
  )
}

function NavLink({ to, children }) {
  const location = useLocation()
  const isActive = location.pathname === to
  
  return (
    <Link
      to={to}
      className={isActive ? 'active' : ''}
    >
      {children}
    </Link>
  )
}

function Layout({ children, username, onLogout, wsStatus }) {
  return (
    <div>
      <header className="header">
        <div className="header-content">
          <div className="flex-between">
            <h1>📈 股票行情模拟系统</h1>
            <div className="header-right">
              <WebSocketStatus status={wsStatus} />
              <span className="username">👤 {username}</span>
              <button className="btn btn-secondary btn-small" onClick={onLogout}>
                退出
              </button>
            </div>
          </div>
          <nav className="nav">
            <NavLink to="/dashboard">行情看板</NavLink>
            <NavLink to="/account">账户中心</NavLink>
          </nav>
        </div>
      </header>

      <main className="container">
        {children}
      </main>
    </div>
  )
}

function AuthWrapper({ children }) {
  const auth = useContext(AuthContext)
  if (!auth.token) {
    return <Navigate to="/login" />
  }
  return children
}

function App() {
  const [auth, setAuth] = useState(() => {
    const token = localStorage.getItem('token')
    const username = localStorage.getItem('username')
    return token ? { token, username } : { token: null, username: null }
  })

  const [isLogin, setIsLogin] = useState(true)
  const { status, stockPrices, lastUpdate } = useWebSocket(auth.token)
  const [accountData, setAccountData] = useState(null)

  const handleLogin = (token, username) => {
    localStorage.setItem('token', token)
    localStorage.setItem('username', username)
    setAuth({ token, username })
  }

  const handleLogout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('username')
    setAuth({ token: null, username: null })
    setAccountData(null)
  }

  const handleDataUpdate = (data) => {
    setAccountData(data)
  }

  if (!auth.token) {
    return (
      <div>
        {isLogin ? (
          <LoginPage
            onLogin={handleLogin}
            onSwitchToRegister={() => setIsLogin(false)}
          />
        ) : (
          <RegisterPage
            onRegister={handleLogin}
            onSwitchToLogin={() => setIsLogin(true)}
          />
        )}
      </div>
    )
  }

  tradeAPI.setToken(auth.token)

  return (
    <AuthContext.Provider value={auth}>
      <WebSocketContext.Provider value={{ status, stockPrices, lastUpdate }}>
        <Router>
          <Layout
            username={auth.username}
            onLogout={handleLogout}
            wsStatus={status}
          >
            <Routes>
              <Route path="/" element={<Navigate to="/dashboard" />} />
              <Route path="/login" element={<Navigate to="/dashboard" />} />
              <Route path="/dashboard" element={
                <AuthWrapper>
                  <Dashboard onDataUpdate={handleDataUpdate} />
                </AuthWrapper>
              } />
              <Route path="/account" element={
                <AuthWrapper>
                  <Account accountData={accountData} />
                </AuthWrapper>
              } />
            </Routes>
          </Layout>
        </Router>
      </WebSocketContext.Provider>
    </AuthContext.Provider>
  )
}

export default App
export { AuthContext, WebSocketContext }
