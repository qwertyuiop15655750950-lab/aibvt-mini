const { request } = require('../../utils/request')
const TIER_NAMES = { blue: '蓝V', yellow: '黄V', red: '红V', 蓝V: '蓝V', 黄V: '黄V', 红V: '红V' }
// 总纲 6.7：代理会员三档（保证金 + 年费 + 权益）
const TIERS = [
  { key: 'blue', name: '蓝V', rights: ['发布招募公告'] },
  {
    key: 'yellow',
    name: '黄V',
    rights: ['蓝V 全部权益', '达人库浏览（脱敏，无联系方式）', '定向邀约'],
  },
  {
    key: 'red',
    name: '红V',
    rights: [
      '黄V 全部权益',
      '招聘全功能',
      '人气达人专区与高级筛选',
      '活动联合发起',
      '数据报表',
      '专属对接',
    ],
  },
]
Page({
  data: {
    tiers: TIERS,
    tier: '',
    tierName: '',
    checking: true,
    navTop: 44,
    navHeight: 44,
    navReserve: 16,
  },
  onLoad() {
    this.setNativeHeader()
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
  onShow() {
    return this.loadTier()
  },
  async loadTier() {
    this.setData({ checking: true, tier: '', tierName: '' })
    try {
      const desk = await request('agent/workbench', 'GET', {}, true)
      const raw = desk && desk.tier ? String(desk.tier) : ''
      this.setData({ tier: raw, tierName: TIER_NAMES[raw] || raw })
    } catch (e) {
      /* 未登录或非代理：只展示等级说明，不报错 */
    } finally {
      this.setData({ checking: false })
    }
  },
  goBack() {
    wx.navigateBack({ delta: 1, fail: () => wx.switchTab({ url: '/pages/mine/mine' }) })
  },
  openTier(e) {
    const tier = e.currentTarget.dataset.tier
    if (TIERS.some((t) => t.key === tier))
      wx.navigateTo({ url: '/pages/membership-payment/membership-payment?tier=' + tier })
  },
})
