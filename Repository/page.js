'use strict';

// 保留分支名、目录名中的路径分隔符。
function encodePath(path) {
    return path.split('/').map(encodeURIComponent).join('/');
}

// 复用当前页面的同源只读请求，不跨站跳转。
async function read(path) {
    const response = await fetch(path, {
        mode: 'same-origin', redirect: 'error', headers: { Accept: 'application/json' }
    });
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
}

// 复用 GitHub 的样式，页面文本不作为 HTML 插入。
function element(tag, text, classes) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (classes) el.className = classes;
    return el;
}

// 只给站内路径创建链接，其他值保留为纯文本。
function link(text, path) {
    if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || path.includes('\\')) {
        return element('span', text);
    }
    const a = element('a', text, 'Link--secondary');
    a.href = path;
    return a;
}

// 解析 GitHub 返回的展示片段，只读取文字和路径，不挂载返回的节点。
function fragment(html) {
    const template = document.createElement('template');
    template.innerHTML = html;
    return template.content;
}

// 按设备本地时区显示日期，精确时间保留在标题中。
const dateFormat = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' });

function localDate(date) {
    const time = element('time');
    const value = new Date(date);
    if (!date || !Number.isFinite(value.getTime())) return '—';
    time.dateTime = date;
    time.title = value.toLocaleString();
    time.textContent = dateFormat.format(value);
    return time;
}

function button(label, action) {
    const control = element('button', label, 'btn');
    control.type = 'button';
    control.addEventListener('click', action);
    return control;
}

module.exports = { encodePath, read, element, link, button, fragment, localDate };
