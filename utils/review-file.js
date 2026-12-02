const { download } = require('./request')

async function reviewFile(path, id, key, callback) {
  try {
    const file = await download('/api/v1/' + path, { kind: 'identity', id, file: key })
    wx.previewImage({ urls: [file] })
  } catch (error) {
    callback(error.message)
  }
}

module.exports = { reviewFile }
