#!/bin/sh
set -eu
cd "$(dirname "$0")"
: "${THEOS:?请设置 THEOS 环境变量}"
case "${1:-package}" in
    package) exec make package ;;
    0) : "${THEOS_DEVICE_IP:?请指定 THEOS_DEVICE_IP}"
       exec make do ;;
    2)
        # 两种方案的链接参数不同，分别缓存编译产物。
        for scheme in rootless roothide; do
            make package THEOS_PACKAGE_SCHEME="$scheme" THEOS_OBJ_DIR_NAME="obj/$scheme"
        done
        ;;
    *) echo '用法：./mybuild.sh [package|0|2]' >&2; exit 2 ;;
esac
