const { request, session } = require('../../utils/request')
const { money } = require('../../utils/business')
const labels = { CLAIMED: '待交付', SUBMITTED: '待审核', RETURNED: '待补交', APPROVED: '已通过' }
Page({
  data: {
    tabs: ['可领任务', '我的交付', '待结算'],
    tab: 0,
    tasks: [],
    claims: [],
    pending: [],
    settlements: [],
    busy: false,
    loading: false,
    settlementError: '',
    error: '',
  },
  onShow() {
    return this.load()
  },
  onUnload() {
    this.closed = true
    this.loadRun = (this.loadRun || 0) + 1
  },
  switchTab(e) {
    this.setData({ tab: Number(e.currentTarget.dataset.index) })
  },
  async load() {
    const run = (this.loadRun = (this.loadRun || 0) + 1),
      token = session().token
    const current = () => !this.closed && run === this.loadRun && token === session().token
    this.setData({
      loading: true,
      error: '',
      settlementError: '',
      tasks: [],
      claims: [],
      pending: [],
      settlements: [],
    })
    const [tasksResult, settlementResult] = await Promise.allSettled([
      request('student-tasks', 'GET', {}, true),
      request('settlements', 'GET', {}, true),
    ])
    if (!current()) return
    const next = { loading: false }
    if (tasksResult.status === 'fulfilled') {
      const r = tasksResult.value
      if (!r || !Array.isArray(r.claims) || !Array.isArray(r.tasks))
        next.error = '任务响应异常，请重试'
      else {
        const claims = r.claims.map((c) => ({
          ...c,
          label: labels[c.status] || '状态待确认',
          amount: c.reward ? money(c.reward.amountCents) : '',
        }))
        next.tasks = r.tasks.map((t) => ({
          ...t,
          typeLabel:
            t.type === 'coursework'
              ? '课程作业'
              : t.type === 'commercial'
                ? '商单任务'
                : '任务类型以发布说明为准',
          deadlineText: t.deadline ? new Date(t.deadline).toLocaleString() : '待确认',
        }))
        next.claims = claims
        next.pending = claims.filter((c) => c.reward && !c.reward.settlementId)
      }
    } else next.error = tasksResult.reason.message || '任务加载失败，请重试'
    if (settlementResult.status === 'fulfilled') {
      const r = settlementResult.value
      if (!r || !Array.isArray(r.items)) next.settlementError = '结算响应异常，请重试'
      else
        next.settlements = r.items.map((s) => ({
          ...s,
          studentAmount: money(s.totalStudentCents),
          statusLabel:
            { PENDING: '待对账', CONFIRMED: '已对账', SETTLED: '已结算' }[s.status] || '状态待确认',
          items: (s.items || []).map((i) => ({ ...i, amount: money(i.amountCents) })),
        }))
    } else next.settlementError = settlementResult.reason.message || '结算记录加载失败，请重试'
    this.setData(next)
  },
  async run(work) {
    if (this.data.busy) return
    this.setData({ busy: true, error: '' })
    try {
      await work()
      if (!this.closed) await this.load()
    } catch (e) {
      if (!this.closed) this.setData({ error: e.message })
    } finally {
      if (!this.closed) this.setData({ busy: false })
    }
  },
  claim(e) {
    return this.run(() =>
      request(
        'student-tasks',
        'POST',
        { action: 'claim', taskId: e.currentTarget.dataset.id },
        true,
      ),
    )
  },
  upload(e) {
    if (this.data.busy) return
    const claimId = e.currentTarget.dataset.id,
      token = session().token
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      success: (r) => {
        if (this.closed || !token || token !== session().token) return
        const file = r.tempFiles[0]
        if (!file || file.size > 5 * 1024 * 1024)
          return this.setData({ error: '请选择 5 MB 以内的截图' })
        return this.run(async () => {
          const data = await new Promise((resolve, reject) =>
            wx.getFileSystemManager().readFile({
              filePath: file.tempFilePath,
              success: (out) => resolve(out.data),
              fail: () => reject(Error('无法读取截图')),
            }),
          )
          if (this.closed || token !== session().token) return
          await request('student-tasks', 'PUT', data, true, {
            headers: { 'content-type': 'application/octet-stream', 'x-task-claim-id': claimId },
          })
        })
      },
    })
  },
})
