const { logout, request, session } = require('../../utils/request')

Page({
  data: { phoneMasked: '未绑定', busy: false },

  onShow() {
    this.load()
  },

  async load() {
    if (!session().token) return
    try {
      const me = await request('me', 'GET', {}, true)
      const p = me.phone || ''
      this.setData({
        phoneMasked: /^1\d{10}$/.test(p) ? p.slice(0, 3) + '****' + p.slice(-4) : '未绑定',
      })
    } catch (_) {
      /* 未登录或加载失败时保持默认文案 */
    }
  },

  privacy(e) {
    const kind = e.currentTarget.dataset.kind
    wx.showModal({
      title: kind === 'terms' ? '用户服务协议' : '隐私政策',
      content:
        kind === 'terms'
          ? '平台用于课程学习、身份审核和招募报名，禁止提交虚假或违法信息。'
          : '登录手机号、实名资料与证件图片仅用于身份审核和招募联系；实名资料仅供授权审核人员核验，不公开展示。',
      showCancel: false,
    })
  },

  exit() {
    logout()
    wx.switchTab({ url: '/pages/mine/mine' })
  },

  destroy() {
    if (!session().token) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      return
    }
    wx.showModal({
      title: '注销账号',
      content:
        '注销后账号立即停用，昵称、手机号、邮箱、微信等可识别信息将被删除，且不可恢复。确定注销吗？',
      confirmText: '确认注销',
      confirmColor: '#FF2442',
      success: (res) => {
        if (!res.confirm) return
        this.setData({ busy: true })
        wx.showLoading({ title: '处理中', mask: true })
        request('user/deletion', 'POST', {}, true)
          .then(() => {
            logout()
            wx.hideLoading()
            wx.showToast({ title: '账号已注销', icon: 'success' })
            setTimeout(() => wx.switchTab({ url: '/pages/mine/mine' }), 800)
          })
          .catch((e) => {
            wx.hideLoading()
            wx.showModal({
              title: '注销失败',
              content: e.message || '请稍后重试',
              showCancel: false,
            })
          })
          .finally(() => this.setData({ busy: false }))
      },
    })
  },
})
