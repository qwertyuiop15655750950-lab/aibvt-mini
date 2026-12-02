const configs = require('../../utils/workflows')
const b = require('../../utils/business')
const { request } = require('../../utils/request')
const statuses = {
  pending: '待处理',
  accepted: '已接单',
  executing: '执行中',
  submitted: '待验收',
  approved: '已验收',
  returned: '待补交',
  settled: '已结算',
  confirmed: '已确认',
  invited: '待确认面试',
  rejected: '未通过',
}
Page({
  data: {
    config: null,
    enabled: false,
    allowed: false,
    loading: false,
    busy: false,
    error: '',
    message: '',
    items: [],
    form: {},
    jobId: '',
    actionNote: '',
  },
  onLoad(q = {}) {
    this.mode = q.mode
    this.config = configs[this.mode]
    if (!this.config) {
      this.setData({ error: '业务入口无效' })
      return
    }
    const form = {}
    for (const f of this.config.fields || []) form[f.key] = ''
    if (q.jobId) form.jobId = q.jobId
    this.setData({
      config: this.config,
      enabled: b.enabled(this.config.feature),
      form,
      jobId: q.jobId || '',
    })
    wx.setNavigationBarTitle({ title: this.config.title })
  },
  onShow() {
    return this.load()
  },
  onUnload() {
    this.closed = true
    this.run = (this.run || 0) + 1
  },
  input(e) {
    const key = e.currentTarget.dataset.key
    if ((this.config.fields || []).some((f) => f.key === key))
      this.setData({ ['form.' + key]: e.detail.value })
  },
  onNote(e) {
    this.setData({ actionNote: e.detail.value })
  },
  async load() {
    if (!this.config) return
    const run = (this.run = (this.run || 0) + 1)
    this.token = b.session().token
    this.setData({ items: [], error: '', allowed: false, loading: this.data.enabled })
    if (!this.data.enabled) return
    const current = () => !this.closed && run === this.run && this.token === b.session().token
    try {
      const me = await request('me', 'GET', {}, true)
      if (!current()) return
      const isAdmin = ['admin', 'super_admin'].includes(me.role)
      if (!isAdmin && !this.config.roles.includes(me.memberType))
        throw Error('当前身份无法访问该业务')
      if (this.config.roles.every((r) => ['admin', 'super_admin'].includes(r)) && !isAdmin)
        throw Error('仅平台管理员可访问')
      const r = await b.call(this.config.feature, this.config.path)
      if (!current()) return
      // Only use the endpoint's explicit capabilities; a client switch never grants rights.
      if (r.allowed !== true) throw Error('此账号尚未获得该业务权限')
      const items = (r.items || []).map((x) => ({
        id: x.id,
        version: x.version,
        title: x.title || x.month || '业务记录',
        statusLabel: statuses[x.status] || '状态待确认',
        summary: x.summary || '',
        actions: (this.config.actions || []).filter((a) => (x.allowedActions || []).includes(a.id)),
      }))
      this.setData({ allowed: r.canCreate === true, items })
    } catch (e) {
      if (current()) this.setData({ error: e.message })
    } finally {
      if (current()) this.setData({ loading: false })
    }
  },
  async submit() {
    if (!this.data.enabled || !this.data.allowed || this.data.busy) return
    const form = Object.fromEntries(
      Object.entries(this.data.form).map(([k, v]) => [k, String(v).trim()]),
    )
    if (!Object.values(form).some(Boolean)) return this.setData({ error: '请先填写资料' })
    return this.mutate('POST', form)
  },
  async action(e) {
    if (!this.data.enabled || this.data.busy) return
    const row = this.data.items.find((x) => x.id === e.currentTarget.dataset.id),
      action = e.currentTarget.dataset.action
    if (!row || !row.actions.some((a) => a.id === action)) return
    // File uploads, bulk activation and final financial actions require dedicated backend flows.
    if (['view', 'submit', 'import', 'activate', 'assess', 'attendance'].includes(action))
      return this.setData({ message: '此操作的专用接口尚未开放，请等待平台通知' })
    if (
      !this.data.actionNote.trim() &&
      ['return', 'dispute', 'invite_interview', 'reject'].includes(action)
    )
      return this.setData({ error: '请先填写处理说明或面试时间地点' })
    wx.showModal({
      title: '确认操作',
      content:
        '确认对「' +
        row.title +
        '」执行「' +
        row.actions.find((a) => a.id === action).label +
        '」？',
      success: (r) => {
        if (r.confirm)
          return this.mutate('PATCH', {
            id: row.id,
            version: row.version,
            action,
            note: this.data.actionNote.trim(),
          })
      },
    })
  },
  async mutate(method, payload) {
    const token = b.session().token
    if (!token || token !== this.token) return
    this.setData({ busy: true, error: '', message: '' })
    try {
      await b.call(this.config.feature, this.config.path, method, payload)
      if (this.closed || token !== b.session().token) return
      await this.load()
      this.setData({ message: '平台已保存', actionNote: '' })
    } catch (e) {
      if (!this.closed && token === b.session().token) this.setData({ error: e.message })
    } finally {
      if (!this.closed) this.setData({ busy: false })
    }
  },
})
