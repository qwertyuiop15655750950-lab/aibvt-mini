const { listing } = require('../../utils/lists')
const { request, session } = require('../../utils/request')
const list = listing('recruits')
const baseLoad = list.load
const filterFields = { city: 'city', track: 'track', status: 'statusLabel' }

Page({
  ...list,
  data: {
    ...list.data,
    visibleItems: [],
    filterOptions: {},
    filterIndexes: {},
    busy: false,
    cityLabel: '全部',
    typeLabel: '类型',
    trackLabel: '赛道',
    statusLabel: '全部',
  },

  async load(page, append = false) {
    if (!append) this.setData({ visibleItems: [], filterOptions: {}, filterIndexes: {} })
    await baseLoad.call(this, page, append)
    if (this._alive !== false) this.applyFilters()
  },

  async tab(e) {
    if (this.data.busy) return
    const kind = e.currentTarget.dataset.kind
    if (!['recruits', 'jobs'].includes(kind) || kind === this.data.kind) return
    this.filters = {}
    this.setData({
      kind,
      items: [],
      visibleItems: [],
      filterOptions: {},
      filterIndexes: {},
      page: 1,
      more: false,
      selected: null,
      cityLabel: '全部',
      typeLabel: '类型',
      trackLabel: '赛道',
      statusLabel: '全部',
    })
    await this.load(1)
  },

  resetFilters() {
    this.filters = {}
    this.setData({
      cityLabel: '全部',
      typeLabel: '类型',
      trackLabel: '赛道',
      statusLabel: '全部',
    })
    this.applyFilters()
  },

  chooseFilter(e) {
    const key = e.currentTarget.dataset.key
    const labels = {
      city: 'cityLabel',
      type: 'typeLabel',
      track: 'trackLabel',
      status: 'statusLabel',
    }
    const value = (this.data.filterOptions[key] || [])[e.detail.value]
    if (!labels[key] || value === undefined) return
    this.filters = { ...(this.filters || {}), [key]: value === '全部' ? '' : value }
    this.setData({
      [labels[key]]:
        value === '全部' ? (key === 'type' ? '类型' : key === 'track' ? '赛道' : value) : value,
    })
    this.applyFilters()
  },

  applyFilters() {
    const filters = this.filters || {}
    const visibleItems = this.data.items.filter(
      (item) =>
        (!filters.city || item.city === filters.city || item.location === filters.city) &&
        (!filters.type || item.platform === filters.type || item.catLabel === filters.type) &&
        (!filters.track || item.track === filters.track) &&
        (!filters.status || item.statusLabel === filters.status || item.status === filters.status),
    )
    const fields = {
      ...filterFields,
      type: this.data.kind === 'recruits' ? 'platform' : 'catLabel',
    }
    const filterOptions = Object.fromEntries(
      Object.entries(fields).map(([key, field]) => [
        key,
        [
          '全部',
          ...new Set([filters[key], ...this.data.items.map((item) => item[field])].filter(Boolean)),
        ],
      ]),
    )
    const filterIndexes = Object.fromEntries(
      Object.entries(filterOptions).map(([key, options]) => [
        key,
        Math.max(0, options.indexOf(filters[key])),
      ]),
    )
    this.setData({ visibleItems, filterOptions, filterIndexes })
  },

  detail(e) {
    if (this.data.busy) return
    const item = this.data.visibleItems[e.currentTarget.dataset.i]
    if (!item) return
    wx.navigateTo({
      url:
        '/pages/recruit-detail/recruit-detail?id=' +
        encodeURIComponent(item.id) +
        '&kind=' +
        this.data.kind,
    })
  },

  back() {
    if (!this.data.busy) this.setData({ selected: null })
  },

  async publish() {
    if (this.data.busy) return
    if (!session().token) {
      wx.showToast({ title: '请先到「我的」登录', icon: 'none' })
      return
    }
    this.setData({ busy: true })
    try {
      const me = await request('me', 'GET', {}, true)
      const approved =
        me &&
        me.memberType === 'merchant' &&
        me.verification &&
        me.verification.status === 'approved'
      if (approved) {
        wx.navigateTo({ url: '/pages/merchant/recruit' })
        return
      }
      wx.showModal({
        title: '需要商家认证',
        content: '发布招聘需求仅面向已通过审核的合规招募商家。',
        confirmText: '去认证',
        success: (r) => {
          if (r.confirm) wx.navigateTo({ url: '/pages/verification/verification?type=merchant' })
        },
      })
    } catch (e) {
      wx.showToast({ title: e.message, icon: 'none' })
    } finally {
      this.setData({ busy: false })
    }
  },
})
