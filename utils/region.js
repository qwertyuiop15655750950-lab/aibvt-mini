// 城市筛选与地区表单共用：全国省 / 市 / 区县（regions.js），以及城市下钻的街道级匹配。
// 分级约定与接口一致：省 exact → province，市 contains → “省 + 市”，区县 exact → 区县名，其余为街道原文。
const regions = require('./regions')

const clean = (v) => String(v == null ? '' : v).replace(/^[\s\u3000]+|[\s\u3000]+$/g, '')
const norm = (v) =>
  clean(v).replace(
    /(?:壮族|回族|维吾尔|特别)|(?:省|市|自治区|自治州|地区|盟|街道|镇|乡|区|县)$/g,
    '',
  )
const HOMONYM = /^[^-]+-[^-]+-(.+)$/
const districtName = (id) => {
  const m = HOMONYM.exec(String(id))
  return m ? m[1] : String(id)
}
const municipality = (p) => /^(北京|上海|天津|重庆|香港|澳门)$/.test(p)
const show = (p, c) => (c === p || (municipality(p) && c === '市') ? (municipality(p) ? p + '市' : c) : c)

// 输入对应的省级（省名）或市级名称；区县与街道给 ''。先比原名，再比去后缀的写法。
function full(name) {
  const exact = clean(name)
  const n = norm(name)
  if (!n) return ''
  const pick = (same) => {
    for (const p of regions.PROVINCES) {
      if (same(p.n)) return p.n
      for (const c of p.c) if (c.n !== p.n && same(c.n)) return c.n
    }
    return ''
  }
  return pick((x) => clean(x) === exact) || pick((x) => norm(x) === n)
}
const provinceOf = (name) => {
  const n = norm(name)
  const p = regions.PROVINCES.find((x) => clean(x.n) === clean(name) || norm(x.n) === n)
  return (p && p.n) || ''
}
const cityInfo = (name) => {
  const n = full(name)
  if (!n) return {}
  return regions.CITY_INDEX[n] || regions.CITY_INDEX[provinceOf(n)] || {}
}
// 直辖市（以及港澳）的省级就是城市本身。
const provinceOfCity = (city) => {
  const c = full(city)
  const info = c && regions.CITY_INDEX[c]
  return (info && info.p) || (info && c) || ''
}
const cityNames = (province) => {
  const p = regions.PROVINCES.find((x) => x.n === provinceOf(province))
  return p ? p.c.map((c) => c.n) : []
}
// 城市（或直辖市的省）下可选的真实区县：去掉与城市同名的条目，以及“省直辖县级行政区划”这类虚拟分组。
const districtNames = (city) => {
  const c = full(city)
  const info = cityInfo(c)
  const p = info.p
  return c
    ? info.d.filter((d) => d !== c && !/^.+-(省|自治区)直辖县级行政区划$/.test(d))
    : []
}
// 选择面板里的区县选项：重名区县用“省 - 市 - 区县”ID 与全称，其余原样。
const districtOptions = (city) =>
  districtNames(city).map((d) => {
    const id = regions.DISTRICT_IDS[city + '|' + d]
    return id ? { id, name: d, label: regions.DISTRICT_NAMES[id] } : { id: d, name: d, label: d }
  })

// 街道筛选用的可搜索地区清单：省、市、区县全称（区县重名时带市名）；按去后缀写法去重。
function searchList() {
  const seen = Object.create(null)
  const out = []
  const push = (value, label) => {
    const key = norm(value)
    if (!key || seen[key]) return
    seen[key] = 1
    out.push({ value, label })
  }
  regions.PROVINCES.forEach((p) =>
    p.c.forEach((c) => {
      if (c.n === p.n) push(p.n, p.n + '市')
      else if (c.n.indexOf('-') < 0) push(c.n, p.n + ' ' + c.n)
      districtOptions(c.n).forEach((o) => push(o.id, o.label))
    }),
  )
  return out
}

