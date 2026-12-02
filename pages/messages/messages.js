const { session, request } = require('../../utils/request')
const STATUS = { pending: '待审核', approved: '已通过', rejected: '已拒绝', needs_info: '待补资料' }
const TYPE = { creator: '老师身份', merchant: '企业身份', agent: '代理商身份' }

Page({
  data: {
    tab: 'all',
    items: [],
    visibleItems: [],
    loading: false,
    error: '',
    readError: '',
    marking: false,
  },
  onShow() {
    return this.load()
  },
  onUnload() {
    this.run++
  },
  async load() {
    const run = (this.run = (this.run || 0) + 1)
    this.token = session().token
    this.setData({
      loading: !!this.token,
      items: [],
      visibleItems: [],
      marking: false,
      readError: '',
      error: this.token ? '' : '登录后查看审核与报名进度',
    })
    if (!this.token) return
    try {
      const me = await request('messages', 'GET', {}, true)
      if (run !== this.run) return
      const items = []
      if (me.verification)
        items.push({
          ...me.verification,
          type: 'verification',
          title: `${TYPE[me.verification.memberType] || '身份'}${STATUS[me.verification.status] || '状态更新'}`,
          meta: me.verification.note || '审核结果已同步至身份与工作台',
          status: STATUS[me.verification.status] || '待确认',
          url: '/pages/roles/roles',
        })
      for (const application of me.applications || [])
        items.push({
          ...application,
          type: 'application',
          title: `${application.city || ''}${application.track || ''}报名${STATUS[application.status] || '状态更新'}`,
          meta: application.reviewNote || '报名状态已由后台同步',
          status: STATUS[application.status] || '待确认',
          url: '/pages/mine/mine',
          switchTab: true,
        })
      this.setData({ loading: false, items })
      this.applyTab()
    } catch (error) {
      if (run === this.run) this.setData({ loading: false, error: error.message || '消息加载失败' })
    }
  },
  tab(e) {
    this.setData({ tab: e.currentTarget.dataset.tab })
    this.applyTab()
  },
  applyTab() {
    this.setData({
      visibleItems:
        this.data.tab === 'all'
          ? this.data.items
          : this.data.items.filter((item) => item.type === this.data.tab),
    })
  },
  async open(e) {
    const item = this.data.visibleItems[e.currentTarget.dataset.index]
    if (!item || this.data.marking) return
    if (!this.token || this.token !== session().token) return this.load()
    const run = this.run
    this.setData({ marking: true, readError: '' })
    try {
      if (!item.read)
        await request(
          'messages',
          'PATCH',
          { messageId: item.messageId, version: item.version },
          true,
        )
      if (run !== this.run) return
      this.setData({
        items: this.data.items.map((row) =>
          row.messageId === item.messageId ? { ...row, read: true } : row,
        ),
      })
      this.applyTab()
      if (item.switchTab) wx.switchTab({ url: item.url })
      else wx.navigateTo({ url: item.url })
    } catch (error) {
      if (run === this.run) this.setData({ readError: error.message + '；请重新点击或刷新' })
    } finally {
      if (run === this.run) this.setData({ marking: false })
    }
  },
  retry() {
    this.load()
  },
})
