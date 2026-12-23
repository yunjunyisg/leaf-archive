# 植藏与识植助手开发交接

Codex 和 Antigravity 共用本文件和 GitHub 私有仓库的 `origin/main`。接手时先核对工作区及远端提交，再根据这里的记录确认还需要验证什么。需要讨论背景时，在有访问权限的一端查看同名会话。

## 2026-12-23 · genus-fix-20261223（DSH 插件 v1.4.1）

- 针对用户截图反馈植物问答中模型将 `Sarracenia` 错译为「猪笼草属」并将瓶状／夹状陷阱植物说成最易与 `Drosera`（茅膏菜属）混淆的问题：排查确认本地 `chinese-names.json` 与 `model.mjs` 无误，根因为问答链路 `dsh/ask.mjs`、远程 MCP `dsh/mcp.mjs`、插件 `system-prompt.txt` 与 `persona.txt` 缺少常见食虫植物属名与捕虫结构硬约束。
- 已在以上四处统一补齐属名与捕虫结构对照（明确 `Sarracenia`＝瓶子草属、`Nepenthes`＝猪笼草属、`Dionaea`＝捕蝇草属、`Drosera`＝茅膏菜属、对比 `Drosera` 时应优先对比 `Drosophyllum`／`Byblis`／`Pinguicula` 等黏液陷阱植物），并在 `dsh/ask.mjs` 返回前新增 `fixCarnivorousGenusTerms()` 兜底修正 `Sarracenia↔猪笼草属` 与 `Nepenthes↔瓶子草属` 明显错译。
- `apps/plant-id/test/dsh.mjs` 新增回归测试后 12 项全部通过。已打包 `plant-id-genus-fix-20261223.tar.gz`（105 项校验通过，外层 SHA-256 `ff60ba771e2086c5ed41a08cfda14655af1484532dac741258df1725664dcf30`）与 `plant-id-mcp-v1.4.1.tar.gz`（同步更新本机 DSH 插件），回收旧 `footnote` 与 `v1.4.0` 包；线上服务器待安装。

## 2026-12-23 · footnote-20261223

- 修复识植助手底部免责声明小字（`p.footnote`）与底部备案号（`.site-filing a`）直接裸贴在彩铅底片深色落叶/苔藓区域导致看不清的问题：在 `apps/plant-id/public/theme-polish.css` 中分别为两者添加半透明微磨砂纸签/胶囊底座并加深文字对比度（彩铅与水彩双风格自适应，使用 `display: table; margin: 18px auto 0` 兼容居中）。
- Edge 本地实拍核验 `1280×760`（彩铅、水彩）与 `390×820`（彩铅）三种场景，底部文字清晰易读；已重新打包 `plant-id-footnote-20261223.tar.gz`（105 项摘要及 LF 换行校验通过，外层 SHA-256 `1a1293470c56c32191df2bfe48c9a21100a870fa94918a788a021889e784ce4a`），并回收被替代的 `plant-id-opening-20261222.tar.gz`。线上服务器待通过宝塔终端安装。

## 2026-12-22 · dsh-plugin-v1.4.0

- 将 `@leaf-archive/dsh-plant-knowledge` 插件（`apps/plant-id/dsh/knowledge-plugin/`）升级至 `v1.4.0`：新增「彩铅图鉴 / 原版水彩」双风格主题切换（`dsh.plant-id.paper.v1`）、统一圆角胶囊按钮与磨砂玻璃弹窗、优化底部摘要条防挤压；更新 `system-prompt.txt` 明确禁止形态描述中英夹杂（如 `stalks`），补充品种线索边界与多来源展示要求。
- 同步更新 `apps/plant-id/test/dsh.mjs` 版本断言，`node --test apps/plant-id/test/dsh.mjs` 11 项全部通过。已打包 `C:\Users\lenovo\Desktop\更新补丁\DSH与MCP插件\plant-id-mcp-v1.4.0.tar.gz`（SHA-256 `a32f095dc543b687ca8e91899aa50a3e0b537ae6223cdd9db09fb613c5363727`，同步副本至 `Downloads`）并原地更新本机 `C:\Users\lenovo\.dsh\profiles\desktop\node_modules\@leaf-archive\dsh-plant-knowledge` 及 `package.json` 引用，重启 DSH 桌面端即可生效。

