const features = require('./features')
const { request, session } = require('./request')
function enabled(key) {
  return features[key] === true
}
function unavailable() {
  return Error('该功能暂未开放，请等待平台通知')
}
async function call(key, path, method = 'GET', data = {}, auth = true) {
  if (!enabled(key)) throw unavailable()
  return request(path, method, data, auth)
}
function money(cents) {
  return Number.isSafeInteger(cents) && cents >= 0 ? (cents / 100).toFixed(2) : ''
}
function time(value) {
  const d = new Date(value)
  return value && !isNaN(d.getTime()) ? d.toLocaleString() : ''
}
const RULES = [
  '一人一号真实创作',
  '商业合作按平台及内容平台要求官方报备',
  '不盗图、不代写、不虚假测评',
  '不刷量、不买粉',
  '商单不删帖',
]
module.exports = { enabled, call, money, time, RULES, session }
