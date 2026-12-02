const { request } = require('../../utils/request')
const fmt = (v) => {
  const d = new Date(v)
  return isNaN(d.getTime())
    ? ''
    : d.getFullYear() +
        '-' +
        String(d.getMonth() + 1).padStart(2, '0') +
        '-' +
        String(d.getDate()).padStart(2, '0')
}
Page({
  data: { items: [], page: 1, more: false, loading: false, error: '' },
  onShow() {
    return this.load(1)
  },
  onUnload() {
    this.run++
  },
  onPullDownRefresh() {
    return this.load(1).finally(() => wx.stopPullDownRefresh())
  },
  next() {
    if (!this.data.loading && this.data.more) return this.load(this.data.page + 1)
  },
  async load(page) {
    const run = (this.run = (this.run || 0) + 1)
    this.setData({ loading: true, error: '' })
    try {
      const r = await request('announcements', 'GET', { page, pageSize: 50 })
      if (run !== this.run) return
      const items = r.items.map((a) => ({
        id: a.id,
        cat: a.categoryName,
        black:
          a.categoryName === '新闻公告' ? ' black' : a.categoryName.includes('书院') ? ' gray' : '',
        title: a.title,
        src: a.source && a.source !== '待发布' ? '来源：' + a.source : fmt(a.publishedAt),
      }))
      this.setData({
        loading: false,
        page: r.page,
        more: r.page * r.pageSize < r.total,
        items: page === 1 ? items : this.data.items.concat(items),
      })
    } catch (e) {
      if (run === this.run)
        this.setData({ loading: false, error: e.message, items: [], more: false })
    }
  },
  openDetail(e) {
    wx.navigateTo({
      url:
        '/pages/announcement-detail/announcement-detail?id=' +
        encodeURIComponent(e.currentTarget.dataset.id),
    })
  },
  retry() {
    return this.load(1)
  },
})
