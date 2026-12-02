const features = require('../../utils/features')
const { request, assetUrl } = require('../../utils/request')
const { display, publicInfluencer } = require('../../utils/lists')
function formatMonthDay(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.getMonth() + 1 + '月' + date.getDate() + '日'
}

// 接口未提供封面时，按课程分类使用包内图片。
const COVER_BY_CAT = {
  拍摄剪辑: '/assets/stitch/hero-campus.jpg',
  账号基础: '/assets/stitch/cover-desk.jpg',
  生活选题: '/assets/stitch/cover-desk.jpg',
  内容策划: '/assets/stitch/cover-plan.jpg',
  数据复盘: '/assets/stitch/cover-plan.jpg',
  美业运营: '/assets/stitch/cover-beauty.jpg',
  美妆种草: '/assets/stitch/cover-beauty.jpg',
  旅游内容: '/assets/stitch/cover-travel.jpg',
}
function influencerCard(influencer) {
  const card = display('influencers', influencer)
  const followers = card.followerText === '未公开' ? '' : '粉丝 ' + card.followerText
  return {
    ...card,
    meta1: [card.track, followers].filter(Boolean).join(' · '),
    meta2: card.city || '',
  }
}

Page({
  data: {
    features,
    loading: true,
    error: '',
    annList: [],
    annTab: '全部',
    annTabs: ['全部'],
    annShown: [],
    courses: [],
    flowItems: [],
    flowPaused: false,
    jobs: [],
    hotNotes: [],
    recruits: [],
    talents: [],
    navTop: 44,
    navHeight: 44,
    navReserve: 16,
  },
  onLoad() {
    this._alive = true
    this.setNativeHeader()
  },
  onShow() {
    return this.load()
  },
  onPullDownRefresh() {
    return this.load().finally(() => wx.stopPullDownRefresh())
  },
  onUnload() {
    this._alive = false
    this._requestId = (this._requestId || 0) + 1
  },
  setNativeHeader() {
    try {
      const info = wx.getWindowInfo
        ? wx.getWindowInfo()
        : wx.getSystemInfoSync
          ? wx.getSystemInfoSync()
          : {}
      const menu = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null
      if (!menu || !menu.height || !info.windowWidth) return
      const navTop = info.statusBarHeight || menu.top || 44
      const gap = Math.max(4, menu.top - navTop)
      this.setData({
        navTop,
        navHeight: menu.height + gap * 2,
        navReserve: info.windowWidth - menu.left + 8,
      })
    } catch (_) {}
  },
  async load() {
    if (!this._alive) return
    const requestId = (this._requestId || 0) + 1
    this._requestId = requestId
    this.setData({ loading: true, error: '' })
    try {
      const [home, coursePage, jobPage] = await Promise.all([
        request('home'),
        request('courses', 'GET', { pageSize: 8 }),
        request('jobs', 'GET', { pageSize: 6 }).catch(() => ({ items: [] })),
      ])
      // 页面退出或较新的刷新已经开始时，丢弃这次响应。
      if (!this._alive || requestId !== this._requestId) return
      const announcements = (home.announcements || []).map((announcement) => ({
        id: announcement.id,
        title: announcement.title,
        cat: announcement.categoryName,
        src:
          announcement.source && announcement.source !== '待发布'
            ? '来源：' + announcement.source
            : formatMonthDay(announcement.publishedAt),
      }))
      const categories = announcements.map((announcement) => announcement.cat).filter(Boolean)
      const courseItems = coursePage.items.map((course) => ({
        ...course,
        coverUrl: assetUrl(course.coverUrl) || COVER_BY_CAT[course.categoryName] || '',
        initial: (course.title || '课').charAt(0),
      }))
      this.setData({
        loading: false,
        error: '',
        annList: announcements,
        annTabs: ['全部', ...new Set(categories)],
        annShown: announcements,
        courses: courseItems,
        // 海报带无缝循环：同一份课程复制两份，动画平移 -50% 后接回起点
        flowItems: courseItems.concat(courseItems),
        jobs: (jobPage.items || []).slice(0, 6).map((job) => display('jobs', job)),
        recruits: (home.recruits || []).slice(0, 6).map((recruit) => display('recruits', recruit)),
        talents: (home.influencers || []).filter(publicInfluencer).slice(0, 6).map(influencerCard),
        // 走 display() 的 safe() 过滤：标题含收益/佣金/价格数字时降级为“内容详情”。
        hotNotes: (home.hotNotes || []).slice(0, 5).map((note) => ({
          id: note.id,
          rank: note.rank,
          cls: note.rank <= 3 ? 'hot-t' + note.rank : '',
          title: display('hot-notes', note).title,
          meta: note.creatorName + ' · 热度 ' + (note.score || 0).toLocaleString(),
        })),
      })
    } catch (e) {
      if (requestId === this._requestId && this._alive)
        this.setData({
          loading: false,
          error: e.message,
          annList: [],
          courses: [],
          flowItems: [],
          jobs: [],
          recruits: [],
          talents: [],
          hotNotes: [],
        })
    }
  },
  pauseFlow() {
    this.setData({ flowPaused: true })
  },
  resumeFlow() {
    this.setData({ flowPaused: false })
  },
  pickAnnTab(e) {
    const tab = e.currentTarget.dataset.tab
    const ann = this.data.annList
    this.setData({ annTab: tab, annShown: tab === '全部' ? ann : ann.filter((a) => a.cat === tab) })
  },
  openRecruit(e) {
    const item = this.data.recruits[e.currentTarget.dataset.i]
    if (!item) return
    wx.navigateTo({ url: '/pages/recruit-detail/recruit-detail?id=' + encodeURIComponent(item.id) })
  },
  openTalent(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    wx.navigateTo({
      url: '/pages/influencer-detail/influencer-detail?id=' + encodeURIComponent(id),
    })
  },
  retry() {
    this.load()
  },
})
