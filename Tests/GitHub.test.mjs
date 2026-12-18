import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import bundle from '../Scripts/bundle.cjs';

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
