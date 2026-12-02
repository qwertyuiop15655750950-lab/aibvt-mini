const { request, assetUrl, session } = require('../../utils/request')
const DIFF = { beginner: '新手', intermediate: '进阶', advanced: '高阶' }

Page({
  data: { loading: true, error: '', course: null, progress: null, progressError: '' },
  onLoad(q) {
    this._alive = true
    this.courseId = q && q.id
    if (!this.courseId) {
      this.setData({ loading: false, error: '课程参数无效' })
      return
    }
  },
  onShow() {
    return this.retry()
  },
  onUnload() {
    this._alive = false
    this._run = (this._run || 0) + 1
  },
  async load(id) {
    const run = (this._run = (this._run || 0) + 1)
    this.setData({ loading: true, error: '', progress: null, progressError: '' })
    try {
      const course = await request('courses/' + encodeURIComponent(id))
      if (!this._alive || run !== this._run) return
      wx.setNavigationBarTitle({ title: course.title })
      this.setData({
        loading: false,
        course: {
          ...course,
          diff: DIFF[course.difficulty] || course.difficulty || '',
          coverUrl: assetUrl(course.coverUrl),
          lessons: course.lessons || [],
        },
      })
      if (session().token) await this.loadProgress(id, run)
    } catch (error) {
      if (this._alive && run === this._run)
        this.setData({ loading: false, course: null, error: error.message || '课程加载失败' })
    }
  },
  retry() {
    if (this.courseId) return this.load(this.courseId)
  },
  async loadProgress(id, run) {
    const token = session().token
    try {
      const result = await request(
        'courses/' + encodeURIComponent(id) + '/learning',
        'GET',
        {},
        true,
      )
      if (!this._alive || run !== this._run || session().token !== token) return
      const completed = new Set(
        result.items.filter((item) => item.completed).map((item) => item.lessonId),
      )
      const lessons = this.data.course.lessons.map((lesson) => ({
        ...lesson,
        completed: completed.has(lesson.id),
      }))
      this.setData({
        'course.lessons': lessons,
        progress: lessons.filter((lesson) => lesson.completed).length,
      })
    } catch (error) {
      if (this._alive && run === this._run)
        this.setData({ progressError: error.message || '学习进度读取失败' })
    }
  },
  openLesson(e) {
    const lesson = this.data.course && this.data.course.lessons[e.currentTarget.dataset.index]
    if (!lesson) return
    wx.navigateTo({
      url:
        '/pages/lesson/lesson?courseId=' +
        encodeURIComponent(this.data.course.id) +
        '&id=' +
        encodeURIComponent(lesson.id),
    })
  },
  start() {
    if (this.data.course && this.data.course.lessons.length) {
      const next = this.data.course.lessons.findIndex((lesson) => !lesson.completed)
      this.openLesson({ currentTarget: { dataset: { index: Math.max(0, next) } } })
      return
    }
    if (this.data.course && this.data.course.sourceUrl) {
      this.copySource()
      return
    }
    wx.showToast({ title: '课程内容正在整理中', icon: 'none' })
  },
  copySource() {
    const url = this.data.course && this.data.course.sourceUrl
    if (url)
      wx.setClipboardData({
        data: url,
        success: () => wx.showToast({ title: '学习链接已复制', icon: 'none' }),
      })
  },
})
