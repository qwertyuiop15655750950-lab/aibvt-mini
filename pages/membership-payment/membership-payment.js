const pay = require('../../utils/payments')
const { session } = require('../../utils/request')
const { money } = require('../../utils/business')
const tiers = [
  { id: 'blue', name: '蓝V', rights: ['发布招募公告'] },
  { id: 'yellow', name: '黄V', rights: ['蓝V权益', '脱敏达人库浏览', '站内定向邀约'] },
  {
    id: 'red',
    name: '红V',
    rights: ['黄V权益', '招聘全功能', '高级筛选与人气达人专区', '联合活动与数据报表', '专属对接'],
  },
]
const labels = {
  PENDING: '待支付',
  PAYING: '支付处理中',
  PAID: '已支付，权益处理中',
  ACTIVE: '会员权益已生效',
  CLOSED: '订单已关闭',
  REFUNDED: '订单已退款',
}
Page({
  data: {
    tiers,
    index: 0,
    paymentsEnabled: pay.enabled(),
    loading: false,
    busy: false,
    agreed: false,
    error: '',
    message: '',
    quote: null,
    order: null,
    annualFee: '',
    deposit: '',
    total: '',
    serverEnabled: false,
  },
  onLoad(q = {}) {
    const index = tiers.findIndex((t) => t.id === q.tier)
    this.setData({ index: index < 0 ? 0 : index })
  },
  onShow() {
    const token = session().token
    if (token !== this.token) {
      this.run = (this.run || 0) + 1
      this.token = token
      this.intent = null
      this.setData({
        quote: null,
        order: null,
        agreed: false,
        error: '',
        message: '',
        serverEnabled: false,
        busy: false,
        loading: false,
      })
    }
    if (!this.data.paymentsEnabled) return
    // On return from cashier, pay() itself queries; avoid concurrent duplicate requests.
    if (this.data.busy) return
    if (this.data.order) return this.checkStatus()
    return this.loadQuote()
  },
  onUnload() {
    this.closed = true
    this.run = (this.run || 0) + 1
  },
  active(token = this.token) {
    return !this.closed && !!token && token === this.token && token === session().token
  },
  choose(e) {
    if (this.data.busy || this.data.loading || this.data.order) return
    const index = Number(e.currentTarget.dataset.index)
    if (!tiers[index]) return
    this.run = (this.run || 0) + 1
    this.intent = null
    this.setData({ index, quote: null, agreed: false, error: '', message: '' })
    if (this.data.paymentsEnabled) return this.loadQuote()
  },
  consent(e) {
    this.setData({ agreed: e.detail.value.includes('agree') })
  },
  async loadQuote() {
    if (!this.data.paymentsEnabled) return
    if (!this.token) return this.setData({ error: '请先登录，再获取会员开通信息' })
    if (this.data.busy || this.data.order) return
    const token = this.token,
      run = (this.run = (this.run || 0) + 1),
      tier = tiers[this.data.index].id
    this.setData({ loading: true, error: '', quote: null, agreed: false, serverEnabled: false })
    try {
      const config = await pay.catalog()
      if (!this.active(token) || run !== this.run) return
      if (!config || config.enabled !== true) throw Error('微信支付尚未开放，请等待平台通知')
      if (config.currentOrder) {
        const pending = config.currentOrder,
          index = tiers.findIndex((t) => t.id === pending.tier)
        if (!pay.validId(pending.id) || index < 0) throw Error('现有支付订单暂不可用，请联系平台')
        this.setData({
          index,
          order: { id: pending.id, status: 'PAYING', statusLabel: '正在查询历史订单' },
        })
        await this.queryOrder()
        return
      }
      const q = await pay.quote(tier)
      if (!this.active(token) || run !== this.run) return
      this.intent = null
      this.setData({
        serverEnabled: true,
        quote: q,
        annualFee: money(q.annualFeeCents),
        deposit: money(q.depositCents),
        total: money(q.totalCents),
      })
    } catch (e) {
      if (this.active(token) && run === this.run) this.setData({ error: e.message })
    } finally {
      if (this.active(token) && run === this.run) this.setData({ loading: false })
    }
  },
  async pay() {
    const d = this.data,
      q = d.quote,
      token = this.token
    if (
      !d.paymentsEnabled ||
      !d.serverEnabled ||
      !d.agreed ||
      d.busy ||
      d.loading ||
      d.order ||
      !q ||
      !this.active(token)
    )
      return
    if (Date.parse(q.expiresAt) <= Date.now())
      return this.setData({ quote: null, agreed: false, error: '报价已过期，请刷新开通信息' })
    // Reuse the same idempotency key on transport failure; a timeout must not create a second order.
    if (!this.intent)
      this.intent = 'member_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2)
    this.setData({ busy: true, error: '', message: '' })
    try {
      const r = await pay.prepay(q, this.intent)
      if (!this.active(token)) return
      if (!r || !pay.validId(r.id)) throw Error('未收到有效的支付订单，请重试')
      this.setData({
        order: { id: r.id, status: 'PENDING', statusLabel: '待支付' },
        message: '订单已创建',
      })
      // Never interpret an SDK callback as activation. Only the authenticated status endpoint can do so.
      try {
        await pay.invoke(r.paymentParams)
      } catch (e) {
        if (this.active(token)) this.setData({ message: e.message })
      }
      if (this.active(token)) await this.queryOrder()
    } catch (e) {
      if (this.active(token)) this.setData({ error: e.message })
    } finally {
      if (this.active(token)) this.setData({ busy: false })
    }
  },
  async newOrder() {
    if (
      this.data.busy ||
      this.data.loading ||
      !this.active() ||
      !this.data.order ||
      !['CLOSED', 'REFUNDED'].includes(this.data.order.status)
    )
      return
    this.intent = null
    this.setData({
      order: null,
      quote: null,
      agreed: false,
      serverEnabled: false,
      error: '',
      message: '',
    })
    return this.loadQuote()
  },
  async continuePay() {
    const d = this.data,
      token = this.token
    if (
      !d.paymentsEnabled ||
      d.busy ||
      !d.order ||
      d.order.status !== 'PENDING' ||
      !this.active(token)
    )
      return
    const id = d.order.id
    this.setData({ busy: true, error: '', message: '' })
    try {
      const r = await pay.resume(id)
      if (!this.active(token)) return
      if (!r || r.id !== id) throw Error('支付订单不一致，请重新查询')
      try {
        await pay.invoke(r.paymentParams)
      } catch (e) {
        if (this.active(token)) this.setData({ message: e.message })
      }
      if (this.active(token)) await this.queryOrder()
    } catch (e) {
      if (this.active(token)) this.setData({ error: e.message })
    } finally {
      if (this.active(token)) this.setData({ busy: false })
    }
  },
  async queryOrder() {
    const token = this.token,
      id = this.data.order && this.data.order.id
    if (!id || !this.active(token)) return
    const r = await pay.status(id)
    if (!this.active(token) || !this.data.order || this.data.order.id !== id) return
    if (!r || r.id !== id || !Object.prototype.hasOwnProperty.call(labels, r.status))
      throw Error('订单状态暂不可用，请稍后查询')
    const active = r.status === 'ACTIVE' && r.membershipActive === true
    this.setData({
      order: {
        id,
        status: r.status,
        statusLabel: r.status === 'ACTIVE' && !active ? '已支付，权益确认中' : labels[r.status],
      },
      message: active
        ? '会员权益已生效，请到身份与工作台查看'
        : r.status === 'PAID'
          ? '平台已确认支付，正在处理会员权益'
          : this.data.message,
    })
  },
  async checkStatus() {
    if (this.data.busy || !this.data.order || !this.active()) return
    const token = this.token
    this.setData({ busy: true, error: '' })
    try {
      await this.queryOrder()
    } catch (e) {
      if (this.active(token)) this.setData({ error: e.message })
    } finally {
      if (this.active(token)) this.setData({ busy: false })
    }
  },
})
