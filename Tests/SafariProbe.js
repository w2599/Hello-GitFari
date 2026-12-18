// 仅供 Frida 在 MobileSafari 中检查注册状态，不刷新页面，也不向 WebKit 传递回调。
const { UIApplication, WKWebView } = ObjC.classes;
let views = 0;

// 遍历当前视图树，跳过隐藏的标签页。
function visit(view) {
    if (view.isHidden() || view.alpha() === 0) return;
    if (!view.isKindOfClass_(WKWebView)) {
        const children = view.subviews();
        for (let i = 0; i < children.count(); i++) visit(children.objectAtIndex_(i));
        return;
    }

    const url = view.URL();
    if (url?.scheme()?.toString() !== 'https' || url.host()?.toString() !== 'github.com') return;
    views++;
    const scripts = view.configuration().userContentController().userScripts();
    const matches = [];
    for (let i = 0; i < scripts.count(); i++) {
        const script = scripts.objectAtIndex_(i);
        const source = script.source().toString();
        if (source.startsWith('/* HelloGitFari.GitHub */')) {
            matches.push({
                documentStart: Number(script.injectionTime()) === 0,
                mainFrameOnly: Number(script.isForMainFrameOnly()) === 1
            });
        }
    }
    console.log(JSON.stringify({ scripts: matches.length, matches }));
}

// 只输出插件状态，不记录访问路径和页面内容。
ObjC.schedule(ObjC.mainQueue, () => {
    console.log('HelloGitFari.dylib loaded:', !!Process.findModuleByName('HelloGitFari.dylib'));
    const windows = UIApplication.sharedApplication().windows();
    for (let i = 0; i < windows.count(); i++) visit(windows.objectAtIndex_(i));
    if (!views) console.log('No visible GitHub web view');
});
