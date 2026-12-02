// 地区筛选：全国省 / 市 / 区县全覆盖，街道按原文匹配；页面筛选分级与旧数据兼容。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const root = path.resolve(__dirname, '..')
const region = require('../utils/region')
const regions = require('../utils/regions')
const lists = require('../utils/lists')
const PICKER = region.cityPicker()

function page(file, mocks = {}) {
  let def
  const dir = path.dirname(path.join(root, file))
  vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), {
    Page: (p) => (def = p),
    require: (p) => mocks[p] || require(path.resolve(dir, p)),
    wx: { navigateTo() {}, showToast() {} },
    console,
    Date,
    Math,
    setTimeout,
  })
  const ctx = {
    ...def,
    data: JSON.parse(JSON.stringify(def.data)),
    setData(patch) {
      for (const [key, value] of Object.entries(patch)) {
        const keys = key.split('.')
        let node = this.data
        for (const k of keys.slice(0, -1)) node = node[k]
        node[keys.at(-1)] = value
      }
    },
  }
  return ctx
}

// 全国覆盖：33 个省级区划（含港澳，无台湾）、343 个地级、2835 个区县逐个可筛
let cities = 0
let districts = 0
PICKER.all.forEach((p) => {
  assert.equal(region.match(p.n, PICKER).level, 'province', p.n)
  p.c.forEach((c) => {
    cities++
    districts += c.d.length
    const city = region.match(c.n, PICKER)
    // 同一省份内重名的城市（如朝阳）以省为单位下钻，市名同样能检出
    assert.ok(['city', 'street'].includes(city.level), c.n)
    if (city.level === 'city') assert.equal(city.value, region.provinceOfCity(c.n) + '市', c.n)
    c.d.forEach((d) => {
      assert.equal(region.match(d, PICKER).level, 'district', d)
      assert.equal(region.norm(region.match(d, PICKER).value), region.norm(d), d)
      // 区县（以及下钻后带区县名的街道）归入所属城市
      const street = d.replace(/[区县市旗]$/, '') + '街道'
      assert.equal(region.match(street, PICKER).level, 'street', street)
    })
  })
})
assert.equal(PICKER.all.length, 33)
assert.equal(cities, regions.ALL.length)
assert.equal(districts, 2835)
assert.ok(!PICKER.all.some((p) => p.n === '台湾'))

// 常用写法：省、市、直轄市、区县、街道
assert.deepEqual(region.match('江苏', PICKER), { level: 'province', value: '江苏' })
assert.deepEqual(region.match('江苏省', PICKER), { level: 'province', value: '江苏' })
assert.deepEqual(region.match('无锡市', PICKER), { level: 'city', value: '江苏市' })
assert.deepEqual(region.match('北京', PICKER), { level: 'province', value: '北京' })
assert.deepEqual(region.match('北京市', PICKER), { level: 'province', value: '北京' })
assert.deepEqual(region.match('梁溪区', PICKER), { level: 'district', value: '梁溪' })
assert.deepEqual(region.match('西城区金融街街道', PICKER), {
  level: 'street',
  value: '西城区金融街街道',
})
assert.deepEqual(region.match('长安镇', PICKER), { level: 'street', value: '长安镇' })
assert.deepEqual(region.match('', PICKER), { level: 'any', value: '' })
assert.deepEqual(region.match('全部', PICKER), { level: 'any', value: '' })
// 手工输入不在面板里的地名不会被误当成同名区县
assert.deepEqual(region.match('东莞', PICKER), { level: 'street', value: '东莞' })
// 热搜城市直接选到市；区县下拉覆盖直辖市
assert.equal(region.match('苏州', PICKER).value, '江苏市')
assert.ok(region.districtNames('北京').includes('朝阳区'))
assert.ok(region.levels('浙江', '杭州').districts.includes('西湖区'))
assert.deepEqual(region.levels('广东', '东莞').districts, [])
assert.ok(PICKER.hot.find((h) => h.n === '北京').d.length >= 16)

// 省 / 市 / 区县 / 街道分级命中，旧数据（只有城市文本）照常显示
assert.equal(lists.display('recruits', { city: '江苏市' }).placeText, '江苏省 / 无锡')
assert.equal(
  lists.display('recruits', { province: '江苏', city: '无锡', district: '梁溪区' }).placeText,
  '江苏省 / 无锡 / 梁溪区',
)
assert.equal(
  lists.display('recruits', { province: '北京', city: '北京', street: '望京街道' }).placeText,
  '北京市 / 北京市 / 望京街道',
)
assert.equal(lists.display('jobs', { location: '常州市武进区' }).placeText, '江苏省 / 常州 / 武进区')

