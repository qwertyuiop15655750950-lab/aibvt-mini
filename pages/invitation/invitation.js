const b = require('../../utils/business')
const { request } = require('../../utils/request')
Page({
  data: {
    enabled: b.enabled('invitations'),
    id: '',
    name: '',
    recruits: [],
    recruitIndex: 0,
    note: '',
    myInvites: [],
    checking: false,
    canInvite: false,
    error: '',
    submitting: false,
  },
  onLoad(q = {}) {
    this.setData({ id: q.id || '', name: q.name || '' })
  },
  onShow() {
    return this.load()
  },
  onUnload() {
    this.closed = true
    this.run = (this.run || 0) + 1
  },
  async load() {
    const run = (this.run = (this.run || 0) + 1)
    this.token = b.session().token
    this.setData({
      myInvites: [],
      recruits: [],
      canInvite: false,
      error: '',
      checking: this.data.enabled,
    })
    if (!this.data.enabled) return
    try {
      const r = await b.call('invitations', 'invitations')
      if (this.closed || run !== this.run || this.token !== b.session().token) return
      this.setData({
        myInvites: r.items || [],
        recruits: r.recruits || [],
        canInvite: r.canCreate === true,
      })
    } catch (e) {
      if (!this.closed && run === this.run) this.setData({ error: e.message })
    } finally {
      if (!this.closed && run === this.run) this.setData({ checking: false })
    }
  },
  pickRecruit(e) {
    this.setData({ recruitIndex: Number(e.detail.value) })
  },
  onNote(e) {
    this.setData({ note: e.detail.value })
  },
  async submit() {
    if (!this.data.enabled || !this.data.canInvite || this.data.submitting) return
    const r = this.data.recruits[this.data.recruitIndex],
      note = this.data.note.trim()
    if (!this.data.id || !r) return this.setData({ error: '请选择达人并关联自己的招募' })
    if (/1\d{10}|[\w.+-]+@[\w.-]+\.[a-z]+|微信|手机号|电话|wechat|weixin/i.test(note))
      return this.setData({ error: '请通过站内沟通，不在邀约中填写联系方式' })
    this.setData({ submitting: true, error: '' })
    try {
      const out = await b.call('invitations', 'invitations', 'POST', {
        influencerId: this.data.id,
        recruitId: r.id,
        note,
      })
      if (!out || !out.id) throw Error('未收到邀约凭证')
      if (this.closed || this.token !== b.session().token) return
      this.setData({ note: '' })
      await this.load()
    } catch (e) {
      if (!this.closed) this.setData({ error: e.message })
    } finally {
      if (!this.closed) this.setData({ submitting: false })
    }
  },
})
