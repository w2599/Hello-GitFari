'use strict';

// 只筛选由站点一次性提供的选项，保留原链接和当前选项标记。
function installFilter(dialog) {
    const field = dialog.querySelector('input[data-target~="select-panel.filterInputTextField"]');
    if (!field) return;
    const empty = dialog.querySelector('[data-target="select-panel.noResults"]');
    function filter() {
        const options = dialog.querySelectorAll('[role="listbox"] li:has(a[role="option"])');
        if (!options.length) return;
        const term = field.value.trim().toLowerCase();
        let found = false;
        for (const item of options) {
            item.hidden = !item.textContent.toLowerCase().includes(term);
            if (!item.hidden) found = true;
        }
        if (empty) empty.hidden = found;
    }
    field.addEventListener('input', filter);
    dialog.querySelector('include-fragment')?.addEventListener('include-fragment-replaced', filter, { once: true });
}

// 使用原页面配对的按钮和原生对话框，内容按需交给 include-fragment 加载。
function installDialogs() {
    for (const button of document.querySelectorAll('dialog-helper > button[aria-haspopup="dialog"][aria-controls]')) {
        const dialog = document.getElementById(button.getAttribute('aria-controls'));
        if (!(dialog instanceof HTMLDialogElement) || dialog.parentElement !== button.parentElement) continue;
        if (dialog.closest('select-panel[data-fetch-strategy="eventually_local"]')) installFilter(dialog);
        button.addEventListener('click', () => {
            if (dialog.open) return;
            dialog.showModal();
            button.setAttribute('aria-expanded', 'true');
        });
        dialog.addEventListener('close', () => button.setAttribute('aria-expanded', 'false'));
        dialog.addEventListener('click', event => {
            if (event.target.closest('a[href]') ||
                event.target.closest('[data-close-dialog-id]')?.dataset.closeDialogId === dialog.id) dialog.close();
        });
    }
}

// 使用 GitHub 自己的组件处理时间、剪贴板和按需加载，保留已成功注册的实现。
function installElements() {
    if (!customElements.get('relative-time')) require('@github/relative-time-element');
    if (!customElements.get('clipboard-copy')) require('@github/clipboard-copy-element');
    if (!customElements.get('dialog-helper') && !customElements.get('select-panel')) installDialogs();
    if (customElements.get('include-fragment')) return;
    const { IncludeFragmentElement } = require('@github/include-fragment-element/include-fragment');
    class GitHubFragment extends IncludeFragmentElement {
        // 仅允许原站片段，不接受跳转或第三方来源。
        fetch(request) {
            return fetch(request, { mode: 'same-origin', redirect: 'error' });
        }
    }
    GitHubFragment.define();

    // 截断的附件列表在点击后才把完整片段地址交给组件。失败时可原地重试。
    document.addEventListener('click', event => {
        const more = event.target.closest('button.js-release-asset-untruncate-btn');
        const fragment = more?.closest('include-fragment[data-deferred-src]');
        if (!fragment || more.disabled) return;
        more.disabled = true;
        fragment.addEventListener('error', () => { more.disabled = false; }, { once: true });
        if (fragment.src) fragment.refetch();
        else fragment.src = fragment.dataset.deferredSrc;
    });
}

module.exports = installElements;
