# 弥音 · 第三方扩展插件（mielune-thirdparty-plugins）

面向 [弥音 · MELUNE（puretone）](https://github.com/xhd2005/puretone) `v2.6.2+` 的**第三方整合扩展包**（`melune-ext/v1` 沙箱协议）。一个插件源内置四款独立扩展，一次导入即可全部识别、按需安装；全部插件附带强制 **SHA-256** 完整性校验，数据仅存各自隔离沙箱。

> 插件源位于本子目录：[`mielune-thirdparty-plugins/`](./mielune-thirdparty-plugins/README.md)。功能明细、频道 / 预设清单、操作步骤与权限边界见 [《插件详细介绍.md》](./mielune-thirdparty-plugins/插件详细介绍.md)。

## 内置插件一览

| 插件 | ID | 版本 | 类别 | 专属图标 | 一句话能力 |
|---|---|---|---|---|---|
| **全源导入** | `melune-multi-import` | 0.0.3 | 工具 | 深蓝九宫格导入箭 | 9 平台歌单一键迁入，九大平台专属标识，整串 Cookie 粘贴即登录 |
| **外观定制** | `melune-theme-studio` | 0.0.1 | 工具 | 紫粉调色板星光 | 外观模式 / 账号头像标识 / 主题强调色 / 自定义十六进制配色 |
| **音效增强** | `melune-sound-effects` | 0.0.1 | 音频 | 靛蓝均衡器正弦波 | 9 款沉浸音效预设，各附六段均衡曲线建议 |
| **曲风电台** | `melune-genre-radio` | 0.0.1 | 音频 | 青绿九宫格音符电台 | 44 种心情 / 场景 / 曲风频道，点选随机匹配开播 |

- 协议：`melune-ext/v1` ｜ 最低宿主：弥音 MELUNE `2.6.2` ｜ 维护者：HHX ｜ 许可：MIT

## HTTPS 插件源地址

在弥音 **我的 → 扩展插件** 中开启 **开发者模式**，于 **扩展源与安全设置** 粘贴下面的索引直链，点 **导入**，四款插件会一并出现在列表中：

```
https://raw.githubusercontent.com/forget-worried/mielune-thirdparty-plugins/main/mielune-thirdparty-plugins/melune-registry.json
```

> 插件源位于仓库子目录 `mielune-thirdparty-plugins/` 下，请使用上面的索引直链；仓库地址 / 简写仅在插件源置于仓库根目录时可自动展开。

### 一键深链拉起安装

- 分享整个扩展源：

  ```
  melune://ext/registry?url=https%3A%2F%2Fraw.githubusercontent.com%2Fforget-worried%2Fmielune-thirdparty-plugins%2Fmain%2Fmielune-thirdparty-plugins%2Fmelune-registry.json
  ```

- 分享单款扩展（示例：曲风电台）：

  ```
  melune://ext/install?id=melune-genre-radio&registry=https%3A%2F%2Fraw.githubusercontent.com%2Fforget-worried%2Fmielune-thirdparty-plugins%2Fmain%2Fmielune-thirdparty-plugins%2Fmelune-registry.json
  ```

> 索引与插件代码都必须走 **HTTPS**（明文 HTTP / `file://` 会被宿主拒绝）。

## 文档与源码

- 快速上手与发布说明：[`mielune-thirdparty-plugins/README.md`](./mielune-thirdparty-plugins/README.md)
- 插件详细介绍（权限 / 频道 / 预设清单）：[`mielune-thirdparty-plugins/插件详细介绍.md`](./mielune-thirdparty-plugins/插件详细介绍.md)
- 插件源码与图标素材：[`mielune-thirdparty-plugins/plugins/`](./mielune-thirdparty-plugins/plugins/)

## 许可与致谢

MIT。匹配 / 断点 / 写入引擎改编自 [xhd2005/melune-plugins](https://github.com/xhd2005/melune-plugins)「歌单导入」（MIT，Copyright Hayden Xue）。宿主协议与沙箱规范见 [puretone `docs/PLUGIN_SPEC.md`](https://github.com/xhd2005/puretone)。
