import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import bundle from '../Scripts/bundle.cjs';
import media from '../Compatibility/media.js';

const source = bundle();

// 在独立的全局对象中模拟旧版 WebKit，避免污染测试进程。
function page(origin = 'https://github.com') {
    const context = createContext({ location: { origin } });
    const P = runInContext('delete Promise.withResolvers; Promise', context);
    return { P, inject: () => runInContext(source, context) };
}

test('仅在 GitHub 的 HTTPS 主站生效', () => {
    for (const origin of ['http://github.com', 'https://github.com:8443',
        'https://gist.github.com', 'https://github.com.example.org', 'null']) {
        const { P, inject } = page(origin);
        inject();
        assert.equal('withResolvers' in P, false, origin);
    }
});

test('保留浏览器或其他脚本已有的实现', () => {
    const { P, inject } = page();
    const existing = () => {};
    Object.defineProperty(P, 'withResolvers', { value: existing });
    inject();
    assert.equal(P.withResolvers, existing);
});

test('重复执行只安装一次，并且方法不可枚举', () => {
    const { P, inject } = page();
    inject();
    const method = P.withResolvers;
    inject();
    assert.deepEqual(Object.getOwnPropertyDescriptor(P, 'withResolvers'), {
        value: method, writable: true, enumerable: false, configurable: true
    });
    assert.equal(method.name, 'withResolvers');
    assert.equal(method.length, 0);
});

test('不同请求独立完成、拒绝，且只接受首次结果', async () => {
    const { P, inject } = page();
    inject();
    const commit = P.withResolvers();
    const files = P.withResolvers();
    const failure = new Error('offline');
    files.reject(failure);
    commit.resolve(P.resolve('loaded'));
    commit.reject(failure);
    await assert.rejects(files.promise, error => error === failure);
    assert.equal(await commit.promise, 'loaded');
});

test('保留 Promise 子类并拒绝非法构造器', async () => {
    const { P, inject } = page();
    inject();
    class Request extends P {}
    const { promise, resolve } = Request.withResolvers();
    assert.ok(promise instanceof Request);
    resolve(42);
    assert.equal(await promise, 42);
    assert.throws(() => P.withResolvers.call(class {}), { name: 'TypeError' });
    assert.throws(() => P.withResolvers.call(null), { name: 'TypeError' });
});

// 每个用例使用独立的全局对象，只删掉待测试的标准接口。
function simulate(setup, globals = {}, origin = 'https://github.com') {
    const context = createContext({ location: { origin }, ...globals });
    const evaluate = script => runInContext(script, context);
    evaluate(setup);
    evaluate(source);
    return evaluate;
}

test('其他站点不初始化依赖，不修改集合和菜单', () => {
    const evaluate = simulate('delete Set.prototype.union; class HTMLElement {}', {}, 'https://github.io');
    assert.equal(evaluate("'__core-js_shared__' in globalThis"), false);
    assert.equal(evaluate("'union' in Set.prototype"), false);
    assert.equal(evaluate("'showPopover' in HTMLElement.prototype"), false);
});

test('已有 Promise 和原生弹出菜单时仍补齐缺失的分组接口', () => {
    const evaluate = simulate(`
        const original = Promise.withResolvers = () => {};
        class HTMLElement { showPopover() {} }
        const show = HTMLElement.prototype.showPopover;
        delete Map.groupBy;
        delete Object.groupBy;
        const key = {};
    `);
    assert.equal(evaluate('Promise.withResolvers === original && HTMLElement.prototype.showPopover === show'), true);
    assert.equal(evaluate('Map.groupBy([2], () => key) instanceof Map'), true);
    assert.equal(evaluate('Map.groupBy([2], () => key).get(key)[0]'), 2);
    assert.equal(evaluate('Object.getPrototypeOf(Object.groupBy([], x => x))'), null);
    assert.equal(evaluate('Object.groupBy([3], () => "__proto__").__proto__[0]'), 3);
});

