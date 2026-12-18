# Hello GitFari

**让旧版 Safari 也能顺畅浏览 GitHub。**

Hello GitFari 是一款适用于越狱 iPhone 的 Safari 插件。如果你打开 GitHub 仓库时只看到文件名，提交时间一直显示为灰色占位条，或点击分支菜单没有反应，它可以帮你恢复这些功能。

## 功能

- 浏览仓库目录，打开文件查看代码。
- 查看最新提交的作者和时间，以及每个文件的最近提交时间。
- 切换分支和版本标签，查看当前分支与上游的提交差异。
- 打开 **Code** 菜单，复制 HTTPS 克隆地址或下载 ZIP 压缩包。

## 实测设备与系统版本

以下功能均已在 **RootHide 越狱环境**下使用系统 Safari 验证通过。

| 测试设备 | 系统版本 | 已验证的功能 |
| --- | --- | --- |
| iPhone 14 Pro | iOS 16.4.1 | 加载仓库首页、打开分支列表、浏览子目录、查看文件内容和提交时间 |
| iPhone 15 Pro Max | iOS 17.3.1 | 刷新仓库页面、查看分支差异和提交信息、打开 Code 菜单查看 HTTPS 克隆地址 |

其他设备和系统版本尚未进行真机测试。

## 安装与使用

安装需要 **RootHide 越狱环境**，最低系统版本为 iOS 15.0。iOS 17.4 及以上会自动跳过兼容处理。

使用 Sileo 安装 `Hello GitFari`（`cn.zqbb.hello.gitfari`），完全退出并重新打开 Safari，刷新 GitHub 页面即可，无需额外设置。

## 生效范围

插件仅对系统 Safari 中的 [github.com](https://github.com/) 主站页面生效。其他网站、GitHub 子域名和嵌入式页面不受影响。

兼容脚本随插件安装，按需补齐缺失的 JavaScript 和 Web API，保留浏览器已有的实现。运行时无需下载额外脚本，也不会修改浏览器标识。

## 从源码构建

准备好 Theos、iOS SDK、Node.js 18 或更高版本、npm 和 `xxd`，在项目根目录运行以下命令。

```sh
./mybuild.sh
npm test
```

生成的 DEB 位于 `packages/`。配置好 Theos 目标设备后，可运行 `./mybuild.sh 0` 编译并安装。安装会关闭 Safari。

## 致谢

项目使用 [core-js-pure](https://github.com/zloirock/core-js) 和 [OddBird Popover Polyfill](https://github.com/oddbird/popover-polyfill)，相关许可证随安装包分发。
