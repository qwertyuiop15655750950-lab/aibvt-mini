const { request, session, download } = require('../../utils/request')
const labels = { PENDING: '待签署', SIGNED: '已签署', VOIDED: '已作废' }

Page({
  data: {
    items: [],
    contract: null,
    loading: true,
    busy: false,
    read: false,
    agreed: false,
    ink: false,
    code: '',
    signature: '',
    message: '',
  },

  onLoad(q) {
    this.initialId = q && q.id
  },
  onShow() {
    this.token = session().token
    this.load()
  },
  onHide() {
    this.token = null
    this.requestId = (this.requestId || 0) + 1
  },
  onUnload() {
    this.token = null
  },
  active(token) {
    return !!token && this.token === token && session().token === token
  },

  async load() {
    const token = this.token
    this.setData({
      loading: true,
      busy: false,
      items: [],
      contract: null,
      signature: '',
      message: '',
    })
    if (!token) {
      this.setData({ loading: false, message: '请先在「我的」登录' })
      return
    }
    try {
      const { items } = await request('contracts', 'GET', {}, true)
      if (!this.active(token)) return
      this.setData({ items: items.map((row) => ({ ...row, label: labels[row.status] })) })
      if (items.length)
        await this.show((items.find((row) => row.id === this.initialId) || items[0]).id)
    } catch (e) {
      if (this.active(token)) this.setData({ message: e.message })
    } finally {
      if (this.active(token)) this.setData({ loading: false })
    }
  },

  choose(e) {
    if (!this.data.busy) this.show(e.currentTarget.dataset.id)
  },
  async show(id) {
    const token = this.token
    const requestId = (this.requestId = (this.requestId || 0) + 1)
    const current = () => this.active(token) && this.requestId === requestId
    this.point = null
    this.setData({
      contract: null,
      signature: '',
      read: false,
      agreed: false,
      ink: false,
      code: '',
      message: '',
    })
    try {
      const row = await request('contracts', 'GET', { id }, true)
      if (!current()) return
      this.setData({
        contract: {
          ...row,
          label: labels[row.status],
          signedAtText: row.signedAt ? new Date(row.signedAt).toLocaleString() : '',
        },
      })
      if (row.signatureUrl === '/api/v1/contracts/' + id + '/signature') {
        const signature = await download(row.signatureUrl)
        if (current()) this.setData({ signature })
      }
    } catch (e) {
      if (current()) this.setData({ message: e.message })
    }
  },

  bottom() {
    this.setData({ read: true })
  },
  confirm(e) {
    const agreed = this.data.read && e.detail.value.includes('read')
    if (!agreed) this.clear()
    this.setData({ agreed })
  },
  onCode(e) {
    this.setData({ code: e.detail.value })
  },

  start(e) {
    if (!this.data.agreed || this.data.busy) return
    this.point = e.touches[0]
  },
  move(e) {
    if (!this.point || !this.data.agreed || this.data.busy) return
    const next = e.touches[0]
    if (!next) return
    const ctx = wx.createCanvasContext('contract-signature', this)
    ctx.setStrokeStyle('#1b1b1b')
    ctx.setLineWidth(3)
    ctx.setLineCap('round')
    ctx.beginPath()
    ctx.moveTo(this.point.x, this.point.y)
    ctx.lineTo(next.x, next.y)
    ctx.stroke()
    ctx.draw(true)
    this.point = next
    if (!this.data.ink) this.setData({ ink: true })
  },
  end() {
    this.point = null
  },
  clear() {
    this.point = null
    wx.createCanvasContext('contract-signature', this).draw()
    this.setData({ ink: false })
  },

  async act(action, getSignature) {
    if (!this.data.agreed || this.data.busy || !this.data.contract) return
    const token = this.token
    const { id, templateVersion: version } = this.data.contract
    this.setData({ busy: true, message: '' })
    try {
      const payload = getSignature
        ? { agreed: true, code: this.data.code, signature: await getSignature() }
        : {}
      if (!this.active(token)) return
      const result = await request('contracts', 'POST', { id, version, action, ...payload }, true)
      if (!this.active(token)) return
      if (action === 'sign') await this.load()
      else
        this.setData({
          message: result.testMode
            ? '开发/测试已生成验证码，不发送真实短信。'
            : '已向实名手机号发送验证码。',
        })
    } catch (e) {
      if (this.active(token)) this.setData({ message: e.message })
    } finally {
      if (this.active(token)) this.setData({ busy: false })
    }
  },

  send() {
    return this.act('send_sms')
  },
  sign() {
    if (!this.data.ink || !/^\d{6}$/.test(this.data.code)) return
    return this.act('sign', async () => {
      const path = await new Promise((resolve, reject) =>
        wx.canvasToTempFilePath(
          {
            canvasId: 'contract-signature',
            fileType: 'png',
            destWidth: 640,
            destHeight: 320,
            success: (res) => resolve(res.tempFilePath),
            fail: () => reject(Error('无法读取签名，请重写')),
          },
          this,
        ),
      )
      return new Promise((resolve, reject) =>
        wx.getFileSystemManager().readFile({
          filePath: path,
          encoding: 'base64',
          success: (res) => resolve(res.data),
          fail: () => reject(Error('无法读取签名，请重写')),
        }),
      )
    })
  },
})
