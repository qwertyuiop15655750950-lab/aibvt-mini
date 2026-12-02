const { baseURL } = require('./config')
const sessionKey = 'aibvt_session:' + baseURL
const session = () => wx.getStorageSync(sessionKey) || {}
const HTTPS_ORIGIN = /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i
const API_PATH = /^\/api\/v1\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/
const CUSTOM_HEADERS = {
  'content-type': 'Content-Type',
  'x-video-id': 'x-video-id',
  'x-video-offset': 'x-video-offset',
  'x-video-complete': 'x-video-complete',
  'x-review-preview': 'x-review-preview',
  'x-task-claim-id': 'X-Task-Claim-Id',
}

function saveSession({ token, user }) {
  if (!validToken(token) || !user || !user.id) throw Error('登录响应无效')
  wx.setStorageSync(sessionKey, { token, user: { id: user.id, nickname: user.nickname || '' } })
}
const validToken = (value) => typeof value === 'string' && /^[\w.~-]+$/.test(value)
const logout = () => {
  wx.removeStorageSync(sessionKey)
}

function assetUrl(value) {
  if (typeof value !== 'string' || !value || /[\s\\]/.test(value) || value.startsWith('//'))
    return ''
  const absolute = value.match(/^https:\/\/[^/?#]+/i)
  if (absolute) return HTTPS_ORIGIN.test(absolute[0]) ? value : ''
  if (/^[^/?#]*:/.test(value) || !HTTPS_ORIGIN.test(baseURL)) return ''
  return baseURL + (value.startsWith('/') ? value : '/' + value)
}

function headersFor(transport, token, custom) {
  const header = transport === 'request' ? { 'Content-Type': 'application/json' } : {}
  for (const [raw, value] of Object.entries(custom || {})) {
    const key = raw.toLowerCase()
    if (
      Object.prototype.hasOwnProperty.call(CUSTOM_HEADERS, key) &&
      typeof value === 'string' &&
      /^[\x20-\x7e]+$/.test(value) &&
      value.trim()
    ) {
      header[CUSTOM_HEADERS[key]] = value.trim()
    }
  }
  if (token) header.Authorization = 'Bearer ' + token
  return header
}

function safeErrMsg(value, token, filePath) {
  if (typeof value !== 'string') return ''
  const raw = [token && token.length >= 8 ? token : '', filePath]
    .filter(Boolean)
    .reduce((message, secret) => message.split(secret).join('[已脱敏]'), value)
  return raw
    .replace(/(?:https?|wxfile):\/\/[^\s\])]+/gi, '[URL 见诊断字段]')
    .replace(/\bBearer\s+\S+/gi, 'Bearer [已脱敏]')
    .replace(/\b(?:token|phoneCode|loginCode|code|authorization)\s*[:=]\s*\S+/gi, '[凭据已脱敏]')
    .replace(/\b[\w-]+\.[\w-]+\.[\w-]{12,}\b/g, '[已脱敏]')
    .replace(/\d{17}[\dXx]|\d{15}|1\d{10}/g, '[已脱敏]')
    .slice(0, 240)
}

function networkReason(value) {
  if (typeof value !== 'string') return ''
  const code =
    /\b(ERR_CONNECTION_CLOSED|ERR_CONNECTION_RESET|ERR_CONNECTION_REFUSED|ERR_NAME_NOT_RESOLVED|ERR_CERT_AUTHORITY_INVALID)\b/.exec(
      value,
    )
  if (code) return code[1]
  if (/timeout|timed out|超时/i.test(value)) return '请求超时'
  if (/domain list|合法域名/i.test(value)) return '域名校验失败'
  return ''
}

function call(transport, path, method, data, needAuth, extra = {}) {
  if (!HTTPS_ORIGIN.test(baseURL) || !API_PATH.test(path))
    return Promise.reject(Error('接口地址必须使用已配置的 HTTPS 域名'))
  const token = needAuth ? session().token : undefined
  if (needAuth && !validToken(token)) return Promise.reject(Error('请先到「我的」登录'))
  const query =
    method === 'GET' ? Object.entries(data || {}).filter(([, value]) => value != null) : []
  const url = baseURL + path
  const safeUrl =
    url +
    (query.length
      ? '?' + query.map(([key]) => encodeURIComponent(key) + '=[已脱敏]').join('&')
      : '')
  const timeout =
    Number.isSafeInteger(extra.timeout) && extra.timeout > 0
      ? Math.min(extra.timeout, 60000)
      : transport === 'request'
        ? 25000
        : 60000
  const redact = (value) => safeErrMsg(value, token, extra.filePath)
  return new Promise((resolve, reject) => {
    const failure = (message, res, payload, network = false) => {
      const diagnostics = {
        transport,
        method,
        url: safeUrl,
        statusCode: res && Number.isInteger(res.statusCode) ? res.statusCode : null,
        errMsg: networkReason(res && res.errMsg),
        // 只记录结构和长度，不记录正文、证件、签名、验证码、请求头或本地文件路径。
        response: {
          type:
            transport === 'downloadFile'
              ? 'file'
              : payload && typeof payload === 'object'
                ? 'json'
                : res && typeof res.data === 'string'
                  ? /^\s*</.test(res.data)
                    ? 'html/xml'
                    : 'text'
                  : 'none',
          code: payload && Number.isInteger(payload.code) ? payload.code : null,
          length: res && typeof res.data === 'string' ? res.data.length : null,
        },
      }
      console.warn('[mini-network]', diagnostics)
      reject(
        Object.assign(Error(message), { status: diagnostics.statusCode, network, diagnostics }),
      )
    }
    const onFail = (res) => {
      const detail = networkReason(res && res.errMsg)
      failure('网络不可用' + (detail ? '：' + detail : '，请重试'), res, null, true)
    }
    const options = {
      url:
        transport === 'downloadFile' && query.length
          ? url +
            '?' +
            query
              .map(([key, value]) => encodeURIComponent(key) + '=' + encodeURIComponent(value))
              .join('&')
          : url,
      header: headersFor(transport, token, extra.headers),
      timeout,
      fail: onFail,
      success(res) {
        let body = res.data
        if (typeof body === 'string') {
          try {
            body = JSON.parse(body)
          } catch {
            body = null
          }
        }
        if (needAuth && session().token !== token) return failure('登录账号已切换', res, body)
        if (res.statusCode === 401 || (body && body.code === 40100)) {
          if (needAuth) logout()
          return failure('登录已过期，请到「我的」重新登录', res, body)
        }
        if (res.statusCode === 429 || (body && body.code === 42900))
          return failure('操作频繁，请稍后再试', res, body)
        if (res.statusCode >= 300 && res.statusCode < 400)
          return failure('接口返回重定向，无法使用', res, body)
        if (transport === 'downloadFile' && res.statusCode === 200 && res.tempFilePath)
          return resolve(res.tempFilePath)
        if (
          transport !== 'downloadFile' &&
          res.statusCode >= 200 &&
          res.statusCode < 300 &&
          body &&
          body.code === 0
        )
          return resolve(body.data)
        failure(
          body && typeof body.message === 'string'
            ? redact(body.message)
            : '服务响应异常（HTTP ' + res.statusCode + '）',
          res,
          body,
        )
      },
    }
    try {
      if (transport === 'downloadFile') wx.downloadFile(options)
      else if (transport === 'uploadFile')
        wx.uploadFile({ ...options, filePath: extra.filePath, name: 'file', formData: data })
      else wx.request({ ...options, method, data })
    } catch (error) {
      onFail({ errMsg: error && error.message })
    }
  })
}
const request = (url, method = 'GET', data = {}, needAuth = false, extra) =>
  call('request', '/api/v1/' + url, method, data, needAuth, extra)
const upload = (field, path) =>
  call('uploadFile', '/api/v1/verification/files', 'POST', { field }, true, { filePath: path })
const uploadAvatar = (path) =>
  call('uploadFile', '/api/v1/user/avatar', 'POST', {}, true, { filePath: path })
const download = (path, query) => call('downloadFile', path, 'GET', query, true)
module.exports = { request, upload, uploadAvatar, download, assetUrl, session, saveSession, logout }
