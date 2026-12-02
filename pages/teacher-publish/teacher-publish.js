const { request, session } = require('../../utils/request')
const CHUNK = 1024 ** 2
const MAX = 2 * 1024 ** 3
const courses = 'teacher/courses'
const videos = 'teacher/videos'

Page({
  data: {
    id: '',
    title: '',
    summary: '',
    categoryIndex: 0,
    categories: [],
    videos: [],
    videoIndex: 0,
    videoTitle: '',
    lessonTitle: '',
    lessons: [],
    selected: false,
    received: 0,
    busy: false,
    loaded: false,
    uploading: false,
    editable: false,
    dirty: false,
    error: '',
    message: '',
  },
  onLoad({ id = '' } = {}) {
    this.token = session().token
    this.setData({ id })
    return this.load()
  },
  onUnload() {
    this.closed = true
  },
  async load() {
    this.setData({ busy: true, error: '' })
    try {
      const result = await request(courses, 'GET', this.data.id ? { id: this.data.id } : {}, true)
      const course = result.course
      this.setData({
        categories: result.categories,
        videos: result.videos,
        loaded: true,
        editable: !course || (course.status === 'draft' && course.reviewStatus !== 'pending'),
        ...(course
          ? {
              title: course.title,
              summary: course.summary,
              lessons: course.lessons,
              categoryIndex: Math.max(
                0,
                result.categories.findIndex((item) => item.id === course.categoryId),
              ),
            }
          : {}),
      })
    } catch (error) {
      this.setData({ error: error.message })
    } finally {
      this.setData({ busy: false })
    }
  },
  input(e) {
    const key = e.currentTarget.dataset.key
    this.setData({
      [key]: e.detail.value,
      ...(['title', 'summary'].includes(key) ? { dirty: true } : {}),
    })
  },
  pick(e) {
    const key = e.currentTarget.dataset.key
    this.setData({
      [key]: Number(e.detail.value),
      ...(key === 'categoryIndex' ? { dirty: true } : {}),
    })
  },
  chooseVideo() {
    if (this.data.uploading) return
    wx.chooseMedia({
      count: 1,
      mediaType: ['video'],
      sizeType: ['original'],
      success: ({ tempFiles }) => {
        const file = tempFiles[0]
        if (!file || !Number.isSafeInteger(file.size) || file.size < 1 || file.size > MAX) {
          this.setData({ error: '单个视频必须在 2GB 以内' })
          return
        }
        this.file = file
        this.uploadId = ''
        this.setData({ selected: true, received: 0, error: '', message: '' })
      },
    })
  },
  async uploadVideo() {
    if (this.data.busy || this.data.uploading || !this.file) return
    const title = this.data.videoTitle.trim()
    if (!title) {
      this.setData({ error: '请填写视频标题' })
      return
    }
    const file = this.file
    this.setData({ uploading: true, error: '', message: '' })
    try {
      const sameSession = () => {
        if (this.closed || session().token !== this.token) throw Error('上传已停止')
      }
      sameSession()
      let state = this.uploadId
        ? await request(videos, 'GET', { id: this.uploadId }, true)
        : await request(videos, 'POST', { title, size: file.size }, true)
      this.uploadId = state.id
      while (!state.complete && state.offset < file.size) {
        sameSession()
        const position = state.offset
        const length = Math.min(CHUNK, file.size - position)
        const data = await new Promise((resolve, reject) =>
          wx.getFileSystemManager().readFile({
            filePath: file.tempFilePath,
            position,
            length,
            success: ({ data }) => resolve(data),
            fail: () => reject(Error('无法读取该视频，请重新选择')),
          }),
        )
        sameSession()
        state = await request(videos, 'PATCH', data, true, {
          timeout: 60000,
          headers: {
            'Content-Type': 'application/octet-stream',
            'x-video-id': this.uploadId,
            'x-video-offset': String(position),
          },
        })
        if (state.offset <= position) throw Error('上传未推进，请重试')
        if (!this.closed) this.setData({ received: Math.floor((100 * state.offset) / file.size) })
      }
      sameSession()
      if (!state.complete)
        await request(videos, 'PATCH', {}, true, {
          timeout: 60000,
          headers: {
            'x-video-id': this.uploadId,
            'x-video-offset': String(file.size),
            'x-video-complete': '1',
          },
        })
      sameSession()
      const result = await request(courses, 'GET', this.data.id ? { id: this.data.id } : {}, true)
      this.setData({
        videos: result.videos,
        videoIndex: Math.max(
          0,
          result.videos.findIndex((x) => x.id === this.uploadId),
        ),
        received: 100,
        message: '视频已保存，尚未关联课程',
        selected: false,
      })
      this.file = null
      this.uploadId = ''
    } catch (error) {
      if (!this.closed) this.setData({ error: error.message + '；可点击上传重试' })
    } finally {
      if (!this.closed) this.setData({ uploading: false })
    }
  },
  async save() {
    if (
      !this.data.editable ||
      this.data.busy ||
      this.data.uploading ||
      session().token !== this.token
    )
      return
    this.setData({ busy: true, error: '', message: '' })
    try {
      const { id, title, summary, categories, categoryIndex } = this.data
      const category = categories[categoryIndex]
      if (!category) throw Error('请先选择课程分类')
      const result = await request(
        courses,
        'POST',
        { action: 'save', ...(id ? { id } : {}), title, summary, categoryId: category.id },
        true,
      )
      this.setData({ id: result.id, dirty: false, message: '草稿已保存' })
    } catch (error) {
      this.setData({ error: error.message })
    } finally {
      this.setData({ busy: false })
    }
  },
  async attach() {
    if (this.data.busy || this.data.uploading || session().token !== this.token) return
    const { id, lessonTitle, videos: list, videoIndex } = this.data
    if (!id || !lessonTitle.trim() || !list[videoIndex]) {
      this.setData({ error: '先保存草稿，再填写课时标题并选择视频' })
      return
    }
    this.setData({ busy: true, error: '', message: '' })
    try {
      await request(
        courses,
        'POST',
        { action: 'attach', id, title: lessonTitle, videoId: list[videoIndex].id },
        true,
      )
      const result = await request(courses, 'GET', { id }, true)
      this.setData({
        lessons: result.course.lessons,
        videos: result.videos,
        videoIndex: 0,
        lessonTitle: '',
        message: '课时已关联',
      })
    } catch (error) {
      this.setData({ error: error.message })
    } finally {
      this.setData({ busy: false })
    }
  },
  async submit() {
    if (!this.data.id || this.data.busy || this.data.uploading || session().token !== this.token)
      return
    if (this.data.dirty) {
      this.setData({ error: '请先保存课程修改' })
      return
    }
    this.setData({ busy: true, error: '', message: '' })
    try {
      await request(courses, 'POST', { action: 'submit', id: this.data.id }, true)
      this.setData({ editable: false, message: '课程已进入审核队列' })
    } catch (error) {
      this.setData({ error: error.message })
    } finally {
      this.setData({ busy: false })
    }
  },
})
