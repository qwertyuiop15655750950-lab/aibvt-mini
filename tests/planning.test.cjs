const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const root = path.resolve(__dirname, '..')
let network = 0,
  storage = 0
const nav = []
global.wx = {
  getStorageSync() {
    return {}
  },
  setStorageSync() {
    storage++
  },
  request() {
    network++
    throw Error('unexpected request')
  },
  setNavigationBarTitle() {},
  navigateTo(x) {
    nav.push(x.url)
  },
  switchTab() {},
  showToast() {},
  showModal() {},
}
const features = require('../utils/features')
const b = require('../utils/business')
const lists = require('../utils/lists')
function page(file, mocks = {}) {
  let def
  const dir = path.dirname(path.join(root, file))
  vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), {
    Page: (p) => (def = p),
    require: (p) => mocks[p] || require(path.resolve(dir, p)),
    wx: global.wx,
    console,
    Date,
    setTimeout,
    clearTimeout,
    encodeURIComponent,
  })
  const ctx = {
    ...def,
    data: JSON.parse(JSON.stringify(def.data)),
    setData(patch) {
      for (const [key, value] of Object.entries(patch)) {
        const keys = key.split('.')
        let node = this.data
        for (const k of keys.slice(0, -1)) node = node[k]
        node[keys.at(-1)] = value
      }
    },
  }
  return ctx
}
;(async () => {
  assert.ok(Object.values(features).every((v) => v === false))
  await assert.rejects(b.call('orders', 'orders'), /暂未开放/)
  for (const [n, t] of [
    [0, '素人'],
    [999, '素人'],
    [1000, '尾部达人'],
    [4999, '尾部达人'],
    [5000, '腰部达人'],
    [19999, '腰部达人'],
    [20000, '肩部达人'],
    [99999, '肩部达人'],
    [100000, '头部达人'],
  ])
    assert.equal(lists.tierOf(String(n)).name, t)
  assert.equal(
    lists.display('influencers', { id: 'x', name: '测试', fansCount: 100000, followerText: '1' })
      .tierName,
    '头部达人',
  )
  assert.equal(lists.tierOf('2.3w').name, '肩部达人')
  assert.equal(lists.publicInfluencer({ amateur: true }), false)
  assert.equal(lists.publicInfluencer({ amateur: 'true' }), false)
  assert.equal(lists.publicInfluencer({ amateur: false, fansCount: 10 }), true)
  let p = page('pages/training-signup/training-signup.js')
  await p.submit()
  assert.equal(p.data.receipt, null)
  p = page('pages/invitation/invitation.js')
  await p.load()
  await p.submit()
  assert.equal(p.data.myInvites.length, 0)
  for (const key of ['guest-application', 'takedown']) {
    p = page(`pages/${key}/${key}.js`)
    await p.submit()
    assert.equal(p.data.receipt, '')
  }
  const configs = require('../utils/workflows')
  for (const mode of Object.keys(configs)) {
    p = page('pages/business/business.js')
    p.onLoad({ mode, jobId: 'job-test' })
    await p.load()
    await p.submit()
    assert.equal(p.data.enabled, false)
    assert.equal(p.data.items.length, 0)
    assert.equal(p.data.config.title, configs[mode].title)
    if (mode === 'resumes') assert.equal(p.data.form.jobId, 'job-test')
  }
  p = page('pages/membership-payment/membership-payment.js')
  p.onLoad({ tier: 'red' })
  assert.equal(p.data.index, 2)
  p.choose({ currentTarget: { dataset: { index: 0 } } })
  assert.equal(p.data.index, 0)
  assert.equal(p.data.paymentsEnabled, false)
  assert.equal(storage, 0)
  assert.equal(network, 0)
  // When a future server fails, keep form data; never invent a receipt.
  p = page('pages/training-signup/training-signup.js', {
    '../../utils/business': {
      enabled: () => true,
      call: async () => {
        throw Error('测试断网')
      },
    },
  })
  Object.assign(p.data, {
    name: '测试学生',
    school: '测试学校',
    major: '测试专业',
    grade: '测试年级',
    phone: '13800000000',
    xhs: 'test',
    agreed: true,
  })
  await p.submit()
  assert.equal(p.data.receipt, null)
  assert.equal(p.data.name, '测试学生')
  assert.equal(p.data.error, '测试断网')
  assert.equal(p.data.busy, false)
  for (const received of [false, true]) {
    const signup = page('pages/training-signup/training-signup.js', {
      '../../utils/business': { enabled: () => true, call: async () => ({ received }) },
    })
    Object.assign(signup.data, {
      name: '测试学生',
      school: '测试学校',
      major: '测试专业',
      grade: '大二',
      phone: '13800000000',
      xhs: 'test',
      agreed: true,
    })
    await signup.submit()
    assert.equal(signup.data.receipt, received ? '报名已登记，待带班老师确认' : null)
    assert.equal(signup.data.phone, received ? '' : '13800000000')
  }
  // Application form requires content-rule consent before its final submission.
  p = page('pages/recruit-detail/recruit-detail.js')
  assert.match(p.validation(4), /平台创作规则/)
  p.data.rulesAccepted = true
  assert.equal(p.validation(4), '')
  const returns = []
  wx.navigateBack = (o) => {
    returns.push(o.delta)
    o.fail()
  }
  wx.switchTab = (o) => returns.push(o.url)
  p = page('pages/member-tiers/member-tiers.js')
  p.goBack()
  assert.deepEqual(returns, [1, '/pages/mine/mine'])
  returns.length = 0
  p = page('pages/mine/mine.js')
  p.goBack()
  assert.deepEqual(returns, [1, '/pages/index/index'])
  const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'))
  for (const route of app.pages) {
    assert.ok(fs.existsSync(path.join(root, route + '.js')), route)
    assert.ok(fs.existsSync(path.join(root, route + '.wxml')), route)
  }
  let checked = 0
  function walk(dir) {
    for (const f of fs.readdirSync(dir)) {
      const file = path.join(dir, f)
      if (fs.statSync(file).isDirectory()) walk(file)
      else if (file.endsWith('.js')) {
        new vm.Script(fs.readFileSync(file, 'utf8'), { filename: file })
        checked++
      } else if (file.endsWith('.json')) JSON.parse(fs.readFileSync(file, 'utf8'))
      else if (file.endsWith('.wxml')) {
        assert.ok(!/<\/?b>/.test(fs.readFileSync(file, 'utf8')), file)
        for (const m of fs
          .readFileSync(file, 'utf8')
          .matchAll(/url="(\/pages\/[^"?{]+)(?:\?[^"{}]*)?"/g)) {
          assert.ok(app.pages.includes(m[1].slice(1)), `${file}: ${m[1]}`)
        }
      }
    }
  }
  walk(path.join(root, 'pages'))
  walk(path.join(root, 'utils'))
  assert.ok(
    !/wx\.requestPayment\s*\(/.test(
      fs.readFileSync(path.join(root, 'pages/membership-payment/membership-payment.js'), 'utf8'),
    ),
  )
  assert.ok(
    !/¥|item\.deposit|item\.fee/.test(
      fs.readFileSync(path.join(root, 'pages/member-tiers/member-tiers.wxml'), 'utf8'),
    ),
  )
  const config = JSON.parse(fs.readFileSync(path.join(root, 'project.config.json'), 'utf8'))
  const ignored = config.packOptions.ignore
  let bytes = 0
  function budget(dir) {
    for (const f of fs.readdirSync(dir)) {
      const file = path.join(dir, f),
        rel = path.relative(root, file).split(path.sep).join('/')
      if (
        f === '.DS_Store' ||
        f === '.git' ||
        f === '.github' ||
        f === 'node_modules' ||
        ignored.some((x) =>
          x.type === 'folder' ? rel === x.value || rel.startsWith(x.value + '/') : rel === x.value,
        )
      )
        continue
      if (fs.statSync(file).isDirectory()) budget(file)
      else bytes += fs.statSync(file).size
    }
  }
  budget(root)
  assert.ok(bytes < 1800000, 'Runtime source budget exceeded: ' + bytes)
  console.log('Runtime source budget: ' + bytes + ' bytes (<1.8 MB)')
  console.log(
    'PASS: feature gates, no local submissions, no network/payment side effects, tier boundaries, amateur isolation, retry retention, consent, routes and ' +
      checked +
      ' JS modules.',
  )
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
