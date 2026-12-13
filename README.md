# 推理等级滑块（独立插件）

官方模型菜单（右下角「模型 / 推理等级」弹层）里那条火焰滑块，单独成包，**与皮肤无关**。

同一份产物同时适配 **DSH 0.1.5 到 0.3.x**：插件启动时会先看这个客户端到底提供了哪些接口，
再自己挑一条路走，不需要主人改任何东西。

## 它做什么

菜单打开时在末尾注入滑块：

- Off / Low / High / Max 档位标签，当前档位高亮
- WebGL 火焰轨道 + 发光圆点 + 拖动时的点光源
- 拖动连续预览，松手吸附到最近档位，节流写入（每帧最多一次请求）

官方那行「推理等级」入口**只在滑块确认可用之后**才隐藏。一条路都走不通时保留官方控件，
不会两边都丢。

## 样式为什么随组件走

滑块的全部样式是 `src/client/effort/styles.ts` 里的一段 CSS 字符串，作为 `<style>` 元素
渲染在注入容器**内部**，类名统一 `efs-` 前缀。

不做成构建期的全局样式表（早期版本是往 `document.head` 塞 `<style data-plugin>`），是因为
那条路依赖标签的生命周期：标签一旦被清掉、或落进不覆盖浮层的树，所有规则就静默失效 ——
标签挤成一行、canvas 没有尺寸变成黑框，而且**不报错**。跟着组件走，样式活多久跟卡片一致。

## 按客户端版本自动切换

模型目录的接口在 DSH 里搬过三次，插件按能力从新到旧依次尝试：

| 客户端 | 读目录 | 写档位 | 日志里的 mode |
| --- | --- | --- | --- |
| 0.3.x | `ctx.modelDirectories.directoryFor(id)`（`.store` + `.load()`） | 同一个目录的 `.select()` | `model-directories` |
| 0.3.x（无该服务） | `ctx.remote.models.catalog()` | `ctx.remote.session.selectModel()` | `remote-models` |
| 0.1.5 – 0.2.x | `ctx.remote.session.modelCatalog()` | `ctx.remote.session.selectModel()` | `remote-session` |
| ≤ 0.1.4 | `ctx.connection.api.sessions.models()` | `…selectModel()` | `connection-api` |

选中的那条会打在控制台：`[effort-slider] host mode: model-directories`。
一条都不可用时打 `[effort-slider] no model directory API on this client`，并保留官方入口。

两条 Cordis 规则决定了写法：

- `inject` 里列的服务是**硬依赖**，缺一个插件就永远不激活。所以只有各代都有的服务
  （`sessions` / `remote` / `remote.session` / `uiSession`）写进 `inject`；更新的
  `remote.models`、`modelDirectories` 和已退休的 `connection` 都走可选的子注入
  `ctx.inject([...], child => …)`，宿主没有就永不激活，不影响本插件启动。
- 远程命名空间本身也是服务键。不在注入里声明 `remote.models` 就读它，会抛
  `cannot get property "remote.models" without inject` —— 所以新命名空间只在子注入里碰。

## 装法

profile 的 `dependencies` 里加链接：

```json
"@wzl0813/dsh-client-ui-effort-slider": "link:<本目录绝对路径>"
```

profile 的 `cordis.patch.yml` 里插一行（或把它放进 profile 的 `dsh.profile.bundles`）：

```yaml
- insert:
    - id: ui-effort-slider
      name: '@wzl0813/dsh-client-ui-effort-slider'
```

改完重启 DSH（或重载窗口）生效。

## 重新构建

```bash
pnpm install
pnpm build
```

产物是 `lib/client.js`（浏览器半区）和 `lib/index.js`（空的宿主半区）。

## 目录

```
src/client/index.ts                          菜单监听 + 注入 + 按代选路
src/client/effort/api.ts                     多代 API 适配（modelDirectories / remote.models / remote.session / connection.api）
src/client/effort/InlineEffortSection.tsx    滑块本体
src/client/effort/useWebglFire.ts            火焰效果
src/client/effort/shaders.ts                 WebGL2 着色器
src/client/effort/effort.module.css          样式
shared/                                      构建预设（自带，不依赖主仓库）
```

## 许可

Apache-2.0。滑块 UI 与 WebGL 效果来自 wzl0813/dsh-web-ui 的极光皮肤。
