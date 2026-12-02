const { request } = require('../../utils/request')
const fmt = (v) => {
  const d = new Date(v)
  return isNaN(d.getTime())
    ? ''
    : d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日'
}
Page({
  data: { loading: true, error: '', item: null },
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
    this.setData({ loading: true, error: '', item: null })
    try {
      if (!this.id) throw Error('公告参数无效')
      const a = await request('announcements/' + encodeURIComponent(this.id))
      if (this.run !== run) return
      wx.setNavigationBarTitle({ title: a.title })
      this.setData({ loading: false, item: { ...a, date: fmt(a.publishedAt) } })
    } catch (e) {
      if (this.run === run) this.setData({ loading: false, error: e.message })
    }
  },
  copySource() {
    const url = this.data.item && this.data.item.sourceUrl
    if (url)
      wx.setClipboardData({
        data: url,
        success: () => wx.showToast({ title: '原文链接已复制', icon: 'none' }),
      })
  },
})
