const b = require('../../utils/business')
Page({
  data: {
    enabled: b.enabled('takedown'),
    form: { url: '', reason: '', contact: '' },
    busy: false,
    error: '',
    receipt: '',
    agreed: false,
  },
  onUnload() {
    this.closed = true
  },
  input(e) {
    const k = e.currentTarget.dataset.key
    if (Object.prototype.hasOwnProperty.call(this.data.form, k))
      this.setData({ ['form.' + k]: e.detail.value })
  },
  consent(e) {
    this.setData({ agreed: e.detail.value.includes('agree') })
  },
  async submit() {
    if (!this.data.enabled || this.data.busy) return
    const form = Object.fromEntries(Object.entries(this.data.form).map(([k, v]) => [k, v.trim()]))
    if (
      !/^https:\/\/[^\s/?#]+/i.test(form.url) ||
      form.reason.length < 5 ||
      !/^\S+@\S+\.\S+$/.test(form.contact) ||
      !this.data.agreed
    )
      return this.setData({ error: '请填写有效链接、申请理由与联系邮箱' })
    this.setData({ busy: true, error: '' })
    try {
      const r = await b.call(
        'takedown',
        'takedown-requests',
        'POST',
        { ...form, consent: true },
        false,
      )
      if (!r || !r.id) throw Error('未收到提交凭证，请重试')
      if (!this.closed)
        this.setData({ receipt: r.id, form: { url: '', reason: '', contact: '' }, agreed: false })
    } catch (e) {
      if (!this.closed) this.setData({ error: e.message })
    } finally {
      if (!this.closed) this.setData({ busy: false })
    }
  },
})
