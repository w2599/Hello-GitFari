'use strict';

// 保留原条件里的屏幕类型、方向和配色等限制。严格不等号按 Primer 的 .02px 间隔处理。
function convert(query) {
    return query.replace(/\(\s*(width|height)\s*([<>]=?)\s*(calc\([^()]+\)|[\d.]+[a-z]*)\s*\)/gi,
        (_, axis, op, value) => {
            const max = op.startsWith('<');
            if (op.length === 1) value = 'calc(' + value + (max ? ' - ' : ' + ') + '.02px)';
            return '(' + (max ? 'max-' : 'min-') + axis + ': ' + value + ')';
        });
}

// 在第一次排版前避免 WebKit 按桌面内容自动缩小整页。保留用户缩放和站点显式指定的比例。
function prepareViewport() {
    function adjust() {
        const meta = document.querySelector('meta[name="viewport"]');
        if (!meta) return false;
        if (/^\s*width\s*=\s*device-width\s*$/i.test(meta.content)) {
            meta.content += ', initial-scale=1, shrink-to-fit=no';
        }
        return true;
    }
    if (adjust() || document.readyState !== 'loading') return;
    const observer = new MutationObserver(() => {
        if (adjust()) observer.disconnect();
    });
    observer.observe(document, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', () => observer.disconnect(), { once: true });
}

// 按样式表顺序遍历，包括 @layer 和 @supports 里的媒体查询。
function mediaRules(sheet, output = []) {
    for (const rule of sheet.cssRules) {
        if (rule.type === CSSRule.MEDIA_RULE) output.push(rule);
        if (rule.cssRules) mediaRules(rule, output);
    }
    return output;
}

// 旧 WebKit 已把它不认识的查询丢成 not all，只能从原始 CSS 恢复条件。
// 让同一解析器处理转换稿，按原位置只更新失效的媒体条件，保留级联、相对 URL 和原始规则。
function parseQueries(source, rules) {
    const translated = source.replace(/@media\b[^{;]+(?=\{)/gi, convert);
    if (translated === source || /@import\b/i.test(source)) return;
    const parser = document.createElement('style');
    parser.media = 'not all';
    parser.textContent = translated;
    try {
        document.head.append(parser);
        if (!parser.sheet) return;
        const fixed = mediaRules(parser.sheet);
        if (fixed.length !== rules.length) return;
        return fixed.map((rule, index) => {
            const text = rule.media.mediaText;
            return rules[index].media.mediaText === 'not all' && !text.includes('not all') ? text : null;
        });
    } finally {
        parser.remove();
    }
}

// 同一标签页跳转时直接复用带内容哈希的 CSS 条件，不存储页面内容和浏览地址。
function cachedQueries(key, length) {
    if (!key) return;
    try {
        const data = JSON.parse(sessionStorage.getItem(key));
        if (Array.isArray(data) && data.length === length &&
            data.every(value => value === null || typeof value === 'string')) return data;
    } catch {
        // 拒绝网站存储或缓存不可用时仍可从原始样式表恢复。
    }
}

// 只读取页面已经加载、允许跨域读取的 GitHub 静态样式表，优先复用 WebKit 缓存。
async function repairLink(link, seen) {
    const sheet = link.sheet;
    if (!sheet || seen.has(sheet) || link.crossOrigin !== 'anonymous') return;
    const asset = /^https:\/\/github\.githubassets\.com\/assets\/([\w.-]+\.css)$/.exec(link.href)?.[1];
    if (!asset) return;
    seen.add(sheet);
    try {
        const rules = mediaRules(sheet);
        if (!rules.some(rule => rule.media.mediaText === 'not all')) return;
        const key = /[.-][0-9a-f]{8,}(?:\.module)?\.css$/.test(asset) && 'gitfari.media.1:' + asset;
        const cached = cachedQueries(key, rules.length);
        let queries = cached;
        if (!queries) {
            const response = await fetch(link.href, {
                cache: 'force-cache', redirect: 'error', integrity: link.integrity || ''
            });
            if (!response.ok || !response.headers.get('Content-Type')?.startsWith('text/css')) return;
            queries = parseQueries(await response.text(), rules);
        }
        if (!queries || sheet.ownerNode?.sheet !== sheet) return;
        for (let i = 0; i < rules.length; i++) {
            const media = rules[i].media;
            if (queries[i] && media.mediaText === 'not all') media.mediaText = queries[i];
        }
        if (key && !cached) sessionStorage.setItem(key, JSON.stringify(queries));
    } catch {
        // 离线、样式表不可读取或缓存写入失败时不阻断页面。
    }
}

function install() {
    prepareViewport();
    const seen = new WeakSet();
    const match = window.matchMedia;
    window.matchMedia = function matchMedia(query) {
        return match.call(window, typeof query === 'string' ? convert(query) : query);
    };
    // 捕获后续动态加入的样式表，已有的只检查一次。
    document.addEventListener('load', event => {
        if (event.target instanceof HTMLLinkElement) repairLink(event.target, seen);
    }, true);
    for (const link of document.querySelectorAll('link[rel~="stylesheet"][href]')) repairLink(link, seen);
}

module.exports = { convert, install };