// 招募页：点省筛全省并可下钻，点市筛市级，点区县筛区县，搜索街道筛街道
const recruits = page('pages/recruits/recruits.js')
recruits.filters = {}
recruits.data.items = [
  lists.display('recruits', { id: 'a', city: '江苏市' }),
  lists.display('recruits', { id: 'b', province: '江苏', city: '无锡', district: '梁溪区' }),
  lists.display('recruits', { id: 'c', province: '广东', city: '深圳', district: '南山区' }),
  lists.display('recruits', { id: 'd', province: '北京', city: '北京', street: '望京街道' }),
]
recruits.applyFilters()
assert.equal(recruits.data.visibleItems.length, 4)
recruits.openCity()
assert.equal(recruits.data.cityPickerOpen, true)
const provinceRow = {
  currentTarget: { dataset: { value: '@江苏', city: '江苏', head: true } },
}
recruits.pickCity(provinceRow)
assert.equal(recruits.data.cityPickerOpen, false)
assert.equal(recruits.data.cityLabel, '江苏')
assert.deepEqual(
  recruits.data.visibleItems.map((x) => x.id),
  ['a', 'b'],
)
recruits.openCity()
assert.equal(recruits.data.cityHead, '江苏')
assert.ok(recruits.data.cityOptions.some((x) => x.text === '无锡'))
recruits.chooseCity('无锡')
assert.deepEqual(
  recruits.data.visibleItems.map((x) => x.id),
  ['a', 'b'],
)
recruits.chooseCity('梁溪区')
assert.deepEqual(
  recruits.data.visibleItems.map((x) => x.id),
  ['b'],
)
recruits.searchCity({ detail: { value: '望京街道' } })
assert.ok(recruits.data.cityOptions.some((x) => x.text === '望京街道'))
recruits.chooseCity('望京街道')
assert.deepEqual(
  recruits.data.visibleItems.map((x) => x.id),
  ['d'],
)
recruits.chooseCity('浙江')
assert.equal(recruits.data.visibleItems.length, 0)
recruits.resetFilters()
assert.equal(recruits.data.visibleItems.length, 4)
// 旧的城市下拉仍然可用（只列已加载数据里的城市）
assert.deepEqual(recruits.data.filterOptions.city, ['全部', '江苏市', '广东市', '北京市'])

// 达人库：城市选项取热门城市的规范名与全部省份
const influencers = page('pages/influencers/influencers.js')
assert.equal(influencers.data.cityIndex, 0)
assert.equal(influencers.data.cityOptions[0], '城市')
assert.ok(influencers.data.cityOptions.includes('江苏'))
const suzhou = influencers.data.cityOptions.indexOf('苏州')
assert.ok(suzhou > 0)
let searched = ''
influencers.search = () => {
  searched = influencers.filter.city
}
influencers.pickCity({ detail: { value: String(suzhou) } })
assert.equal(searched, '江苏市')
assert.equal(influencers.data.city, '江苏市')

// 访客申请：城市必须来自清单，市级存“省 + 市”，搜索给出可点选项
const guest = page('pages/guest-application/guest-application.js')
guest.input({ currentTarget: { dataset: { key: 'city' } }, detail: { value: '梁溪' } })
assert.ok(guest.data.cityHits.some((h) => h.value === '梁溪区'))
guest.pickCity({ currentTarget: { dataset: { value: '梁溪区' } } })
assert.equal(guest.data.form.city, '梁溪区')
assert.equal(guest.data.cityHits.length, 0)

const senders = {}
const guest2 = page('pages/guest-application/guest-application.js', {
  '../../utils/business': {
    enabled: () => true,
    call: async (name, path, method, body) => {
      senders[name] = body
      return { id: 'receipt-1' }
    },
  },
})
guest2.data.enabled = true
Object.assign(guest2.data.form, {
  name: '测试',
  school: '无锡一中',
  city: '无锡',
  track: '美妆',
  accountName: '测试账号',
  accountUrl: 'https://www.xiaohongshu.com/user/profile/1',
  phone: '13800000000',
})
guest2.data.agreed = true
;(async () => {
  await guest2.submit()
  assert.equal(senders.guestApplication.city, '江苏市')
  guest2.data.form.city = '随便写的地方'
  guest2.data.agreed = true
  await guest2.submit()
  assert.ok(/有效资料/.test(guest2.data.error))
  guest2.data.form.city = '江苏'
  guest2.data.agreed = true
  await guest2.submit()
  assert.equal(senders.guestApplication.city, '江苏')
  guest2.data.form.city = '梁溪区'
  guest2.data.agreed = true
  await guest2.submit()
  assert.equal(guest2.data.error, '城市请选到市一级')
  console.log(
    'PASS: 33 provinces, ' +
      cities +
      ' cities, ' +
      districts +
      ' districts selectable, street matching, legacy city text and page filters.',
  )
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
