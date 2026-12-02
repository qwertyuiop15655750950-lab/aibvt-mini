// 全局隐私授权处理（微信《小程序隐私保护指引》要求，基础库 ≥ 2.32.3）。
// 注意：还须在「微信公众平台 → 小程序 → 设置 → 服务内容声明 → 用户隐私保护指引」中，
// 声明处理「手机号、身份证号、证件照片」等敏感信息；否则 getPhoneNumber 等受保护接口仍会被拦截。
// 正式版建议用自定义组件（含 open-type="agreePrivacyAuthorization" 的按钮）替换下面的 showModal 兜底。
let privacyResolve = null

App({
  onLaunch() {
    if (typeof wx.onNeedPrivacyAuthorization === 'function') {
      wx.onNeedPrivacyAuthorization((resolve) => {
        privacyResolve = resolve
        wx.showModal({
          title: '隐私保护提示',
          content:
            '为完成账号登录、实名认证与招募联系，我们需要收集并处理你的手机号、实名资料与证件图片，仅用于身份审核与联系，不公开展示。请阅读并同意《隐私政策》与《用户服务协议》。',
          confirmText: '同意并继续',
          cancelText: '拒绝',
          success: (res) => {
            const resolveFn = privacyResolve
            privacyResolve = null
            if (resolveFn) resolveFn({ event: res.confirm ? 'agree' : 'disagree' })
          },
        })
      })
    }
  },

  // 供页面在调用受保护接口前主动唤起隐私授权（如上传证件前）
  requirePrivacy() {
    if (typeof wx.requirePrivacyAuthorize === 'function') {
      return new Promise((resolve) => {
        wx.requirePrivacyAuthorize({ success: resolve, fail: resolve })
      })
    }
    return Promise.resolve()
  },
})
