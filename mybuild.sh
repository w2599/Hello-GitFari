#!/bin/sh
set -eu
cd "$(dirname "$0")"
: "${THEOS:?请设置 THEOS 环境变量}"
case "${1:-package}" in
    package) exec make package ;;
    0) : "${THEOS_DEVICE_IP:?请指定 THEOS_DEVICE_IP}"
       exec make do ;;
    *) echo '用法：./mybuild.sh [package|0]' >&2; exit 2 ;;
esac