## 2026-12-22 · opening-20261222

- 识植助手新增纯色开屏动画（`apps/plant-id/public/opening.js`、`apps/plant-id/public/opening-pencil.webp`、`apps/plant-id/public/theme-polish.css`、`apps/plant-id/public/index.html`、`apps/plant-id/public-pages.mjs`）：彩铅版采用纯绿底 `#edf6ed` 与独立 `640×640` 高清茅膏菜原图（取消入场模糊），水彩版采用纯暖米色 `#faf6ea` 与 `plant-88.webp`；搭配取景框收拢、露珠闪烁与进度条，2.85 秒后自动进入识别首页，点击「跳过」可直接关闭。
- 开屏仅在识别首页首次进入时播放，历史页、会话页、刷新、后退、站内返回（非 `/plant-id/apps`）及 `prefers-reduced-motion` 均不启动。
- 验证：新增 `apps/plant-id/test/opening.mjs` 2 项通过，`test/app.mjs` 与 `test/accounts-and-history.mjs` 35 项通过；Edge 在 390（彩铅）和 1440（水彩）宽度验证背景色、原图尺寸、跳过/自动进入与返回不重播全部通过。
- 桌面更新包：`plant-id-opening-20261222.tar.gz`（SHA-256 `b83bfdeba696cc70f2dcba3d4f36383a95bfd538e478d76abe94cb072215809a`，105 项摘要校验通过），旧 `plant-id-ratio-20261218.tar.gz` 已移入回收站，已生成 `识植开屏-安装命令.txt`。线上服务器尚未安装部署（待确认 SSH 公钥或通过宝塔终端安装）。

## 2026-12-22 · detail-20261222

- 植藏收藏、分类树与地图共用档案弹窗。每次打开默认简洁信息，详细信息按体系列出有值的分类层级与共享译名。同一档案后台更新时保留当前视图。
- 我的返回收藏显式跳过开屏，历史导航和刷新也跳过，植藏标识改为静态展示。
- 54 项回归及 1 项开屏测试通过。Edge 使用模拟数据在 390、1440 像素宽度分别验证收藏、分类树、从我的返回和重新打开。桌面完整包 690 项校验通过，旧 ratio 包已回收。主站 SSH 公钥认证失败，尚未部署，安卓实机待验。

## 2026-12-18 · ratio-20261218

- 植藏及识植助手彩铅主题增加横竖画幅，宽高比 ≥4:3 使用横图，≤3:4 使用竖图，中间区间沿用方图。水彩继续使用原画。底片固定、单图等比铺满，底部对齐，比例不同时裁去部分边缘。
- Edge 本地双主题四类页面 6 种尺寸检查、9 项回归和 4 条新资源路由逐字节检查通过。完整植藏包 690 项和识植助手包 103 项校验通过，旧 whole 包已回收。SSH 公钥认证失败，未上线，未实机验收。

## 2026-12-18 · whole-20261218

- 植藏、账号、后台与识植助手在宽度超过 760px 的横屏用单张完整原画铺满视口，移除横屏分片、渐隐与纸纹填补。方图会随屏幕宽高比拉伸。保留竖屏、开屏与对话框样式。
- 本地 Edge 在 2000×1068、1366×768 检查四类页面双主题，9 项回归通过。完整植藏包 688 项、识植助手包 101 项校验通过，回收对应旧包。SSH 公钥认证失败，尚未部署。

## 2026-12-18 · paper-blend-20261218

- 识植助手横屏用各主题原图中央纸纹填补两侧间隙，保留两侧等比插画和弹窗磨砂。未改手机竖屏和植藏开屏。
- Edge 本地双主题背景测试覆盖 2000×1068、1366×768、1024×980、1920×800，滚动前后单通道最大差值 2/255。账号和记录 7 项测试通过。桌面识植助手包 101 项摘要通过，已回收上一版。SSH 公钥认证失败，未上线。

## 2026-12-18 · solid-splash-20261218

- 植藏水彩开屏改为纯暖米色 #faf6ea，删除横竖屏兰花装饰，保留中央植物、动画、彩铅版和进入后的底片。
- 构建及两项回归通过。Edge 本地检查 390×844、1440×900 开屏均无背景图和伪元素。桌面完整包 688 项摘要通过，已回收上版植藏包。识植助手未改。SSH 公钥认证失败，未部署。

