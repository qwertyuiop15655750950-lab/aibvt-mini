# 红薯商书院 · 微信小程序（D3）
在微信开发者工具中导入本目录，而不是外层 Next 工程。无需 npm 构建。请不要把 .env、数据库地址、微信 Secret 或阿里云密钥放进小程序。

## 本机联调
1. 代码默认只连 `https://api.aidpt.com`，不回退到 HTTP、IP 或 Web 站点，本地项目及私有配置均开启域名校验。CLI 可用 `AIBVT_MINI_API_BASE` 对本机测试服务做接口冒烟；该变量不影响小程序。真机联调使用明确配置并已登记的 HTTPS 测试域名。
2. 先浏览首页、公告、课程、达人、招募与岗位。列表服务端分页，详情用对应接口回读。岗位展示投递方式，招募提供报名入口。
3. 「我的」支持微信手机号授权，或短信验证码登录。后端开发模式不回传验证码，可由测试人员从专用测试库取得。微信登录要同时有 loginCode 和用户点击授权获得的 phoneCode；短信登录本身不绑定 OpenID。两种方式用同一手机登录后，由服务端执行合并。
4. 登录后在「我的 → 提交实名资料」选择学生或商家。用合成测试图片，不使用真实身份证。检查所有资料后才调用 uploadFile；file 为文件字段，field 为证件类型。上传成功返回的 path 仅存在当前页内存中，提交 verification 时逐个传入 files 对象。学生需学生证、身份证正面；商家需执照及身份证正反面。
5. 招募报名完成后自动返回「我的」，从 me 重新拉取实名状态及报名记录；不会把客户端点击视为审批通过。证件号、照片和短信验证码不写入持久缓存。

## 接口
所有路径前缀为 /api/v1。公开 GET：hot-notes、influencers、recruits、jobs；登录 POST：auth/wechat/mini-login、auth/sms/send、auth/login/sms；Bearer GET：me；Bearer POST：verification/files（multipart）、verification、applications。请求以 HTTP 2xx 且 code === 0 为成功，401 清理当前会话，429 提示稍后重试。小程序不依赖网页 Cookie。

## 验收边界
外层 tests/miniprogram.test.ts 用 wx 传输适配器调用实际路由，在显式配置测试库时写入合成数据并清理；微信响应模拟，短信走测试模式。这不是微信真机验收。真机需要有手机号能力的测试账号、后台隐私指引，以及同一 HTTPS 后端的 request、uploadFile、downloadFile 合法域名。失败时查控制台的 `[mini-network]`，其中查询值、凭据和响应正文不会被记录。
