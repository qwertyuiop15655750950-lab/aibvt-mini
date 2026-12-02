const business = require('../../utils/business')
const CHANNELS = ['公开课', '三天培训']
const EMPTY_FIELDS = { name: '', school: '', major: '', grade: '', phone: '', xhs: '', batch: '' }
const TEXT_FIELDS = Object.keys(EMPTY_FIELDS)

Page({
  data: {
    channels: CHANNELS,
    channelIndex: 0,
    ...EMPTY_FIELDS,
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
    if (TEXT_FIELDS.includes(key)) this.setData({ [key]: e.detail.value })
  },
  pickChannel(e) {
    this.setData({ channelIndex: Number(e.detail.value) })
  },
  consent(e) {
    this.setData({ agreed: e.detail.value.includes('agree') })
  },
  async submit() {
    if (this.data.busy || !this.data.enabled) return
    const { name, school, major, grade, phone, xhs, batch, agreed, channelIndex } = this.data
    if (
      ![name, school, major, grade, xhs].every((v) => v.trim()) ||
      !/^1\d{10}$/.test(phone.trim())
    )
      return this.setData({ error: '请完整填写报名资料和正确的手机号' })
    if (!agreed) return this.setData({ error: '请确认全日制在校身份并同意登记用途' })
    if (![0, 1].includes(channelIndex)) return
    this.setData({ busy: true, error: '', receipt: null })
    try {
      const confirmation = await business.call(
        'training',
        'training-signups',
        'POST',
        {
          name: name.trim(),
          school: school.trim(),
          major: major.trim(),
          grade: grade.trim(),
          phone: phone.trim(),
          xhs: xhs.trim(),
          batch: batch.trim(),
          channel: channelIndex === 0 ? 'public_class' : 'three_day',
          consent: true,
        },
        false,
      )
      if (confirmation?.received !== true) throw Error('未收到报名确认，请重试')
      if (!this.closed)
        this.setData({
          receipt: '报名已登记，待带班老师确认',
          ...EMPTY_FIELDS,
          agreed: false,
        })
    } catch (e) {
      if (!this.closed) this.setData({ error: e.message })
    } finally {
      if (!this.closed) this.setData({ busy: false })
    }
  },
})