## 2026-12-15 · style-icons-20261215（双风格水彩画片入库、无刷新切换与视觉精修）

- **56 张低饱和古典水彩植物画片正式接入（`plant-86.webp` ～ `plant-141.webp`）**：同步写入 `public/welcome/` 与 `plant-icons/`（共 139 张，保留已删 7/10/12 不重排、未改动 `plant-0..85` 及 `plant-74.webp`），并精选 12 张水彩代表画片同步至 `apps/plant-id/public/waiting-icons/`；更新 `worker/index.js`、`apps/plant-id/public-pages.mjs`、`plant-icons/README.md` 与 `README.md`。
- **双风格图案与开屏完全对应**：新建 `public/welcome-plants.js`，在「彩铅图鉴（`pencil`）」与「原版水彩（`watercolor`）」切换时，植藏开屏动画、首页角落图、无图卡片占位、空状态图，以及识植助手的识别等待动画、植物会话思考动画、上传区图标、登录框与空状态插画均实时切换对应风格植物图集；植藏水彩模式开屏彻底改为暖米宣纸底色 + 兰花水彩底片，替换原深绿底片。
- **底片常驻与无刷新切换**：新建 `public/paper-shell.js` 与 `apps/plant-id/public/nav-shell.js`，并在两应用 HTML `<head>` 同步引入 `compat.js`（带底片后台预解码与 `leaf-paper-change` 同步事件），实现植藏（收藏 / 分类树 / 产地地图 / 养护 / 来源）与识植助手（识别 / 记录 / 会话 / 上传 / 后台四子页 / 我的）同壳无刷新切换，切换按钮时背景底片不重新渲染闪烁。
- **去除底片中间模糊层、对话框磨砂与统一按钮质感**：移除双应用电脑端 `html::before` 的 `filter: blur(24px)` 中间柔焦层与 `body` 洗白遮罩；将细腻磨砂玻璃质感（`blur(18px) saturate(135%)`）统一应用于双应用电脑端全部 `<dialog>` 对话框；全站可点击按钮与页签统一为半透明微磨砂圆角胶囊底座与深松绿激活态。
- **固定识植助手后台左侧菜单窗口**：通过 `admin.js` 实时测量 `.id-rail` 底边写入 `--admin-side-top` 与 `theme-polish.css` 粘性定位，使 `.admin-sidebar` 固定停在顶栏下方左侧原位不动，滚动右侧资料栏时不随资料栏跑动、也不钻到顶栏下方。
- **验证与交付**：15 个修改/新增脚本 `node --check` 与 `scripts/build.mjs`（含三页 `<dialog id="editor">` 一致性校验）全部通过；真实路由核验 139 张植藏图标（含 56 张新增水彩图）、24 张识植助手等待图标、45 条识植助手公开路由及 CSS 无 24px 模糊残留 100% 通过；植藏全套回归 144 项中 139 项通过（5 项为 Windows 已知环境限制：Miniflare 盘符路径、`/bin/bash`、Unix 套接字与 VM 模块），识植助手全套回归 54 项中 51 项通过（2 项因缺 Poppler 跳过，1 项因 Windows 无符号链接权限限制）。桌面交付植藏完整更新包（含完整全球边界）与识植助手更新包；阿里云线上服务器尚未部署。

## 2026-12-15 · glass-center-20261215

- 横屏用同一底片柔焦衔接中间区域，识植助手取消彩铅识别页左偏。手机与电脑的常用对话框共用磨砂参数，保留原图查看器效果。植藏页头账号名可进入「我的」，扩大手机导航点击范围。
- 本地 Edge 以测试账号实际点击收藏、分类、地图三页的「我的」（320、390、1440 像素），管理员 390、1440 均通过。未复现用户原设备入口失效，仍待线上实机确认。检查表单居中和对话框计算样式。构建与 58 项回归通过，最终收拢样式后复测管理员导航和识植弹窗。
- 桌面完整包 632 项、识植助手 87 项摘要通过，已回收旧 fit 包。SSH 公钥认证失败，尚未部署。

