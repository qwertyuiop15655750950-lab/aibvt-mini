const b = require('../../utils/business')
const region = require('../../utils/region')
const REGION = region.cityPicker()
// 城市必须来自全国省 / 市 / 区县清单（街道可带进城市字段），避免自由文本与筛选对不上。
function cityHits(value) {
  const key = region.norm(value)
  if (!key) return []
  const hits = []
  REGION.all.forEach((p) =>
    p.c.forEach((c) => {
      [c.n].concat(c.d).forEach((n) => {
        const sub = n === c.n ? '' : n
        if (
          hits.length < 12 &&
          region.norm(n).indexOf(key) >= 0 &&
          !hits.some((h) => h.value === n)
        )
          hits.push({ value: n, label: region.place(p.n, c.n, sub, '') })
      })
    }),
  )
  return hits
}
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
    cityHits: [],
  },
  onUnload() {
    this.closed = true
  },
  input(e) {
    const k = e.currentTarget.dataset.key
    if (!Object.prototype.hasOwnProperty.call(this.data.form, k)) return
    this.setData({
      ['form.' + k]: e.detail.value,
      ...(k === 'city' ? { cityHits: cityHits(e.detail.value) } : {}),
    })
  },
  pickCity(e) {
    this.setData({
      'form.city': e.currentTarget.dataset.value,
      cityHits: [],
    })
  },
  consent(e) {
    this.setData({ agreed: e.detail.value.includes('agree') })
  },
  async submit() {
    if (!this.data.enabled || this.data.busy) return
    const form = Object.fromEntries(Object.entries(this.data.form).map(([k, v]) => [k, v.trim()]))
    // 城市必须是省市清单中的地区（市存成“省 + 市”），或带街道 / 镇 / 乡后缀的街道原文。
    const place = form.city ? region.match(form.city, REGION) : { level: 'any' }
    if (
      !form.name ||
      !form.school ||
      !form.city ||
      !(place.level === 'province' || place.level === 'city' || place.level === 'street') ||
      !form.accountName ||
      !['美业', '美妆', '旅游', '生活'].includes(form.track) ||
      !/^1\d{10}$/.test(form.phone) ||
      !/^https:\/\/[^\s/?#]+/i.test(form.accountUrl) ||
      !this.data.agreed
    )
      return this.setData({
        error:
          form.city && place.level === 'district'
            ? '城市请选到市一级'
            : '请完整填写有效资料并确认在校身份',
      })
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
      return this.setData({ error: '邮箱格式不正确' })
    form.email = form.email.trim().toLowerCase()
    this.setData({ busy: true, error: '' })
    try {
      const r = await b.call(
        'guestApplication',
        'creator-applications',
        'POST',
        { ...form, city: place.value || form.city, consent: true },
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
          cityHits: [],
        })
    } catch (e) {
      if (!this.closed) this.setData({ error: e.message })
    } finally {
      if (!this.closed) this.setData({ busy: false })
    }
  },
})
