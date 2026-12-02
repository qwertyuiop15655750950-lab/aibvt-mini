const features = require('../../utils/features')
const { request } = require('../../utils/request')
const { reviewFile } = require('../../utils/review-file')
const { tracks, trackNames, platforms, platformNames } = require('../../utils/lists')
const states = {
  pending: '待审核',
  rejected: '已驳回',
  needs_info: '待补资料',
  approved: '已核实',
  open: '招募中',
  closing_soon: '即将截止',
  full: '已关闭或招满',
}
const TIER_NAMES = { blue: '蓝V', yellow: '黄V', red: '红V', 蓝V: '蓝V', 黄V: '黄V', 红V: '红V' }
const path = 'agent/verifications'
Page({
  data: {
    features,
    busy: true,
    saving: false,
    identity: '',
    allowed: false,
    tier: '',
    tierName: '',
    rights: [],
    items: [],
    talents: [],
    recruits: [],
    error: '',
    message: '',
  },
  onShow() {
    return this.load()
  },
  async load() {
    this.setData({
      busy: true,
      allowed: false,
      items: [],
      talents: [],
      recruits: [],
      rights: [],
      tier: '',
      tierName: '',
      error: '',
    })
    try {
      const me = await request('me', 'GET', {}, true)
      const verify =
        me.verification && me.verification.memberType === 'agent' ? me.verification : null
      this.setData({ identity: states[verify && verify.status] || '未核实' })
      if (
        !verify ||
        verify.status !== 'approved' ||
        me.memberType !== 'agent' ||
        me.role !== 'agent_admin'
      )
        return
      const [desk, queue] = await Promise.all([
        request('agent/workbench', 'GET', {}, true),
        request(path, 'GET', {}, true),
      ])
      this.setData({
        allowed: true,
        tier: desk.tier || '',
        tierName: TIER_NAMES[desk.tier] || desk.tier || '',
        rights: desk.rights,
        items: queue.items,
        recruits: desk.recruits.map((r) => ({ ...r, label: states[r.status] })),
        talents: desk.talents
          .filter((t) => ![true, 1, 'true', '1'].includes(t.amateur))
          .map((t) => ({
            ...t,
            platformName: platformNames[platforms.indexOf(t.platform)],
            trackName: trackNames[tracks.indexOf(t.track)],
          })),
      })
    } catch (error) {
      this.setData({ error: error.message })
    } finally {
      this.setData({ busy: false })
    }
  },
  file(e) {
    const { id, key } = e.currentTarget.dataset
    reviewFile(path, id, key, (error) => this.setData({ error }))
  },
  async review(e) {
    if (!this.data.allowed || this.data.saving) return
    const { id } = e.currentTarget.dataset
    const { decision, note } = e.detail.value
    if (decision === undefined) {
      this.setData({ error: '请选择审核结果' })
      return
    }
    this.setData({ saving: true, error: '', message: '' })
    try {
      await request(path, 'PATCH', { id, decision, note }, true)
      await this.load()
      this.setData({ message: '审核结果已保存' })
    } catch (error) {
      if (error.message.includes('无权限')) await this.load()
      this.setData({ error: error.message })
    } finally {
      this.setData({ saving: false })
    }
  },
})
