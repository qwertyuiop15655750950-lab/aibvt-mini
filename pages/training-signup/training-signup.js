const business = require('../../utils/business')
const CHANNELS = ['公开课', '三天培训']
Page({
  data: {
    channels: CHANNELS,
    channelIndex: 0,
    name: '',
    school: '',
    major: '',
    grade: '',
    phone: '',
    xhs: '',
    batch: '',
    agreed: false,
    busy: false,
    error: '',
    receipt: null,
    enabled: business.enabled('training'),
  },
  onUnload() {
    this.closed = true
  },
  onField(e) {
    const key = e.currentTarget.dataset.key
    if (['name', 'school', 'major', 'grade', 'phone', 'xhs', 'batch'].includes(key))
      this.setData({ [key]: e.detail.value })
  },
  pickChannel(e) {
    this.setData({ channelIndex: Number(e.detail.value) })
  },
  consent(e) {
    this.setData({ agreed: e.detail.value.includes('agree') })
  },
  async submit() {
    if (this.data.busy || !this.data.enabled) return
    const d = this.data
    if (
      ![d.name, d.school, d.major, d.grade, d.xhs].every((v) => v.trim()) ||
      !/^1\d{10}$/.test(d.phone.trim())
    )
      return this.setData({ error: '请完整填写报名资料和正确的手机号' })
    if (!d.agreed) return this.setData({ error: '请确认全日制在校身份并同意登记用途' })
    if (![0, 1].includes(d.channelIndex)) return
    this.setData({ busy: true, error: '', receipt: null })
    try {
      const r = await business.call(
        'training',
        'training-signups',
        'POST',
        {
          name: d.name.trim(),
          school: d.school.trim(),
          major: d.major.trim(),
          grade: d.grade.trim(),
          phone: d.phone.trim(),
          xhs: d.xhs.trim(),
          batch: d.batch.trim(),
          channel: d.channelIndex === 0 ? 'public_class' : 'three_day',
          consent: true,
        },
        false,
      )
      if (r?.received !== true) throw Error('未收到报名确认，请重试')
      if (!this.closed)
        this.setData({
          receipt: '报名已登记，待带班老师确认',
          phone: '',
          xhs: '',
          name: '',
          school: '',
          major: '',
          grade: '',
          batch: '',
          agreed: false,
        })
    } catch (e) {
      if (!this.closed) this.setData({ error: e.message })
    } finally {
      if (!this.closed) this.setData({ busy: false })
    }
  },
})
