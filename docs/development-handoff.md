# 植藏与识植助手开发交接

Codex 和 Antigravity 共用本文件和 GitHub 私有仓库的 `origin/main`。接手时先核对工作区及远端提交，再根据这里的记录确认还需要验证什么。需要讨论背景时，在有访问权限的一端查看同名会话。

## 当前进度

最近核对于 2026 年 12 月 4 日（北京时间）。

- 识植助手 1.0.42 修复了同一轮候选卡片重复显示的问题。新识别和旧记录共用去重逻辑。45 项测试通过。 [代码提交](https://github.com/yunjunyisg/leaf-archive/commit/5d30716)
- 1.0.43 调整了 DSH 与 MCP 插件会话，使其对齐识植助手对话格式。 [代码提交](https://github.com/yunjunyisg/leaf-archive/commit/c3abc63)
- 1.0.44 已发布服务器更新包和 MCP 插件 1.2.0 压缩包。阿里云服务器实际安装版本待核实。 [发布记录](https://github.com/yunjunyisg/leaf-archive/releases/tag/plant-id-web-v1.0.44)

## 更新交接记录

有新进展时更新上面的条目，写明日期、完成事项、对应的代码提交或发布链接，以及验证结果和待办。需要部署的功能另外记录实际安装的版本与验证结果。历史详情可在 Git 提交记录和 GitHub Releases 中查阅。
