# Hello GitFari

**让旧版 Safari 也能顺畅浏览 GitHub。**

Hello GitFari 是一款适用于越狱 iPhone 的 Safari 插件。它能改善浏览 GitHub 时页面自动缩小、文字挤成一列、提交信息一直显示灰色占位条和分支菜单无响应等问题。

**开源地址** [https://github.com/w2599/Hello-GitFari](https://github.com/w2599/Hello-GitFari)

## 功能

- 浏览仓库目录，打开文件查看代码。
- 查看最新提交的作者、说明和时间，以及每个文件的最近提交时间。
- 切换分支和版本标签，查看当前分支与上游的提交差异。
- 打开 **Code** 菜单，复制 HTTPS 克隆地址或下载 ZIP 压缩包。
- 在 **Releases** 页面展开附件、查看旧版本，使用 **Compare** 选择要比较的标签。

## 1.1.6 更新

- 为 **iOS 16.0–16.3** 提供轻度适配，覆盖仓库浏览、提交信息、分支切换和 Releases 附件展开。部分依赖 GitHub 完整页面脚本的交互仍可能不可用。

## 1.1.4 更新

- 为缺少范围媒体查询的 WebKit 转换 GitHub 样式表和 `matchMedia` 中的宽高条件。仓库、Releases、Tags、Issues 等页面可以使用站点自己的手机布局，避免侧栏挤压正文和整页缩小。
- 恢复窄屏顶部导航和侧栏开关。GitHub 脚本未启动时，按需补齐相对时间、复制和延迟加载组件，支持展开完整附件列表和筛选比较标签。
- 同一标签页内复用已转换的样式条件，减少站内跳转时的重复读取和排版跳动。

## 1.1.3 更新

- 最低系统版本调整为 **iOS 16.0**。iOS 16.0–16.3 上，GitHub 仓库页可能因模块解析失败而停在加载状态。此时插件会利用页面已有的文件列表和 GitHub 同源数据恢复上述功能。
- 修复窄屏页面缩小、导航菜单默认展开和目录表头重复的问题。文件名和最近提交日期显示在同一行。
- 恢复仓库首页的 Releases、Used by、Contributors 和 Languages 栏目。GitHub 没有返回依赖或语言数据时会收起对应栏目。

## 实测设备与系统版本

以下功能均已在 **RootHide 越狱环境**下使用系统 Safari 验证通过。

| 测试设备 | 系统版本 | 已验证的功能 |
| --- | --- | --- |
| iPhone 14 Pro | iOS 16.4.1 | 加载仓库首页、打开分支列表、浏览子目录、查看文件内容和提交时间 |
| iPhone 15 Pro Max | iOS 17.3.1 | 刷新仓库页面、查看分支差异和提交信息、打开 Code 菜单查看 HTTPS 克隆地址 |

在 **iOS 16.1 模拟器的 WKWebView** 中，已验证公开仓库的页面布局、侧栏数据、提交日期、分支与标签切换、子目录与源码浏览、HTTPS 克隆地址和 ZIP 链接。另已检查 Releases、版本详情、Tags、Issues、Pull requests 的窄屏布局，以及导航、附件展开和 Compare 标签筛选。iOS 16.0–16.3 的真机 Safari 注入、剪贴板复制和实际下载仍待验证。

## 安装与使用

最低系统版本为 **iOS 16.0**，iOS 17.4 及以上会自动跳过兼容处理。手动安装 DEB 时，请根据越狱环境选择对应的文件。

| 越狱环境 | 安装包文件名后缀 |
| --- | --- |
| Rootless | `_iphoneos-arm64.deb` |
| RootHide | `_iphoneos-arm64e.deb` |

使用 Sileo 安装 `Hello GitFari`（`cn.zqbb.hello.gitfari`），完全退出并重新打开 Safari，刷新 GitHub 页面即可，无需额外设置。

## 生效范围

插件仅对系统 Safari 中的 [github.com](https://github.com/) 主站页面生效。其他网站、GitHub 子域名和嵌入式页面不受影响。

兼容脚本随插件安装，按需补齐缺失的 JavaScript 和 Web API，保留浏览器已有的实现。运行时无需下载额外脚本，也不会修改浏览器标识。

浏览器缺少范围媒体查询时，插件会从 GitHub 静态资源域名读取页面已经加载的样式表，优先使用浏览器缓存。只修复解析失败的条件，保留原有样式和层叠顺序。带文件哈希的转换结果缓存在当前标签页的 `sessionStorage` 中，不包含仓库内容。

支持 import maps 的浏览器仍由 GitHub 自己的脚本处理页面交互。缺少这项能力且页面模块没有启动时，插件补充导航和未注册的网页组件。仓库代码页仍显示提交占位条时，会继续读取 GitHub 同源数据。依赖完整 GitHub 应用的其他操作仍可能不可用。

## 从源码构建

准备好 Theos、iOS SDK、Node.js 18 或更高版本、npm 和 `xxd`，在项目根目录运行以下命令。

```sh
./mybuild.sh
npm test
```

生成的 DEB 位于 `packages/`。

| 命令 | 用途 |
| --- | --- |
| `./mybuild.sh` | 默认打包 RootHide 版 |
| `./mybuild.sh 2` | 依次打包 Rootless（`iphoneos-arm64`）和 RootHide（`iphoneos-arm64e`）两个版本，不安装 |
| `./mybuild.sh 0` | 编译并安装到已配置的 Theos 目标设备，安装会关闭 Safari |

## 致谢

项目使用 [core-js-pure](https://github.com/zloirock/core-js)、[OddBird Popover Polyfill](https://github.com/oddbird/popover-polyfill) 和 GitHub 的 [include-fragment](https://github.com/github/include-fragment-element)、[relative-time](https://github.com/github/relative-time-element)、[clipboard-copy](https://github.com/github/clipboard-copy-element) 组件。相关许可证随安装包分发。
