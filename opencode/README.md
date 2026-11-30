# Matt Skills Deck for OpenCode V2

这是 Matt Skills Deck 的 OpenCode V2 本地插件。Desktop 侧栏加载原版 Deck 界面，提供探索地图、实施地图、工单、拉取请求、技能、环境检查和 Git 管理。原版后端负责 GitHub、GitLab 和本地 Markdown 的工单操作。命令行和 Desktop 的对话都可以使用 `deck_*` 工具和随包的 27 个技能。

项目或用户已有同名技能时，继续使用 OpenCode 原本选中的版本。标为只能手动调用的技能可用 `@技能名` 显式加载，例如 `@wayfinder`。

## 构建

保留完整仓库。仓库根目录使用 Node 24.15 或更新的受支持版本和 pnpm，`opencode/` 用 npm。以下命令从仓库根目录运行：

```powershell
$env:npm_config_cache = Join-Path $env:TEMP 'matt-skills-npm-cache'
pnpm install --frozen-lockfile --store-dir (Join-Path $env:TEMP 'matt-skills-pnpm-store')
npm --prefix opencode ci --ignore-scripts
npm --prefix opencode run typecheck
npm --prefix opencode run build
```

面板产物位于 `opencode/dist/gui-experimental.cjs`。运行时还需要同一份仓库的 `package/` 构建产物与随包技能；移动仓库后需要从新位置重新构建。

## 添加到 OpenCode

将下面的路径加入 `opencode.jsonc` 的 `plugins` 数组，保留已有条目。Desktop 面板由 Desktop 自带服务加载，把该条目放在**全局** `opencode.jsonc`。只在单个项目使用服务端工具和技能时，也可在该项目的配置里添加。

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["C:/repos/dsh-mattpocock-skills-deck/opencode"]
}
```

在 Desktop 的本机会话里输入 `/matt-skills`，或在侧栏的 **+** 菜单选择 **MattSkills**。地图、工单和 Git 信息来自当前会话的项目；可在面板的 **检查** 页面查看后端配置。GitHub 使用 Desktop 所在机器的 `gh` 和已登录账号；GitLab 沿用原版的 `glab` 与仓库配置；本地 Markdown 按原版的 `.scratch/` 布局读取。

已有项目的工单与地图不用转换。原版 DSH 的个人设置、缓存和会话历史不会自动导入 OpenCode。

设置页的 **检查更新** 会比较当前构建的 Git 提交与 [Fork 的 `main` 分支](https://github.com/LeakDog/dsh-mattpocock-skills-deck/commits/main)。有新提交时，更新本地源码后重新构建。卸载时，从 `plugins` 中移除该路径。

## OpenCode 中的入口

- 聊天框上方的 **MattSkills** 胶囊居中。点开后，快捷操作胶囊在同一行展开，优先对齐输入框中心。遇到两侧的原生活动或其他插件胶囊时，Deck 在剩余空间内尽量居中；宽度不足时依次缩短文字、只显示图标、自动收起。空间恢复后会自动展开；点收起箭头则保持折叠。
- 可通过侧栏或 `/matt-skills` 打开面板；选中一条建议会填入当前会话草稿。
- 目前的 Desktop SDK 没有内嵌工具回执的插槽。对话显示 OpenCode 原生工具回执；原版工具视图可以从命令面板的 **Matt Skills Deck：快捷入口** 打开。
- 从地图或工单打开新会话时，Deck 填入草稿并设置标题。工作区若定义了与原版预设同名的 OpenCode 主代理，Deck 会选用它；其它情况使用 OpenCode 的默认代理。
- 首轮自动命名使用该工作区的会话模型。摘要请求只包含第一条用户消息和第一条有文本的助手回复，不携带会话历史或工具定义；建票后可升级为工单标题，手动改名会保留。
- 面板运行在 Desktop 本机，只访问本机会话的项目。服务端工具以实际运行工具的 OpenCode 服务和会话目录为准，并遵循 OpenCode 的权限设置。

## 验证范围

- 在真实 OpenCode Desktop 2.4.3 中，使用隔离 Markdown 仓库验证了侧栏和胶囊入口、工单正文与评论、父地图跳转、地图正文、子票和阻塞关系。模型调用 `deck_issue_create` 后，侧栏自动显示新工单。也验证了从工单新开会话的标题和草稿、选中建议后填入当前草稿，以及用项目内测试模型生成首轮标题、建票后改名和保留手改标题。
- 在隔离 Desktop 中验证了胶囊居中、同排缩略与收起、空间恢复后自动展开。使用四个 Usage 胶囊和与原生活动胶囊同结构的测试元素验证同排避让。设置页实际连接 GitHub 并识别了 Fork `main` 的新提交。
- 在真实 OpenCode 服务中验证了随包技能、工单工具、写入权限拒绝、允许后写入并读回隔离 Markdown 工单，以及 `suggest_next_steps` 回执。
- 使用构建后的原版面板和真实本地后端，通过模拟 Desktop SDK 验证了工作区切换、新会话草稿和设置入口。宿主验证另覆盖评论写入与读回、Git 状态和暂存。
- 在隔离 Desktop 中用真实 GitHub 测试仓库验证了后端识别、建票后显示在清单，以及侧栏显示工单正文和已写入的评论。建图、子票和阻塞关系通过了工具写入和读回验证，地图目标、子票和阻塞关系均在侧栏正确显示。拉取请求的列表和正文也已验证。
- GitLab 已通过模拟 `glab` 的后端测试，覆盖列表、详情、评论写入和地图快照；尚未连接真实 GitLab 测试仓库。
