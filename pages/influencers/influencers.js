const { filtered, trackNames, platformNames } = require('../../utils/lists')
const region = require('../../utils/region')
const REGION = region.cityPicker()
// 城市筛选：全部 + 热门城市（省 + 市，接口按“省 + 市”匹配）+ 全国各省。街道/区县用搜索框按关键词查。
const CITY_OPTIONS = [{ label: '城市', value: '' }, { label: '全部城市', value: '全部' }]
  .concat(REGION.hot.map((c) => ({ label: c.n, value: region.match(c.n, REGION).value })))
  .concat(
    REGION.all
      .filter((p) => !REGION.hot.some((h) => h.n === p.n))
      .map((p) => ({ label: p.n, value: p.n })),
  )
const list = filtered('influencers')
const baseSearch = list.search
// 达人分级分组：头部 → 肩部 → 腰部 → 尾部 → 素人（总纲 6.3 粉丝区间）
const GROUP_ORDER = [
  { cls: 'tier-4', name: '头部达人' },
  { cls: 'tier-3', name: '肩部达人' },
  { cls: 'tier-2', name: '腰部达人' },
  { cls: 'tier-1', name: '尾部达人' },
  { cls: 'tier-0', name: '素人' },
]

Page({
  ...list,
  data: {
    ...list.data,
    platforms: ['全部'].concat(platformNames),
    tracks: ['全部'].concat(trackNames),
    kinds: ['全部达人', '直播达人', '出镜达人', '笔记达人'],
    query: '',
    city: '',
    cityIndex: 0,
    cityOptions: CITY_OPTIONS.map((x) => x.label),
    grouped: false,
    groups: [],
  },
  async load(page, append = false) {
    if (!append) this.setData({ groups: [] })
    const result = await list.load.call(this, page, append)
    if (this._alive !== false && this.data.grouped) this.groupItems()
    return result
  },
  async onShow() {
    await this.load(1)
    if (this.data.grouped) this.groupItems()
  },
  async onReachBottom() {
    if (!this.data.loading && this.data.more) {
      await this.load(this.data.page + 1, true)
      if (this.data.grouped) this.groupItems()
    }
  },
  async search() {
    await baseSearch.call(this)
    if (this.data.grouped) this.groupItems()
  },
  toggleGroup() {
    const grouped = !this.data.grouped
    this.setData({ grouped })
    if (grouped) this.groupItems()
  },
  groupItems() {
    const byCls = {}
    this.data.items.forEach((it) => {
      const k = it.tierCls || 'none'
      ;(byCls[k] = byCls[k] || []).push(it)
    })
    const groups = GROUP_ORDER.filter((g) => byCls[g.cls] && byCls[g.cls].length).map((g) => ({
      name: g.name,
      cls: g.cls,
      items: byCls[g.cls],
    }))
    if (byCls.none && byCls.none.length) groups.push({ name: '待分级', cls: '', items: byCls.none })
    this.setData({ groups })
  },
  pickFilter(e) {
    const key = e.currentTarget.dataset.key
    this.setData({ [key]: Number(e.detail.value) })
    return this.search()
  },
  clearFilters() {
    this.setData({ platformIndex: 0, kindIndex: 0, trackIndex: 0, query: '', city: '', cityIndex: 0 })
    return this.search()
  },
  pickCity(e) {
    const i = Number(e.detail.value)
    const option = CITY_OPTIONS[i] || CITY_OPTIONS[0]
    this.setData({ cityIndex: i, city: option.value })
    return this.search()
  },
  onSearch(e) {
    this.setData({ query: e.detail.value })
    return this.search()
  },
  openProfile(e) {
    const id = e.currentTarget.dataset.id
    const item = this.data.items.find((x) => String(x.id) === String(id))
    if (item)
      wx.navigateTo({
        url: '/pages/influencer-detail/influencer-detail?id=' + encodeURIComponent(item.id),
      })
  },
})
