'use strict';

// GitHub 的站内跳转会复用当前文档，按来源匹配，其他网站不初始化任何模块。
if (location.origin === 'https://github.com') {
    install(Promise, 'withResolvers', () => ({
        // 使用调用方的构造器，保留 Promise 子类。
        withResolvers() {
            let resolve, reject;
            const promise = new this((onResolve, onReject) => {
                if (resolve !== undefined || reject !== undefined) {
                    throw new TypeError('Promise executor already called');
                }
                resolve = onResolve;
                reject = onReject;
            });
            if (typeof resolve !== 'function' || typeof reject !== 'function') {
                throw new TypeError('Invalid Promise constructor');
            }
            return { promise, resolve, reject };
        }
    }).withResolvers);

    // 只引入缺失的方法，不替换原生的 Array、Map、Set 等构造器。
    install(Object, 'hasOwn', () => require('core-js-pure/es/object/has-own'));
    install(Object, 'groupBy', () => require('core-js-pure/es/object/group-by'));
    install(Map, 'groupBy', () => {
        const group = require('core-js-pure/es/map/group-by');
        // 将隔离版库的集合转回页面原生 Map。
        return function groupBy(items, callback) {
            return new Map(group(items, callback));
        };
    });
    install(String.prototype, 'at', () => require('core-js-pure/es/string/virtual/at'));
    install(String.prototype, 'isWellFormed', () => require('core-js-pure/es/string/virtual/is-well-formed'));
    install(String.prototype, 'toWellFormed', () => require('core-js-pure/es/string/virtual/to-well-formed'));
    install(Array.prototype, 'at', () => require('core-js-pure/es/array/virtual/at'));
    install(Array.prototype, 'findLast', () => require('core-js-pure/es/array/virtual/find-last'));
    install(Array.prototype, 'findLastIndex', () => require('core-js-pure/es/array/virtual/find-last-index'));
    install(Array.prototype, 'toReversed', () => require('core-js-pure/es/array/virtual/to-reversed'));
    install(Array.prototype, 'toSorted', () => require('core-js-pure/es/array/virtual/to-sorted'));
    install(Array.prototype, 'toSpliced', () => require('core-js-pure/es/array/virtual/to-spliced'));
    install(Array.prototype, 'with', () => require('core-js-pure/es/array/virtual/with'));

    setMethod('union', () => require('core-js-pure/es/set/union'));
    setMethod('intersection', () => require('core-js-pure/es/set/intersection'));
    setMethod('difference', () => require('core-js-pure/es/set/difference'));
    setMethod('symmetricDifference', () => require('core-js-pure/es/set/symmetric-difference'));
    setMethod('isSubsetOf', () => require('core-js-pure/es/set/is-subset-of'));
    setMethod('isSupersetOf', () => require('core-js-pure/es/set/is-superset-of'));
    setMethod('isDisjointFrom', () => require('core-js-pure/es/set/is-disjoint-from'));

    require('./WebKit.js')(install);
}

// 按能力加载，保留已有实现和原生方法的属性特征。
function install(target, name, load) {
    if (name in target) return;
    Object.defineProperty(target, name, { value: load(), writable: true, configurable: true });
}

// 将集合运算转为原型方法，保持布尔结果和页面原生 Set 类型。
function setMethod(name, load) {
    install(Set.prototype, name, () => {
        const operation = load();
        return {
            [name](other) {
                const result = operation(this, other);
                return typeof result === 'boolean' ? result : new Set(result);
            }
        }[name];
    });
}
