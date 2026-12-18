'use strict';

const { read, element, link, button, localDate } = require('./page');

// 依赖项目的头像指向依赖列表，贡献者的头像链接到对应的个人页。
function appendAvatars(body, people, dependentsPath) {
    if (!Array.isArray(people)) return;
    const row = element('div', null, 'gitfari-avatars');
    for (const person of people.slice(0, dependentsPath ? 5 : 14)) {
        const login = person.login || person.ownerLogin;
        if (!login || !person.avatarUrl?.startsWith('https://avatars.githubusercontent.com/')) continue;
        const profile = person.profilePath?.startsWith('/apps/') ? person.profilePath : '/' + encodeURIComponent(login);
        const a = link(null, dependentsPath || profile);
        a.title = '@' + login;
        const image = element('img', null, 'avatar avatar-user');
        image.width = image.height = 32;
        image.loading = 'lazy';
        image.alt = a.title;
        image.src = person.avatarUrl;
        a.append(image);
        row.append(a);
    }
    if (row.childElementCount) body.append(row);
}

// 直接使用 GitHub 提供的占比及配色，保留按语言搜索的入口。
function appendLanguages(body, base, data) {
    if (!Array.isArray(data?.languages) || !data.languages.length) return;
    const bar = element('div', null, 'gitfari-languages');
    bar.setAttribute('aria-hidden', 'true');
    const legend = element('div', null, 'gitfari-legend');
    for (const { name, color, percentage, searchAlias } of data.languages) {
        const segment = element('span');
        segment.style.flexGrow = percentage;
        segment.style.backgroundColor = color;
        bar.append(segment);
        const item = name && !data.isFork
            ? link(null, base + '/search?l=' + encodeURIComponent(searchAlias || name))
            : element('span');
        const dot = element('span');
        dot.style.backgroundColor = color;
        item.append(dot, element('strong', name || 'Other'), ' ' + percentage + '%');
        legend.append(item);
    }
    body.append(bar, legend);
}

// 发布数量在首页数据中，最新版本和日期来自侧栏请求。
function appendRelease(body, base, latest, tags) {
    if (latest?.path?.startsWith(base + '/releases/')) {
        const name = link(latest.name, latest.path);
        name.className = 'Link--primary text-bold';
        body.append(name, ' ', element('span', 'Latest', 'Label Label--success'),
            element('br'), localDate(latest.publishedAt));
    } else if (tags) {
        body.append(link(tags + (tags === 1 ? ' tag' : ' tags'), base + '/tags'));
    } else {
        body.append('No releases published');
    }
}

// 复用原有栏目及标题，收起 GitHub 预留但没有实际数据的栏目。
function render(heading, title, base, data, releases) {
    const section = heading.parentElement;
    const body = element('div', null, 'gitfari-section');
    let path, count;
    switch (title) {
        case 'Releases':
            path = base + '/releases';
            count = releases?.releaseCount;
            appendRelease(body, base, data.releases?.latestRelease, releases?.tagCount);
            break;
        case 'Used by':
            path = base + '/network/dependents';
            count = data.usedBy?.dependentCount;
            if (count) appendAvatars(body, data.usedBy.dependents, path);
            break;
        case 'Contributors':
            path = base + '/graphs/contributors';
            count = data.contributors?.contributorCount;
            if (count) appendAvatars(body, data.contributors.contributors);
            else if (count === 0) body.append('No contributors');
            break;
        case 'Languages':
            appendLanguages(body, base, data.languages);
            break;
        case 'Packages':
        case 'Deployments': {
            const packages = title === 'Packages';
            const group = packages ? data.packages : data.deployments;
            path = packages ? group?.packagesPath : group?.deploymentsPath;
            count = packages ? group?.packageCount : group?.totalDeploymentCount;
            const items = packages ? group?.packages : group?.environments;
            for (const item of items || []) {
                const a = link(item.name, item.path);
                a.className = 'Link--primary d-block';
                body.append(a);
            }
            if (group && !items?.length) body.append('No ' + title.toLowerCase() + ' published');
            break;
        }
    }

    if (!body.hasChildNodes()) return section.remove();
    if (path) {
        const all = link(title, path);
        all.className = 'Link--primary';
        if (count) all.append(' ', element('span', count.toLocaleString(), 'Counter'));
        heading.replaceChildren(all);
    }
    section.replaceChildren(heading, body);
}

// 一次加载所有栏目，网络失败时提供重试入口，保留已显示的 About。
module.exports = function installSidebar(root, base, releases) {
    const supported = new Set(['Releases', 'Used by', 'Contributors', 'Languages', 'Packages', 'Deployments']);
    const headings = Array.from(root.querySelectorAll('[data-component="SplitPageLayout.Pane"] h2'))
        .filter(h => supported.has(h.textContent.trim()) && h.parentElement.querySelector('[data-component="SkeletonText"]'));
    if (!headings.length) return;

    async function load() {
        const data = await read(base + '/_sidebar').catch(() => null);
        if (!data) {
            const buttons = headings.map(h => {
                const retry = button('Retry', () => {
                    for (const b of buttons) b.disabled = true;
                    load();
                });
                h.parentElement.replaceChildren(h, retry);
                return retry;
            });
            return;
        }
        for (const h of headings) render(h, h.textContent.trim(), base, data, releases);
    }
    load();
};
