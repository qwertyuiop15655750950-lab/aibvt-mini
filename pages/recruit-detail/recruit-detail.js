const features = require('../../utils/features')
const { session, request } = require('../../utils/request')
const { display, tracks, trackNames } = require('../../utils/lists')

Page({
  data: {
    features,
    busy: false,
    showApply: false,
    step: 1,
    rulesAccepted: false,
    enroll: false,
    applyWx: '',
    applyPhone: '',
    applyAccountName: '',
    applyWorks: '',
    job: null,
    isJob: false,
    loading: true,
    error: '',
    submitError: '',
    submitted: false,
    city: '',
    track: 0,
    trackNames,
    tags: [],
    tagNote: false,
    tagCamera: false,
    tagLive: false,
  },

  onLoad(q) {
    this._alive = true
    if (q && q.enroll === '1') {
      this.setData({ enroll: true, loading: false })
      this.openApply()
      return
    }
    this.jobId = q && q.id
    this.setData({ isJob: !!q && q.kind === 'jobs' })
  },
  onShow() {
    if (this.formToken && this.formToken !== session().token) {
      this.formToken = null
      this.setData({
        showApply: false,
        submitted: false,
        submitError: '',
        city: '',
        track: 0,
        applyWx: '',
        applyPhone: '',
        applyAccountName: '',
        applyWorks: '',
        tags: [],
        tagNote: false,
        tagCamera: false,
        tagLive: false,
      })
    }
    if (!this.data.enroll) return this.retry()
  },
  onUnload() {
    this._alive = false
  },
  async retry() {
    const run = (this.run = (this.run || 0) + 1)
    const current = () => this._alive && run === this.run
    this.setData({ loading: true, error: '', job: null })
    try {
      if (!this.jobId) throw Error('详情参数无效')
      const kind = this.data.isJob ? 'jobs' : 'recruits'
      const row = await request(kind + '/' + encodeURIComponent(this.jobId))
      if (current()) {
        const job = display(kind, row)
        this.setData({ job, ...(!this.data.city ? { city: job.city } : {}) })
      }
    } catch (e) {
      if (current()) this.setData({ error: e.message || '加载失败，请重试' })
    } finally {
      if (current()) this.setData({ loading: false })
    }
  },

  // ---------- 打开 / 关闭报名 ----------
  openApply() {
    if (!this.canSubmit()) return
    if (!session().token) {
      wx.showModal({
        title: '需要登录',
        content: '报名需要先登录，是否现在去登录？',
        confirmText: '去登录',
        success: (r) => {
          if (r.confirm) wx.switchTab({ url: '/pages/mine/mine' })
        },
      })
      return
    }
    this.formToken = session().token
    this.setData({ showApply: true, step: 1, submitError: '' })
  },
  canSubmit() {
    return !this.data.submitted && (this.data.enroll || (this.data.job && this.data.job.canApply))
  },
  closeApply() {
    if (!this.data.busy) this.setData({ showApply: false })
  },
  noop() {},
  acceptRules(e) {
    this.setData({ rulesAccepted: e.detail.value.includes('agree') })
  },

  // ---------- 表单 ----------
  onWx(e) {
    this.setData({ applyWx: e.detail.value })
  },
  onPhone(e) {
    this.setData({ applyPhone: e.detail.value })
  },
  onAccountName(e) {
    this.setData({ applyAccountName: e.detail.value })
  },
  onWorks(e) {
    this.setData({ applyWorks: e.detail.value })
  },
  onCity(e) {
    this.setData({ city: e.detail.value })
  },
  selectTrack(e) {
    this.setData({ track: Number(e.detail.value) })
  },
  toggleTag(e) {
    const tags = e.detail.value || []
    this.setData({
      tags,
      tagNote: tags.includes('note'),
      tagCamera: tags.includes('camera'),
      tagLive: tags.includes('live'),
    })
  },

  prevStep() {
    if (!this.data.busy) this.setData({ step: Math.max(1, this.data.step - 1), submitError: '' })
  },

  validation(s) {
    const d = this.data
    if (
      s === 1 &&
      (!d.city.trim() || d.city.trim().length > 100 || !tracks[d.track] || !d.tags.length)
    )
      return '请填写城市并选择赛道和内容形式'
    if (s === 2) {
      if (!/^[a-zA-Z][\w-]{5,19}$/.test(d.applyWx.trim()))
        return '请填写有效的微信号（6–20 位，以字母开头）'
      if (!/^1\d{10}$/.test(d.applyPhone.trim())) return '请填写正确手机号'
    }
    if (s === 3) {
      const url = d.applyWorks.trim()
      if (!d.applyAccountName.trim() || d.applyAccountName.trim().length > 100)
        return '请填写账号名称'
      if (!/^https:\/\/[^\s/?#]+(?:[^\s]*)$/i.test(url) || url.length > 500)
        return '请填写有效的 HTTPS 作品主页链接'
    }
    if (s === 4 && !d.rulesAccepted) return '请阅读并同意平台创作规则'
    return ''
  },
  nextStep() {
    if (this.data.busy) return
    const s = this.data.step
    const problem = this.validation(s)
    if (problem) return wx.showToast({ title: problem, icon: 'none' })
    if (s === 4) return this.submit()
    this.setData({ step: s + 1 })
  },

  async submit() {
    if (this.data.busy || !this.data.showApply || (!this.canSubmit() && !this.data.submitError))
      return
    if (!this.formToken || this.formToken !== session().token)
      return wx.showToast({ title: '登录已变更，请重新打开报名', icon: 'none' })
    for (const step of [1, 2, 3, 4]) {
      const problem = this.validation(step)
      if (problem) {
        this.setData({ step, submitError: '' })
        return wx.showToast({ title: problem, icon: 'none' })
      }
    }
    this.setData({ busy: true, submitError: '' })
    const payload = {
      ...(this.data.enroll ? {} : { recruitId: this.jobId }),
      city: this.data.city.trim(),
      track: tracks[this.data.track],
      tags: this.data.tags,
      contact: [(this.data.applyWx || '').trim(), (this.data.applyPhone || '').trim()]
        .filter(Boolean)
        .join(' / '),
      accountName: (this.data.applyAccountName || '').trim(),
      accountUrl: (this.data.applyWorks || '').trim(),
    }
    try {
      const result = await request('applications', 'POST', payload, true)
      if (!this._alive || this.formToken !== session().token) return
      this.setData({ showApply: false, submitted: true })
      if (this.data.enroll && result.contractId) {
        wx.navigateTo({
          url: '/pages/contracts/contracts?id=' + encodeURIComponent(result.contractId),
          fail: () => wx.showToast({ title: '请到「我的协议」继续签署', icon: 'none' }),
        })
        return
      }
      wx.showModal({
        title: this.data.enroll ? '入驻申请已提交' : '报名已提交',
        content: this.data.enroll
          ? '请完成达人实名认证；审核通过后，在「我的协议」签署。'
          : '可在「我的」查看报名进度。',
        showCancel: false,
        confirmText: '知道了',
      })
    } catch (err) {
      const msg = (err && err.message) || '提交失败'
      if (!this._alive) return
      if (/登录|401|过期/i.test(msg)) {
        this.setData({ showApply: false })
        wx.showModal({
          title: '请先登录',
          content: msg,
          confirmText: '去登录',
          success: (r) => {
            if (r.confirm) wx.switchTab({ url: '/pages/mine/mine' })
          },
        })
      } else if (/签署协议/.test(msg)) {
        wx.showModal({
          title: '请先签署入驻协议',
          content: msg,
          confirmText: '我的协议',
          success: (r) => {
            if (r.confirm) wx.navigateTo({ url: '/pages/contracts/contracts' })
          },
        })
      } else if (err.network || err.status >= 500) {
        this.setData({ submitError: '提交失败，表单内容已保留，请检查网络后点击重试' })
      } else if (!this.data.enroll && /不存在|已关闭|招满/.test(msg)) {
        this.setData({ showApply: false })
        await this.retry()
        wx.showToast({ title: msg, icon: 'none' })
      } else {
        wx.showToast({ title: msg, icon: 'none' })
      }
    } finally {
      if (this._alive) this.setData({ busy: false })
    }
  },
})
