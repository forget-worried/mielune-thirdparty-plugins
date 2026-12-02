# 弥音 · 第三方扩展插件（mielune-thirdparty-plugins）

面向 [弥音 · MELUNE（puretone）](https://github.com/xhd2005/puretone) `v2.6.2+` 的**第三方整合扩展包**（`melune-ext/v1` 沙箱协议）。一个插件源内置四款独立扩展，一次导入即可全部识别、按需安装，全部插件附带强制 **SHA-256** 完整性校验，数据仅存各自隔离沙箱。

> 四款插件的功能明细、频道 / 预设清单、操作步骤与权限边界见 [《插件详细介绍.md》](./插件详细介绍.md)。

- 插件版本：全源导入 `0.0.3` · 外观定制 / 音效增强 / 曲风电台 `0.0.1`
- 协议：`melune-ext/v1`
- 最低宿主：弥音 MELUNE `2.6.2`
- 维护者：HHX
- 许可：MIT（匹配 / 写入引擎改编自 [xhd2005/melune-plugins](https://github.com/xhd2005/melune-plugins)，MIT，Copyright Hayden Xue）

## 内置插件一览

| 插件 | ID | 版本 | 类别 | 专属图标 | 一句话能力 |
|---|---|---|---|---|---|
| **全源导入** | `melune-multi-import` | 0.0.3 | 工具 | 深蓝九宫格导入箭 | 9 平台歌单一键迁入，九大平台专属标识，整串 Cookie 粘贴即登录 |
| **外观定制** | `melune-theme-studio` | 0.0.1 | 工具 | 紫粉调色板星光 | 外观模式 / 账号头像标识 / 主题强调色 / 自定义十六进制配色 |
| **音效增强** | `melune-sound-effects` | 0.0.1 | 音频 | 靛蓝均衡器正弦波 | 9 款沉浸音效预设，各附六段均衡曲线建议 |
| **曲风电台** | `melune-genre-radio` | 0.0.1 | 音频 | 青绿九宫格音符电台 | 44 种心情 / 场景 / 曲风频道，点选随机匹配开播 |

---

## 一、全源导入（melune-multi-import）

九大音乐来源各配专属品牌标识（面板胶囊与横幅首字徽标），登录 / 粘贴链接后点选歌单，自动在弥音酷狗曲库匹配、核对、分批写入云端歌单。

| 平台 | 徽标 | 登录 / 取数方式 | 能力边界 |
|---|---|---|---|
| 网易云音乐 | 云 · 玫红 | 整串 Cookie / `MUSIC_U` 裸值 | 账号全部歌单（含私密）点选整单迁入；也支持公开歌单链接 / 短链 / ID |
| QQ 音乐 | Q · 翠绿 | 整串 Cookie / `uin`+`qm_keyst` | 我喜欢的歌曲 + 自建歌单 + 收藏歌单；也支持公开歌单链接 / ID |
| 汽水音乐 | 汽 · 靛蓝 | 整串 Cookie / `sessionid` | 账号全部歌单分页拉取迁入 |
| Apple Music | A · 强调色 | 整串 Cookie / `media-user-token` | 资料库全部歌单；网页访问令牌由插件自动提取 |
| 酷狗音乐 | K · 强调色 | 弥音内已登录的酷狗账号 | 歌单哈希级无损直拷 / 合并，无需重新匹配；也支持公开歌单链接 |
| 酷我音乐 | 酷 · 强调色 | 歌单链接 / 纯数字 ID | 公开歌单分页全量导入 |
| 波点音乐 | 波 · 玫红 | 分享歌单链接 / 歌单 ID | 波点为酷我旗下产品，复用酷我歌单接口全量导入 |
| 咪咕音乐 | 咪 · 翠绿 | 歌单链接 / 纯数字 ID | 公开歌单分页全量导入 |
| 番茄音乐 | 番 · 玫红 | 文本导入 | 逐行「歌名 - 歌手」智能匹配 |

**v0.0.3 更新**

- 版本号统一升级为 `0.0.3`，移除历史版本标记。
- 九大平台补齐专属品牌徽标与配色，面板一眼分辨来源。
- 保留既有能力：整串 Cookie 智能清洗与字段拆分、自动识别平台、一键复制登录网址、4 路并发匹配、429 退避、每 25 首断点快照、30 首 / 批写入、超限自动分卷、单曲替换纠错、去重 / 未匹配清单。

导入流水线：4 路并发匹配酷狗曲库（温柔模式 2 路）→ 429 退避 → 断点快照 → 分批写入 → 单曲替换纠错 → 去重 / 私密歌单 / 未匹配清单。

## 二、外观定制（melune-theme-studio）

在插件面板内统一定制外观方案，配置保存在隔离沙箱；宿主开放对应外观写入接口时即时下发，旧版宿主作为本地方案留存，不改动 App 本体设置。

- **外观模式**：跟随系统 / 浅色模式 / 深色模式，三档苹果风胶囊切换。
- **主题强调色**：八款精选配色（星云紫 `#7C6CFF`、海盐蓝 `#3D8BFF`、薄荷绿 `#22C55E`、蜜桃橙 `#FF8A4C`、玫瑰粉 `#FF5C8A`、琥珀金 `#F5B544`、青碧色 `#14B8A6`、暗夜灰 `#64748B`）。
- **自定义颜色**：输入 6 位十六进制颜色码即可作为强调色，格式非法时面板提示并保留原配色。
- **账号头像标识**：八款专属头像（星芒 / 月辉 / 叶语 / 焰光 / 心迹 / 音符 / 云栖 / 晴日），各带专属底色。
- 支持一键恢复默认外观方案。

## 三、音效增强（melune-sound-effects）

九款音效预设，每款附带一组六段均衡建议曲线（60Hz / 150Hz / 400Hz / 1kHz / 3kHz / 8kHz，单位 dB）。

| 音效 | 说明 | 标签 | 均衡曲线（60 / 150 / 400 / 1k / 3k / 8k） |
|---|---|---|---|
| 智能音效 | 跟随曲风智能适配 | 自适应 | 0 / 0 / 0 / 0 / 0 / 0 |
| 360环绕Pro | 多角度超大声场 | 环绕 | +2 / +1 / 0 / +1 / +2 / +3 |
| 超重低音 | 澎湃低音带来更多震撼 | 低音 | +6 / +4 / +1 / 0 / -1 / -1 |
| 清澈人声 | 更具穿透力的人声体验 | 人声 | -2 / -1 / +1 / +3 / +4 / +2 |
| 3D音效 | 足不出户享受现场 | 空间 | +3 / +2 / +1 / +2 / +3 / +2 |
| HIFI现场 | 亲临最 high 音乐现场 | 现场 | +2 / +1 / +1 / 0 / +1 / +2 |
| 动感电音 | 独具一格电子音乐风格 | 电音 | +5 / +3 / +2 / +1 / +3 / +4 |
| 摇滚音效 | 再现饱含激情音乐节奏 | 摇滚 | +4 / +3 / +1 / +2 / +3 / +1 |
| 复古唱片Pro | 复古怀旧年代感 | 怀旧 | +3 / +2 / +1 / -1 / -2 / -4 |

- 可整体开关音效预设；关闭后恢复宿主默认均衡曲线。
- 选中方案存隔离沙箱；宿主开放 DSP / 均衡接口时自动下发，未开放时不改动 App 本体音频设置。

## 四、曲风电台（melune-genre-radio）

44 个频道按三组划分，点击频道即用本机直连酷狗曲库按关键词随机检索、洗牌后送入原生播放队列开播。

**心情氛围（14）**：Chill 放松 · 深夜 EMO · 助眠模式 · 快乐时光 · 好运 · 治愈 · 浪漫情歌 · 佛系时间 · 夜晚 · 小酒馆 · 沉浸 0.8x · 失恋必听 · 躺平 · 摸鱼

**生活场景（14）**：动感健身 · 洗澡 · 通勤必听 · 打扫 · 图书馆 · 打游戏 · 驾车 · 起床 · 旅行 · 海边 · 雨天 · 儿歌 · KTV 必点 · 怀旧老歌

**曲风语言（16）**：DJ 模式 · 抖音漫游 · 电音 · 国风 · 粤语 · 欧美 · 说唱 · 轻音乐 · 摇滚 · R&B · 民谣 · 甜美女声 · K-pop · 日语 · 乡村 · 古典

> 曲库缺失、灰度试听或版权下架的曲目可能无法播放，切换其他频道即可；匹配结果以弥音内置酷狗曲库为准。

---

## 在弥音里添加 HTTPS 插件源（一次导入，四款全部识别）

1. 打开弥音 **我的 → 扩展插件** 页，右上角开启 **开发者模式**。
2. 在 **扩展源与安全设置** 输入框粘贴本源 HTTPS 索引地址，点 **导入**：

   ```
   https://raw.githubusercontent.com/forget-worried/mielune-thirdparty-plugins/main/mielune-thirdparty-plugins/melune-registry.json
   ```

   > 本仓库插件源位于子目录 `mielune-thirdparty-plugins/` 下，请使用上面的索引直链；仓库地址 / 简写仅在插件源置于仓库根目录时可自动展开。
3. 索引同步后，四款插件会一并出现在列表中；审阅权限与 SHA-256 指纹后逐个 / 批量安装即可。

### 一键深链拉起安装

- 分享整个扩展源：

  ```
  melune://ext/registry?url=https%3A%2F%2Fraw.githubusercontent.com%2Fforget-worried%2Fmielune-thirdparty-plugins%2Fmain%2Fmielune-thirdparty-plugins%2Fmelune-registry.json
  ```

- 分享单款扩展（示例：曲风电台）：

  ```
  melune://ext/install?id=melune-genre-radio&registry=https%3A%2F%2Fraw.githubusercontent.com%2Fforget-worried%2Fmielune-thirdparty-plugins%2Fmain%2Fmielune-thirdparty-plugins%2Fmelune-registry.json
  ```

> 索引与插件代码都必须走 **HTTPS**（明文 HTTP / `file://` 会被宿主拒绝）。除 GitHub Raw 外，Gitee Raw、自有静态 HTTPS 托管均可作为源地址。

## 发布到你自己的 GitHub 仓库

1. 编辑 `source-config.json`：把 `owner` 改成你的 GitHub 用户名、`repo` 改成仓库名；`sourceDir` 为插件源在仓库内的子目录（置于根目录留空，本子目录发布填 `mielune-thirdparty-plugins`）。
2. 本地构建索引并写入 SHA-256：

   ```bash
   node scripts/build-registry.mjs
   ```

3. 一致性校验（提交前 / CI 跑）：

   ```bash
   node scripts/build-registry.mjs --check
   ```

4. 沙箱全流程自测：

   ```bash
   node scripts/self-test.mjs
   ```

5. 把整个目录推到公开仓库后，Raw 索引地址即为可导入的 HTTPS 插件源。**务必保留 `.gitattributes` 并以 LF 换行提交**；一旦 `index.js` 改动，必须重新跑 `build-registry.mjs` 更新清单与索引里的 SHA-256，否则宿主会因完整性校验阻止安装。

## 整合压缩包说明

随附的 `弥音-第三方扩展插件.zip` 为整个插件源目录的完整打包，内含：

- `melune-registry.json`：源索引（构建脚本生成，含每款插件 SHA-256）
- `plugins/`：四款插件的清单与单文件入口
- `scripts/`：索引构建 / 校验 / 自测脚本
- `assets/icons/`：品牌与各插件、九平台专属图标素材
- `source-config.json`：源 ID / 维护者 / 仓库地址配置
- `README.md`：本说明文档

压缩包用于备份或上传到 GitHub 仓库；App 内正式安装走上面的 HTTPS 索引地址，离线 `file://` 包不会被宿主加载。

## 目录结构

```text
mielune-thirdparty-plugins/
├── .gitattributes                         # 强制 LF，避免 SHA-256 校验失败
├── source-config.json                     # 源 ID / 维护者 / 仓库地址（发布前改 owner、repo）
├── melune-registry.json                    # 插件源索引（构建脚本生成，勿手改 SHA）
├── README.md                               # 详细介绍与安装指南
├── assets/
│   └── icons/                              # 品牌 / 插件 / 九平台图标素材
├── scripts/
│   ├── build-registry.mjs                  # 生成索引 + 计算 / 校验 SHA-256
│   └── self-test.mjs                       # mock ctx 四款插件冒烟自测
└── plugins/
    ├── melune-multi-import/                # 全源导入
    │   ├── melune-plugin.json
    │   ├── index.js
    │   └── icon.png
    ├── melune-theme-studio/                # 外观定制
    │   ├── melune-plugin.json
    │   ├── index.js
    │   └── icon.png
    ├── melune-sound-effects/               # 音效增强
    │   ├── melune-plugin.json
    │   ├── index.js
    │   └── icon.png
    └── melune-genre-radio/                 # 曲风电台
        ├── melune-plugin.json
        ├── index.js
        └── icon.png
```

## 权限与隐私边界

- **全源导入**：`storage`（隔离 KV）、`network`（本机直连各平台官方域名）、`kugou.api`（曲库搜索）、`ui.panel`（面板）；宿主权限 `kugou.playlist`（云端歌单读写）、`player.control`（试听）。各平台 Cookie / Token 只写入本插件隔离沙箱，退出登录即清除，不上传任何第三方服务器。
- **外观定制 / 音效增强**：仅需 `storage` + `ui.panel`，配置只存本插件隔离沙箱。
- **曲风电台**：`storage`、`ui.panel`、`kugou.api`；宿主权限 `player.control`（把匹配曲目送入播放队列）。
- 直连域名：`music.163.com`、`y.qq.com`、`api.qishui.com`、`music.apple.com`、`amp-api.music.apple.com`、`kugou.com`、`mobilecdn.kugou.com`、`nplserver.kuwo.cn`、`h5app.kuwo.cn`、`app.c.nf.migu.cn`。
- 登录方式说明：插件运行在隔离沙箱内，无法内嵌各平台官方 OAuth 授权页与回调；账号类平台统一采用 Cookie 登录——先在浏览器登录对应网页版，再粘贴整串 Cookie，插件自动提取所需字段。请遵守各平台用户协议，仅迁移本人有权访问的歌单。

## 许可与致谢

MIT。匹配 / 断点 / 写入引擎改编自 [xhd2005/melune-plugins](https://github.com/xhd2005/melune-plugins)「歌单导入」（MIT，Copyright Hayden Xue）。宿主协议与沙箱规范见 [puretone `docs/PLUGIN_SPEC.md`](https://github.com/xhd2005/puretone)。
