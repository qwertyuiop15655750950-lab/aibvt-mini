const features = require('../../utils/features')
const auth = require('../../utils/auth')
const { session, request, uploadAvatar, assetUrl, logout } = require('../../utils/request')
const names = { pending: '审核中', approved: '通过', rejected: '驳回', needs_info: '待补资料' }
const memberNames = {
  student: '学生身份',
  creator: '老师身份',
  merchant: '企业身份',
  agent: '代理商身份',
  admin: '管理员',
}

Page({
  data: {
    features,
    logged: false,
    me: null,
    busy: false,
    loading: false,
    error: '',
    avatarRetry: false,
    editingProfile: false,
    expandedProgress: false,
    showSms: false,
    phone: '',
    code: '',
    count: 0,
    smsTip: '',
    smsSending: false,
    navTop: 44,
    navHeight: 44,
    navReserve: 16,
  },

  onShow() {
    this._alive = true
    this.setNativeHeader()
    return this.refresh()
  },
  onUnload() {
    this._alive = false
    this.stopCount()
  },

  setNativeHeader() {
    try {
      const info = wx.getWindowInfo
        ? wx.getWindowInfo()
        : wx.getSystemInfoSync
          ? wx.getSystemInfoSync()
          : {}
      const menu = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null
      if (!menu || !menu.height || !info.windowWidth) return
      const navTop = info.statusBarHeight || menu.top || 44
      const gap = Math.max(4, menu.top - navTop)
      this.setData({
        navTop,
        navHeight: menu.height + gap * 2,
        navReserve: info.windowWidth - menu.left + 8,
      })
    } catch (_) {}
  },

  async refresh() {
    const token = session().token
    if (this._alive === false) return false
    const run = (this.run = (this.run || 0) + 1)
    const current = () => this._alive !== false && run === this.run
    if (token !== this.profileToken) {
      this.pendingAvatar = null
      this.setData({ editingProfile: false, expandedProgress: false })
    }
    this.profileToken = token
    this.setData({
      logged: !!token,
      me: null,
      loading: !!token,
      error: '',
      avatarRetry: !!this.pendingAvatar,
    })
    if (!token) return false
    try {
      const u = await request('me', 'GET', {}, true)
      if (!current() || session().token !== token) return false
      const applications = (u.applications || []).map((a) => ({
        id: a.id,
        city: a.city,
        status: names[a.status] || '待确认',
        note: a.reviewNote,
      }))
      const phone = u.phone || ''
      this.setData({
        me: {
          nickname: u.nickname || '会员',
          initial: (u.nickname || '会')[0],
          avatarUrl: assetUrl(u.avatarUrl),
          phoneMasked: /^1\d{10}$/.test(phone) ? phone.slice(0, 3) + '****' + phone.slice(-4) : '',
          city: u.city || '',
          verification: u.verification ? names[u.verification.status] || '待确认' : '未申请',
          verificationNote: u.verification && u.verification.note,
          memberType: u.memberType || null,
          memberLabel: memberNames[u.memberType] || '学生身份',
          applications,
          applicationCount: applications.length,
          completedLessons: u.completedLessons || 0,
          pendingCount: applications.filter((a) => a.status === names.pending).length,
        },
      })
      return true
    } catch (e) {
      if (current() && (session().token === token || !session().token)) {
        if (!session().token) this.pendingAvatar = null
        this.setData({
          logged: !!session().token,
          avatarRetry: !!this.pendingAvatar,
          error: e.message,
        })
      }
      return false
    } finally {
      if (current()) this.setData({ loading: false })
    }
  },

  toggleProfile() {
    this.setData({ editingProfile: !this.data.editingProfile })
  },
  toggleProgress() {
    this.setData({ expandedProgress: !this.data.expandedProgress })
  },

  goBack() {
    wx.navigateBack({ delta: 1, fail: () => wx.switchTab({ url: '/pages/index/index' }) })
  },

  // ---------- 微信手机号一键登录 ----------
  async wechatLogin(e) {
    if (this.data.busy) return
    const phoneCode = e.detail && e.detail.code
    if (!phoneCode) {
      const m = (e.detail && e.detail.errMsg) || ''
      const msg = /deny|cancel/i.test(m)
        ? '已取消手机号授权'
        : '手机号快速验证不可用，请用短信验证码登录'
      this.setData({ error: msg, showSms: true })
      wx.showToast({ title: msg, icon: 'none' })
      return
    }
    this.setData({ busy: true, error: '' })
    try {
      const registration = await auth.wechat(phoneCode)
      if (registration) {
        if (this._alive === false) return
        wx.navigateTo({
          url: '/pages/onboarding/onboarding',
          success: ({ eventChannel }) => eventChannel.emit('registration', registration),
        })
        return
      }
      await this.refresh()
      wx.showToast({ title: '登录成功', icon: 'success' })
    } catch (err) {
      const msg = err.message || '微信登录失败'
      this.setData({ error: msg, showSms: true })
      wx.showToast({ title: msg, icon: 'none' })
    } finally {
      this.setData({ busy: false })
    }
  },

  // ---------- 短信验证码 ----------
  toggleSms() {
    this.setData({ showSms: !this.data.showSms, error: '', smsTip: '' })
  },
  onPhone(e) {
    this.setData({ phone: e.detail.value })
  },
  onCode(e) {
    this.setData({ code: e.detail.value })
  },

  async sendCode() {
    if (this.data.count > 0 || this.data.smsSending || this.data.busy) return
    const phone = (this.data.phone || '').trim()
    if (!/^1\d{10}$/.test(phone)) return this.setData({ smsTip: '请输入正确的手机号' })
    this.setData({ smsTip: '发送中…', smsSending: true })
    try {
      await auth.send(phone)
      if (this._alive === false) return
      this.setData({ smsTip: '验证码已发送，请查收短信' })
      this.startCount()
    } catch (e) {
      if (this._alive !== false) this.setData({ smsTip: e.message || '验证码发送失败' })
    } finally {
      if (this._alive !== false) this.setData({ smsSending: false })
    }
  },

  startCount() {
    if (this._alive === false) return
    this.stopCount()
    let n = 60
    this.setData({ count: n })
    this._timer = setInterval(() => {
      n -= 1
      if (n <= 0) {
        this.setData({ count: 0 })
        this.stopCount()
      } else if (this._alive) this.setData({ count: n })
    }, 1000)
  },

  stopCount() {
    if (this._timer) {
      clearInterval(this._timer)
      this._timer = null
    }
  },

  async loginBySms() {
    if (this.data.busy) return
    this.setData({ busy: true, error: '', smsTip: '' })
    try {
      await auth.sms((this.data.phone || '').trim(), (this.data.code || '').trim())
      await this.refresh()
      wx.showToast({ title: '登录成功', icon: 'success' })
    } catch (e) {
      this.setData({ error: e.message || '登录失败' })
    } finally {
      this.setData({ busy: false })
    }
  },

  // ---------- 头像 / 昵称 ----------
  async chooseAvatar(e) {
    const path = e.detail && e.detail.avatarUrl
    if (!path || this.data.busy) return
    this.pendingAvatar = { path, token: session().token }
    return this.retryAvatar()
  },

  async retryAvatar() {
    const attempt = this.pendingAvatar
    if (this.data.busy || !attempt || !attempt.token || attempt.token !== session().token) return
    this.setData({ busy: true, error: '' })
    if (wx.showLoading) wx.showLoading({ title: '上传中' })
    try {
      await uploadAvatar(attempt.path)
      this.pendingAvatar = null
      if (await this.refresh()) wx.showToast({ title: '头像已更新', icon: 'success' })
    } catch (err) {
      const sameAccount = session().token === attempt.token
      if (!sameAccount) this.pendingAvatar = null
      this.setData({
        logged: !!session().token,
        me: sameAccount ? this.data.me : null,
        avatarRetry: sameAccount,
        error: err.message || '头像上传失败',
      })
    } finally {
      if (wx.hideLoading) wx.hideLoading()
      this.setData({ busy: false })
    }
  },

  async saveNickname(e) {
    const value = e.detail && e.detail.value
    const nickname = (typeof value === 'string' ? value : (value && value.nickname) || '').trim()
    if (!nickname || this.data.busy) return
    if (nickname === (this.data.me && this.data.me.nickname)) return
    this.setData({ busy: true, error: '' })
    try {
      await request('user/profile', 'PATCH', { nickname }, true)
      if (await this.refresh()) {
        this.setData({ editingProfile: false })
        wx.showToast({ title: '昵称已保存', icon: 'success' })
      }
    } catch (err) {
      this.setData({
        logged: !!session().token,
        me: session().token ? this.data.me : null,
        error: err.message || '昵称保存失败',
      })
    } finally {
      this.setData({ busy: false })
    }
  },

  openPrivacy(e) {
    const kind = e.currentTarget.dataset.kind
    wx.showModal({
      title: kind === 'terms' ? '用户协议' : '隐私政策',
      content:
        kind === 'terms'
          ? '本站面向在校大学生与合规招募商家。报名与实名资料仅用于审核与招募联系，禁止发布违规内容。'
          : '我们仅收集登录手机号、实名与证件图片用于身份审核与招募联系；实名资料仅供授权审核人员核验，不在公开页面展示。',
      showCancel: false,
      confirmText: '我知道了',
    })
  },

  exit() {
    if (this.data.busy) return
    wx.showModal({
      title: '退出登录',
      content: '退出后可使用微信手机号或短信登录其他账号',
      confirmText: '退出',
      success: (r) => {
        if (r.confirm) {
          logout()
          this.stopCount()
          this.setData({ showSms: false, phone: '', code: '', count: 0, smsTip: '' })
          this.refresh()
        }
      },
    })
  },
})
