'use strict';

// 沿用 WebKit 的 URL 解析器，区分输入转换错误与无效地址。
function canParse(input, base = undefined) {
    if (!arguments.length) throw new TypeError('URL required');
    const address = `${input}`;
    const relativeTo = base === undefined ? undefined : `${base}`;
    try {
        new URL(address, relativeTo);
        return true;
    } catch {
        return false;
    }
}

// 合并请求的取消信号，保留首个取消原因并解绑其余监听器。
function any(signals) {
    const inputs = new Set([...signals]);
    const aborted = Object.getOwnPropertyDescriptor(AbortSignal.prototype, 'aborted').get;
    for (const signal of inputs) aborted.call(signal);
    const controller = new AbortController();
    function cancel(event) {
        if (!event.target.aborted) return;
        for (const signal of inputs) signal.removeEventListener('abort', cancel);
        controller.abort(event.target.reason);
    }
    for (const signal of inputs) {
        if (signal.aborted) {
            controller.abort(signal.reason);
            return controller.signal;
        }
    }
    for (const signal of inputs) signal.addEventListener('abort', cancel);
    return controller.signal;
}

// 在没有原生可见性判定时，按布局盒、祖先样式及调用方选项检查。
function checkVisibility(options = {}) {
    if (!this.getClientRects().length) return false;
    if ((options.visibilityProperty || options.checkVisibilityCSS) &&
        getComputedStyle(this).visibility !== 'visible') return false;
    for (let node = this; node; node = node.parentElement || node.getRootNode().host) {
        const style = getComputedStyle(node);
        if (style.contentVisibility === 'hidden') return false;
        if ((options.opacityProperty || options.checkOpacity) && style.opacity === '0') return false;
    }
    return true;
}

// 较早的 WebKit 没有构造式样式表，等 head 出现再安装弹出层样式。
function installPopover() {
    if (typeof HTMLElement === 'undefined' || 'showPopover' in HTMLElement.prototype) return;
    if (document.head || ('adoptedStyleSheets' in document && 'replaceSync' in CSSStyleSheet.prototype)) {
        require('@oddbird/popover-polyfill');
        return;
    }
    const observer = new MutationObserver(() => {
        if (!document.head) return;
        observer.disconnect();
        require('@oddbird/popover-polyfill');
    });
    observer.observe(document, { childList: true, subtree: true });
}

// 独立检查 Web API，避免某一接口已存在时跳过其他修复。
module.exports = function installWebKit(install) {
    if (typeof URL !== 'undefined') install(URL, 'canParse', () => canParse);
    if (typeof AbortSignal !== 'undefined' && typeof AbortController !== 'undefined') {
        install(AbortSignal, 'any', () => any);
    }
    if (typeof Element !== 'undefined') install(Element.prototype, 'checkVisibility', () => checkVisibility);
    installPopover();
};
