const { session, request, upload } = require('../../utils/request')
const labels = {
  studentCard: '学生证',
  idFront: '身份证正面',
  idBack: '身份证反面',
  license: '营业执照',
}
// 达人只需学生证一张；身份证正面改为选填，审核需要时再补。
const required = {
  creator: ['studentCard'],
  merchant: ['license', 'idFront', 'idBack'],
  agent: ['license', 'idFront', 'idBack'],
}
function fields(type) {
  return required[type].map((key) => ({ key, label: labels[key], ready: false }))
}
Page({
  data: { type: 'creator', fields: fields('creator'), busy: false, error: '' },
  onLoad(q) {
    this.owner = session().token
    this.images = {}
    if (q && ['merchant', 'agent'].includes(q.type))
      this.setData({ type: q.type, fields: fields(q.type) })
    if (!this.owner) {
      wx.showToast({ title: '请先在「我的」完成登录', icon: 'none' })
      wx.switchTab({ url: '/pages/mine/mine' })
    }
  },
  onUnload() {
    this.images = {}
    this.owner = null
  },
  pickType(e) {
    if (this.data.busy) return
    const type = e.currentTarget.dataset.type
    if (type === this.data.type) return
    this.images = {}
    this.setData({ type, fields: fields(type), error: '' })
  },
  choose(e) {
    if (this.data.busy) return
    const key = e.currentTarget.dataset.key,
      type = this.data.type
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (r) => {
        if (type !== this.data.type || !this.owner) return
        const file = r.tempFiles[0]
        if (!file || file.size > 5 * 1024 * 1024) {
          this.setData({ error: '请选择 5 MB 以内的 JPG、PNG 或 WebP 图片' })
          return
        }
        this.images[key] = { local: file.tempFilePath }
        this.setData({
          error: '',
          fields: this.data.fields.map((f) => (f.key === key ? { ...f, ready: true } : f)),
        })
      },
      fail: (r) => {
        if (!/cancel/i.test(r.errMsg || ''))
          this.setData({ error: '无法选择图片，请检查相册或相机权限' })
      },
    })
  },
  saveDraft() {
    wx.showToast({ title: '资料已保留在当前页，退出后自动清除', icon: 'none' })
  },
  async submit(e) {
    if (this.data.busy) return
    const type = this.data.type,
      images = this.images,
      v = e.detail.value
    const keys = type === 'creator' ? ['school'] : ['businessName', 'businessLicenseNo']
    if (
      !(v.consent || []).length ||
      !(v.realName || '').trim() ||
      !/^1\d{10}$/.test(v.phone || '') ||
      !/^\d{17}[\dXx]$/.test(v.idCardNo || '') ||
      keys.some((k) => !(v[k] || '').trim()) ||
      required[type].some((k) => !images[k])
    ) {
      this.setData({ error: '请确认身份并补全必填资料、证件照片' })
      return
    }
    const sameUser = () => {
      if (!this.owner || session().token !== this.owner) throw Error('账号已变更，请重新进入实名页')
    }
    this.setData({ busy: true, error: '' })
    try {
      const files = {}
      for (const key of required[type]) {
        sameUser()
        const img = images[key]
        if (!img.remote) {
          const out = await upload(key, img.local)
          if (!out || !out.path) throw Error('未获取到证件路径')
          img.remote = out.path
        }
        files[key] = img.remote
      }
      sameUser()
      const body = {
        memberType: type,
        realName: v.realName.trim(),
        phone: v.phone,
        idCardNo: v.idCardNo,
        files,
      }
      for (const k of keys) body[k] = v[k].trim()
      if (type === 'creator' && v.studentId) body.studentId = v.studentId.trim()
      await request('verification', 'POST', body, true)
      this.images = {}
      wx.switchTab({ url: '/pages/mine/mine' })
    } catch (err) {
      this.setData({ error: err.message })
    } finally {
      this.setData({ busy: false })
    }
  },
})
