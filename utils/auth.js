const { request, saveSession } = require('./request')
async function wechat(phoneCode) {
  if (!phoneCode) throw Error('未授权手机号，请重试')
  const loginCode = await new Promise((resolve, reject) =>
    wx.login({
      success: (r) => (r.code ? resolve(r.code) : reject(Error('微信登录凭证无效'))),
      fail: () => reject(Error('微信登录失败')),
    }),
  )
  const result = await request('auth/wechat/mini-login', 'POST', { loginCode, phoneCode })
  if (result.registration) return result.registration
  saveSession(result)
}
function validPhone(phone) {
  if (!/^1\d{10}$/.test(phone)) throw Error('请输入有效手机号')
}
async function send(phone) {
  validPhone(phone)
  return request('auth/sms/send', 'POST', { phone, purpose: 'login' })
}
async function sms(phone, code) {
  validPhone(phone)
  if (!/^\d{6}$/.test(code)) throw Error('请输入六位验证码')
  saveSession(await request('auth/login/sms', 'POST', { phone, code }))
}
module.exports = { wechat, sms, send }
