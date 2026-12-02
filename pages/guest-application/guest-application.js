const b = require('../../utils/business')
Page({
  data: {
    enabled: b.enabled('guestApplication'),
    form: {
      name: '',
      school: '',
      city: '',
      track: '',
      accountName: '',
      accountUrl: '',
      phone: '',
      email: '',
    },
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
      !form.name ||
      !form.school ||
      !form.city ||
      !form.accountName ||
      !['美业', '美妆', '旅游', '生活'].includes(form.track) ||
      !/^1\d{10}$/.test(form.phone) ||
      !/^https:\/\/[^\s/?#]+/i.test(form.accountUrl) ||
      !this.data.agreed
    )
      return this.setData({ error: '请完整填写有效资料并确认在校身份' })
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
      return this.setData({ error: '邮箱格式不正确' })
    form.email = form.email.trim().toLowerCase()
    this.setData({ busy: true, error: '' })
    try {
      const r = await b.call(
        'guestApplication',
        'creator-applications',
        'POST',
        { ...form, consent: true },
        false,
      )
      if (!r || !r.id) throw Error('未收到提交凭证，请重试')
      if (!this.closed)
        this.setData({
          receipt: r.id,
          form: {
            name: '',
            school: '',
            city: '',
            track: '',
            accountName: '',
            accountUrl: '',
            phone: '',
            email: '',
          },
          agreed: false,
        })
    } catch (e) {
      if (!this.closed) this.setData({ error: e.message })
    } finally {
      if (!this.closed) this.setData({ busy: false })
    }
  },
})
