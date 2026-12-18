const { buildSync } = require('esbuild');
const { resolve } = require('node:path');

// 单元测试和 Theos 使用相同的浏览器脚本。
function bundle() {
    const result = buildSync({
        absWorkingDir: resolve(__dirname, '..'),
        entryPoints: ['GitHub.js'],
        platform: 'browser',
        format: 'iife',
        target: 'safari16',
        loader: { '.css': 'text' },
        banner: { js: '/* HelloGitFari.GitHub */' },
        bundle: true,
        minify: true,
        write: false
    });
    return result.outputFiles[0].text;
}

if (require.main === module) process.stdout.write(bundle());
module.exports = bundle;
