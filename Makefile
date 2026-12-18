ARCHS = arm64 arm64e
TARGET := iphone:clang:latest:16.0
THEOS_PACKAGE_SCHEME ?= roothide
FINALPACKAGE = 1
INSTALL_TARGET_PROCESSES = MobileSafari

# 单项目使用相对路径，兼容含空格的仓库名。
THEOS_PROJECT_DIR := .

include $(THEOS)/makefiles/common.mk

TWEAK_NAME = HelloGitFari
$(TWEAK_NAME)_FILES = Tweak.x
$(TWEAK_NAME)_CFLAGS = -fobjc-arc -Wall -Wextra
$(TWEAK_NAME)_FRAMEWORKS = Foundation WebKit

include $(THEOS_MAKE_PATH)/tweak.mk

# 仅在依赖缺失或锁文件更新时准备构建工具。
node_modules/.package-lock.json: package.json package-lock.json
	@npm ci --include=dev --ignore-scripts --no-audit --no-fund

# 编译时打包并嵌入脚本，Safari 无需读取额外文件。
before-all:: .theos/GitHub.inc

.theos/GitHub.js: GitHub.js WebKit.js $(wildcard Repository/*.js Repository/*.css Compatibility/*.js Compatibility/*.css) Scripts/bundle.cjs node_modules/.package-lock.json
	@mkdir -p $(@D)
	@node Scripts/bundle.cjs > $@.tmp && mv $@.tmp $@

.theos/GitHub.inc: .theos/GitHub.js
	@xxd -i < $< > $@.tmp && mv $@.tmp $@

# 随安装包分发所嵌入的第三方代码的许可证。
GITHUB_COMPONENTS := clipboard-copy include-fragment relative-time
LICENSES := $(foreach component,$(GITHUB_COMPONENTS),node_modules/@github/$(component)-element/LICENSE)
LICENSES += node_modules/@oddbird/popover-polyfill/LICENSE node_modules/core-js-pure/LICENSE

after-stage::
	@mkdir -p "$(THEOS_STAGING_DIR)/usr/share/doc/$(THEOS_PACKAGE_NAME)"
	@cat $(LICENSES) > "$(THEOS_STAGING_DIR)/usr/share/doc/$(THEOS_PACKAGE_NAME)/copyright"
