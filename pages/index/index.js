const features = require('../../utils/features')
const { request, assetUrl } = require('../../utils/request')
const { display, publicInfluencer } = require('../../utils/lists')
const fmt = (v) => {
  const d = new Date(v)
  return isNaN(d.getTime()) ? '' : d.getMonth() + 1 + '月' + d.getDate() + '日'
}
// 课程封面：接口没给图时按分类配本地实拍图（push8）；接口有图时优先用接口的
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
    this._run = (this._run || 0) + 1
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
    const run = (this._run = (this._run || 0) + 1)
    this.setData({ loading: true, error: '' })
    try {
      const [d, c, j] = await Promise.all([
        request('home'),
        request('courses', 'GET', { pageSize: 8 }),
        request('jobs', 'GET', { pageSize: 6 }).catch(() => ({ items: [] })),
      ])
      const ann = (d.announcements || []).map((a) => ({
        id: a.id,
        title: a.title,
        cat: a.categoryName,
        src: a.source && a.source !== '待发布' ? '来源：' + a.source : fmt(a.publishedAt),
      }))
      const annTabs = ['全部'].concat(Array.from(new Set(ann.map((a) => a.cat).filter(Boolean))))
      if (run !== this._run || !this._alive) return
      const courseItems = c.items.map((course) => ({
        ...course,
        coverUrl: assetUrl(course.coverUrl) || COVER_BY_CAT[course.categoryName] || '',
        initial: (course.title || '课').charAt(0),
      }))
      this.setData({
        loading: false,
        error: '',
        annList: ann,
        annTabs,
        annShown: ann,
        courses: courseItems,
        // 海报带无缝循环：同一份课程复制两份，动画平移 -50% 后接回起点
        flowItems: courseItems.concat(courseItems),
        jobs: (j.items || []).slice(0, 6).map((x) => display('jobs', x)),
        recruits: (d.recruits || []).slice(0, 6).map((r) => display('recruits', r)),
        talents: (d.influencers || [])
          .filter(publicInfluencer)
          .slice(0, 6)
          .map((x) => {
            const it = display('influencers', x)
            it.meta1 = [it.track, it.followerText !== '未公开' ? '粉丝 ' + it.followerText : '']
              .filter(Boolean)
              .join(' · ')
            it.meta2 = it.city || ''
            return it
          }),
        // 走 display() 的 safe() 过滤：标题含收益/佣金/价格数字时降级为“内容详情”。
        hotNotes: (d.hotNotes || []).slice(0, 5).map((n) => ({
          id: n.id,
          rank: n.rank,
          cls: n.rank <= 3 ? 'hot-t' + n.rank : '',
          title: display('hot-notes', n).title,
          meta: n.creatorName + ' · 热度 ' + (n.score || 0).toLocaleString(),
        })),
      })
    } catch (e) {
      if (run === this._run && this._alive)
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
