# 股票行情模拟系统

一个基于 FastAPI + React + PostgreSQL + Redis 的实时股票行情模拟和交易系统。

## 功能特性

### 实时行情模块
- **后台价格生成**：每 2 秒随机生成 10 只股票的价格变化（±2% 范围内）
- **Redis Pub/Sub**：价格更新发布到 Redis 频道，WebSocket 服务订阅并广播
- **10 只股票**：`AAPL`, `GOOGL`, `MSFT`, `AMZN`, `TSLA`, `META`, `NVDA`, `JPM`, `V`, `WMT`
- **实时推送**：WebSocket 实时推送到前端，涨跌颜色标记（绿色上涨/红色下跌）

### 模拟交易模块
- **用户账户**：每个用户初始资金 100,000 元
- **买入股票**：校验余额、使用悲观锁防止并发超扣、数据库事务
- **卖出股票**：校验持仓数量、更新余额和持仓
- **并发控制**：使用 `SELECT ... FOR UPDATE` 悲观锁防止余额超扣和持仓超卖
- **订单历史**：分页查询订单记录，按时间倒序
- **业务错误码**：`INSUFFICIENT_BALANCE`, `INSUFFICIENT_QUANTITY`, `INVALID_QUANTITY`, `INVALID_SYMBOL`

### 前端界面
- **登录/注册**：JWT 认证
- **行情看板** (`/dashboard`)：
  - WebSocket 连接状态显示
  - 实时股票价格表格（涨跌额、涨跌幅、更新时间）
  - 每行买入按钮，有持仓时显示卖出按钮
  - 交易弹窗：输入数量、实时计算金额
- **账户中心** (`/account`)：
  - 余额显示
  - 持仓表格
  - 订单历史（分页）
- **WebSocket 重连**：指数退避重连机制（1s → 2s → 4s... 最大 30s）
- **通知系统**：交易成功/失败提示

## 技术栈

| 组件 | 技术 |
|------|------|
| 后端框架 | FastAPI |
| 数据库 | PostgreSQL + SQLAlchemy |
| 缓存/消息 | Redis（价格存储 + Pub/Sub） |
| 认证 | JWT（python-jose） |
| 前端框架 | React 18 |
| 构建工具 | Vite |
| 路由 | React Router |
| 容器化 | Docker + Docker Compose |

## 快速开始

### 方式一：Docker Compose（推荐）

1. 确保已安装 Docker 和 Docker Compose

2. 在项目根目录执行：
```bash
docker-compose up -d --build
```

3. 访问服务：
- **前端页面**：http://localhost:3000
- **后端 API 文档**：http://localhost:8000/docs
- **后端 OpenAPI JSON**：http://localhost:8000/openapi.json

4. 停止服务：
```bash
docker-compose down
```

5. 停止服务并清除数据卷：
```bash
docker-compose down -v
```

### 方式二：本地开发

#### 前置要求
- Python 3.11+
- Node.js 18+
- PostgreSQL 15+
- Redis 7+

#### 后端启动

```bash
cd backend

# 创建虚拟环境
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate

# 安装依赖
pip install -r requirements.txt

# 设置环境变量（根据实际情况修改）
export DATABASE_URL="postgresql://user:password@localhost:5432/trading"
export REDIS_URL="redis://localhost:6379/0"
export SECRET_KEY="your-secret-key"

# 启动服务
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

#### 前端启动

```bash
cd frontend

# 安装依赖
npm install

# 启动开发服务器
npm run dev

# 访问 http://localhost:3000
```

## API 文档

### 认证接口

#### 注册用户
```
POST /api/register
Content-Type: application/x-www-form-urlencoded

username=myuser&password=mypass
```

**响应**：
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer",
  "user_id": 1,
  "username": "myuser"
}
```

#### 登录
```
POST /api/login
Content-Type: application/x-www-form-urlencoded

username=myuser&password=mypass
```

响应同上。

---

### 交易接口（需要 JWT 认证）

请求头需包含：`Authorization: Bearer <access_token>`

#### 买入股票
```
POST /api/trade/buy
Content-Type: application/json

{
  "symbol": "AAPL",
  "quantity": 10
}
```

**成功响应**：
```json
{
  "success": true,
  "message": "成功买入 10 股 AAPL，价格 ¥102.50",
  "order_id": 1
}
```

**失败响应**：
```json
{
  "success": false,
  "message": "余额不足。需要: ¥1025.00, 可用: ¥1000.00",
  "error_code": "INSUFFICIENT_BALANCE"
}
```

**错误码**：
| 错误码 | 说明 |
|--------|------|
| `INSUFFICIENT_BALANCE` | 余额不足 |
| `INSUFFICIENT_QUANTITY` | 持仓数量不足 |
| `INVALID_QUANTITY` | 数量无效（必须大于 0） |
| `INVALID_SYMBOL` | 无效的股票代码 |

#### 卖出股票
```
POST /api/trade/sell
Content-Type: application/json

{
  "symbol": "AAPL",
  "quantity": 5
}
```

响应同上。

---

### 账户接口

#### 获取账户信息
```
GET /api/account
```

**响应**：
```json
{
  "balance": 99000.0,
  "holdings": [
    {
      "symbol": "AAPL",
      "quantity": 10
    },
    {
      "symbol": "GOOGL",
      "quantity": 5
    }
  ]
}
```

#### 获取订单历史
```
GET /api/orders?page=1&page_size=10
```

