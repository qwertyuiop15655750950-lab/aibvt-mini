const { request, assetUrl } = require('../../utils/request')
const ALL_CATEGORIES = { id: '', name: '全部分类' }
const DIFF = { beginner: '新手', intermediate: '进阶', advanced: '高阶' }

Page({
  data: {
    visibleItems: [],
    categoryOptions: [ALL_CATEGORIES],
    categoryIndex: 0,
    levelIndex: 0,
    levels: ['全部难度', '新手', '进阶', '高阶'],
    activeId: '',
    page: 1,
    more: false,
    loading: false,
    error: '',
    query: '',
    level: '全部难度',
  },
  onLoad(q) {
    this._alive = true
    this.setData({ activeId: (q && q.categoryId) || '' })
  },
  onShow() {
    return this.retry()
  },
  onPullDownRefresh() {
    return this.retry().finally(() => wx.stopPullDownRefresh())
  },
  onUnload() {
    this._alive = false
    this.run = (this.run || 0) + 1
  },
  async load(page) {
    const run = (this.run = (this.run || 0) + 1)
    const { activeId, query, level } = this.data
    const difficulty = Object.keys(DIFF).find((key) => DIFF[key] === level)
    this.setData({
      loading: true,
      error: '',
      ...(page === 1 ? { visibleItems: [], more: false } : {}),
    })
    try {
      const result = await request('courses', 'GET', {
        page,
        pageSize: 50,
        categoryId: activeId,
        q: query.trim(),
        difficulty: difficulty || '',
      })
      if (!this._alive || run !== this.run) return
      if (activeId && !result.categories.some((cat) => cat.id === activeId)) {
        this.setData({ activeId: '' })
        return this.load(1)
      }
      const items = result.items.map((course) => ({
        id: course.id,
        title: course.title,
        summary: course.summary || '',
        coverUrl: assetUrl(course.coverUrl),
        categoryName: course.categoryName || '课程',
        teacher: course.teacher || '',
        diff: DIFF[course.difficulty] || course.difficulty || '',
      }))
      this.setData({
        loading: false,
        page: result.page,
        more: result.page * result.pageSize < result.total,
        visibleItems: page === 1 ? items : this.data.visibleItems.concat(items),
        categoryOptions: [ALL_CATEGORIES, ...result.categories],
        categoryIndex: activeId
          ? result.categories.findIndex((category) => category.id === activeId) + 1
          : 0,
      })
    } catch (error) {
      if (this._alive && run === this.run)
        this.setData({
          loading: false,
          error: error.message || '课程加载失败',
          visibleItems: [],
          more: false,
        })
    }
  },
  pickCat(e) {
    const categoryIndex = Number(e.detail.value)
    const category = this.data.categoryOptions[categoryIndex]
    if (!category) return
    this.setData({ activeId: category.id, categoryIndex })
    return this.retry()
  },
  clearFilters() {
    this.setData({
      activeId: '',
      categoryIndex: 0,
      query: '',
      level: this.data.levels[0],
      levelIndex: 0,
    })
    return this.retry()
  },
  retry() {
    return this.load(1)
  },
  next() {
    if (!this.data.loading && this.data.more) return this.load(this.data.page + 1)
  },
  onSearch(e) {
    this.setData({ query: e.detail.value })
    return this.retry()
  },
  pickLevel(e) {
    const levelIndex = Number(e.detail.value)
    this.setData({ level: this.data.levels[levelIndex], levelIndex })
    return this.retry()
  },
})
