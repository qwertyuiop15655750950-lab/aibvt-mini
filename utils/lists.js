const PAGE_SIZE = 50
const { request } = require('./request')
const region = require('./region')
const tracks = ['meiye', 'meizhuang', 'lvyou', 'shenghuo']
const trackNames = ['美业', '美妆', '旅游', '生活']
const platforms = ['douyin', 'xiaohongshu', 'shipinhao']
const platformNames = ['抖音', '小红书', '视频号']
const statusMap = {
  open: ['招募中', 'open'],
  closing_soon: ['即将截止', 'soon'],
  full: ['已招满', 'full'],
}
// 达人头像：接口没有头像字段时，按名字配内容主题实拍图（push9，真人头像不用 AI 生成脸）；没配到的仍用首字占位
const AVATAR_BY_NAME = {
  三好熊熊: '/assets/stitch/cover-beauty.jpg',
  开局一只猫: '/assets/stitch/avatar-cat.jpg',
  大冤种的收纳大法: '/assets/stitch/avatar-storage.jpg',
  绘梨小日记: '/assets/stitch/avatar-nails.jpg',
  '语菲初彩美甲：佳佳老师': '/assets/stitch/avatar-nails.jpg',
}
const jobCats = { yunying: '运营岗', neirong: '内容岗', xiaoyuan: '校园岗' }
// 不将来源自由文本中的商业报价带入公开页面；费用与薪资只从结构化字段展示。
const safe = (s) =>
  typeof s !== 'string' ||
  /培训机构|收益|佣金|分[成润]|抽成|价格|报价|收入|提成|报酬|薪资|费用|售价|折扣|返利|补贴|成本|利润|营收|变现|流水|[年月日]入|[¥￥$€£]|[\d一二三四五六七八九十百千万亿][\s,.\d]*(?:元|块|万|折|rmb|cny|usd)/i.test(
    s,
  )
    ? ''
    : s
const pad = (n) => (n < 10 ? '0' : '') + n
function day(v) {
  const d = new Date(v)
  return isNaN(d.getTime()) ? '' : d.getMonth() + 1 + '月' + d.getDate() + '日'
}

// 达人分级（总纲 6.3）：粉丝数定级，只展示等级名与粉丝区间，不展示收入数字
function tierOf(text) {
  if (typeof text !== 'string') return null
  const m = /([\d,.]+)\s*([万千亿wWkK]?)/.exec(text.trim())
  if (!m) return null
  let n = parseFloat(m[1].replace(/,/g, ''))
  if (!isFinite(n)) return null
  const unit = m[2]
  if (unit === '万' || unit === 'w' || unit === 'W') n *= 10000
  else if (unit === '千' || unit === 'k' || unit === 'K') n *= 1000
  else if (unit === '亿') n *= 100000000
  if (n < 1000) return { name: '素人', cls: 'tier-0' }
  if (n < 5000) return { name: '尾部达人', cls: 'tier-1' }
  if (n < 20000) return { name: '腰部达人', cls: 'tier-2' }
  if (n < 100000) return { name: '肩部达人', cls: 'tier-3' }
  return { name: '头部达人', cls: 'tier-4' }
}
function publicInfluencer(r) {
  return !!r && ![true, 1, 'true', '1'].includes(r.amateur)
}
const KINDS = ['live', 'camera', 'note']

// 结构化地区字段（省 / 市 / 区县 / 街道）；旧数据只有城市文本。
function regionOf(r) {
  return {
    province: safe(r.province) || '',
    city: safe(r.city) || '',
    district: safe(r.district) || '',
    street: safe(r.street) || '',
  }
}

