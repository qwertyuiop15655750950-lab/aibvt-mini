const { session, request } = require('../../utils/request')

const DEFINITIONS = [
  {
    key: 'student',
    icon: 'school',
    name: '学生',
    desc: '学习课程、申请达人、报名招募',
    target: '/pages/index/index',
    button: '进入学生首页',
    switchTab: true,
  },
  {
    key: 'creator',
    icon: 'co_present',
    name: '老师',
    desc: '核实后可上传课程视频并提交课程审核',
    target: '/pages/teacher/teacher',
    button: '进入老师工作台',
  },
  {
    key: 'merchant',
    icon: 'apartment',
    name: '企业',
    desc: '审核通过后可发布招聘与达人合作需求',
    target: '/pages/enterprise/enterprise',
    button: '进入企业工作台',
  },
  {
    key: 'agent',
    icon: 'share_location',
    name: '代理会员',
    desc: '按会员权益发布招募与发起站内邀约',
    target: '/pages/agent/agent',
    button: '进入代理商工作台',
  },
  {
    key: 'admin',
    icon: 'admin_panel_settings',
    name: '平台管理员',
    desc: '身份、内容及业务审核，仅限系统配置账号',
    target: '/pages/admin-lite/admin-lite',
    button: '进入轻量审核中心',
  },
]
const STATUS = {
  pending: { label: '审核中', tone: 'tw21 tw192', locked: true },
  approved: { label: '已通过', tone: 'tw15 tw189' },
  rejected: { label: '已驳回', tone: 'tw7 tw186' },
  needs_info: { label: '待补资料', tone: 'tw21 tw192' },
}

function buildRoles(me) {
  const verification = me && me.verification
  return DEFINITIONS.map((definition) => {
    if (definition.key === 'student')
      return { ...definition, status: '无需审核', tone: 'tw15 tw189', available: true }
    if (definition.key === 'admin') {
      const available = !!me && (me.role === 'admin' || me.role === 'super_admin')
      return {
        ...definition,
        status: available ? '已开通' : '内部端口',
        tone: available ? 'tw15 tw189' : 'tw18 tw190',
        available,
        locked: !available,
      }
    }
    if (
      me &&
      me.memberType === definition.key &&
      verification &&
      verification.memberType === definition.key &&
      verification.status === 'approved' &&
      (definition.key !== 'agent' || me.role === 'agent_admin')
    ) {
      return { ...definition, status: '已通过', tone: 'tw15 tw189', available: true }
    }
    if (verification && verification.memberType === definition.key) {
      const current = STATUS[verification.status] || { label: '待确认', tone: 'tw18 tw190' }
      return {
        ...definition,
        status: current.label,
        tone: current.tone,
        locked: current.locked,
        note: verification.note || '',
        apply: verification.status !== 'pending',
        available: false,
        action: verification.status === 'pending' ? '审核中' : '补充资料',
      }
    }
    if (definition.key === 'agent')
      return {
        ...definition,
        status: '平台配置',
        locked: true,
        available: false,
        action: '查看会员权益',
      }
    return {
      ...definition,
      status: '未申请',
      tone: 'tw18 tw190',
      available: false,
      apply: true,
      action: `申请${definition.name}`,
    }
  })
}

Page({
  data: { roles: buildRoles(null), error: '', busy: false },
  onShow() {
    this.load()
  },
  async load() {
    const token = session().token
    if (!token) {
      this.setData({ roles: buildRoles(null), error: '' })
      return
    }
    this.setData({ busy: true, error: '' })
    try {
      this.setData({ roles: buildRoles(await request('me', 'GET', {}, true)) })
    } catch (error) {
      this.setData({ roles: buildRoles(null), error: error.message || '身份状态加载失败' })
    } finally {
      this.setData({ busy: false })
    }
  },
  open(e) {
    const role = this.data.roles.find((item) => item.key === e.currentTarget.dataset.key)
    if (!role) return
    if (role.key === 'agent' && !role.available && !role.apply) {
      wx.navigateTo({ url: '/pages/member-tiers/member-tiers' })
      return
    }
    if (role.locked) {
      wx.showToast({
        title:
          role.key === 'admin' ? '当前账号无管理员权限' : role.note || '资料审核中，请耐心等待',
        icon: 'none',
      })
      return
    }
    if (role.key !== 'student' && !session().token) {
      wx.switchTab({ url: '/pages/mine/mine' })
      return
    }
    if (role.available) {
      if (role.switchTab) wx.switchTab({ url: role.target })
      else wx.navigateTo({ url: role.target })
      return
    }
    wx.navigateTo({ url: `/pages/verification/verification?type=${role.key}` })
  },
})
