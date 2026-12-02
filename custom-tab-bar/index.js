const list = [
  {
    path: '/pages/index/index',
    text: '首页',
    icon: '/assets/tabbar/home.png',
    selectedIcon: '/assets/tabbar/home-on.png',
  },
  {
    path: '/pages/influencers/influencers',
    text: '达人库',
    icon: '/assets/tabbar/talent.png',
    selectedIcon: '/assets/tabbar/talent-on.png',
  },
  {
    path: '/pages/courses/courses',
    text: '课程',
    icon: '/assets/tabbar/course.png',
    selectedIcon: '/assets/tabbar/course-on.png',
  },
  {
    path: '/pages/recruits/recruits',
    text: '招募岗位',
    icon: '/assets/tabbar/recruit.png',
    selectedIcon: '/assets/tabbar/recruit-on.png',
  },
  {
    path: '/pages/mine/mine',
    text: '我的',
    icon: '/assets/tabbar/mine.png',
    selectedIcon: '/assets/tabbar/mine-on.png',
  },
]
Component({
  data: { list, selected: 0 },
  lifetimes: {
    ready() {
      this.sync()
    },
  },
  pageLifetimes: {
    show() {
      wx.nextTick(() => this.sync())
    },
  },
  methods: {
    sync() {
      const pages = getCurrentPages()
      const route = pages.length ? `/${pages[pages.length - 1].route}` : ''
      this.setData({
        selected: Math.max(
          0,
          list.findIndex((item) => item.path === route),
        ),
      })
    },
    switchTab(event) {
      wx.switchTab({ url: event.currentTarget.dataset.url })
    },
  },
})
