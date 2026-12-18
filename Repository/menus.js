'use strict';

const { encodePath, read, element, link, button, fragment } = require('./page');

// 使用系统对话框处理焦点、返回键和模态交互，关闭后移除临时内容。
function menu(anchor, title) {
    const dialog = element('dialog', null, 'Box p-3');
    dialog.dataset.gitfariMenu = '';
    dialog.setAttribute('aria-label', title);
    const heading = element('div', null, 'd-flex flex-items-center flex-justify-between mb-3');
    const close = button('×', () => dialog.close());
    close.setAttribute('aria-label', 'Close');
    heading.append(element('strong', title), close);
    dialog.append(heading);
    dialog.addEventListener('close', () => {
        anchor.setAttribute('aria-expanded', 'false');
        dialog.remove();
        anchor.focus({ preventScroll: true });
    });
    dialog.addEventListener('click', event => {
        // 选中分支或标签后先收起菜单，避免后退时恢复旧弹窗。
        if (event.target.closest('a[href]')) return dialog.close();
        if (event.target !== dialog) return;
        const box = dialog.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right ||
            event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
    anchor.setAttribute('aria-expanded', 'true');
    document.body.append(dialog);
    return dialog;
}

// 标签页以 HTML 片段返回，提取压缩包路径里的完整标签名，保留含斜杠的标签。
function tagsPage(base, payload) {
    const content = fragment(payload['tagsIndexRoute.Results'].value);
    const prefix = base + '/archive/refs/tags/';
    const names = new Set();
    for (const anchor of content.querySelectorAll('a[href]')) {
        const href = anchor.getAttribute('href');
        if (href.startsWith(prefix) && href.endsWith('.zip')) {
            names.add(decodeURIComponent(href.slice(prefix.length, -4)));
        }
    }
    const next = content.querySelector('.pagination a[href*="?after="]')?.getAttribute('href');
    return { names, next: next?.startsWith(base + '/tags?after=') ? next : null };
}

// 各页按需请求，切换标签时换用独立的列表，旧请求不会覆盖新列表。
function showRefs(anchor, base, current, path, blob) {
    const dialog = menu(anchor, 'Switch branches/tags');
    const tabs = element('div', null, 'd-flex gap-2 mb-2');
    const panel = element('div', null, 'gitfari-refs');
    dialog.append(tabs, panel);

    function select(tags) {
        branches.setAttribute('aria-pressed', String(!tags));
        releases.setAttribute('aria-pressed', String(tags));
        branches.classList.toggle('btn-primary', !tags);
        releases.classList.toggle('btn-primary', tags);
        const list = element('div');
        const more = button('Load more', load);
        let url = base + (tags ? '/tags' : '/branches/all');
        const all = link(tags ? 'View all tags' : 'View all branches', url);
        all.className = 'd-block mt-2 p-2';
        panel.replaceChildren(list, more, all);
        panel.scrollTop = 0;
        async function load() {
            more.disabled = true;
            more.textContent = 'Loading…';
            try {
                const { payload } = await read(url);
                const { names, next } = tags ? tagsPage(base, payload) : {
                    names: payload.branches.map(branch => branch.name),
                    next: payload.has_more ? base + '/branches/all?page=' + (payload.current_page + 1) : null
                };
                for (const name of names) {
                    const href = base + (blob ? '/blob/' : '/tree/') + encodePath(name) + path;
                    const item = link(name, href);
                    item.className = 'd-block py-2 border-bottom Link--primary';
                    if (name === current.name && (current.refType === 'tag') === tags) {
                        item.setAttribute('aria-current', 'true');
                        item.classList.add('text-bold');
                    }
                    list.append(item);
                }
                if (!list.childElementCount) list.textContent = tags ? 'No tags' : 'No branches';
                url = next;
                if (!url) more.remove();
                more.textContent = 'Load more';
            } catch {
                more.textContent = 'Retry';
            } finally {
                more.disabled = false;
            }
        }
        load();
    }
    const branches = button('Branches', () => select(false));
    const releases = button('Tags', () => select(true));
    tabs.append(branches, releases);
    select(current.refType === 'tag');
    dialog.showModal();
}

// 克隆地址和 ZIP 地址取自当前页面，复制失败时保留选中状态供手动复制。
function showCode(anchor, local, base) {
    const address = local.protocolInfo?.httpUrl;
    const zip = local.platformInfo?.zipballUrl;
    const hasZip = zip?.startsWith(base + '/archive/');
    if (!address && !hasZip) return;
    const dialog = menu(anchor, 'Code');
    if (address) {
        const input = element('input', null, 'form-control input-block');
        input.readOnly = true;
        input.value = address;
        input.setAttribute('aria-label', 'HTTPS');
        input.addEventListener('click', () => input.select());
        const copy = button('Copy', async () => {
            try {
                await navigator.clipboard.writeText(address);
                copy.textContent = 'Copied!';
            } catch {
                input.focus();
                input.select();
                input.setSelectionRange(0, input.value.length);
            }
        });
        const row = element('div', null, 'd-flex gap-2 mt-2');
        row.append(input, copy);
        dialog.append('HTTPS', row);
    }
    if (hasZip) {
        const a = link('Download ZIP', zip);
        a.className = 'btn btn-primary d-block mt-3';
        dialog.append(a);
    }
    dialog.showModal();
}

// 使用已有按钮，兼顾窄屏和滚动后的固定工具栏。
function installMenus(root, base, route, path, blob) {
    for (const anchor of root.querySelectorAll('button[data-telemetry-action="code_view.ref_selector.open"]')) {
        anchor.addEventListener('click', () => showRefs(anchor, base, route.refInfo, path, blob));
    }
    const local = route.overview?.codeButton?.local;
    if (!local) return;
    for (const anchor of root.querySelectorAll('button[data-variant="primary"][aria-haspopup]')) {
        if (anchor.textContent.trim() === 'Code') {
            anchor.addEventListener('click', () => showCode(anchor, local, base));
        }
    }
}

module.exports = installMenus;