## 2026-12-15 · fit-20261215

- 修复植藏收藏、地图、分类、账号、管理页及识植助手四张底片在电脑上的拉伸问题。横屏以高度为准，左右对齐，竖屏以宽度为准，上下对齐，内缘渐隐。保留手机布局和原图。
- 构建及 58 项回归通过，Edge 以实际样式表检查 8 种窗口尺寸、3 组页面及 2 种底片，共 48 组计算样式通过。桌面植藏完整包 632 项、识植助手 87 项校验通过，已回收两个被替代的桌面压缩包。
- SSH 公钥认证失败，主站未部署。已交付底片适配安装命令，待安装并核验实际页面。

## 2026-12-13 · paper-styles-20261213（植藏 & 识植助手 1.0.57 双风格底片切换）

- 接入用户确认的新彩铅底片（植藏 `public/meadow-paper.png` 晨露湿地、识植助手 `apps/plant-id/public/forest-paper.png` 林下猪笼草，均与原水彩底片对齐为 `1254×1254`），同时完整保留原版水彩底片（`orchid-paper.webp`、`rain-paper.webp`）。
- 两个应用均在「我的 → 界面样式」新增双风格底片切换卡片（默认显示彩铅图鉴，点按实时切换并通过 `localStorage` 键 `leaf.paper.v1` 在同源两个应用间共享、刷新与跨标签同步）；`standalone/ui.css` 展开 `:is()` 为旧浏览器兼容选择器并补齐 `inset`/`clamp` 回退，`compat.js` 使用经典 `for` 循环与判空逻辑（同步更新 `public/compat.js`），全部改动文件均未超过 600 行。
- 验证：语法与 `?.`/`??` 旧浏览器兼容扫描通过；实测两应用新旧底片路由返回 `200` 与有效 PNG/WebP 字节头及「我的」切换标记；识植助手 53 项测试 51 项通过、2 项因缺 Poppler 跳过，植藏构建及 `application-entry.mjs`、`editor-pages.mjs`、`profile.mjs`、`admin.mjs` 23 项全部通过（合计 74 项通过、0 失败）。
- 桌面更新包：`leaf-archive-full-update-paper-20261213.tar.gz`（632 项，含完整全球地图边界与新底片资源摘要）与 `plant-id-web-v1.0.57.tar.gz`（87 项）全部通过 SHA-256 与 LF 换行校验，两个被替代的桌面旧服务端包已移入回收站。线上服务器尚未部署（无本机可用 SSH 密钥），待上传安装。

## 2026-12-13 · names-20261213

- 植藏与识植助手（1.0.56）注册均须填写登录账号和用户名。“我的”可修改用户名，登录账号和数据归属保持不变。识植助手旧账号无资料行时显示原登录账号。账号库保持独立。
- 审查覆盖同源、登录状态、重名、输入校验和并发。修复植藏异步验密后可能把旧用户名写回会话的问题，并防止账号切换后旧页面误改名。识植助手按账号、资料库和页面资源拆分服务，合并三个注册入口的交互逻辑，后台审核和测试按功能整理。本次改动的代码和测试文件均未超过 600 行。
- 构建、差异检查通过。Windows 80 项通过，缺 Poppler 跳过 2 项 PDF 测试，WSL 6 项通过。桌面完整更新包植藏 631 项、识植助手 86 项摘要校验通过，两个被替代的桌面包已移入回收站。
- SSH 公钥认证失败，未上线。安装命令已交付，待服务器安装及实际浏览器验收。

## 2026-12-12 · glass-v2-20261212

- 手机导航与卡片沿用电脑版磨砂参数，导航留出底部安全区，保留上下水彩插画。恢复识植助手教学示例中文。
- 构建通过，40 项测试通过，缺 Poppler 跳过 2 项。桌面植藏完整包 631 项、识植助手 81 项摘要通过，两个旧包已移入回收站。
- SSH 公钥认证失败，未部署。手机检查仅使用交互样稿，待上线后真机核验。

## 2026-12-12 · 桌面更新包清理

- 用户澄清仅清理桌面「更新补丁」。核验两个 glass-mobile-20261212 包的 SHA-256 后，已将 83 个旧包移入回收站，复查植藏和识植助手各保留一个最新更新包。未操作服务器。后续按 AGENTS.md 执行。

