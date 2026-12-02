const { request } = require('../../utils/request')
const { display, publicInfluencer } = require('../../utils/lists')

Page({
  data: { item: null, loading: true, error: '' },
  onLoad(q) {
    this.id = q && q.id
  },
  onShow() {
    return this.retry()
  },
  onUnload() {
    this.run++
  },
  async retry() {
    const run = (this.run = (this.run || 0) + 1)
    this.setData({ item: null, loading: true, error: '' })
    try {
      if (!this.id) throw Error('达人参数无效')
      const row = await request('influencers/' + encodeURIComponent(this.id))
      if (!publicInfluencer(row)) throw Error('该达人暂无公开资料')
      if (this.run === run) this.setData({ item: display('influencers', row) })
    } catch (e) {
      if (this.run === run) this.setData({ error: e.message })
    } finally {
      if (this.run === run) this.setData({ loading: false })
    }
  },
  copy() {
    const url = this.data.item && this.data.item.url
    if (url)
      wx.setClipboardData({
        data: url,
        success: () => wx.showToast({ title: '主页链接已复制', icon: 'none' }),
      })
  },
  cooperate() {
    const item = this.data.item
    if (!item) return
    wx.navigateTo({
      url:
        '/pages/invitation/invitation?id=' +
        encodeURIComponent(item.id) +
        '&name=' +
        encodeURIComponent(item.title),
    })
  },
})
