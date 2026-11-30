# 总纲补齐与接口预留

2026-11-24 根据用户提供的校园达人平台开发总纲调整小程序。用户确认服务端、支付接口与等级支付暂时预留。这里只实现前端页面、入口和接入边界，不代表服务端业务已落地。

## 当前可查看的页面

- 首页 → 培训报名与登记：公开课和三天培训共用登记，含批次和结业条件。
- 首页「申请达人」→ 游客申请；平台规则 → 免登录下架申请。
- 「我的」→ 会员等级 → 蓝V / 黄V / 红V开通流程，支付按钮关闭。
- 岗位详情 → 简历与投递，岗位编号自动带入。
- 登录后「我的」→ 合作订单、月度对账、简历投递、周榜助学金。
- 企业工作台 → 订单、对账、收到的简历与面试邀约。
- 老师工作台 → 培训名单与签到。
- 管理员审核中心 → 培训批量导入/开通、补贴台账、对账、收费设置。

新增业务全部受 utils/features.js 控制，默认 false。未接通时只展示预留流程和空表单，禁止提交、扣款和本地业务记录。不得通过改一个前端开关声称功能已经完成。服务端应独立配置开关、鉴权、数据权限及额度。

原有培训登记与邀约的全局本地存储实现已停用。旧键不继续读取、不自动当作平台记录；历史本地记录并未上传、迁移或删除。不得据此通知学生“平台已受理”。

## API 约定（均为计划，尚未实现或联调）

统一前缀 /api/v1，返回 {code:0,data:...}，失败使用非成功HTTP状态和脱敏 message。已有接口不受此预留约定影响。

公共写入口：
- POST training-signups：name, school, major, grade, phone, xhs, batch, channel(public_class/three_day), consent。返回 id/status。批次、全日制身份、用途同意及防重复由服务端核验。
- POST creator-applications：name, school, city, track, accountName, accountUrl, phone, email(选填), consent。邮箱 trim+小写；同邮箱一小时最多三次，无邮箱也须有独立反滥用限流。最终业务字段须与现有 Application 模型映射，不另建独立申请主库。
- POST takedown-requests：url, reason, contact, consent。独立限流，免登录，不公开联系资料。

认证接口：
- GET/POST invitations：GET 返回 items/recruits/canCreate；POST influencerId/recruitId/note，返回真实 id。验证会员有效期、黄V及以上、邀约额度、招募归属、达人公开可见性；不返回达人联系方式。
- GET/POST/PATCH orders：订单创建、接单、交付、验收/退回。当前前端只有流程预留，交付附件及服务报价须独立接入。
- GET/PATCH settlements：月度对账和差异反馈。不得覆盖现有学生任务 settlements 返回格式；需兼容/版本化现有 items 的结构，并区分任务奖励和正式合作订单。
- GET/POST/PATCH job-applications：学生在线简历、岗位投递、面试确认；附件上传/授权下载需另接专用路径。
- GET/PATCH merchant/job-applications：仅所属企业或具备红V招聘权益的代理会员查看投递与发面试邀请。站内沟通。
- GET/POST training-management：按批次汇总；teacher只能读取自己授权班级并协助转发/提醒/签到/名单收集。
- POST training-management/import-preview 与 import-commit、activate：仅管理员批量导入/开通。先预览逐行校验、去重、再提交，禁止手机端假造账号和短信结果。前端这些动作仍未实现，不会通过通用按钮直接执行。
- GET/POST admin/subsidies：仅管理员，独立补贴账；资格、标准来源和地方核实状态必填。未确认的地方档位保持空值。
- GET scholarships：只返回学生自己的资格进度、周榜记录；管理结算另设管理员服务。
- GET/PATCH admin/business-settings：会员权益/额度/年费/保证金，商家收费设置及禁用的代理分润设置。当前页面只预留空字段，不启用真实收费。

业务列表预期 {allowed:true,canCreate:boolean,items:[{id,version,title,status,summary,allowedActions:[]}]}。通用页面只展示白名单动作与服务端 allowedActions 的交集。列表摘要必须脱敏，不拼接他人联系方式和无权查看的金额。当前通用页面不展示原始财务金额；完整对账明细、导出、名单文件导入、结业核验、通知分发在后端接入阶段继续实现。

## 数据结构预留

在现有 Prisma 项目中增量迁移，不另建平行用户库。当前小程序目录没有服务端源码，因此未创建数据库表、迁移或真实记录。

- Order：发起人、学生、招募、服务类型、来源、金额分、studentCents/platformCents、状态、version、验收/交付记录、createdAt。状态守卫+乐观锁/条件更新。
- Settlement / SettlementItem：月份、归属对象、角色、订单明细、各方口径金额、对账状态；订单条目不得重复结算。
- ScholarshipPayout：周次、榜单快照、达人、名次、原创证据、发布/保留时间校验、金额分、状态。周次+达人或榜单条目唯一，重跑幂等。
- TrainingSignup / TrainingBatch：登记字段、来源、批次、账号开通状态、三天出勤、作业、考核、结业；仅授权班级可见。
- SubsidyRecord：对象、工种、等级、人头、标准来源、资格核实、金额分、申领状态；不关联订单结算行。
- MemberTier：userId、tier、validUntil、annualFeeCents、depositCents/depositStatus、权益额度与使用量，绑定生效的配置版本。
- Invitation：发起方、达人、招募、状态、额度扣减、站内消息；无达人联系方式字段。
- Resume / JobApplication：学生、岗位、版本、文件路径、授权读取范围、投递/面试状态。
- BusinessSettings：商家年费/保证金 nullable，merchantChargingEnabled=false；agentRevenueShareEnabled=false，比例 nullable，不写死。
- PaymentIntent / PaymentReceipt / DepositLedger：见支付预留。

