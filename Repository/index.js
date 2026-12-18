'use strict';

const { encodePath, read, element, link, fragment, localDate } = require('./page');
const installMenus = require('./menus');
const installSidebar = require('./sidebar');

// 只接收当前仓库的代码页数据，忽略错误页、其他应用和重复注入。
module.exports = function installRepository() {
    const app = document.querySelector('react-app[app-name="code-view"][data-ssr="true"]');
    const root = app?.querySelector('[data-target="react-app.reactRoot"]');
    if (!root || root.dataset.gitfari) return;
    const header = root.querySelector('[data-testid="loading"].Skeleton');
    if (!header) return;
    let payload;
    try {
        payload = JSON.parse(app.querySelector('script[data-target="react-app.embeddedData"]').textContent).payload;
    } catch {
        return;
    }
    const repo = payload?.codeViewLayoutRoute?.repo;
    const route = payload?.codeViewRepoRoute || payload?.codeViewTreeRoute || payload?.codeViewBlobLayoutRoute;
    if (!repo?.ownerLogin || !repo.name || repo.isEmpty || !route?.refInfo?.name) return;
    const base = '/' + encodeURIComponent(repo.ownerLogin) + '/' + encodeURIComponent(repo.name);
    if (!(location.pathname + '/').toLowerCase().startsWith(base.toLowerCase() + '/')) return;
    const path = route.path && route.path !== '/' ? '/' + encodePath(route.path) : '';
    const suffix = '/' + encodePath(route.refInfo.name) + path;
    root.dataset.gitfari = 'repository';
    document.head.append(element('style', require('./layout.css')));
    installMenus(root, base, route, path, !!payload.codeViewBlobLayoutRoute);
    installCommits(root, header, base, suffix, route.tree?.showBranchInfobar);
    if (route.overview) {
        const sidebar = route.overview.sidebarAboutData || payload.sidebarAbout;
        installSidebar(root, base, sidebar?.sections?.releases);
    }
};

function commitLink(base, commit) {
    const html = commit.shortMessageHtmlLink?.value || commit.shortMessageHtmlLink;
    const text = typeof html === 'string' && fragment(html).textContent.trim();
    const a = link(text || commit.oid.slice(0, 7), base + '/commit/' + encodeURIComponent(commit.oid));
    a.title = a.textContent;
    return a;
}

// 三块数据独立加载，目录按完整文件名匹配，避免排序、折叠目录或父级行造成错位。
function installCommits(root, header, base, suffix, compare) {
    header.parentElement.dataset.gitfariHeader = '';
    read(base + '/latest-commit' + suffix).then(commit => {
        const author = commit.author?.displayName || commit.author?.login || commit.oid.slice(0, 7);
        const info = element('div', null, 'gitfari-latest');
        const by = element('div');
        by.append(element('strong', author), ' · ', localDate(commit.date));
        info.append(by, commitLink(base, commit));
        header.replaceWith(info);
    }).catch(() => header.replaceWith(link('History', base + '/commits' + suffix)));

    const rows = root.querySelectorAll('tr.react-directory-row');
    if (rows.length) {
        read(base + '/tree-commit-info' + suffix).catch(() => null).then(result => {
            const entries = result?.entries || {};
            for (const row of rows) {
                // 折叠目录的 title 是提示语，完整目录名在链接的多个子节点里。
                const name = row.querySelector('.react-directory-filename-cell a')?.textContent;
                const commit = name && Object.hasOwn(entries, name) && entries[name];
                const age = row.querySelector('.react-directory-commit-age .Skeleton');
                const title = row.querySelector('.react-directory-row-commit-cell .Skeleton');
                if (commit?.date && typeof commit.oid === 'string' && commit.oid) {
                    age?.replaceWith(localDate(commit.date));
                    title?.replaceWith(commitLink(base, commit));
                } else {
                    age?.replaceWith('—');
                    title?.remove();
                }
            }
        });
    }
    const bar = root.querySelector('[data-testid="branch-info-bar"]');
    if (bar && compare) {
        read(base + '/branch-infobar' + suffix).then(({ refComparison }) => {
            if (!refComparison) return bar.remove();
            const { ahead, behind, baseBranch, baseBranchRange, currentRef } = refComparison;
            const range = encodePath(baseBranchRange || baseBranch) + '...' + encodePath(currentRef);
            bar.replaceChildren(link(ahead + ' ahead, ' + behind + ' behind ' + baseBranch, base + '/compare/' + range));
        }).catch(() => bar.remove());
    }
}
