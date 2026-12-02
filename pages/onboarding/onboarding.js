const { request, saveSession } = require('../../utils/request')
Page({
  data: {
    step: 2,
    identities: [
      { key: 'student', label: '学生' },
      { key: 'talent', label: '达人' },
      { key: 'teacher', label: '老师' },
      { key: 'merchant', label: '企业' },
    ],
    identity: '',
    nickname: '',
    city: '',
    agreed: false,
    ready: false,
    notice: '',
    busy: false,
    error: '',
  },
  onLoad() {
    this.getOpenerEventChannel().on('registration', (r) => {
      this.registration = r
      this.setData({ ready: true, notice: r.notice })
    })
  },
  onUnload() {
    this.registration = null
  },
  choose(e) {
    this.setData({ identity: e.currentTarget.dataset.key })
  },
  nickname(e) {
    this.setData({ nickname: e.detail.value })
  },
  city(e) {
    this.setData({ city: e.detail.value })
  },
  consent(e) {
    this.setData({ agreed: e.detail.value.includes('agree') })
  },
  next() {
    const { step, identity, nickname, city } = this.data
    if (step === 2 && identity) this.setData({ step: 3 })
    if (step === 3 && nickname.trim() && city.trim()) this.setData({ step: 4 })
  },
  back() {
    if (!this.data.busy) this.setData({ step: this.data.step - 1, agreed: false, error: '' })
  },
  cancel() {
    if (!this.data.busy) wx.navigateBack()
  },
  async finish() {
    const r = this.registration,
      { step, busy, agreed, identity, nickname, city } = this.data
    if (!r || step !== 4 || busy || !agreed) return
    this.setData({ busy: true, error: '' })
    try {
      const result = await request('auth/wechat/mini-login', 'POST', {
        ticket: r.ticket,
        version: r.version,
        agreed: true,
        identity,
        nickname: nickname.trim(),
        city: city.trim(),
      })
      if (this.registration !== r) return
      saveSession(result)
      wx.switchTab({ url: '/pages/index/index' })
    } catch (e) {
      if (this.registration === r) this.setData({ error: e.message })
    } finally {
      if (this.registration === r) this.setData({ busy: false })
    }
  },
})