function display(kind, r) {
  const reg = regionOf(r)
  const item = {
    id: r.id,
    kind,
    status: r.status,
    company: safe(r.company || r.businessName) || '',
    title: safe(r.title || r.name) || '内容详情',
    platform: platformNames[platforms.indexOf(r.platform)] || '',
    track: trackNames[tracks.indexOf(r.track)] || '',
    city: safe(r.city || r.location) || '',
    region: reg,
    placeText: region.place(reg.province, reg.city || r.location, reg.district, reg.street),
    detail: safe(r.content || r.requirements || ''),
  }
  if (kind === 'hot-notes') {
    item.rankText = pad(r.rank || 0)
    item.hotClass = r.rank === 1 ? 'hot-t1' : r.rank === 2 ? 'hot-t2' : r.rank === 3 ? 'hot-t3' : ''
    item.platform = item.platform || item.track
  }
  if (kind === 'influencers') {
    item.initial = item.title.charAt(0)
    item.avatarUrl = AVATAR_BY_NAME[item.title] || ''
    item.followerText = /^(?:\d[\d,.]*\s*[万千wWkK亿]?\+?|未公开)$/.test(
      (r.followerText || '').trim(),
    )
      ? r.followerText
      : '未公开'
    const tier = tierOf(
      Number.isSafeInteger(r.fansCount) && r.fansCount >= 0
        ? String(r.fansCount)
        : item.followerText,
    )
    if (Number.isSafeInteger(r.fansCount) && r.fansCount >= 0)
      item.followerText = String(r.fansCount)
    item.tierName = tier ? tier.name : ''
    item.tierCls = tier ? tier.cls : ''
    item.isXhs = r.platform === 'xiaohongshu'
    const tags = r.tags || []
    item.dotLive = tags.indexOf('live') >= 0
    item.dotCamera = tags.indexOf('camera') >= 0
    item.dotNote = tags.indexOf('note') >= 0
    item.metaText = [
      item.track,
      item.followerText !== '未公开' ? '粉丝 ' + item.followerText : '',
      item.placeText,
    ]
      .filter(Boolean)
      .join(' · ')
    item.work = safe(r.workTitle)
    item.detail = item.work
    item.hasSource = !!r.workUrl
    item.url = r.workUrl || ''
    item.srcText = r.workUrl
      ? /douyin\.com\/user/.test(r.workUrl)
        ? '账号主页 ↗'
        : /douyin\.com/.test(r.workUrl)
          ? '原视频来源 ↗'
          : '来源页 ↗'
      : '主页链接待 App 内补'
  }
  if (kind === 'recruits') {
    const st = statusMap[r.status] || [r.status, '']
    item.statusLabel = st[0]
    item.statusClass = st[1]
    item.dateText = day(r.eventAt)
    item.place = safe(r.place)
    const need = (r.needCamera || 0) + (r.needLive || 0) + (r.needNote || 0) + (r.needAmateur || 0)
    const got =
      Math.min(r.gotCamera || 0, r.needCamera || 0) +
      Math.min(r.gotLive || 0, r.needLive || 0) +
      Math.min(r.gotNote || 0, r.needNote || 0) +
      Math.min(r.gotAmateur || 0, r.needAmateur || 0)
    item.need = need
    item.got = got
    item.left = Math.max(0, need - got)
    item.percent = need ? Math.min(100, Math.round((got * 100) / need)) : 0
    item.canApply =
      r.canApply !== false &&
      (r.status === 'open' || r.status === 'closing_soon') &&
      need > 0 &&
      got < need
    item.fee = typeof r.feePerPerson === 'number' ? r.feePerPerson : null
    item.totalFee = item.fee != null ? need * item.fee : null
    // 四类名额（总纲 4.1）：出镜 / 直播 / 笔记 / 素人
    const quotaDef = [
      ['camera', '出镜达人', 'camera', '镜'],
      ['live', '直播达人', 'live', '直'],
      ['note', '笔记达人', 'note', '笔'],
      ['amateur', '笔记素人', 'off', '素'],
    ]
    item.quota = quotaDef
      .map(([key, label, dot, ch]) => {
        const n = r['need' + key.charAt(0).toUpperCase() + key.slice(1)] || 0
        const g = Math.min(r['got' + key.charAt(0).toUpperCase() + key.slice(1)] || 0, n)
        return { label, dot, ch, need: n, got: g, left: Math.max(0, n - g) }
      })
      .filter((q) => q.need > 0)
  }
  if (kind === 'jobs') {
    item.catLabel = jobCats[r.category] || ''
    item.payText = [
      r.hourlyPay != null ? r.hourlyPay + ' 元/小时' : null,
      r.monthlyPay != null ? r.monthlyPay + ' 元/月' : null,
    ]
      .filter(Boolean)
      .join(' · ')
    item.payHourly = r.hourlyPay != null ? r.hourlyPay + ' 元/小时' : ''
    item.payMonthly = r.monthlyPay != null ? '月薪 ' + r.monthlyPay + ' 元' : ''
    item.headcount = r.headcount || 0
    item.location = safe(r.location)
    item.experience = safe(r.experience)
    item.applyMethod = safe(r.applyMethod)
  }
  return item
}

