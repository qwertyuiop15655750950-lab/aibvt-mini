# 小程序与网站后台交接

## 唯一数据链路

- 小程序只通过 `utils/request.js` 请求 `/api/v1/*`，不在页面里写服务器地址。
- 网站后台和小程序 API 共用 Prisma 数据库；不得另外维护“小程序报名表”。
- 招募列表：`GET /api/v1/recruits`。
- 报名提交：`POST /api/v1/applications`。
- 网站审核：`/admin/applications`，更新同一条 `Application`。
- 小程序进度：`GET /api/v1/me`，再次进入“我的”即读取审核后的状态。
- 微信登录：`wx.login` + `getPhoneNumber` → `POST /api/v1/auth/wechat/mini-login`。
- 头像：`chooseAvatar` → `POST /api/v1/user/avatar`；昵称 → `PATCH /api/v1/user/profile`。
- 实名资料：先通过 `POST /api/v1/verification/files` 上传文件，再由 `POST /api/v1/verification` 提交；网站在 `/admin/verifications` 审核。
- 网站后台发布的公告、课程、达人、招聘和招募分别由 `/api/v1/announcements`、`/courses`、`/influencers`、`/jobs`、`/recruits` 读取；后台与接口必须部署为同一个 Next.js 应用并连接同一数据库。
- 后台不得把数据库异常当成“暂无数据”；报名审核、身份审核和后台首页会明确显示连接失败提示。

## 交接前一键检查

```powershell
npm run check:mini-api
npx vitest run tests/miniprogram.test.ts tests/miniprogram-recruits-ui.test.ts tests/admin.test.ts
npx tsc --noEmit
npm run build
```

小程序 API 基址由 `utils/config.js` 的 `baseURL` 唯一决定，当前是 `https://api.aidpt.com`。微信公众平台应在同一 AppID 的 `request`、`uploadFile`、`downloadFile` 三栏登记该域名。不要将 Web 地址当作 API 的回退地址。

临时检查新的服务器地址：

```powershell
$env:AIBVT_MINI_API_BASE='https://你的正式域名'
npm run check:mini-api
```

## 发布前必须补齐

保持项目和私有配置的 `urlCheck: true`。正式域名需完成备案、支持 TLS 1.2、提供主机名匹配且受信的完整证书链，接口与文件直达 HTTPS，不走协议降级重定向。关闭真机调试后，先测公开列表与登录态，再用合成资料测上传、授权下载和教师视频分片。

## 2026-11-24 规划补齐

新增页面、服务开关、接口与等级支付预留说明见 [总纲接入说明](docs/PLANNING-INTEGRATION.md)。服务端和真实支付由用户确认留待后期；所有新增业务开关默认关闭。前端回归检查：`node tests/planning.test.cjs`。