test('集合运算保留原生类型、顺序和布尔值，支持类集合参数', () => {
    const evaluate = simulate(`
        for (const name of ['union', 'difference', 'intersection', 'symmetricDifference',
            'isSupersetOf', 'isSubsetOf', 'isDisjointFrom']) delete Set.prototype[name];
        const a = new Set([1, 2, 3]);
        const b = new Map([[3, 0], [2, 0], [4, 0]]);
    `);
    for (const [method, expected] of Object.entries({
        union: [1, 2, 3, 4], difference: [1], intersection: [2, 3], symmetricDifference: [1, 4]
    })) {
        const call = 'a.' + method + '(b)';
        assert.equal(evaluate(call + ' instanceof Set'), true);
        assert.deepEqual(Array.from(evaluate(call)), expected);
    }
    assert.equal(evaluate('a.isDisjointFrom(b)'), false);
    assert.equal(evaluate('a.isSupersetOf(new Set([2])) && a.isSubsetOf(a.union(b))'), true);
    assert.equal(evaluate('Object.getOwnPropertyDescriptor(Set.prototype, "union").enumerable'), false);
    assert.deepEqual(Array.from(evaluate('a')), [1, 2, 3]);
});

test('较早 WebKit 缺失的数组和字符串方法不修改原值', () => {
    const evaluate = simulate(`
        for (const name of ['at', 'toSorted', 'toSpliced', 'toReversed', 'with', 'findLast', 'findLastIndex'])
            delete Array.prototype[name];
        for (const name of ['at', 'isWellFormed', 'toWellFormed']) delete String.prototype[name];
        delete Object.hasOwn;
        const a = [3, 2, 1];
    `);
    assert.deepEqual(Array.from(evaluate('a.toSorted().toReversed().with(-1, 7).toSpliced(1, 1)')), [3, 7]);
    assert.equal(evaluate('a.at(-1) === 1 && a.findLast(x => x > 1) === 2 && a.findLastIndex(x => x > 1) === 1'), true);
    assert.equal(evaluate(`Object.hasOwn(a, 0) && "ab".at(-1) === "b"`), true);
    assert.equal(evaluate('"\\uD800".isWellFormed()'), false);
    assert.equal(evaluate('"\\uD800".toWellFormed()'), '\uFFFD');
    assert.deepEqual(Array.from(evaluate('a')), [3, 2, 1]);
});

test('URL.canParse 区分相对地址、无效输入和缺少参数', () => {
    // 仅提供构造能力，保留测试进程的 URL 静态方法。
    function LegacyURL(...args) { return new URL(...args); }
    simulate('', { URL: LegacyURL });
    assert.equal(LegacyURL.canParse('/repo'), false);
    assert.equal(LegacyURL.canParse('/repo', 'https://github.com'), true);
    assert.equal(LegacyURL.canParse('https://['), false);
    assert.throws(() => LegacyURL.canParse(), { name: 'TypeError' });
});

test('合并信号只接受首次取消，清理监听，校验所有输入', () => {
    const Signal = { prototype: AbortSignal.prototype };
    simulate('', { AbortSignal: Signal, AbortController });
    const a = new AbortController();
    const b = new AbortController();
    const combined = Signal.any([a.signal, a.signal, b.signal]);
    assert.equal(getEventListeners(a.signal, 'abort').length, 1);
    b.abort('first');
    assert.equal(getEventListeners(a.signal, 'abort').length, 0);
    assert.equal(getEventListeners(b.signal, 'abort').length, 0);
    assert.equal(combined.reason, 'first');
    assert.equal(a.signal.aborted, false);
    a.abort('second');
    assert.equal(combined.reason, 'first');
    assert.equal(Signal.any([a.signal, b.signal]).reason, 'second');
    assert.equal(Signal.any([]).aborted, false);
    assert.throws(() => Signal.any([a.signal, {}]), { name: 'TypeError' });
});

