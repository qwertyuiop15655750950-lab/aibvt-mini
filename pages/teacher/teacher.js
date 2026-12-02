const features = require('../../utils/features')
const { request } = require('../../utils/request')
const labels = {
  draft: '草稿',
  pending: '待审核',
  rejected: '已驳回',
  needs_info: '待补资料',
  published: '已发布',
  archived: '已下架',
}
Page({
  data: { features, courses: [], videos: [], busy: true, error: '' },
  onShow() {
    return this.load()
  },
  async load() {
    this.setData({ busy: true, error: '', courses: [], videos: [] })
    try {
      const { items, videos } = await request('teacher/courses', 'GET', {}, true)
      this.setData({
        videos,
        courses: items.map((item) => ({
          ...item,
          label: labels[item.status === 'draft' ? item.reviewStatus || 'draft' : item.status],
          editable: item.status === 'draft' && item.reviewStatus !== 'pending',
        })),
      })
    } catch (error) {
      this.setData({ error: error.message })
    } finally {
      this.setData({ busy: false })
    }
  },
})
