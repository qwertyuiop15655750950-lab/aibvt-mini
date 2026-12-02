const features = require('../../utils/features')
const { request, assetUrl } = require('../../utils/request')
const { reviewFile } = require('../../utils/review-file')

const tabs = [
  { id: 'identity', label: '实名 / 身份' },
  { id: 'application', label: '报名申请' },
  { id: 'course', label: '课程' },
  { id: 'job', label: '招聘岗位' },
  { id: 'contract', label: '电子协议' },
]
const status = {
  PENDING: '待签',
  SIGNED: '已签署',
  VOIDED: '已作废',
  pending: '待审核',
  approved: '已通过',
  rejected: '已驳回',
  needs_info: '待补资料',
}
const identities = { student: '学生', merchant: '企业', creator: '老师', agent: '代理商' }
const path = 'admin/reviews'
Page({
  data: {
    features,
    tabs,
    kind: 'identity',
    busy: true,
    saving: false,
    items: [],
    status,
    identities,
    playbackUrl: '',
    error: '',
    message: '',
  },
  onShow() {
    return this.load()
  },
  onUnload() {
    this.run = (this.run || 0) + 1
  },
  tab(e) {
    if (this.data.saving) return
    this.setData({ kind: e.currentTarget.dataset.kind, message: '' })
    return this.load()
  },
  async load() {
    const run = (this.run = (this.run || 0) + 1)
    const { kind } = this.data
    this.setData({ busy: true, error: '', items: [], playbackUrl: '' })
    try {
      const data = await request(
        kind === 'contract' ? 'admin/creator-contracts' : path,
        'GET',
        kind === 'contract' ? {} : { kind },
        true,
      )
      if (run === this.run) this.setData({ items: data.items })
    } catch (error) {
      if (run === this.run) this.setData({ error: error.message })
    } finally {
      if (run === this.run) this.setData({ busy: false })
    }
  },
  file(e) {
    const { id, key } = e.currentTarget.dataset
    reviewFile(path, id, key, (error) => this.setData({ error }))
  },
  async preview(e) {
    const { id, lesson } = e.currentTarget.dataset
    if (!/^[a-z0-9_-]+$/.test(id) || !/^[a-z0-9_-]+$/.test(lesson)) return
    const run = this.run
    const previewRun = (this.previewRun = (this.previewRun || 0) + 1)
    const current = () => run === this.run && previewRun === this.previewRun
    this.setData({ playbackUrl: '', error: '' })
    try {
      const data = await request('courses/' + id + '/playback/' + lesson, 'POST', {}, true, {
        headers: { 'x-review-preview': '1' },
      })
      if (current()) this.setData({ playbackUrl: assetUrl(data.playbackUrl) })
    } catch (error) {
      if (current()) this.setData({ error: error.message })
    }
  },
  closePreview() {
    this.previewRun = (this.previewRun || 0) + 1
    this.setData({ playbackUrl: '' })
  },
  async review(e) {
    const { kind, saving } = this.data
    if (kind === 'contract' || saving) return
    const { id } = e.currentTarget.dataset
    const { decision, note, slot } = e.detail.value
    if (!decision) {
      this.setData({ error: '请选择审核结果' })
      return
    }
    this.setData({ saving: true, error: '', message: '' })
    try {
      const result = await request(
        path,
        'PATCH',
        { kind, id, decision, note, ...(slot ? { slot } : {}) },
        true,
      )
      await this.load()
      this.setData({
        message: '审核状态：' + status[result.status] + (result.note ? ' · ' + result.note : ''),
      })
    } catch (error) {
      if (error.message.includes('无权限')) this.setData({ items: [], playbackUrl: '' })
      this.setData({ error: error.message })
    } finally {
      this.setData({ saving: false })
    }
  },
})