test('可见性回退支持父级透明度、隐藏属性与无布局盒元素', () => {
    class Element {
        getClientRects() { return [1]; }
        getRootNode() { return {}; }
    }
    simulate('', { Element, getComputedStyle: el => el.style });
    const el = new Element();
    el.style = { visibility: 'hidden', opacity: '1' };
    el.parentElement = new Element();
    el.parentElement.style = { opacity: '0' };
    assert.equal(el.checkVisibility(), true);
    assert.equal(el.checkVisibility({ checkOpacity: true }), false);
    assert.equal(el.checkVisibility({ visibilityProperty: true }), false);
    el.getClientRects = () => [];
    assert.equal(el.checkVisibility(), false);
});

test('转换 GitHub 的宽高范围，保留尺寸单位、设备类型、配色和其他条件', () => {
    assert.equal(media.convert('screen and (width>=48rem) and (width <= calc(63.25rem - .02px))'),
        'screen and (min-width: 48rem) and (max-width: calc(63.25rem - .02px))');
    assert.equal(media.convert('(width < 768px) and (height>500px), (prefers-color-scheme: dark)'),
        '(max-width: calc(768px - .02px)) and (min-height: calc(500px + .02px)), (prefers-color-scheme: dark)');
    for (const query of ['not all', '(min-width: 48rem)', '(hover: hover)', '(orientation: portrait)']) {
        assert.equal(media.convert(query), query);
    }
});

test('原生支持范围查询时不改写 matchMedia，也不读取样式表', () => {
    const native = () => ({ matches: true });
    const evaluate = simulate('globalThis.window = globalThis', { matchMedia: native });
    assert.equal(evaluate('matchMedia'), native);
});

