const b = require('./business')
const TIERS = ['blue', 'yellow', 'red']
const validId = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value)
const enabled = () => b.enabled('payments')
const catalog = () => b.call('payments', 'membership/catalog')
async function quote(tier) {
  if (!TIERS.includes(tier)) throw Error('请选择有效的会员等级')
  const r = await b.call('payments', 'membership/quote', 'POST', { tier })
  return validateQuote(r, tier)
}
function validateQuote(r, tier) {
  if (!r || !validId(r.quoteId) || r.tier !== tier || r.currency !== 'CNY' || r.canPay !== true)
    throw Error('该等级暂不支持付款')
  const parts = [r.annualFeeCents, r.depositCents, r.totalCents]
  if (
    !parts.every((n) => Number.isSafeInteger(n) && n >= 0) ||
    r.totalCents <= 0 ||
    !Number.isSafeInteger(r.annualFeeCents + r.depositCents) ||
    r.totalCents !== r.annualFeeCents + r.depositCents
  )
    throw Error('付款金额无效，请重新获取')
  if (!Number.isFinite(Date.parse(r.expiresAt)) || Date.parse(r.expiresAt) <= Date.now())
    throw Error('报价已过期，请刷新')
  if (
    !r.agreement ||
    !validId(r.agreement.version) ||
    typeof r.agreement.text !== 'string' ||
    !r.agreement.text.trim()
  )
    throw Error('开通协议尚未配置')
  return {
    quoteId: r.quoteId,
    tier: r.tier,
    currency: r.currency,
    annualFeeCents: r.annualFeeCents,
    depositCents: r.depositCents,
    totalCents: r.totalCents,
    expiresAt: r.expiresAt,
    agreement: {
      version: r.agreement.version,
      text: r.agreement.text,
      title: r.agreement.title || '会员服务协议',
    },
  }
}
async function prepay(q, idempotencyKey) {
  if (!q || !validId(q.quoteId) || !validId(idempotencyKey)) throw Error('下单参数无效')
  return b.call('payments', 'payments/prepay', 'POST', {
    quoteId: q.quoteId,
    agreementVersion: q.agreement.version,
    agreed: true,
    idempotencyKey,
  })
}
const resume = (id) =>
  validId(id)
    ? b.call('payments', 'payments/' + id + '/prepay', 'POST', {})
    : Promise.reject(Error('支付订单无效'))
const status = (id) =>
  validId(id) ? b.call('payments', 'payments/' + id) : Promise.reject(Error('支付订单无效'))
function paymentParams(value) {
  if (
    !value ||
    typeof value.timeStamp !== 'string' ||
    !/^\d{10}$/.test(value.timeStamp) ||
    typeof value.nonceStr !== 'string' ||
    !/^[\x21-\x7e]{1,32}$/.test(value.nonceStr) ||
    typeof value.package !== 'string' ||
    !/^prepay_id=[A-Za-z0-9_-]+$/.test(value.package) ||
    value.package.length > 128 ||
    value.signType !== 'RSA' ||
    typeof value.paySign !== 'string' ||
    !/^[A-Za-z0-9+/=]{64,512}$/.test(value.paySign)
  )
    throw Error('支付参数无效，请联系平台')
  return {
    timeStamp: value.timeStamp,
    nonceStr: value.nonceStr,
    package: value.package,
    signType: 'RSA',
    paySign: value.paySign,
  }
}
function invoke(params) {
  if (!enabled()) return Promise.reject(Error('微信支付尚未开通'))
  const fields = paymentParams(params)
  return new Promise((resolve, reject) => {
    if (typeof wx.requestPayment !== 'function') return reject(Error('请在微信中打开小程序付款'))
    wx.requestPayment({
      ...fields,
      success: () => resolve(),
      fail: (r) =>
        reject(
          Object.assign(
            Error(
              /cancel/i.test(r.errMsg || '')
                ? '已取消支付，可稍后继续'
                : '未能完成付款，请查询订单状态',
            ),
            { cancelled: /cancel/i.test(r.errMsg || '') },
          ),
        ),
    })
  })
}
module.exports = {
  enabled,
  catalog,
  quote,
  prepay,
  resume,
  status,
  invoke,
  paymentParams,
  validateQuote,
  validId,
}
