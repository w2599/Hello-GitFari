'use strict';

// 复用全站导航的原有按钮、展开项和链接，兼容切换页面后生成的新文档。
function installHeader() {
    const header = document.querySelector('header[data-marketing-header]');
    const toggle = header?.querySelector('[data-telemetry-action="global.marketing_header.toggle_menu"]');
    const menu = header?.querySelector('[class^="menu__"]');
    if (!menu || !toggle || toggle.getAttribute('aria-expanded') !== 'false') return;
    const expand = open => {
        toggle.setAttribute('aria-expanded', String(open));
        menu.dataset.gitfariExpanded = String(open);
    };
    expand(false);
    toggle.addEventListener('click', () => expand(menu.dataset.gitfariExpanded !== 'true'));
    header.querySelector('[data-telemetry-action="global.marketing_header.close_menu"]')
        ?.addEventListener('click', () => expand(false));
    const panels = menu.querySelectorAll('button[aria-controls][aria-expanded]');
    for (const button of panels) {
        button.addEventListener('click', () => {
            const open = button.getAttribute('aria-expanded') !== 'true';
            for (const item of panels) {
                item.setAttribute('aria-expanded', String(open && item === button));
                item.parentElement.classList.toggle('open', open && item === button);
            }
        });
    }
    header.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            expand(false);
            toggle.focus();
        }
    });
}

// GitHub 只在 React 启动后生成窄屏侧栏入口。移动原有侧栏，避免复制链接或重复 ID。
function installSidebar(layout) {
    const sidebar = layout.querySelector(':scope > aside[id][data-expanded]');
    if (!sidebar) return;
    let trigger = layout.querySelector('button[data-telemetry-action="dashboard.sidebar.open_list_dialog"]');
    if (!trigger) {
        const title = layout.querySelector('[data-component="TitleArea"]');
        if (!title) return;
        trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'gitfari-sidebar-button btn btn-invisible';
        trigger.setAttribute('aria-label', sidebar.getAttribute('aria-label') || 'Open sidebar');
        title.prepend(trigger);
    }
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', sidebar.id);
    trigger.addEventListener('click', () => {
        const dialog = document.createElement('dialog');
        dialog.className = 'gitfari-navigation';
        dialog.setAttribute('aria-label', sidebar.getAttribute('aria-label') || 'Navigation');
        const position = document.createComment('');
        sidebar.replaceWith(position);
        dialog.append(sidebar);
        document.body.append(dialog);
        dialog.addEventListener('click', event => {
            if (event.target === dialog || event.target.closest('a[href],[data-telemetry-action="shared.sidebar.toggle"]')) {
                dialog.close();
            }
        });
        dialog.addEventListener('close', () => {
            position.replaceWith(sidebar);
            dialog.remove();
        });
        dialog.showModal();
    });
}

module.exports = function installNavigation() {
    const style = document.createElement('style');
    style.dataset.gitfariNavigation = '';
    style.textContent = require('./navigation.css');
    document.head.append(style);
    if (!customElements.get('react-partial')) installHeader();
    for (const layout of document.querySelectorAll('[data-component="PageLayout"][data-has-sidebar="true"]')) {
        installSidebar(layout);
    }
};