// 模拟旧 WebKit 已丢弃媒体条件、层叠规则和其他媒体条件仍在的情形。
function oldWebKit(sessionStorage, viewport = null) {
    class HTMLLinkElement {
        constructor(href = 'https://github.githubassets.com/assets/site.css') {
            this.href = href;
            this.crossOrigin = 'anonymous';
            this.sheet = { ownerNode: this, cssRules: [{ cssRules: [rule('not all'), rule('print')] }] };
        }
    }
    const rule = mediaText => ({ type: 4, media: { mediaText } });
    const link = new HTMLLinkElement();
    const requests = [];
    const parsed = [];
    let load;
    const evaluate = simulate('globalThis.window = globalThis', {
        HTMLLinkElement, CSSRule: { MEDIA_RULE: 4 }, sessionStorage,
        matchMedia: query => ({ media: query, matches: query === '(min-width: 0px)' }),
        document: {
            querySelector: key => key.includes('viewport') ? viewport : null,
            querySelectorAll: () => [link],
            addEventListener(type, handler, capture) {
                if (type === 'load' && capture) load = handler;
            },
            createElement: () => ({ remove() { this.removed = true; } }),
            head: { append(parser) {
                parsed.push(parser);
                const cssRules = Array.from(parser.textContent.matchAll(/@media ([^{]+){/g), m => rule(m[1]));
                parser.sheet = { cssRules };
            } }
        },
        async fetch(url, options) {
            requests.push([url, options.cache, options.redirect]);
            return {
                ok: true, headers: { get: () => 'text/css' },
                text: () => '@layer a{@media (width>=768px){.a{}}@media screen{.b{}}}'
            };
        }
    });
    return { link, requests, parsed, evaluate, add: target => load({ target }), HTMLLinkElement };
}

test('防止页面首次自动缩小，允许手动缩放，保留站点显式设置的视口参数', () => {
    const viewport = { content: 'width=device-width' };
    oldWebKit(null, viewport);
    assert.equal(viewport.content, 'width=device-width, initial-scale=1, shrink-to-fit=no');
    const explicit = 'width=device-width, initial-scale=0.8, viewport-fit=cover';
    viewport.content = explicit;
    oldWebKit(null, viewport);
    assert.equal(viewport.content, explicit);
});

test('只恢复失效的嵌套条件，动态样式表与 matchMedia 共用转换，重复执行不重复读取', async () => {
    const { link, requests, parsed, evaluate, add, HTMLLinkElement } = oldWebKit();
    const saved = evaluate('matchMedia');
    evaluate(source);
    assert.equal(evaluate('matchMedia'), saved);
    assert.equal(evaluate("matchMedia('(width<=767.98px)').media"), '(max-width: 767.98px)');
    add(link);
    const late = new HTMLLinkElement('https://github.githubassets.com/assets/more.module.css');
    add(late);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(requests, [link, late].map(item => [item.href, 'force-cache', 'error']));
    assert.equal(parsed.length, 2);
    assert.ok(parsed.every(parser => parser.media === 'not all' && parser.removed));
    for (const item of [link, late]) {
        const rules = item.sheet.cssRules[0].cssRules;
        assert.deepEqual(rules.map(r => r.media.mediaText), ['(min-width: 768px)', 'print']);
    }
});

test('跳过外部和有效样式，不覆盖已替换或解析顺序不一致的样式表', async () => {
    const { link, requests, add, HTMLLinkElement } = oldWebKit();
    const stale = link.sheet;
    link.sheet = null;
    add(new HTMLLinkElement('https://github.githubassets.com.example.org/assets/site.css'));
    add(Object.assign(new HTMLLinkElement(), { crossOrigin: null }));
    const valid = new HTMLLinkElement();
    valid.sheet.cssRules[0].cssRules.shift();
    add(valid);
    const incomplete = new HTMLLinkElement();
    incomplete.sheet.cssRules[0].cssRules.pop();
    add(incomplete);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests.length, 2);
    for (const sheet of [stale, incomplete.sheet]) {
        assert.equal(sheet.cssRules[0].cssRules[0].media.mediaText, 'not all');
    }
});

test('只按 CSS 内容哈希复用条件，更新文件自动失效，存储被禁用时仍可恢复', async () => {
    const storage = new Map();
    const { requests, add, HTMLLinkElement } = oldWebKit({
        getItem: key => storage.get(key) ?? null,
        setItem: (key, value) => storage.set(key, value)
    });
    const url = 'https://github.githubassets.com/assets/primer-1234abcd.module.css';
    add(new HTMLLinkElement(url));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(storage.size, 1);
    const next = new HTMLLinkElement(url);
    add(next);
    assert.equal(next.sheet.cssRules[0].cssRules[0].media.mediaText, '(min-width: 768px)');
    add(new HTMLLinkElement(url.replace('1234abcd', '01234567')));
    assert.equal(requests.length, 3);
    const blocked = oldWebKit();
    const link = new blocked.HTMLLinkElement(url);
    blocked.add(link);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(link.sheet.cssRules[0].cssRules[0].media.mediaText, '(min-width: 768px)');
});

// 只模拟仓库脚本用到的节点操作，保留实际写入的文字、链接和样式。
function node() {
    return {
        children: [], style: {}, dataset: {},
        append(...items) { this.children.push(...items); },
        replaceChildren(...items) { this.children = items; },
        hasChildNodes() { return this.children.length > 0; },
        get childElementCount() { return this.children.length; },
        setAttribute(key, value) { this[key] = value; },
        addEventListener(type, handler) { this[type] = handler; }
    };
}

test('非仓库代码页复用原有对话框和选项，重复注入只安装一次，保留已注册组件', () => {
    class HTMLDialogElement {
        showModal() { this.open = true; }
        close() { this.open = false; this.onclose(); }
        addEventListener(type, callback) { this['on' + type] = callback; }
    }
    const input = node();
    const empty = node();
    const items = [{ textContent: 'v1.0' }, { textContent: 'v2.0' }];
    const button = Object.assign(node(), { getAttribute: () => 'compare', parentElement: node() });
    const dialog = Object.assign(new HTMLDialogElement(), {
        id: 'compare', parentElement: button.parentElement,
        querySelector: key => key.startsWith('input') ? input : key.includes('noResults') ? empty : null,
        querySelectorAll: () => items,
        closest: () => true
    });
    const styles = [];
    const evaluate = simulate('', {
        HTMLDialogElement, HTMLScriptElement: {},
        customElements: { get: key => ['relative-time', 'clipboard-copy', 'include-fragment'].includes(key) },
        document: {
            readyState: 'complete', head: { append: style => styles.push(style) }, createElement: node,
            querySelector: key => key.includes('importmap') ? node() : key.startsWith('style') ? styles[0] : null,
            querySelectorAll: key => key.startsWith('dialog-helper') ? [button] : [],
            getElementById: id => id === dialog.id && dialog
        }
    });
    evaluate(source);
    assert.equal(styles.length, 1);
    button.click();
    assert.equal(dialog.open, true);
    assert.equal(button['aria-expanded'], 'true');
    input.value = ' V2 ';
    input.input();
    assert.deepEqual(items.map(item => item.hidden), [true, false]);
    assert.equal(empty.hidden, true);
    input.value = 'v3';
    input.input();
    assert.equal(empty.hidden, false);
    dialog.onclick({ target: { closest: selector => selector.startsWith('a[') } });
    assert.equal(dialog.open, false);
    assert.equal(button['aria-expanded'], 'false');
});

// 用打包后的脚本模拟 GitHub 已返回文件列表、模块未接管页面的情况。
function repository({ origin = 'https://github.com', pathname = '/owner/repo',
    importMap = false, mapInPage = true, active = false, loading = true, malformed = false,
    route = 'codeViewRepoRoute', ref = 'main', path = '/', entry = 'README.md', offline = false, sidebar } = {}) {
    const requests = [];
    const output = {};
    const headings = sidebar ? ['Releases', 'Used by', 'Contributors', 'Languages', 'Packages'].map(title => {
        const parent = output[title] = node();
        parent.querySelector = () => true;
        parent.remove = () => { delete output[title]; };
        return Object.assign(node(), { parentElement: parent, textContent: title });
    }) : [];
    const header = { parentElement: { dataset: {} }, replaceWith(el) { output.header = el; } };
    const row = {
        querySelector(selector) {
            if (selector.includes('filename')) return { textContent: entry, title: 'This path skips through empty directories' };
            if (selector.includes('commit-age')) return { replaceWith(el) { output.date = el.dateTime || el; } };
            return null;
        }
    };
    const root = {
        dataset: {},
        querySelector: key => loading && key.includes('loading') ? header : null,
        querySelectorAll(key) {
            if (key.includes('SplitPageLayout.Pane')) return headings;
            return key === 'tr.react-directory-row' && route !== 'codeViewBlobLayoutRoute' ? [row] : [];
        }
    };
    const payload = {
        codeViewLayoutRoute: { repo: { ownerLogin: 'owner', name: 'repo' } },
        [route]: { path, refInfo: { name: ref }, overview: sidebar ? {} : undefined }
    };
    const data = { textContent: malformed ? '{' : JSON.stringify({ payload }) };
    const app = { querySelector: key => key.includes('reactRoot') ? root : data };
    let ready;
    const context = createContext({
        location: { origin, pathname },
        HTMLScriptElement: { supports: type => importMap && type === 'importmap' },
        customElements: { get: name => name === 'react-app' ? active : true },
        document: {
            readyState: 'loading',
            addEventListener(type, callback) { if (type === 'DOMContentLoaded') ready = callback; },
            querySelector(key) {
                if (key.includes('importmap')) return mapInPage;
                return key.startsWith('react-app') ? app : null;
            },
            querySelectorAll: () => [],
            createElement: node,
            head: { append() {} }
        },
        async fetch(url, { mode, redirect }) {
            requests.push({ url, mode, redirect });
            if (offline) throw new Error('offline');
            if (url.endsWith('/_sidebar')) return { ok: true, json: sidebar };
            const latest = { oid: 'abc1234', date: '2026-10-01T01:02:03Z' };
            return { ok: true, json: () => url.includes('/latest-commit/') ? latest : {
                entries: { 'cmake/modules': latest, 'README.md': { ...latest, date: '2025-11-04T03:02:01Z' } }
            } };
        }
    });
    const inject = () => runInContext(source, context);
    inject();
    return {
        requests, output, inject,
        async finish() {
            context.document.readyState = 'interactive';
            ready?.();
            await new Promise(resolve => setImmediate(resolve));
        }
    };
}

test('支持 import map、已接管、无占位或非当前仓库的页面均不发起补充请求', async () => {
    for (const options of [{ origin: 'https://gist.github.com' }, { importMap: true },
        { mapInPage: false }, { active: true }, { loading: false }, { malformed: true },
        { pathname: '/owner/repo-2' }]) {
        const page = repository(options);
        await page.finish();
        assert.deepEqual(page.requests, [], JSON.stringify(options));
    }
});

test('等待文档就绪，只加载一次，按完整折叠目录名匹配日期并编码路径', async () => {
    const page = repository({ route: 'codeViewTreeRoute', ref: 'feature/中文', path: 'a b/#%', entry: 'cmake/modules' });
    assert.equal(page.requests.length, 0);
    await page.finish();
    page.inject();
    assert.deepEqual(page.requests, ['latest-commit', 'tree-commit-info'].map(endpoint => ({
        url: '/owner/repo/' + endpoint + '/feature/%E4%B8%AD%E6%96%87/a%20b/%23%25',
        mode: 'same-origin', redirect: 'error'
    })));
    assert.equal(page.output.date, '2026-10-01T01:02:03Z');
    assert.equal(page.output.header.className, 'gitfari-latest');
});

test('文件页只读取当前文件的提交，目录记录忽略继承属性', async () => {
    const file = repository({ route: 'codeViewBlobLayoutRoute', path: 'README.md' });
    await file.finish();
    assert.deepEqual(file.requests.map(item => item.url), ['/owner/repo/latest-commit/main/README.md']);
    const page = repository({ entry: 'constructor' });
    await page.finish();
    assert.equal(page.output.date, '—');
});

test('加载提交失败时保留历史入口，不留下永久占位条', async () => {
    const page = repository({ offline: true });
    await page.finish();
    assert.equal(page.output.header.href, '/owner/repo/commits/main');
    assert.equal(page.output.date, '—');
});

test('首页侧栏共享一次请求，恢复版本、依赖、贡献者和语言占比', async () => {
    const avatarUrl = 'https://avatars.githubusercontent.com/u/1';
    const page = repository({ sidebar: () => ({
        releases: { latestRelease: { name: 'v1.0', path: '/owner/repo/releases/tag/v1.0', publishedAt: '2026-01-02' } },
        usedBy: { dependentCount: 3, dependents: [{ ownerLogin: 'org', avatarUrl }] },
        contributors: { contributorCount: 1, contributors: [{ login: 'tester', avatarUrl }] },
        languages: { languages: [{ name: 'C++', percentage: 100, color: '#f34b7d' }] },
        packages: null
    }) });
    await page.finish();
    assert.equal(page.requests.filter(r => r.url === '/owner/repo/_sidebar').length, 1);
    const body = title => page.output[title].children[1].children;
    assert.equal(body('Releases')[0].href, '/owner/repo/releases/tag/v1.0');
    assert.equal(body('Used by')[0].children[0].href, '/owner/repo/network/dependents');
    assert.equal(body('Contributors')[0].children[0].href, '/tester');
    const [bar, legend] = body('Languages');
    assert.equal(bar.children[0].style.flexGrow, 100);
    assert.equal(legend.children[0].href, '/owner/repo/search?l=C%2B%2B');
    assert.equal(page.output.Packages, undefined);
});

test('侧栏请求失败可以重试，缺少的栏目收起，已有文件日期不受影响', async () => {
    let attempts = 0;
    const page = repository({ sidebar() {
        if (!attempts++) throw new Error('offline');
        return { releases: {}, usedBy: null, contributors: { contributorCount: 0 }, languages: null };
    } });
    await page.finish();
    const retry = page.output.Languages.children[1];
    assert.equal(retry.textContent, 'Retry');
    retry.click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(attempts, 2);
    assert.equal(page.output['Used by'], undefined);
    assert.equal(page.output.Languages, undefined);
    assert.equal(page.output.Releases.children[1].children[0], 'No releases published');
    assert.equal(page.output.date, '2025-11-04T03:02:01Z');
});
