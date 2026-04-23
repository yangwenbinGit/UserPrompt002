function WebSocketStatus({ status }) {
  const getStatusText = () => {
    switch (status) {
      case 'connected':
        return '已连接'
      case 'connecting':
        return '连接中'
      case 'reconnecting':
        return '重连中...'
      case 'disconnected':
      default:
        return '已断开'
    }
  }

  return (
    <div className={`ws-status ${status}`}>
      <span className={`status-dot ${status}`}></span>
      <span>{getStatusText()}</span>
    </div>
  )
}

export default WebSocketStatus
