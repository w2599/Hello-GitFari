#import <WebKit/WebKit.h>

// 在页面脚本之前补齐接口，仅处理主文档。
static WKUserScript *HGFCompatibilityScript(void) {
    static WKUserScript *script;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        static const unsigned char bytes[] = {
#include ".theos/GitHub.inc"
        };
        NSString *source = [[NSString alloc] initWithBytes:bytes
                                                  length:sizeof(bytes)
                                                encoding:NSUTF8StringEncoding];
        script = [[WKUserScript alloc] initWithSource:source
                                       injectionTime:WKUserScriptInjectionTimeAtDocumentStart
                                    forMainFrameOnly:YES];
    });
    return script;
}

%group HGFCompatibility
%hook WKWebView

// 同一个内容控制器可供多个标签页共用，避免重复注册。
- (instancetype)initWithFrame:(CGRect)frame configuration:(WKWebViewConfiguration *)configuration {
    WKUserContentController *controller = configuration.userContentController;
    WKUserScript *script = HGFCompatibilityScript();
    if (![controller.userScripts containsObject:script]) {
        [controller addUserScript:script];
    }
    return %orig;
}

%end
%end

// iOS 17.4 起 WebKit 已提供原生实现。
%ctor {
    if (@available(iOS 17.4, *)) {
        return;
    }
    %init(HGFCompatibility);
}