达人 tiers 优先使用 fansCount 自动计算；0–999、1000–4999、5000–19999、20000–99999、100000以上。粉丝门槛与 amateur 标记独立。服务端所有公开列表、详情、首页、人气组、COUNT与聚合必须强制 amateur=false。客户端新增了显式标记拦截；客户端无法核验服务器是否已经脱敏/移除了隐藏标记，不能替代查询约束。

## 支付与会员等级预留

2026-11-26 更新：付款页已实现等级选择、服务端报价确认、协议展示与同意、下单、wx.requestPayment 调用、取消/失败处理、继续支付、服务端查单。utils/features.js 的 payments 仍为 false，尚无支付后端和商户配置，因此未开通收款、未做真实交易。

后续服务端计划：
1. GET membership/catalog：可购买等级、权益、有效期规则；公开仅权益，费用在身份核验后的协议/订单确认中按授权返回。
2. POST membership/quote {tier}：服务端根据已生效配置生成 quoteId、配置版本、有效期、年费与保证金分项；客户端不得提交金额或比例。
3. POST payments/prepay {quoteId,agreementVersion,idempotencyKey}：校验身份、协议、报价有效期、已有有效订单、服务端收费开关；生成商户唯一订单与微信支付参数。
4. POST payments/notify：验证平台签名、解密、商户号/AppID/交易号/币种/金额核对；幂等记录 PaymentReceipt。该接口不面向小程序客户端。
5. GET payments/:id：仅归属用户读取状态。前端支付回调只触发查询，绝不直接开通会员。
6. 会员等级、有效期和额度只在服务端确认支付后事务内生效。保证金单独记 DepositLedger，不直接作年费或订单分配收入。退款/退保与续费/升级规则未定，不自行实现计价或扣款。

内部已拍板的代理会员基准：蓝V年费200/保证金1000，黄V年费600/保证金3000，红V年费1000/保证金5000（元）。这些只写在服务端配置或内部交接，公开页面不展示。权益额度及保证金先行赔付细节待补充知识库，不能从本文件虚构。

商家年费与保证金未定版，配置为空，收费关闭。代理分润只预留，比例为空、功能关闭。平台学生执行订单按总纲95/5在后端结算，不随等级或来源改变；学校、老师、代理不参与订单拆分。分以整数处理并规定尾差归属，禁止浮点误差；具体尾差规则需接后端时确定，前端不计算。

助学金金额只在授权后台配置/结算，不上公开页面。资格核验与自动任务需后台实现；现有服务数据中的姓名/课程/榜单真实性仍需运营核实替换，不能凭前端改造宣称已变真实。

## 后续验收

按模块接通后再逐项开启 features：校验公开 amateur 过滤及计数；训练表重复/批量开通；游客限流；同账号重试幂等；邀约额度并发扣减；简历授权；订单状态机、原子名额与对账隔离；支付验签/重复通知/金额不匹配/取消/超时/查单/等级生效。只能用测试账号与合成资料，未做生产收费、发布、迁移或真实支付测试。

## 包体修正

2026-11-24 压缩本地大图与品牌资源，原图备份放在工作区而非小程序目录。源码体积回归检查纳入 tests/planning.test.cjs，按 project.config.json 的打包排除项计算，保守预算不超过 1.8 MB。实际编译包大小仍以微信开发者工具为准。


## 2026-11-26 客户端支付接口契约

用户确认要接真实微信支付，但当前没有支付后端，仅确认 AppID wx8005e524da78c1ad。客户端已实现，真实收款保持关闭。

- GET membership/catalog：{enabled:boolean,currentOrder?:{id,tier}}，身份/会员资格由后端校验。返回该用户仍未终结的支付订单以便页面重开后恢复；前端必须先处理现有订单，不新建重复订单。
- POST membership/quote {tier}：{quoteId,tier,currency:'CNY',canPay:true,annualFeeCents,depositCents,totalCents,expiresAt,agreement:{version,title,text}}。金额为非负安全整数分、总额大于零，合计由服务端确定。协议由平台真实配置，不在前端虚构。
- POST payments/prepay {quoteId,agreementVersion,agreed:true,idempotencyKey}：{id,paymentParams:{timeStamp,nonceStr,package,signType:'RSA',paySign}}。
- POST payments/:id/prepay {}：恢复所属用户现有待付订单，返回同一 id 与重新核定的支付参数，不创建第二笔商业订单。
- GET payments/:id：{id,status,membershipActive?:boolean}。状态枚举 PENDING/PAYING/PAID/ACTIVE/CLOSED/REFUNDED；只有 ACTIVE 且 membershipActive=true 才显示权益已生效。

服务端必须在事务中去重 idempotencyKey，并对用户/等级维持唯一未终结支付订单；请求超时后重试不能再次收费。客户端SDK成功/取消均只触发查单，不直接写用户等级。支付回调需验签、解密、核对商户/AppID/币种/金额并幂等开通权益，尚未实现。

金额与签名只由服务端产生。小程序代码中没有商户密钥或APIv3密钥。不要仅翻转 payments 开关上线：必须先部署支付API、配置商户与证书、完成AppID绑定、测试回调/重复通知/金额不符/断网恢复/查单，再开放。

测试：node tests/payments.test.cjs；全部为模拟接口，不代表微信沙箱或真实支付验收。
官方参考：https://pay.wechatpay.cn/doc/v3/merchant/4012791898