**响应**：
```json
{
  "total": 15,
  "page": 1,
  "page_size": 10,
  "orders": [
    {
      "id": 1,
      "symbol": "AAPL",
      "order_type": "buy",
      "price": 100.0,
      "quantity": 10,
      "status": "filled",
      "created_at": "2026-04-23T10:30:00"
    }
  ]
}
```

---

### 行情接口

#### 获取所有股票当前价格
```
GET /api/stocks
```

**响应**：
```json
[
  {
    "symbol": "AAPL",
    "price": 102.5
  },
  {
    "symbol": "GOOGL",
    "price": 150.25
  }
]
```

---

### WebSocket

**连接地址**：
```
ws://localhost:8000/ws
```

**消息格式（服务器推送）**：
```json
{
  "symbol": "AAPL",
  "price": 102.5,
  "change": 2.5,
  "change_percent": 2.5,
  "timestamp": "2026-04-23T10:30:00"
}
```

## 运行测试

后端单元测试：

```bash
cd backend

# 运行所有测试
pytest tests/test_trade.py -v

# 或运行特定测试
pytest tests/test_trade.py::test_buy_success -v
```

**测试用例**：
| 测试函数 | 说明 |
|----------|------|
| `test_buy_success` | 测试买入成功流程 |
| `test_buy_insufficient_balance` | 测试余额不足时的拒绝 |
| `test_concurrent_buy_locking` | 测试并发买入时的锁有效性 |
| `test_sell_success` | 测试卖出成功流程 |
| `test_sell_insufficient_quantity` | 测试持仓不足时的拒绝 |
| `test_get_account` | 测试获取账户信息 |
| `test_get_orders` | 测试获取订单列表 |

## 项目结构

```
.
├── backend/                    # 后端项目
│   ├── app/
│   │   ├── api/
│   │   │   ├── trade.py        # 买入/卖出交易接口
│   │   │   └── account.py      # 账户/订单查询接口
│   │   ├── services/
│   │   │   ├── price_generator.py  # 后台价格生成器
│   │   │   └── websocket_manager.py # WebSocket 连接管理
│   │   ├── main.py             # 应用入口
│   │   ├── models.py           # 数据模型
│   │   ├── dependencies.py     # 依赖注入/JWT认证
│   │   └── config.py           # 配置
│   ├── tests/
│   │   └── test_trade.py       # 单元测试
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/                   # 前端项目
│   ├── src/
│   │   ├── pages/
│   │   │   ├── Dashboard.jsx   # 行情看板页面
│   │   │   └── Account.jsx     # 账户中心页面
│   │   ├── components/
│   │   │   ├── StockTable.jsx  # 股票表格组件
│   │   │   ├── TradeModal.jsx  # 交易弹窗组件
│   │   │   └── WebSocketStatus.jsx # 连接状态组件
│   │   ├── hooks/
│   │   │   └── useWebSocket.js # WebSocket 自定义 Hook
│   │   ├── api/
│   │   │   └── trade.js        # API 封装
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── package.json
│   ├── vite.config.js
│   └── Dockerfile
├── docker-compose.yml
└── README.md
```

## 并发控制说明

系统使用 **悲观锁（Pessimistic Locking）** 处理并发交易请求：

### 买入流程
1. 使用 `SELECT ... FOR UPDATE` 锁定用户行
2. 检查余额是否足够
3. 如果足够，扣除余额
4. 锁定持仓行（如果存在）
5. 更新持仓数量（或创建新持仓）
6. 创建订单记录
7. 提交事务（释放锁）

### 卖出流程
1. 使用 `SELECT ... FOR UPDATE` 锁定持仓行
2. 检查持仓数量是否足够
3. 锁定用户行
4. 增加余额
5. 更新持仓数量（数量为 0 时删除）
6. 创建订单记录
7. 提交事务（释放锁）

这确保了同一用户的多个并发请求按顺序执行，不会出现：
- 余额超扣（余额为负）
- 持仓超卖（持仓为负）
- 数据不一致

## WebSocket 重连机制

前端实现了指数退避的自动重连：

- 首次断开后 **1 秒** 尝试重连
- 失败后延迟翻倍（2s → 4s → 8s → ...）
- 最大延迟 **30 秒**
- 连接成功后重置重试计数

## 环境变量

| 变量名 | 默认值 | 说明 |
|--------|--------|------|
| `DATABASE_URL` | `postgresql://user:password@db:5432/trading` | PostgreSQL 连接地址 |
| `REDIS_URL` | `redis://redis:6379/0` | Redis 连接地址 |
| `SECRET_KEY` | `your-secret-key...` | JWT 签名密钥（生产环境必须修改） |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `30` | Token 过期时间（分钟） |
| `INITIAL_BALANCE` | `100000.0` | 用户初始资金 |
| `DEFAULT_STOCK_PRICE` | `100.0` | 股票默认价格 |
| `PRICE_UPDATE_INTERVAL` | `2` | 价格更新间隔（秒） |

## 股票池

| 代码 | 公司 |
|------|------|
| AAPL | 苹果公司 |
| GOOGL | Alphabet |
| MSFT | 微软 |
| AMZN | 亚马逊 |
| TSLA | 特斯拉 |
| META | Meta Platforms |
| NVDA | 英伟达 |
| JPM | 摩根大通 |
| V | Visa |
| WMT | 沃尔玛 |

## 许可证

MIT License