## 2026-12-12 · glass-mobile-20261212

- 植藏与识植助手分别使用兰花、龟背竹水彩底纹，手机上下分区渐隐，磨砂导航与控件。识植教学弹窗不填表，识别与会话按 4.6 秒动画周期换图。
- Node 24.24.0 构建通过。Windows 40 项通过，缺 Poppler 跳过 2 项 PDF 测试。Ubuntu 6 项通过，含服务启动和私有套接字。桌面更新补丁中植藏完整包 631 项、识植助手包 81 项摘要核对通过。
- 主站 SSH 公钥认证未通过，未部署。待安装并在真机核验，预览数据不进入应用。

## 当前进度

最近核对于 2026 年 12 月 11 日（北京时间）。

- 识植助手 1.0.42 修复了同一轮候选卡片重复显示的问题。新识别和旧记录共用去重逻辑。45 项测试通过。 [代码提交](https://github.com/yunjunyisg/leaf-archive/commit/5d30716)
- 1.0.43 调整了 DSH 与 MCP 插件会话，使其对齐识植助手对话格式。 [代码提交](https://github.com/yunjunyisg/leaf-archive/commit/c3abc63)
- 1.0.44 已发布服务器更新包和 MCP 插件 1.2.0 压缩包。阿里云服务器实际安装版本待核实。 [发布记录](https://github.com/yunjunyisg/leaf-archive/releases/tag/plant-id-web-v1.0.44)
- 识植助手 1.0.45 / DSH 与 MCP 插件 1.3.0 为 `@leaf-archive/dsh-plant-knowledge` 新增原生 DSH 客户端界面（`client.js`、`index.js`、`icon.svg`）：仅在识植助手会话或「识植卡片」标签页启用的植物学配色、「识植卡片」专属标签页（候选卡片、概率条、双栏依据、可折叠资料与下一步补拍框）、对话输入栏摘要条与单条识别消息卡片弹窗，并优化 `identifyFormat` / `system-prompt.txt` 分行格式。Windows 下 `test/app.mjs` 与 `test/dsh.mjs` 共 45 项中 42 项通过（1 项因 NTFS 无 POSIX `0600` 权限位失败，2 项因缺少 `poppler-utils` 跳过），含新增客户端槽位注册与单行文本解析测试；尚未在重启 DSH 桌面端及 Linux CI 下实测，服务器安装与 Release 待更新。
- 识植助手 1.0.46 调整识别记录上限与新增独立「植物会话」栏：识别记录改为按最近 10 个植物种类/独立会话保留（新增 `thread_plants` 附表，同一会话的多轮补充识别全部保留不再互相挤掉）；新增 `chats.mjs`（`plant_chats` 与 `plant_chat_messages` 独立表）及 `/plant-id/chats` 导航栏、检索与直接发起会话界面，每个用户与各植物的问答会话独立持久保存，删除或清空识别记录后仍可在「植物会话」中查找并继续对话与读取观察记忆。Windows 下 `test/app.mjs` 与 `test/dsh.mjs` 共 47 项测试中 44 项通过（1 项因 NTFS 无 POSIX `0600` 权限位失败，2 项因缺少 `poppler-utils` 跳过）；服务器尚未部署。
- 识植助手 1.0.47 支持单条植物资料手动添加多个来源链接：管理后台 `public/admin.html` 与 `public/admin.js` 的来源链接字段默认展示 1 个输入框，支持点击「+ 新增链接」逐行添加（最多 20 个）、点击各行「×」删除对应输入框；后端 `materials.mjs` 新增 `library_material_links` 附表保存有序去重链接（同时保持 `library_materials.link` 首条兼容），`source-catalog.mjs` 与 `server.mjs` 问答引文、`public/admin.js` / `public/app.js` 卡片均完整展示多条来源链接；并修复 `scripts/package-plant-id.mjs` 在 Windows 下打包时将 `.sh`/文本文件统一规范为 LF 换行（`db879ba`）。
- 识植助手 1.0.48 为普通用户新增上传资料与完整审核渠道：侧栏及移动底部导航新增「上传资料」（`/plant-id/contribute`、`public/contribute.html` 与 `public/contribute.js`），提供与管理员一致的植物名/标题/出处/多来源链接（`+ 新增链接` 与 `×`）/正文/多附件表单及「我的上传资料」状态筛选列表（待审核、审核通过、审核失败），展示失败原因及管理员审改后的字段对照；支持用户修改失败或已通过资料重新提交审核，重审期间正式资料库（`library_materials`）继续沿用此前已通过的未修改资料直到再次批准生效。后台 `/plant-id/admin/reviews` 新增「用户上传资料审核」队列，支持管理员在线修改字段/增减附件后直接通过并自动记录变更，或填写失败原因驳回。Windows 下 `test/app.mjs` 与 `test/dsh.mjs` 共 49 项测试中 46 项通过（1 项因 NTFS 无 POSIX `0600` 权限位失败，2 项因缺少 `poppler-utils` 跳过），已构建 `plant-id-web-v1.0.48.tar.gz`（64 个文件 `CRLF: []`），服务器待部署升级。
- 识植助手 1.0.49 区分管理员与普通账号界面并新增独立「我的」账号界面：侧边栏与移动底部导航对普通账号显示「上传资料」（`/plant-id/contribute`）、对管理员隐藏「上传资料」并显示「管理资料」（`/plant-id/admin`，且不再放在点击账号名后的弹窗中）；管理员直接访问 `/plant-id/contribute` 时服务端重定向至 `/plant-id/admin`。新增 `/plant-id/account`（`public/account.html`、`public/account.js`）及 `GET /plant-id/api/account`，参照植藏「我的」页面布局展示账号信息、角色徽章、按角色区分的使用概况（普通账号显示识别记录/植物会话/上传资料统计，管理员显示已发布资料/待审投稿/待审修改及管理入口）与退出账号/退出应用操作；当前运行环境未安装 Node.js，未在本地执行 `node --test`，待在有 Node.js 24+ 的环境运行测试并构建部署包。

- 识植助手 1.0.50 在浏览器恢复页面时重新确认会话，清除投稿草稿和附件引用，角色确认前隐藏资料入口。修复角色回归测试，验证管理员跳转、普通账号访问和退出后接口拒绝旧会话。Windows 下应用与问答共 50 项测试，47 项通过，1 项为已知 POSIX 权限断言失败，2 项因缺少 Poppler 跳过。服务包内 66 个文件通过摘要校验。安卓增加可信账号页专用退出桥，需重新构建和安装客户端，尚未实机验证。阿里云待安装。 [服务端更新包](https://github.com/yunjunyisg/leaf-archive/releases/tag/plant-id-web-v1.0.50)
- 识植助手 Windows 安装程序编码修复：在 `apps/windows/installer/plant-id.nsi` 开头补充 UTF-8 BOM（`\xEF\xBB\xBF`），使 `windows-latest`（英文系统 CP1252）上的 NSIS `makensis.exe` 自动按 UTF-8 解析脚本，修复安装向导标题、桌面/开始菜单快捷方式及应用安装名称「识植助手」显示为 `è¯†æ¤åŠ©æ‰‹` 乱码的问题，并将 Windows 客户端版本升级至 `1.0.2`（[plant-id-apps-v1.0.2](https://github.com/yunjunyisg/leaf-archive/releases/tag/plant-id-apps-v1.0.2)）。`apps/windows/test/policy.cjs` 5 项测试全部通过；GitHub Actions `构建识植助手客户端`（`48762227687`）已生成 `PlantId-Windows-x64-1.0.2.exe`（SHA256 `31557dbcb758b489f1d1a28e389f8bc16c1c2d48412ea5826cac91a500e55152`），已在本机清理旧乱码快捷方式并安装实测，安装器属性、桌面/开始菜单 `识植助手.lnk` 及卸载列表 `DisplayName` 均正常显示为「识植助手」。
- 识植助手 1.0.51 与植藏旧版浏览器兼容更新：新增 `apps/plant-id/public/compat.js`、`public/compat.js` 与 `standalone/compat.js` 兼容脚本（补齐 `Array/String.prototype.at`、`replaceAll`、`Object.hasOwn`、`replaceChildren`、`structuredClone`、`AbortSignal.timeout/any`、`crypto.randomUUID`、`createImageBitmap` 回退及 `<dialog>` `showModal`/`close` 降级）；移除 `apps/plant-id/public/*.js` 与 `standalone/*.js` 中的 `?.` / `??` / `URLSearchParams.size` 语法及 API 依赖，并为 `style.css` / `standalone/ui.css` 的 `inset`、`dvh`、`padding-inline` 与 `<dialog>` 增加旧版回退；将 `scripts/build.mjs` 的浏览器构建目标从 `es2022` 降至 `es2018` 并修复 Windows 路径解析；`deploy/apply-standalone-update.sh` 纳入 `compat.js` 校验。已生成桌面更新包 `plant-id-web-v1.0.51.tar.gz`（67 个文件校验通过）与 `leaf-archive-ui-update-1.8.19.tar.gz`（372 个文件校验通过），待上传服务器安装。
- 识植助手 1.0.52 与植藏 1.8.20 前端交互与质感焕新：
  - **植藏（`standalone/launcher-page.html`、`standalone/ui.css`、`standalone/profile-page.html`、`standalone/profile-client.js`、`public/style.css`、`public/app.js`）**：盘活 `welcomePlants` 80+ 手绘植物插画至缺图卡片与空状态；顶部收藏横幅按用户最新植物照片个性化展示并加入按时段与养护状态计算的动态问候；统计卡片支持点击跳转（待养护卡片有到期项目时高亮提示）；养护列表新增一键「今日已浇水」快捷打卡；详情头部有对比照片时提供「看看生长对比 ↓」直达入口；卡片底部展示真实相伴天数/浇水动态，学名采用衬线斜体并柔和卡片阴影；应用选择页与个人「我的」页面同步补充花园足迹与引导文案。
  - **识植助手（`apps/plant-id/public/botanical-art.js`、`apps/plant-id/server.mjs`、`apps/plant-id/public/index.html`、`app.js`、`ask.js`、`style.css`、`account.html`、`account.js`、`apps.html`）**：新增独立内联 SVG 植物插画与空状态卡片，按本地时段问候并高亮服务状态胶囊；上传区新增拍照提示与「填入示例描述试试」快捷体验；提交识别后在结果区展示分阶段识别进度提示与呼吸骨架卡；候选结果增加置信度等级徽章及双栏依据视觉区分；「植物知识拓展助手」更新快捷提问并在等待回复时展示动态打字指示气泡；全部新增脚本遵循 ES2015/ES2018 兼容要求并禁用 `?.`/`??`。
  - **验证与更新包**：新增与修改 JS 文件全部通过 `node --check` 与 `?.`/`??` 扫描；`apps/plant-id` `test/app.mjs`、`test/dsh.mjs`、`test/startup.mjs` 共 51 项中 47 项通过（2 项因缺 Poppler 跳过，2 项因 Windows 无 POSIX `0600` 权限位及非特权符号链接限制失败）；植藏临时构建产物及 `application-entry.mjs`、`editor-pages.mjs`、`profile.mjs`、`standalone.mjs` 核心用例通过（`runtime-updater.mjs` 与跨进程 `standalone` 集成用例因 Windows bash 路径与未拷入 `apps/plant-id` 在临时目录未完整复跑）。已生成并校验桌面更新包 `plant-id-web-v1.0.52.tar.gz`（68 个文件）与植藏完整更新包 `leaf-archive-full-update-1.8.20.tar.gz`（630 个文件，含完整全球边界；已移除桌面 `ui-update-1.8.20` 轻量包以免误选），待上传服务器安装。
- 识植助手 1.0.53 与植藏 1.8.21「野外笔记本（自然呼吸版）」全局界面重构：
  - **植藏（`standalone/ui.css`、`public/style.css`、`public/app.js`）**：全面改为阳光棉纸流动底色与柔和光晕，去掉厚重单色块侧边栏拼接，桌面端改为通透漂浮顶栏、手机端改为轻盈浅色底栏（保留既有 `✳` 品牌标识与账号/角色隔离）；顶部横幅展示当日日期问候与手绘植物陪伴图，统计行改为无硬框数字脉搏并接入基于真实养护日志计算的「本周照料节律」7 枚叶片点；植物画册卡片去掉厚重外框，照片直接浮于纸面。
  - **识植助手（`apps/plant-id/public/style.css`、`apps/plant-id/public/app.js`、`apps/plant-id/server.mjs`、`apps/plant-id/public/waiting-icons/*.webp`、`apps/plant-id/package.json`）**：同步切换为阳光棉纸流与通透漂浮顶栏，保留识植助手专属 `icon.svg` 与管理员/普通用户角色导航区分；新增独立打包的 12 张高清轻量透明手绘植物等待图标（总计约 197 KB，由 `server.mjs` 二进制流式提供，不依赖植藏路径），识别等待期间以 4.6 秒舒缓节奏随机浮现与淡出（无绿点，尊重 `prefers-reduced-motion`）。
  - **验证与更新包**：全部修改脚本通过 `node --check` 与 `?.`/`??` 旧浏览器兼容扫描；识植助手验证 `/plant-id/waiting-icons/plant-14.webp` 返回 `200`/`image/webp` 及有效 `RIFF...WEBP` 字节，`test/app.mjs` 与 `test/dsh.mjs` 共 50 项中 47 项通过（1 项为已知 Windows POSIX `0600` 权限断言差异，2 项因缺 Poppler 跳过）；植藏 ES2018 临时构建及 `application-entry.mjs`、`editor-pages.mjs`、`profile.mjs` 7 项全部通过。已按完整包规范生成并校验桌面更新包 `plant-id-web-v1.0.53.tar.gz`（80 个文件）与唯一植藏完整包 `leaf-archive-full-update-1.8.21.tar.gz`（630 个文件，含完整全球地图边界），待上传服务器安装。
- 识植助手 1.0.54 植物会话等待动画统一：将 `apps/plant-id/public/ask.js` 与 `style.css` 中等待回复气泡末尾的三点省略动画替换为同款 12 张随机手绘植物图标与 4.6 秒舒缓呼吸闪烁动画（无绿点、按轮随机切换不重复、支持 `prefers-reduced-motion` 并无 `?.`/`??` 语法）。`test/app.mjs` 与 `test/dsh.mjs` 共 50 项中 47 项通过（1 项为已知 Windows POSIX `0600` 权限断言差异，2 项因缺 Poppler 跳过）。已生成并校验桌面更新包 `plant-id-web-v1.0.54.tar.gz`（80 个文件），待上传服务器安装。

- 2026-12-12，植藏 1.8.22 与识植助手 1.0.55：修复养护入口与待养护筛选、同日浇水重复计数、按数量显示收藏最多的科。植藏私有页面从浏览器历史恢复前隐藏旧页面并重新请求，识植助手在审核附件读完后、写入前复核管理员会话。会话等待每 1.55 秒更换单个植物图标，停止请求时立即清理。植藏构建通过，32 项回归中 31 项通过，1 项因本机无法监听 Unix 套接字未通过。识植助手应用与问答 51 项中 49 项通过，2 项因缺少 Poppler 跳过。模拟窄屏浏览器验证筛选、浇水计数、足迹展示及退出后的页面恢复。桌面完整更新包 `leaf-archive-full-update-1.8.22.tar.gz` 和 `plant-id-web-v1.0.55.tar.gz` 分别校验 630 和 80 个文件，阿里云待安装。

## 更新交接记录

有新进展时更新上面的条目，写明日期、完成事项、对应的代码提交或发布链接，以及验证结果和待办。需要部署的功能另外记录实际安装的版本与验证结果。后续交付服务端更新时，仅返回单个 `.tar.gz` 安装包，并将外层包的 `SHA256SUMS` 校验值直接内嵌进单段可复制的服务器部署命令中（包内已自带 `SHA256SUMS` 校验文件，不再让用户单独上传校验文件）；**其中植藏更新包固定只生成并交付含完整全球地图边界的 `leaf-archive-full-update-*.tar.gz`（不附带 `--reuse-boundaries` 轻量包），避免线上边界缺失或版本不符导致安装中止**；同时按用户要求，**之后每次生成或交付的更新包自动存入桌面 `更新补丁` 下对应的应用子文件夹（如 `识植助手`、`植藏`、`DSH与MCP插件`）**。历史详情可在 Git 提交记录和 GitHub Releases 中查阅。
