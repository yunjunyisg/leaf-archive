# 植藏与识植助手开发交接

Codex 和 Antigravity 共用本文件和 GitHub 私有仓库的 `origin/main`。接手时先核对工作区及远端提交，再根据这里的记录确认还需要验证什么。需要讨论背景时，在有访问权限的一端查看同名会话。

## 当前进度

最近核对于 2026 年 12 月 6 日（北京时间）。

- 识植助手 1.0.42 修复了同一轮候选卡片重复显示的问题。新识别和旧记录共用去重逻辑。45 项测试通过。 [代码提交](https://github.com/yunjunyisg/leaf-archive/commit/5d30716)
- 1.0.43 调整了 DSH 与 MCP 插件会话，使其对齐识植助手对话格式。 [代码提交](https://github.com/yunjunyisg/leaf-archive/commit/c3abc63)
- 1.0.44 已发布服务器更新包和 MCP 插件 1.2.0 压缩包。阿里云服务器实际安装版本待核实。 [发布记录](https://github.com/yunjunyisg/leaf-archive/releases/tag/plant-id-web-v1.0.44)
- 识植助手 1.0.45 / DSH 与 MCP 插件 1.3.0 为 `@leaf-archive/dsh-plant-knowledge` 新增原生 DSH 客户端界面（`client.js`、`index.js`、`icon.svg`）：仅在识植助手会话或「识植卡片」标签页启用的植物学配色、「识植卡片」专属标签页（候选卡片、概率条、双栏依据、可折叠资料与下一步补拍框）、对话输入栏摘要条与单条识别消息卡片弹窗，并优化 `identifyFormat` / `system-prompt.txt` 分行格式。Windows 下 `test/app.mjs` 与 `test/dsh.mjs` 共 45 项中 42 项通过（1 项因 NTFS 无 POSIX `0600` 权限位失败，2 项因缺少 `poppler-utils` 跳过），含新增客户端槽位注册与单行文本解析测试；尚未在重启 DSH 桌面端及 Linux CI 下实测，服务器安装与 Release 待更新。
- 识植助手 1.0.46 调整识别记录上限与新增独立「植物会话」栏：识别记录改为按最近 10 个植物种类/独立会话保留（新增 `thread_plants` 附表，同一会话的多轮补充识别全部保留不再互相挤掉）；新增 `chats.mjs`（`plant_chats` 与 `plant_chat_messages` 独立表）及 `/plant-id/chats` 导航栏、检索与直接发起会话界面，每个用户与各植物的问答会话独立持久保存，删除或清空识别记录后仍可在「植物会话」中查找并继续对话与读取观察记忆。Windows 下 `test/app.mjs` 与 `test/dsh.mjs` 共 47 项测试中 44 项通过（1 项因 NTFS 无 POSIX `0600` 权限位失败，2 项因缺少 `poppler-utils` 跳过）；服务器尚未部署。
- 识植助手 1.0.47 支持单条植物资料手动添加多个来源链接：管理后台 `public/admin.html` 与 `public/admin.js` 的来源链接字段默认展示 1 个输入框，支持点击「+ 新增链接」逐行添加（最多 20 个）、点击各行「×」删除对应输入框；后端 `materials.mjs` 新增 `library_material_links` 附表保存有序去重链接（同时保持 `library_materials.link` 首条兼容），`source-catalog.mjs` 与 `server.mjs` 问答引文、`public/admin.js` / `public/app.js` 卡片均完整展示多条来源链接；并修复 `scripts/package-plant-id.mjs` 在 Windows 下打包时将 `.sh`/文本文件统一规范为 LF 换行（重打包 `plant-id-web-v1.0.47.tar.gz`，62 个文件 `CRLF: []`）。Windows 下 `test/app.mjs` 与 `test/dsh.mjs` 共 48 项测试中 45 项通过（1 项因 NTFS 无 POSIX `0600` 权限位失败，2 项因缺少 `poppler-utils` 跳过）；服务器待安装 `v1.0.47` 更新包（线上目前实测仍为 `1.0.46`）。

## 更新交接记录

有新进展时更新上面的条目，写明日期、完成事项、对应的代码提交或发布链接，以及验证结果和待办。需要部署的功能另外记录实际安装的版本与验证结果。后续交付服务端更新时，仅返回单个 `.tar.gz` 安装包，并将外层包的 `SHA256SUMS` 校验值直接内嵌进单段可复制的服务器部署命令中（包内已自带 `SHA256SUMS` 校验文件，不再让用户单独上传校验文件）。历史详情可在 Git 提交记录和 GitHub Releases 中查阅。
