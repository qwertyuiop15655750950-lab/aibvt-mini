const fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const root = path.resolve(__dirname, '..')
let token = 'user-a'
const noop = () => {}
let timers = 0
const wx = {
  setNavigationBarTitle: noop,
  showToast: noop,
  navigateBack: noop,
  switchTab: noop,
  getStorageSync: () => ({}),
  showModal: noop,
}
const deferred = () => {
  let resolve, reject
  const promise = new Promise((a, b) => {
    resolve = a
    reject = b
  })
  return { promise, resolve, reject }
}
function moduleFor(file, mocks = {}) {
  const module = { exports: {} }
  vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), {
    module,
    exports: module.exports,
    require: (p) => mocks[p] || require(path.resolve(path.dirname(path.join(root, file)), p)),
    wx,
    console,
    Date,
    Math,
    setTimeout: noop,
    setInterval: () => {
      timers++
      return timers
    },
    clearInterval: noop,
  })
  return module.exports
}
function page(file, mocks = {}) {
  let def
  vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), {
    Page: (x) => (def = x),
    require: (p) => mocks[p] || require(path.resolve(path.dirname(path.join(root, file)), p)),
    wx,
    console,
    Date,
    Math,
    setTimeout: noop,
    setInterval: () => {
      timers++
      return timers
    },
    clearInterval: noop,
  })
  return {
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
}
;(async () => {
  // Appending a failed page must keep the loaded list and retain retry/pagination availability.
  let reject = false
  const req = async () => {
    if (reject) throw Error('network-test')
    return {
      items: [{ id: 'r1', title: '测试招募', status: 'open', needNote: 1 }],
      page: 1,
      pageSize: 1,
      total: 2,
    }
  }
  const listModule = moduleFor('utils/lists.js', { './request': { request: req } })
  let p = {
    ...listModule.listing('recruits'),
    setData(x) {
      Object.assign(this.data, x)
    },
  }
  p.data = { ...p.data }
  p.onLoad()
  await p.load(1)
  reject = true
  await p.load(2, true)
  assert.equal(p.data.items.length, 1)
  assert.equal(p.data.more, true)
  assert.equal(p.data.page, 1)
  // A fresh recruit-list refresh clears both source and derived cards when the request fails.
  p = page('pages/recruits/recruits.js', {
    '../../utils/lists': listModule,
    '../../utils/request': { request: req, session: () => ({ token }) },
  })
  p.onLoad()
  p.data.items = [{ id: 'old' }]
  p.data.visibleItems = [{ id: 'old' }]
  await p.load(1)
  assert.equal(p.data.items.length, 0)
  assert.equal(p.data.visibleItems.length, 0)
  // Pull-to-refresh must regroup new influencer data; no stale group cache.
  const infLists = moduleFor('utils/lists.js', {
    './request': {
      request: async () => ({
        items: [{ id: 'new', name: '测试达人', amateur: false, fansCount: 20000 }],
        page: 1,
        pageSize: 50,
        total: 1,
      }),
    },
  })
  p = page('pages/influencers/influencers.js', { '../../utils/lists': infLists })
  p.onLoad()
  p.data.grouped = true
  p.data.groups = [{ name: 'old' }]
  await p.retry()
  assert.equal(p.data.groups[0].name, '肩部达人')
  assert.equal(p.data.groups[0].items[0].id, 'new')
  assert.equal(
    listModule.display('recruits', { status: 'open', needCamera: 0, needNote: 0 }).canApply,
    false,
  )
  // Statement failure is visible even when the task API succeeds.
  const tasks = { tasks: [], claims: [] }
  p = page('pages/student-tasks/student-tasks.js', {
    '../../utils/request': {
      session: () => ({ token }),
      request: async (name) => {
        if (name === 'settlements') throw Error('statement-test')
        return tasks
      },
    },
  })
  await p.load()
  assert.equal(p.data.error, '')
  assert.equal(p.data.settlementError, 'statement-test')
  assert.equal(p.data.loading, false)
  // Switching accounts while data is loading must not show the previous account's results.
  const wait = deferred()
  p = page('pages/student-tasks/student-tasks.js', {
    '../../utils/request': { session: () => ({ token }), request: async () => wait.promise },
  })
  const loading = p.load()
  token = 'user-b'
  wait.resolve({ tasks: [{ id: 'private' }], claims: [], items: [] })
  await loading
  assert.equal(p.data.tasks.length, 0)
  // Resolving an SMS response after unload must not restart the countdown or write page state.
  const sms = deferred()
  p = page('pages/mine/mine.js', { '../../utils/auth': { send: () => sms.promise } })
  p._alive = true
  p.data.phone = '13800000000'
  const send = p.sendCode()
  p.onUnload()
  const after = JSON.stringify(p.data)
  sms.resolve({})
  await send
  assert.equal(JSON.stringify(p.data), after)
  assert.equal(timers, 0)
  // Invalid capacity or price is rejected before a merchant write request.
  let writes = 0
  p = page('pages/merchant/recruit.js', {
    '../../utils/request': {
      request: async () => {
        writes++
      },
    },
  })
  Object.assign(p.data.form, {
    title: '测试招募',
    city: '测试城市',
    place: '测试地点',
    eventAt: '2026-12-01',
    needNote: '-1',
  })
  await p.submit()
  assert.equal(writes, 0)
  assert.match(p.data.error, /名额/)
  p.data.form.needNote = '1'
  p.data.form.feePerPerson = 'NaN'
  await p.submit()
  assert.equal(writes, 0)
  assert.match(p.data.error, /费用/)
  p.data.form.feePerPerson = '1.234'
  await p.submit()
  assert.equal(writes, 0)
  // Closed/refunded payments can return to a new quote; pending orders cannot be discarded.
  let quotes = 0
  p = page('pages/membership-payment/membership-payment.js', {
    '../../utils/payments': { enabled: () => true },
    '../../utils/request': { session: () => ({ token }) },
  })
  p.token = token
  p.data.order = { id: 'old', status: 'CLOSED' }
  p.loadQuote = async () => quotes++
  await p.newOrder()
  assert.equal(p.data.order, null)
  assert.equal(quotes, 1)
  p.data.order = { id: 'pending', status: 'PENDING' }
  await p.newOrder()
  assert.equal(p.data.order.id, 'pending')
  assert.equal(quotes, 1)
  console.log(
    'PASS: 9 regressions: pagination retention, stale cards, grouped refresh, empty quotas, statement failures, account isolation, SMS teardown, merchant validation and closed-order recovery.',
  )
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
