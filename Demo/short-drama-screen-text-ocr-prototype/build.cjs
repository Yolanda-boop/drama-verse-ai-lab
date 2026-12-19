const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const repo = 'C:/工作文件/ai-drama-translation';
const runtime = 'C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1213-634-0_26.1213.634.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules';
const marker = '<!-- DV_SCREEN_TEXT_OCR_20261127 -->';
const output = path.join(root, 'index.html');
if (fs.existsSync(output) && !fs.readFileSync(output, 'utf8').includes(marker)) throw new Error('目标文件不属于本原型，拒绝覆盖。');
const assetsPath = path.join(repo, 'dist/assets');
let editorCssPath = fs.existsSync(assetsPath) ? fs.readdirSync(assetsPath).find(name => /^editor-.*\.css$/.test(name)) : null;
// 真实前端改版后构建产物可能更名；保留此原型已引用的真实编辑器样式快照。
let source = editorCssPath ? fs.readFileSync(path.join(assetsPath, editorCssPath), 'utf8') : null;
if (!source && fs.existsSync(output)) {
  source = fs.readFileSync(output, 'utf8').match(/<style>([\s\S]*?)<\/style>/)?.[1];
  const mapPath = path.join(root, 'source-map.json');
  editorCssPath = fs.existsSync(mapPath) ? path.basename(JSON.parse(fs.readFileSync(mapPath, 'utf8')).stylesheet) : 'preserved-editor.css';
}
if (!source) throw new Error('未找到真实编辑器样式或本原型既有样式快照。');
const classes = {};
for (const m of source.matchAll(/\.(_([A-Za-z][A-Za-z0-9]*)_([a-z0-9]+)_\d+)/g)) {
  if (['130bp', '6vifc', 'hlv8i', '1otq9'].includes(m[3])) classes[m[2]] = m[1];
}
const escapeScript = value => value.replace(/<\/script/gi, '<\\/script');
let html = fs.readFileSync(path.join(root, 'src/template.html'), 'utf8')
  .replace('/* REAL_EDITOR_CSS */', () => source)
  .replace('/* PROTOTYPE_CSS */', () => fs.readFileSync(path.join(root, 'src/style.css'), 'utf8'))
  .replace('/* EPISODE_CSS */', () => fs.readFileSync(path.join(root, 'src/episodes.css'), 'utf8'))
  .replace('/* ICONS */', () => {
    const iconPath = path.join(runtime, 'lucide/dist/umd/lucide.min.js');
    if (fs.existsSync(iconPath)) return escapeScript(fs.readFileSync(iconPath, 'utf8'));
    const candidates = [path.join(root, '..', 'DramaVerse_自动化生产方案', '自动化生产V1_交互Demo_20261126', 'index.html'), output];
    for (const candidate of candidates) {
      if (!fs.existsSync(candidate)) continue;
      const text = fs.readFileSync(candidate, 'utf8');
      const match = [...text.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(m => m[1].includes('lucide') && m[1].includes('createIcons'));
      if (match) return escapeScript(match[1]);
    }
    throw new Error('未找到 lucide 图标运行时，请提供依赖或保留旧版 index.html。');
  })
  .replace('/* APP */', () => escapeScript(fs.readFileSync(path.join(root, 'src/app.js'), 'utf8').replace('/* EPISODES */', () => fs.readFileSync(path.join(root, 'src/episodes.js'), 'utf8'))))
  .replace('__LOGO__', () => 'data:image/png;base64,' + fs.readFileSync(path.join(repo, 'src/assets/logo.png')).toString('base64'))
  .replace(/__C_(\w+)__/g, (_, name) => {
    if (!classes[name]) throw new Error('真实样式不存在：' + name);
    return classes[name];
  });
fs.writeFileSync(output, html);
fs.writeFileSync(path.join(root, 'source-map.json'), JSON.stringify({repo, stylesheet: 'dist/assets/' + editorCssPath, classes, generatedAt: new Date().toISOString()}, null, 2));
console.log(JSON.stringify({file: output, bytes: Buffer.byteLength(html), selfContained: true, sourceClasses: Object.keys(classes).length}));
