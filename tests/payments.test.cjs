const fs = require('node:fs'),
  vm = require('node:vm'),
  assert = require('node:assert/strict'),
  path = require('node:path')
const root = path.resolve(__dirname, '..')
let invokes = 0
global.wx = {
  getStorageSync() {
    return {}
  },
  requestPayment() {
    invokes++
  },
}
const pay = require('../utils/payments')
const params = {
  timeStamp: '1795690000',
  nonceStr: 'testNonce',
  package: 'prepay_id=test',
  signType: 'RSA',
  paySign: 'A'.repeat(128),
}
let token = 'test-session',
  prepayCalls = 0,
  queryCalls = 0
const q = {
  quoteId: 'quote-test',
  tier: 'blue',
  canPay: true,
  currency: 'CNY',
  annualFeeCents: 20000,
  depositCents: 100000,
  totalCents: 120000,
  expiresAt: new Date(Date.now() + 600000).toISOString(),
  agreement: { version: 'v1', text: '测试协议' },
}
function page(mock) {
  let def
  vm.runInNewContext(
    fs.readFileSync(path.join(root, 'pages/membership-payment/membership-payment.js'), 'utf8'),
    {
      Page: (x) => (def = x),
      require: (p) =>
        p.endsWith('/payments')
          ? mock
          : p.endsWith('/request')
            ? { session: () => ({ token }) }
            : { money: (c) => (c / 100).toFixed(2) },
      wx: {},
      Date,
      Math,
      console,
    },
  )
  return {
    ...def,
    data: JSON.parse(JSON.stringify(def.data)),
    setData(p) {
      Object.assign(this.data, p)
    },
  }
}
;(async () => {
  assert.equal(pay.validateQuote(q, 'blue').totalCents, 120000)
  assert.throws(() => pay.validateQuote({ ...q, totalCents: 1 }, 'blue'), /金额/)
  assert.throws(() => pay.validateQuote({ ...q, expiresAt: '2020-01-01' }, 'blue'), /过期/)
  assert.throws(() => pay.validateQuote({ ...q, tier: 'red' }, 'blue'), /不支持/)
  assert.throws(() => pay.paymentParams({ ...params, signType: 'MD5' }), /参数/)
  assert.throws(() => pay.paymentParams({ ...params, timeStamp: '1795690000000' }), /参数/)
  assert.equal(pay.paymentParams(params).signType, 'RSA')
  await assert.rejects(pay.invoke(params), /尚未开通/)
  assert.equal(invokes, 0)
  const mock = {
    enabled: () => true,
    validId: pay.validId,
    catalog: async () => ({ enabled: true }),
    quote: async () => q,
    prepay: async () => {
      prepayCalls++
      return { id: 'order-test', paymentParams: params }
    },
    invoke: async () => {},
    status: async () => {
      queryCalls++
      return { id: 'order-test', status: 'PAID' }
    },
  }
  const p = page(mock)
  p.onLoad({ tier: 'blue' })
  await p.onShow()
  assert.equal(p.data.total, '1200.00')
  p.consent({ detail: { value: ['agree'] } })
  await p.pay()
  assert.equal(prepayCalls, 1)
  assert.equal(queryCalls, 1)
  assert.equal(p.data.order.status, 'PAID')
  assert.ok(!p.data.message.includes('已生效'))
  await p.pay()
  assert.equal(prepayCalls, 1)
  mock.status = async () => ({ id: 'order-test', status: 'ACTIVE', membershipActive: true })
  await p.checkStatus()
  assert.equal(p.data.message, '会员权益已生效，请到身份与工作台查看')
  // Cancellation never activates membership and resuming pays the same order.
  const p2 = page({
    ...mock,
    invoke: async () => {
      throw Object.assign(Error('已取消支付'), { cancelled: true })
    },
    status: async () => ({ id: 'order-test', status: 'PENDING' }),
    resume: async (id) => ({ id, paymentParams: params }),
  })
  p2.onLoad({})
  await p2.onShow()
  p2.consent({ detail: { value: ['agree'] } })
  await p2.pay()
  assert.equal(p2.data.order.status, 'PENDING')
  assert.equal(p2.data.message, '已取消支付')
  await p2.continuePay()
  assert.equal(prepayCalls, 2)
  // Switching accounts during server prepay must not invoke a cashier.
  let n = 0
  const p3 = page({
    ...mock,
    prepay: async () => {
      token = 'other-session'
      return { id: 'order-test', paymentParams: params }
    },
    invoke: async () => {
      n++
    },
  })
  p3.onLoad({})
  await p3.onShow()
  p3.consent({ detail: { value: ['agree'] } })
  await p3.pay()
  assert.equal(n, 0)
  console.log(
    'PASS: quote validation, RSA parameters, disabled payments, server-only activation, cancel/resume, duplicate submits and session-switch isolation. No real payment executed.',
  )
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
