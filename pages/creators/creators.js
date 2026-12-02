const features = require('../../utils/features')
const { request } = require('../../utils/request')
const { safe, PAGE_SIZE } = require('../../utils/lists')
Page({
  data: { features, items: [], page: 1, total: 0, more: false, loading: false, error: '' },
  onShow() {
    return this.load(1)
  },
  onUnload() {
    this.run = (this.run || 0) + 1
  },
  onReachBottom() {
    if (!this.data.loading && this.data.more) this.load(this.data.page + 1, true)
  },
  async load(page, append = false) {
    const run = (this.run = (this.run || 0) + 1)
    this.setData({ loading: true, error: '' })
    try {
      const r = await request('hot-notes', 'GET', { page, pageSize: PAGE_SIZE })
      if (run !== this.run) return
      this.setData({
        loading: false,
        page: r.page,
        total: r.total,
        more: r.page * r.pageSize < r.total,
        items: (append ? this.data.items : []).concat(
          r.items.map((n) => ({
            id: n.id,
            rank: n.rank,
            cls: n.rank <= 3 ? 'hot-t' + n.rank : '',
            title: safe(n.title) || '内容详情',
            meta: (safe(n.creatorName) || '创作者') + ' · 热度 ' + (n.score || 0).toLocaleString(),
            url: n.noteUrl || '',
          })),
        ),
      })
    } catch (e) {
      if (run === this.run)
        this.setData({
          loading: false,
          error: e.message,
          ...(append ? {} : { items: [], more: false }),
        })
    }
  },
  openNote(e) {
    const it = this.data.items[e.currentTarget.dataset.i]
    if (!it || !it.url) {
      wx.showToast({ title: '原笔记链接待补充', icon: 'none' })
      return
    }
    wx.setClipboardData({
      data: it.url,
      success: () => wx.showToast({ title: '原笔记链接已复制', icon: 'none' }),
    })
  },
  copyTakedown() {
    wx.navigateTo({ url: '/pages/takedown/takedown' })
  },
  retry() {
    this.load(1)
  },
})
