# 弥音 · 第三方扩展插件（mielune-thirdparty-plugins）

面向 [弥音 · MELUNE（puretone）](https://github.com/xhd2005/puretone) `v2.6.2+` 的**第三方整合扩展包**（`melune-ext/v1` 沙箱协议）。一个插件源内置两款独立扩展，一次导入即可全部识别、按需安装，全部插件附带强制 **SHA-256** 完整性校验，数据仅存各自隔离沙箱。

> 两款插件的功能明细、频道清单、操作步骤与权限边界见 [《插件详细介绍.md》](./插件详细介绍.md)。

- 插件版本：全源导入 `0.0.8` · 曲风电台 `0.0.9`
- 协议：`melune-ext/v1`
- 最低宿主：弥音 MELUNE `2.6.2`
- 维护者：忘忧
- 许可：MIT（匹配 / 写入引擎改编自 [xhd2005/melune-plugins](https://github.com/xhd2005/melune-plugins)，MIT，Copyright Hayden Xue）

## 内置插件一览

| 插件 | ID | 版本 | 类别 | 专属图标 | 一句话能力 |
|---|---|---|---|---|---|
| **全源导入** | `melune-multi-import` | 0.0.8 | 工具 | 深蓝九宫格导入箭 | 账号歌单一键迁入，链接二维码扫码打开，预览勾选，三档匹配标注，选中光圈提示 |
| **曲风电台** | `melune-genre-radio` | 0.0.9 | 音频 | 青绿九宫格音符电台 | 44 种心情 / 场景 / 曲风频道，开源线性图标，原位保持、选中呼吸动画，换一批置顶主卡片，切走自动清除 |

---

## 一、全源导入（melune-multi-import）

九大音乐来源以专属渐变圆底 + 线性图标网格展示：登录账号后自动列出本人全部歌单（含私人歌单、我喜欢、自建与收藏）点选迁入；也可粘贴单曲链接、公开歌单链接 / ID、纯文本歌名（一行一首）或「歌名 - 歌手」清单，先解析成核对列表预览，勾选 / 删除 / 单曲替换后再匹配本机曲库、分批写入云端歌单。

| 平台 | 图标 / 配色 | 登录 / 取数方式 | 能力边界 |
|---|---|---|---|
| 网易云音乐 | 玫红渐变 | 整串 Cookie / `MUSIC_U` 裸值 | 账号全部歌单（含私人歌单、我喜欢）点选整单迁入；也支持公开歌单链接 / 短链 / ID 免登录导入 |
| QQ 音乐 | 翠绿渐变 | 整串 Cookie / `uin`+`qm_keyst` | 我喜欢的歌曲 + 自建歌单 + 收藏歌单；也支持公开歌单链接 / ID 导入 |
| 汽水音乐 | 靛蓝渐变 | 整串 Cookie / `sessionid` | 账号全部歌单分页拉取迁入；网页端手机较难登录取凭证，建议电脑辅助 |
| Apple Music | 玫红渐变 | 整串 Cookie / `media-user-token` | 资料库全部歌单；网页令牌手机较难获取，建议电脑浏览器导出 Cookie |
| 酷狗音乐 | 天蓝渐变 | 弥音内已登录的酷狗账号 | 歌单哈希级无损直拷 / 合并，无需重新匹配；也支持公开歌单链接 |
| 酷我音乐 | 琥珀渐变 | 歌单链接 / 纯数字 ID | 公开歌单分页全量导入 |
| 波点音乐 | 粉色渐变 | 分享歌单链接 / 歌单 ID | 波点为酷我旗下产品，复用酷我歌单接口全量导入 |
| 咪咕音乐 | 青绿渐变 | 歌单链接 / 纯数字 ID | 公开歌单分页全量导入 |
| 番茄音乐 | 橙色渐变 | 文本导入 | 逐行「歌名 - 歌手」智能匹配 |

**v0.0.8 更新**

- **链接二维码**：公开歌单 / 分享链接在本机离线编码为 SVG 二维码（内嵌 MIT QR 核心，数据不外传），手机相机扫码即可在浏览器打开；二维码仅用于分享链接，不做扫码登录、不抓取账号。
- 切换来源或返回输入页时二维码预览自动清除；私密歌单、我喜欢仍沿用 Cookie 登录后读取。

**v0.0.7 更新**

- **恢复账号歌单迁移定位**：账号登录后可读取本人私人歌单、我喜欢、自建与收藏歌单点选迁入；链接 / 文本 / 歌名清单识别匹配作为辅助导入方式。
- **付费边界**：付费 / 会员专属曲目仅限本人账号已订阅、本就可正常试听的前提下迁入，不抓取、不破解付费曲库。
- 保留 v0.0.6 能力：预览先行勾选 / 删除 / 替换；已匹配 / 待核对 / 未找到三档标注；默认排除 Live / DJ / 伴奏 / Remix / 翻唱等版本（可勾选包含）；自动去重、分批写入带进度；最近 5 次导入记录只存文本与结果，不存 Cookie；整串 Cookie 智能清洗、4 路并发匹配、429 退避、断点快照、超限自动分卷、单曲替换纠错。

> 遇到登录失效、验证码或页面打不开，可改用公开链接或歌名清单导入；请遵守各平台用户协议，仅迁移本人有权访问的歌单。

导入流水线：账号点选 / 解析链接 / 文本 → 预览勾选 → 并发匹配本机曲库（温柔模式 2 路）→ 429 退避 → 断点快照 → 分批写入 → 单曲替换纠错 → 去重 / 未匹配清单。

## 二、曲风电台（melune-genre-radio）

44 个频道按三组划分，每个频道配一枚略缩小的 Lucide 开源线性图标（内嵌 SVG data-URI，离线可用）；点击频道即用本机曲库按固定关键词聚合检索、去重洗牌后送入原生播放队列开播，每次拉取一批候选，实际可播数量以曲库匹配结果为准。频道固定按清单原顺序展示，选中 / 开播后不移动位置；当前开播频道图标变为高亮蓝并带轻微呼吸缩放 / 提亮动画，标注「播放中」，不在方块四周绘制高亮边框，检索中显示「加载中」，0 首时提示换频道；「换一批」放在顶部主卡片主操作位；切到外部曲目后图标变色与动画自动清除。插件入口声明在资料库分类页，方便直接打开。

**心情氛围（14）**：Chill 放松 · 深夜 EMO · 助眠模式 · 快乐时光 · 好运 · 治愈 · 浪漫情歌 · 佛系时间 · 夜晚 · 小酒馆 · 沉浸 0.8x · 失恋必听 · 躺平 · 摸鱼

**生活场景（14）**：动感健身 · 洗澡 · 通勤必听 · 打扫 · 图书馆 · 打游戏 · 驾车 · 起床 · 旅行 · 海边 · 雨天 · 儿歌 · KTV 必点 · 怀旧老歌

**曲风语言（16）**：DJ 模式 · 抖音漫游 · 电音 · 国风 · 粤语 · 欧美 · 说唱 · 轻音乐 · 摇滚 · R&B · 民谣 · 甜美女声 · K-pop · 日语 · 乡村 · 古典

**v0.0.9 更新**

- **选中呼吸动画**：开播频道图标在高亮蓝基础上按节奏轻微缩放 / 提亮（两帧交替），不再是静止变色。
- **换一批置顶**：「换一批」并入顶部主卡片主操作位，尽量保持在面板最上方；频道仍固定原位、不前置。
- 切到外部曲目后动画与选中色自动清除。

**v0.0.8 更新**

- **原位保持**：选中 / 开播频道不再被排到分组第一位，始终保持清单原有顺序。
- **选中仅图标变色**：去掉方块四周的高亮边框 / 光圈，开播频道只把图标描边变为高亮蓝并标注「播放中」；图标整体略微缩小。
- 切到外部曲目后图标变色与「播放中」徽标自动清除。

**v0.0.7 更新**

- **数量写实**：不再写死「单频道 300 首随机」，改为每次拉取一批候选、实际可播以曲库匹配为准；0 首提示换频道，不假装在播。
- **换一批**：当前频道提供「换一批」按钮重新检索洗牌。
- 选中态重制：去掉按钮中间的圆形光圈；切到外部曲目后选中高亮与「播放中」徽标自动清除。

> 曲库缺失、灰度试听或版权下架的曲目可能无法播放，切换其他频道即可；匹配结果以弥音内置酷狗曲库为准。

---

## 在弥音里添加 HTTPS 插件源（一次导入，两款全部识别）

1. 打开弥音 **我的 → 扩展插件** 页，右上角开启 **开发者模式**。
2. 在 **扩展源与安全设置** 输入框粘贴本源 HTTPS 索引地址，点 **导入**：

   ```
   https://raw.githubusercontent.com/forget-worried/mielune-thirdparty-plugins/main/mielune-thirdparty-plugins/melune-registry.json
   ```

   > 本仓库插件源位于子目录 `mielune-thirdparty-plugins/` 下，请使用上面的索引直链；仓库地址 / 简写仅在插件源置于仓库根目录时可自动展开。
3. 索引同步后，两款插件会一并出现在列表中；审阅权限与 SHA-256 指纹后逐个 / 批量安装即可。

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
- `plugins/`：两款插件的清单与单文件入口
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
│   └── self-test.mjs                       # mock ctx 两款插件冒烟自测
└── plugins/
    ├── melune-multi-import/                # 全源导入
    └── melune-genre-radio/                 # 曲风电台
```

## 权限与隐私边界

- **全源导入**：`storage`（隔离 KV）、`network`（本机直连各平台官方域名）、`kugou.api`（曲库搜索）、`ui.panel`（面板）；宿主权限 `kugou.playlist`（云端歌单读写）、`player.control`（试听）。各平台 Cookie / Token 只写入本插件隔离沙箱，退出登录即清除，不上传任何第三方服务器。
- **曲风电台**：`ui.panel`、`kugou.api`；宿主权限 `player.control`（把匹配曲目送入播放队列）。
- 直连域名：`music.163.com`、`y.qq.com`、`api.qishui.com`、`music.apple.com`、`amp-api.music.apple.com`、`kugou.com`、`mobilecdn.kugou.com`、`nplserver.kuwo.cn`、`h5app.kuwo.cn`、`app.c.nf.migu.cn`。
- 登录方式说明：插件运行在隔离沙箱内，无法内嵌各平台官方 OAuth 授权页与回调；账号类平台统一采用 Cookie 登录——先在浏览器登录对应网页版，再粘贴整串 Cookie，插件自动提取所需字段。请遵守各平台用户协议，仅迁移本人有权访问的歌单。

## 许可与致谢

MIT。匹配 / 断点 / 写入引擎改编自 [xhd2005/melune-plugins](https://github.com/xhd2005/melune-plugins)「歌单导入」（MIT，Copyright Hayden Xue）。宿主协议与沙箱规范见 [puretone `docs/PLUGIN_SPEC.md`](https://github.com/xhd2005/puretone)。
