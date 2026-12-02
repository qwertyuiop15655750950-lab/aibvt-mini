const { listing } = require('../../utils/lists')
const { request, session } = require('../../utils/request')
const region = require('../../utils/region')
const list = listing('recruits')
const baseLoad = list.load
const filterFields = { city: 'city', track: 'track', status: 'statusLabel' }
const PICKER = region.cityPicker()
// 当前选中的地区分级（省 / 市 / 区县 / 街道），供列表筛选匹配用。
const regionSel = (filters) => (filters && filters.city ? region.match(filters.city, PICKER) : { level: 'any' })
// 三列级联城市下拉：省 / 市 / 区县；每列首项“全部”表示不限。
const cityRange0 = () => [['全部'].concat(PICKER.all.map((p) => p.n)), ['全部'], ['全部']]

Page({
  ...list,
  data: {
    ...list.data,
    visibleItems: [],
    filterOptions: {},
    filterIndexes: {},
    busy: false,
    cityPickerOpen: false,
    cityHead: '',
    cityOptions: [],
    cityLabel: '全部',
    cityMultiRange: cityRange0(),
    cityMultiIndex: [0, 0, 0],
    typeLabel: '类型',
    trackLabel: '赛道',
    statusLabel: '全部',
  },

  async load(page, append = false) {
    if (!append)
      this.setData({
        visibleItems: [],
        filterOptions: {},
        filterIndexes: {},
        cityPickerOpen: false,
        cityHead: '',
      })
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
      cityPickerOpen: false,
      cityHead: '',
      cityLabel: '全部',
      cityMultiRange: cityRange0(),
      cityMultiIndex: [0, 0, 0],
      typeLabel: '类型',
      trackLabel: '赛道',
      statusLabel: '全部',
    })
    await this.load(1)
  },

  resetFilters() {
    this.filters = {}
    this.setData({
      cityPickerOpen: false,
      cityHead: '',
      cityLabel: '全部',
      cityMultiRange: cityRange0(),
      cityMultiIndex: [0, 0, 0],
      typeLabel: '类型',
      trackLabel: '赛道',
      statusLabel: '全部',
    })
    this.applyFilters()
  },

  chooseFilter(e, raw) {
    const key = e.currentTarget.dataset.key
    const labels = {
      city: 'cityLabel',
      type: 'typeLabel',
      track: 'trackLabel',
      status: 'statusLabel',
    }
    const value = raw !== undefined ? raw : (this.data.filterOptions[key] || [])[e.detail.value]
    if (!labels[key] || value === undefined) return
    this.filters = { ...(this.filters || {}), [key]: value === '全部' ? '' : value }
    this.setData({
      [labels[key]]:
        value === '全部' ? (key === 'type' ? '类型' : key === 'track' ? '赛道' : value) : value,
      ...(key === 'city' ? { cityPickerOpen: false, cityHead: '' } : {}),
    })
    this.applyFilters()
  },

  // 三列级联城市下拉：滚到哪列就刷新下一列的选项。
  onCityColumnChange(e) {
    const { column, value } = e.detail
    const range = this.data.cityMultiRange.map((col) => col.slice())
    const index = this.data.cityMultiIndex.slice()
    if (column === 0) {
      index[0] = value
      index[1] = 0
      index[2] = 0
      range[1] = value === 0 ? ['全部'] : ['全部'].concat(region.cityNames(range[0][value]))
      range[2] = ['全部']
    } else if (column === 1) {
      index[1] = value
      index[2] = 0
      range[2] =
        value === 0
          ? ['全部']
          : ['全部'].concat(region.districtOptions(range[1][value]).map((o) => o.label))
    }
    this.setData({ cityMultiRange: range, cityMultiIndex: index })
  },

  // 三列确认：取最深一列非“全部”的值；区县重名时用“省 - 市 - 区县”全称。
  chooseCityMulti(e) {
    const [pi, ci, di] = e.detail.value
    const range = this.data.cityMultiRange
    let value = ''
    let label = '全部'
    if (di > 0) {
      const opt = region.districtOptions(range[1][ci])[di - 1]
      value = (opt && opt.id) || range[2][di]
      label = (opt && opt.label) || range[2][di]
    } else if (ci > 0) {
      value = range[1][ci]
      label = value
    } else if (pi > 0) {
      value = range[0][pi]
      label = value
    }
    this.filters = { ...(this.filters || {}), city: value }
    this.setData({ cityLabel: label, cityMultiIndex: e.detail.value })
    this.applyFilters()
  },

  applyFilters() {
    const filters = this.filters || {}
    const city = regionSel(filters)
    const hit = (item) => {
      if (city.level === 'any') return true
      const f = item.region || {}
      if (city.level === 'province') return region.norm(f.province) === region.norm(city.value)
      if (city.level === 'city') return region.norm(f.city) === region.norm(city.value)
      if (city.level === 'district') return region.norm(f.district) === region.norm(city.value)
      return [f.street, item.location, item.place, item.city].some(
        (v) => v && String(v).indexOf(city.value) >= 0,
      )
    }
    const visibleItems = this.data.items.filter(
      (item) =>
        hit(item) &&
        (!filters.type || item.platform === filters.type || item.catLabel === filters.type) &&
        (!filters.track || item.track === filters.track) &&
        (!filters.status || item.statusLabel === filters.status || item.status === filters.status),
    )
    const fields = {
      ...filterFields,
      type: this.data.kind === 'recruits' ? 'platform' : 'catLabel',
    }
    // 城市下拉只列已加载数据里真实存在的省 / 市。
    const cities = []
    this.data.items.forEach((item) => {
      ;[item.city, item.region && item.region.province].forEach((v) => v && cities.push(v))
    })
    const filterOptions = Object.fromEntries(
      Object.entries(fields).map(([key, field]) => [
        key,
        [
          '全部',
          ...new Set(
            (key === 'city'
              ? cities.length
                ? cities
                : filters[key]
                  ? [filters[key]]
                  : []
              : this.data.items.map((item) => item[field])
            ).filter(Boolean),
          ),
        ],
      ]),
    )
    if (filterOptions.city.indexOf('全部') !== 0) filterOptions.city.unshift('全部')
    if (filters.city && filterOptions.city.indexOf(filters.city) < 0) filterOptions.city.push(filters.city)
    const filterIndexes = Object.fromEntries(
      Object.entries(filterOptions).map(([key, options]) => [
        key,
        Math.max(0, options.indexOf(filters[key])),
      ]),
    )
    this.setData({ visibleItems, filterOptions, filterIndexes })
  },

  detail(e) {
    if (this.data.cityPickerOpen) return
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
