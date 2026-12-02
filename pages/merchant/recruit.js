const { request } = require('../../utils/request')
Page({
  data: {
    busy: false,
    error: '',
    form: {
      title: '',
      city: '',
      place: '',
      eventAt: '',
      content: '',
      needCamera: '0',
      needLive: '0',
      needNote: '0',
      needAmateur: '0',
      feePerPerson: '',
    },
  },
  input(e) {
    this.setData({ ['form.' + e.currentTarget.dataset.key]: e.detail.value })
  },
  pickDate(e) {
    this.setData({ 'form.eventAt': e.detail.value })
  },
  async submit() {
    if (this.data.busy) return
    const f = this.data.form
    if (!f.title.trim() || !f.city.trim() || !f.place.trim() || !f.eventAt) {
      this.setData({ error: '请填写标题、城市、地点与时间' })
      return
    }
    const keys = ['needCamera', 'needLive', 'needNote', 'needAmateur']
    const values = keys.map((k) => String(f[k]).trim())
    const counts = values.map(Number)
    if (
      values.some((v) => !/^\d+$/.test(v)) ||
      counts.some((n) => !Number.isSafeInteger(n) || n < 0) ||
      !Number.isSafeInteger(counts.reduce((a, b) => a + b, 0)) ||
      counts.reduce((a, b) => a + b, 0) < 1
    ) {
      this.setData({ error: '名额必须为非负整数，且至少需要一位达人' })
      return
    }
    const fee = String(f.feePerPerson).trim()
    if (
      fee !== '' &&
      (!/^\d+(?:\.\d{1,2})?$/.test(fee) || !Number.isSafeInteger(Math.round(Number(fee) * 100)))
    ) {
      this.setData({ error: '费用必须为非负金额，最多保留两位小数' })
      return
    }
    const eventAt = new Date(f.eventAt + 'T10:00:00+08:00')
    if (isNaN(eventAt.getTime())) {
      this.setData({ error: '请选择有效的招募日期' })
      return
    }
    this.setData({ busy: true, error: '' })
    try {
      await request(
        'merchant/recruits',
        'POST',
        {
          title: f.title.trim(),
          city: f.city.trim(),
          place: f.place.trim(),
          eventAt: eventAt.toISOString(),
          content: f.content.trim(),
          needCamera: counts[0],
          needLive: counts[1],
          needNote: counts[2],
          needAmateur: counts[3],
          feePerPerson: fee === '' ? null : Number(fee),
          status: 'open',
        },
        true,
      )
      wx.showToast({ title: '发布成功', icon: 'success' })
      setTimeout(
        () => wx.navigateBack({ fail: () => wx.switchTab({ url: '/pages/mine/mine' }) }),
        600,
      )
    } catch (e) {
      this.setData({ error: e.message })
    } finally {
      this.setData({ busy: false })
    }
  },
})
