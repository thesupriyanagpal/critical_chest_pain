const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const read = name => fs.readFileSync(path.join(root, 'src', name), 'utf8');
const favicon = path.join(root, 'favicon.ico');
const html = read('index.template.html')
  .replace(/src="(assets\/paper\/figure-\d+\.jpg)"/g, (_, asset) => {
    const image = fs.readFileSync(path.join(root, asset)).toString('base64');
    return `src="data:image/jpeg;base64,${image}"`;
  })
  .replace('/* PROJECT_CSS */', () => read('style.css'))
  .replace('/* PROJECT_MODEL */', () => read('model.js'))
  .replace('/* PROJECT_APP */', () => read('app.js'));

const output = path.resolve(root, process.argv[2] ?? 'index.html');
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, html);
const outputIcon = path.join(path.dirname(output), 'favicon.ico');
if (outputIcon !== favicon) fs.copyFileSync(favicon, outputIcon);