function listing(kind) {
  return {
    data: {
      kind,
      items: [],
      page: 1,
      total: 0,
      loading: false,
      error: '',
      more: false,
      selected: null,
    },
    // 页面销毁后异步回调仍在跑会触发 __subPageFrameEndTime__ of null，这里做存活保护
    onLoad() {
      this._alive = true
    },
    onShow() {
      return this.load(1)
    },
    onUnload() {
      this._alive = false
      this.run = (this.run || 0) + 1
    },
    async load(page, append = false) {
      const run = (this.run = (this.run || 0) + 1)
      if (this._alive === false) return
      this.setData({
        loading: true,
        error: '',
        selected: null,
        ...(append ? {} : { items: [], more: false }),
      })
      try {
        const r = await request(this.data.kind, 'GET', {
          ...(this.filter || {}),
          ...(this.data.kind === 'influencers' ? { amateur: false } : {}),
          page,
          pageSize: PAGE_SIZE,
        })
        if (run === this.run && this._alive !== false) {
          if (this.data.kind === 'influencers' && r.items.some((x) => !publicInfluencer(x)))
            throw Error('公开资料暂不可用，请稍后重试')
          const rows = (
            this.data.kind === 'influencers' ? r.items.filter(publicInfluencer) : r.items
          ).map((x) => display(this.data.kind, x))
          this.setData({
            items: append ? this.data.items.concat(rows) : rows,
            page: r.page,
            total: r.total,
            more: r.page * r.pageSize < r.total,
          })
          return true
        }
      } catch (e) {
        if (run === this.run && this._alive !== false)
          this.setData({
            error: e.message || '加载失败，请重试',
            ...(append ? {} : { items: [], total: 0, more: false }),
          })
      } finally {
        if (run === this.run && this._alive !== false) this.setData({ loading: false })
      }
    },
    prev() {
      if (this.data.page > 1) this.load(this.data.page - 1)
    },
    next() {
      if (this.data.more) this.load(this.data.page + 1)
    },
    onReachBottom() {
      if (!this.data.loading && this.data.more) this.load(this.data.page + 1, true)
    },
    retry() {
      return this.load(1)
    },
    onPullDownRefresh() {
      return this.load(1).finally(() => wx.stopPullDownRefresh())
    },
  }
}

// 达人库/爆文榜共用：平台 + 赛道胶囊筛选（服务端分页，前端不做本地过滤）
function filtered(kind) {
  const list = listing(kind)
  return {
    ...list,
    data: { ...list.data, platformIndex: 0, trackIndex: 0, kindIndex: 0 },
    pick(e) {
      const d = e.currentTarget.dataset
      this.setData({ [d.key]: Number(d.value) })
      this.search()
    },
    search() {
      const d = this.data
      this.filter = {
        track: tracks[d.trackIndex - 1] || '',
        platform: platforms[d.platformIndex - 1] || '',
        ...(kind === 'influencers' && KINDS[d.kindIndex - 1]
          ? { kind: KINDS[d.kindIndex - 1] }
          : {}),
        ...(kind === 'influencers' ? { q: d.query.trim(), city: d.city.trim() } : {}),
      }
      return this.load(1)
    },
  }
}
module.exports = {
  PAGE_SIZE,
  publicInfluencer,
  tierOf,
  safe,
  filtered,
  listing,
  display,
  tracks,
  trackNames,
  platforms,
  platformNames,
  statusMap,
}
