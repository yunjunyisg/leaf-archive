# 识植助手 MCP 插件（v1.2.0）

把识植助手接入支持远程 MCP 的 AI 客户端或 DeepSeek Harness（DSH），让当前会话自动按照「识植助手」网页对话页的结构与标准完成植物识别和养护问答。AI 账号与模型用量继续由用户自己的客户端管理。连接此只读插件无需识植助手账号或额外 API Key。

## 连接

在 AI 客户端的 MCP、扩展或连接器设置中新增「识植助手」，选择 Streamable HTTP，再填写服务器地址。

```text
https://gloriouscarnivorousplants.top/plant-id/mcp
```

需要 JSON 配置的客户端可参考 `mcp.json`，把 `plant_id` 条目加入客户端现有配置。各客户端的自定义连接权限和配置格式以自身设置为准。有些客户端只显示工具，不单独提供提示菜单。

## 对话模式与网页版对齐说明

`v1.2.0` 的 `plant_agent` 与 `lookup_plant` 会自动返回：
- **识植助手对话页排版规范（`responseFormat`）**：引导模型按「观察结果 · 请继续核对 → 当前判定层级 → 名称核对 → 候选植物卡片（按接受名合并去重 + 100% 概率分配）→ 本轮观察与待确认特征 → 下一步补拍建议 → 安全边界」回复；植物问答则采用纯文本分段与「参考资料」出处清单。
- **丰富的公开植物资料**：包含 WFO 全球接受名与异名、内置中文正式名、GBIF 食虫植物专题、ICPS 品种线索、内置专题事实（如 *Drosera ordensis* 原始描述）、邱园 POWO / 中科院植物智公开实时核对，以及带作者和许可的公开参考图链接。

## 在对话中使用

- 上传植物照片后问「用识植助手鉴别这株植物，给我候选和最有用的补拍建议」。
- 也可以问「用识植助手核对 Dionaea corymbosa 的接受名，并给出原始来源」。
- 有提示菜单的客户端可选「识别植物（`identify_plant`）」或「植物问答（`plant_question`）」。客户端也可以直接调用 `plant_agent` 或 `lookup_plant`。
- 当前 AI 需支持图片理解才能看图；也可用文字描述。照片由该 AI 客户端读取，发送给插件的资料查询参数只包含候选名称。插件只能访问站点的公开植物索引，不读取站内个人记录或管理员私有资料。

## 在 DeepSeek Harness 中加载

需要支持 `@deepseek-ai/dsh-mcp-client` 及 Streamable HTTP 的 DSH。把 `cordis.patch.yml` 与 `system-prompt.txt` 保存到本机，用已有模型配置运行即可进入识植助手对话模式：

```bash
DSH_SYSTEM_PROMPT="$(cat /absolute/path/to/system-prompt.txt)" \
dsh --profile headless --patch /absolute/path/to/cordis.patch.yml "请用识植助手核对 Dionaea corymbosa 的接受名，并列出资料出处"
```

也可以在交互式 DSH 会话中直接使用 `--patch /absolute/path/to/cordis.patch.yml` 并传入提示词文件。之前已连接共享植物资料库的 DSH 用户可继续使用原来的连接地址。服务器升级后，刷新工具列表或重新连接即可启用新版识植助手对话模式。
