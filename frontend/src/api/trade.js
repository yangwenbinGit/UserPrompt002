const API_BASE = '/api'

class TradeAPI {
  constructor() {
    this.token = null
  }

  setToken(token) {
    this.token = token
  }

  getHeaders() {
    const headers = {
      'Content-Type': 'application/json',
    }
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`
    }
    return headers
  }

  async request(endpoint, options = {}) {
    const url = `${API_BASE}${endpoint}`
    const response = await fetch(url, {
      ...options,
      headers: {
        ...this.getHeaders(),
        ...options.headers,
      },
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      const message = error.detail?.message || error.detail || error.message || `HTTP ${response.status}`
      throw new Error(message)
    }

    return response.json()
  }

  async register(username, password) {
    const formData = new URLSearchParams()
    formData.append('username', username)
    formData.append('password', password)

    const response = await fetch(`${API_BASE}/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: formData,
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(error.detail || '注册失败')
    }

    return response.json()
  }

  async login(username, password) {
    const formData = new URLSearchParams()
    formData.append('username', username)
    formData.append('password', password)

    const response = await fetch(`${API_BASE}/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: formData,
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(error.detail || '登录失败')
    }

    return response.json()
  }

  async buy(symbol, quantity) {
    return this.request('/trade/buy', {
      method: 'POST',
      body: JSON.stringify({ symbol, quantity }),
    })
  }

  async sell(symbol, quantity) {
    return this.request('/trade/sell', {
      method: 'POST',
      body: JSON.stringify({ symbol, quantity }),
    })
  }

  async getAccount() {
    return this.request('/account', {
      method: 'GET',
    })
  }

  async getOrders(page = 1, pageSize = 10) {
    return this.request(`/orders?page=${page}&page_size=${pageSize}`, {
      method: 'GET',
    })
  }

  async getStocks() {
    return this.request('/stocks', {
      method: 'GET',
    })
  }
}

export default new TradeAPI()
