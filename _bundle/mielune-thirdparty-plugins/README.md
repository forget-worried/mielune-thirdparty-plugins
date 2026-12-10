# 弥音 · 第三方扩展插件（mielune-thirdparty-plugins）

面向 [弥音 · MELUNE（puretone）](https://github.com/xhd2005/puretone) `v2.6.2+` 的**第三方整合扩展包**（`melune-ext/v1` 沙箱协议）。一个插件源内置两款独立扩展，一次导入即可全部识别、按需安装，全部插件附带完整性校验，数据仅存各自隔离沙箱。

> 两款插件的功能明细、频道清单、操作步骤与权限边界见 [《插件详细介绍.md》](./插件详细介绍.md)；版本变更见 [《更新日志.md》](./更新日志.md)。

- 插件版本：全源导入 `1.1.10` · 曲风电台 `1.0.2`
- 协议：`melune-ext/v1`
- 最低宿主：弥音 MELUNE `2.6.2`
- 维护者：忘忧
- 许可：MIT（匹配 / 写入引擎改编自 [xhd2005/melune-plugins](https://github.com/xhd2005/melune-plugins)，MIT，Copyright Hayden Xue）

## 内置插件一览

| 插件 | ID | 版本 | 类别 | 一句话能力 |
|---|---|---|---|---|
| **全源导入** | `melune-multi-import` | 1.1.10 | 工具 | 面板内手机号 / 验证码 / 扫码直登，账号歌单一键迁入；通用入口识别任意平台歌单链接 / ID 与纯文本清单，预览勾选、三档匹配标注、自动去重 |
| **曲风电台** | `melune-genre-radio` | 1.0.2 | 音频 | 44 种心情 / 场景 / 曲风频道，记住上次选中频道，永久去重不重复，一轮 120 首播完自动补新一轮并无限叠加，跟随封面取色、深浅外观可读 |

---

## 一、全源导入（melune-multi-import）

五个来源：网易云音乐、QQ 音乐、汽水音乐、酷狗音乐、通用歌单导入。账号平台可在面板内完成登录（手机号 + 密码 / 短信验证码 / 扫码授权，亦可回流 Cookie），登录后自动列出本人全部歌单（含私人歌单、我喜欢、自建与收藏）点选迁入；酷狗直接复用弥音内已登录账号哈希级无损直拷；通用入口吃下任意平台歌单链接 / 纯数字 ID，认不出时按「歌名 - 歌手」纯文本清单逐行匹配本机曲库。

- **登录体验**：各平台手机号独立保存为草稿、互不互通，未完成验证码 / 密码登录前不算已登录；短信验证码 60 秒倒计时并提示；QQ 图形验证码全宽放大、可换一张；扫码二维码可保存到本机后到对应 App 扫一扫选相册识别；Cookie 登录改为浏览器登录后返回插件自动识别凭证，一键登录并拉取歌单。
- **导入流程**：解析成核对列表预览 → 勾选 / 删除 / 单曲替换 → 并发匹配本机曲库 → 分批写入云端歌单，支持断点续传、超限自动分卷、自动去重、温柔模式降并发。
- **隐私**：凭证只存插件隔离沙箱，退出登录即清除；密码本地摘要后直发官方接口，不上传任何第三方服务器。

| 平台 | 登录 / 取数方式 | 能力边界 |
|---|---|---|
| 网易云音乐 | 手机号 + 密码 / 短信验证码 / 扫码 / Cookie | 账号全部歌单整单迁入；公开链接 / 短链 / ID 免登录导入 |
| QQ 音乐 | 手机号 + 密码（图形验证码放大）/ 扫码 / Cookie | 我喜欢 + 自建 + 收藏歌单；公开链接 / ID 导入 |
| 汽水音乐 | 手机号 + 短信验证码（默认）/ 抖音扫码 / Cookie | 账号全部歌单分页拉取迁入 |
| 酷狗音乐 | 复用弥音已登录账号 | 哈希级无损直拷 / 合并；公开歌单链接 |
| 通用歌单导入 | 无需登录 | 任意平台链接 / ID 自动识别整单取数；纯文本清单匹配 |

> 付费 / 会员专属曲目仅限本人已订阅、本就可正常试听的前提下迁入；请遵守各平台用户协议，仅迁移本人有权访问的歌单。

## 二、曲风电台（melune-genre-radio）

44 个频道按心情氛围（14）、生活场景（14）、曲风语言（16）三组划分，每个频道配一枚略缩小的开源线性图标（内嵌 SVG data-URI，离线可用）；点击频道即用本机曲库按关键词聚合检索，热门新歌 / 榜单优先，分桶加权洗牌后送入原生播放队列开播。

- **记住上次频道**：选中频道写入本机存储，重开自动恢复；切到外部曲目清除「播放中」状态，记忆高亮保留。
- **跟随取色**：选中底色与描边直接取宿主强调色（封面取色），深色 / 浅色外观分别提亮或压深保证对比。
- **自动补单**：一轮 120 首播完自动再拉一轮同频道候选，无缝衔接不打断下一首；跨轮已推曲目记忆后置避免重复。
- **操作**：频道搜索、停止电台、当前曲目提示；「换一批」顶部主卡片与底部各一份；频道按清单原顺序展示不移动。

**心情氛围（14）**：Chill 放松 · 深夜 EMO · 助眠模式 · 快乐时光 · 好运 · 治愈 · 浪漫情歌 · 佛系时间 · 夜晚 · 小酒馆 · 沉浸 0.8x · 失恋必听 · 躺平 · 摸鱼

**生活场景（14）**：动感健身 · 洗澡 · 通勤必听 · 打扫 · 图书馆 · 打游戏 · 驾车 · 起床 · 旅行 · 海边 · 雨天 · 儿歌 · KTV 必点 · 怀旧老歌

**曲风语言（16）**：DJ 模式 · 抖音漫游 · 电音 · 国风 · 粤语 · 欧美 · 说唱 · 轻音乐 · 摇滚 · R&B · 民谣 · 甜美女声 · K-pop · 日语 · 乡村 · 古典

---

## 在弥音里添加 HTTPS 插件源（一次导入，两款全部识别）

1. 打开弥音 **我的 → 扩展插件** 页，右上角开启 **开发者模式**。
2. 在 **扩展源与安全设置** 输入框粘贴本源 HTTPS 索引地址，点 **导入**：

   ```
   https://raw.githubusercontent.com/forget-worried/mielune-thirdparty-plugins/main/mielune-thirdparty-plugins/melune-registry.json
   ```

   > 本仓库插件源位于子目录 `mielune-thirdparty-plugins/` 下，请使用上面的索引直链。
3. 索引同步后，两款插件一并出现在列表中；审阅权限后安装即可。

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

## 目录结构

```text
mielune-thirdparty-plugins/
├── melune-registry.json                    # 插件源索引
├── README.md                               # 本说明
├── 插件详细介绍.md                          # 永久功能明细
├── 更新日志.md                              # 版本记录
├── assets/icons/                           # 品牌 / 插件图标素材
├── scripts/                                # 注册表构建、自测、中继参考脚本
└── plugins/
    ├── melune-multi-import/                # 全源导入
    └── melune-genre-radio/                 # 曲风电台
```

## 权限与隐私边界

- **全源导入**：`storage`（隔离 KV）、`network`（本机直连各平台官方域名）、`kugou.api`（曲库搜索）、`ui.panel`（面板）；宿主权限 `kugou.playlist`（云端歌单读写）、`player.control`（试听）。各平台 Cookie / Token 只写入本插件隔离沙箱，退出登录即清除，不上传任何第三方服务器。
- **曲风电台**：`ui.panel`、`kugou.api`、`storage`（本机记住上次选中频道）；宿主权限 `player.control`（把匹配曲目送入播放队列）。
- 所有插件数据位于 `ext.data.<插件ID>:*` 命名空间，互相隔离；插件不收集、不上传任何个人信息。

## 许可与致谢

MIT。匹配 / 断点 / 写入引擎改编自 [xhd2005/melune-plugins](https://github.com/xhd2005/melune-plugins)「歌单导入」（MIT，Copyright Hayden Xue）。宿主协议与沙箱规范见 [puretone `docs/PLUGIN_SPEC.md`](https://github.com/xhd2005/puretone)。
