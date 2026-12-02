const features = require('../../utils/features')
const { request } = require('../../utils/request')
const states = {
  open: '招募中',
  closing_soon: '即将截止',
  full: '已关闭或招满',
  pending: '待审核',
  rejected: '已驳回',
  needs_info: '待补资料',
  approved: '已核实',
  published: '已发布',
  archived: '已下架',
}
const categories = [
  { id: 'yunying', name: '运营岗' },
  { id: 'neirong', name: '内容岗' },
  { id: 'xiaoyuan', name: '校园岗' },
]
Page({
  data: {
    features,
    busy: true,
    error: '',
    message: '',
    allowed: false,
    identity: '',
    company: '',
    jobs: [],
    recruits: [],
    showJob: false,
    saving: false,
    category: 0,
    categories,
  },
  onShow() {
    return this.load()
  },
  async load() {
    this.setData({ busy: true, allowed: false, jobs: [], recruits: [], error: '' })
    try {
      const me = await request('me', 'GET', {}, true)
      const verification =
        me.verification && me.verification.memberType === 'merchant' ? me.verification : null
      this.setData({
        identity: states[verification && verification.status] || '未核实',
        company: verification && verification.businessName,
      })
      if (!verification || verification.status !== 'approved' || me.memberType !== 'merchant')
        return
      const [recruits, jobs] = await Promise.all([
        request('merchant/recruits', 'GET', {}, true),
        request('merchant/jobs', 'GET', {}, true),
      ])
      this.setData({
        allowed: true,
        recruits: recruits.items.map((item) => ({ ...item, label: states[item.status] })),
        jobs: jobs.items.map((item) => ({
          ...item,
          label: item.status !== 'draft' ? states[item.status] : states[item.reviewStatus],
        })),
      })
    } catch (error) {
      this.setData({ error: error.message })
    } finally {
      this.setData({ busy: false })
    }
  },
  toggleJob() {
    this.setData({ showJob: !this.data.showJob, message: '', error: '' })
  },
  pickCategory(e) {
    this.setData({ category: Number(e.detail.value) })
  },
  async createJob(e) {
    if (!this.data.allowed || this.data.saving) return
    const { title, headcount, location, requirements, applyMethod, hourlyPay, monthlyPay } =
      e.detail.value
    this.setData({ saving: true, message: '', error: '' })
    try {
      await request(
        'merchant/jobs',
        'POST',
        {
          title,
          headcount: Number(headcount),
          location,
          requirements,
          applyMethod,
          category: categories[this.data.category].id,
          hourlyPay: hourlyPay === '' ? null : Number(hourlyPay),
          monthlyPay: monthlyPay === '' ? null : Number(monthlyPay),
        },
        true,
      )
      this.setData({ showJob: false, message: '岗位已进入审核队列' })
      await this.load()
    } catch (error) {
      this.setData({ error: error.message })
    } finally {
      this.setData({ saving: false })
    }
  },
})
