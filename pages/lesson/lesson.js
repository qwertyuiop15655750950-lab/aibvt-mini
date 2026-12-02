const { assetUrl, request, session } = require('../../utils/request')
Page({
  data: {
    lesson: null,
    loading: true,
    error: '',
    authenticated: false,
    learningLoading: false,
    learningError: '',
    saveError: '',
    note: '',
    noteConflict: false,
    cloudNote: null,
    completed: false,
    saving: false,
    playbackUrl: '',
    playbackLoading: false,
    playbackError: '',
  },
  onLoad(q) {
    this.courseId = q && q.courseId
    this.lessonId = q && q.id
  },
  onShow() {
    if (!this.data.lesson) return this.reload()
    if (this.token !== session().token) return this.reload()
  },
  onUnload() {
    this.unloaded = true
    this.run++
  },
  async reload() {
    const run = (this.run = (this.run || 0) + 1)
    this.token = session().token
    this.setData({
      lesson: null,
      loading: true,
      error: '',
      note: '',
      noteConflict: false,
      cloudNote: null,
      completed: false,
      saveError: '',
      authenticated: !!this.token,
      learningLoading: !!this.token,
      learningError: '',
      saving: false,
      playbackUrl: '',
      playbackLoading: false,
      playbackError: '',
    })
    try {
      if (!this.courseId || !this.lessonId) throw Error('未找到课时，请从课程目录重新进入')
      this.coursePath = 'courses/' + encodeURIComponent(this.courseId)
      const course = await request(this.coursePath)
      const lesson = course.lessons.find((item) => item.id === this.lessonId)
      if (!lesson) throw Error('课时不存在或未发布')
      if (this.unloaded || run !== this.run) return
      this.setData({
        lesson: { ...lesson, courseId: course.id, courseTitle: course.title },
        loading: false,
        playbackUrl:
          !lesson.hasPlayback && /^https:\/\//i.test(lesson.videoUrl || '')
            ? assetUrl(lesson.videoUrl)
            : '',
      })
      wx.setNavigationBarTitle({ title: lesson.title || '正在学习' })
      if (this.token) await this.loadLearning(run)
    } catch (e) {
      if (!this.unloaded && run === this.run) this.setData({ loading: false, error: e.message })
    }
  },
  async loadLearning(run, compare = false) {
    const { token, user } = session()
    const current = () => !this.unloaded && run === this.run
    try {
      if (!token || token !== this.token) throw Error('登录已变更，请重试')
      const result = await request(this.coursePath + '/learning', 'GET', {}, true)
      if (!current() || session().token !== token) return
      let state = result.items.find((item) => item.lessonId === this.lessonId)
      if (!state) throw Error('课时不存在或未发布')
      const key = 'lesson_note:' + user.id + ':' + this.lessonId
      const legacy = state.note === null && wx.getStorageSync(key)
      if (!compare && typeof legacy === 'string' && legacy && legacy.length <= 5000) {
        state = await request(
          this.coursePath + '/learning',
          'PATCH',
          { lessonId: this.lessonId, note: legacy, importNote: true },
          true,
        )
        if (!current() || session().token !== token) return
      }
      this.noteHash = state.noteHash
      this.setData({
        completed: state.completed,
        ...(compare
          ? { cloudNote: state.note || '', noteConflict: false }
          : { note: state.note || '' }),
      })
    } catch (e) {
      if (current()) this.setData({ [compare ? 'saveError' : 'learningError']: e.message })
    } finally {
      if (current()) this.setData({ [compare ? 'saving' : 'learningLoading']: false })
    }
  },
  compareNote() {
    if (
      !this.data.noteConflict ||
      this.data.saving ||
      !this.token ||
      session().token !== this.token
    )
      return
    this.setData({ saving: true, saveError: '' })
    return this.loadLearning(this.run, true)
  },
  async loadPlayback() {
    const { lesson, playbackLoading } = this.data
    if (!lesson || !lesson.courseId || !lesson.hasPlayback || playbackLoading) return
    const run = this.run
    const current = () => !this.unloaded && run === this.run
    const path =
      'courses/' +
      encodeURIComponent(lesson.courseId) +
      '/playback/' +
      encodeURIComponent(lesson.id)
    this.setData({ playbackLoading: true, playbackError: '' })
    try {
      const result = await request(path, 'POST', {}, true)
      const prefix = '/api/v1/' + path + '?token='
      if (
        !result ||
        typeof result.playbackUrl !== 'string' ||
        !result.playbackUrl.startsWith(prefix) ||
        !/^[\w.-]+$/.test(result.playbackUrl.slice(prefix.length))
      )
        throw Error('播放授权响应无效')
      if (current()) this.setData({ playbackUrl: assetUrl(result.playbackUrl) })
    } catch (error) {
      if (current()) this.setData({ playbackError: error.message || '播放授权失败，请重试' })
    } finally {
      if (current()) this.setData({ playbackLoading: false })
    }
  },
  playbackFailed() {
    this.setData({ playbackUrl: '', playbackError: '视频加载失败，请重试。' })
  },
  back() {
    wx.navigateBack()
  },
  login() {
    wx.switchTab({ url: '/pages/mine/mine' })
  },
  note(e) {
    this.setData({ note: e.detail.value })
  },
  save() {
    if (!this.data.noteConflict)
      return this.saveState({ note: this.data.note, noteHash: this.noteHash })
  },
  complete() {
    if (!this.data.completed) return this.saveState({ completed: true })
  },
  async saveState(data) {
    if (
      !this.data.lesson ||
      this.data.learningLoading ||
      this.data.learningError ||
      this.data.saving
    )
      return
    const token = this.token
    if (!token || session().token !== token)
      return this.setData({ saveError: '请用当前账号重新加载课时后再保存' })
    const run = this.run
    this.setData({ saving: true, saveError: '' })
    try {
      const row = await request(
        this.coursePath + '/learning',
        'PATCH',
        { lessonId: this.lessonId, ...data },
        true,
      )
      if (this.unloaded || run !== this.run) return
      this.setData({ completed: row.completed })
      if (data.note !== undefined) {
        this.noteHash = row.noteHash
        this.setData({ cloudNote: null })
        wx.showToast({ title: '笔记已同步', icon: 'success' })
      }
    } catch (e) {
      if (!this.unloaded && run === this.run)
        this.setData(
          e.status === 409
            ? { noteConflict: true, cloudNote: null, saveError: e.message }
            : { saveError: e.message + '，请重试' },
        )
    } finally {
      if (!this.unloaded && run === this.run) this.setData({ saving: false })
    }
  },
})