// 级联选项：选省 → 该省市列表；选了市或直辖市的区县 → 该市区县选项（东莞、中山、儋州、嘉峪关无下级，直接停级）。
function levels(province, city, district) {
  const p = provinceOf(province) || provinceOfCity(city)
  const c = full(city)
  if (district) return { cities: [], districts: districtOptions(p || c) }
  const inP = !!p && !!c && p === provinceOfCity(c)
  return {
    cities: inP ? [] : p ? cityNames(p) : [],
    districts: inP ? districtOptions(c) : [],
  }
}

// 筛选面板：全部 + 热门城市（直接列区县）+ 全国各省（按市下钻区县）。
function cityPicker() {
  return {
    all: regions.PROVINCES.map((p) => ({
      n: p.n,
      c: p.c.map((c) => ({ n: c.n, d: p.n === c.n ? [] : c.d })),
    })),
    hot: regions.HOT.filter((n) => regions.CITY_INDEX[n]).map((n) => ({
      n,
      d: districtOptions(n),
    })),
  }
}

// 值本身就是该城市的区县（“东城区”），而不是含区县名的街道（“西城区金融街街道”）。
function isDistrict(districts, value) {
  const n = norm(value)
  if (!n || !districts.some((d) => norm(d) === n)) return false
  return !districts.some((d) => {
    const dn = norm(d)
    return !!dn && n.length > dn.length && n.indexOf(dn) >= 0
  })
}

// 筛选条件：province → 省名；city → “省 + 市”；district → 区县（重名时用“省 - 市 - 区县”）；其余为街道原文。
// 只下钻选项面板里实际出现的层级，手工输入的“朝阳区”不会被当成别的省的区县。
function match(selector, picker) {
  const s = clean(selector)
  if (!s || norm(s) === '全部') return { level: 'any', value: '' }
  const district = districtOf(s)
  if (district) return district
  const p = provinceOf(s)
  if (p) return { level: 'province', value: p }
  const c = full(s)
  if (!c) return { level: 'street', value: s }
  const city = { level: 'city', value: (provinceOfCity(c) || c) + '市' }
  if (!picker) return city
  const under = picker.all.find((x) => x.n === p) || { c: [] }
  const direct = picker.hot.some((x) => x.n === c) || under.c.some((x) => x.n === c)
  return direct ? city : { level: 'street', value: s }
}

// 区县：面板里带名称（“省 - 市 - 区县”），否则按所属城市里的原名解析；同名区县必须带省市前缀。
function districtOf(value) {
  const s = clean(value)
  const id = /^([^-]+)-([^-]+)-([^-]+)$/.exec(s)
  if (id) {
    const opts = districtOptions(id[2])
    const hit = opts.find((o) => o.name === id[3])
    return hit && hit.id === s ? { level: 'district', value: hit.id } : null
  }
  const n = norm(s)
  const hits = []
  const cities = []
  regions.PROVINCES.forEach((p) => {
    if (norm(s) === p.n) return
    p.c.forEach((c) => {
      if (norm(s) === c.n) return
      if (cities.indexOf(c.n) < 0) cities.push(c.n)
    })
  })
  cities.forEach((city) => {
    if (districtNames(city).some((d) => norm(d) === n)) hits.push(city)
  })
  if (hits.length !== 1) return null
  const hit = districtOptions(hits[0]).find((o) => norm(o.name) === n)
  return hit ? { level: 'district', value: hit.id } : null
}
// 记录所在地展示：省 / 市 / 区县或街道；市级旧数据（“无锡”“北京”）照原样显示。
function place(province, city, district, street) {
  const p = provinceOf(province) || provinceOfCity(city)
  return [
    p ? (municipality(p) ? p + '市' : p + '省') : '',
    p ? show(p, clean(city)) : clean(city),
    districtName(district || street),
  ]
    .map(clean)
    .filter(Boolean)
    .join(' / ')
}

module.exports = {
  norm,
  full,
  provinceOf,
  provinceOfCity,
  cityNames,
  districtNames,
  districtOptions,
  districtName,
  levels,
  cityPicker,
  searchList,
  isDistrict,
  match,
  place,
}
