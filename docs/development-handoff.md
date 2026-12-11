# 植藏与识植助手开发交接

Codex 和 Antigravity 共用本文件和 GitHub 私有仓库的 `origin/main`。接手时先核对工作区及远端提交，再根据这里的记录确认还需要验证什么。需要讨论背景时，在有访问权限的一端查看同名会话。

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

## 更新交接记录

有新进展时更新上面的条目，写明日期、完成事项、对应的代码提交或发布链接，以及验证结果和待办。需要部署的功能另外记录实际安装的版本与验证结果。后续交付服务端更新时，仅返回单个 `.tar.gz` 安装包，并将外层包的 `SHA256SUMS` 校验值直接内嵌进单段可复制的服务器部署命令中（包内已自带 `SHA256SUMS` 校验文件，不再让用户单独上传校验文件）；同时按用户要求，**之后每次生成或交付的更新包自动存入桌面 `更新补丁` 下对应的应用子文件夹（如 `识植助手`、`植藏`、`DSH与MCP插件`）**。历史详情可在 Git 提交记录和 GitHub Releases 中查阅。
