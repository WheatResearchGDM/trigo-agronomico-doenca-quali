import fs from 'node:fs/promises';
const original = await fs.readFile('reference/matriz-performance-genetica-original.html', 'utf8');
const initial = original.match(/<script id="initial-data" type="application\/json">([\s\S]*?)<\/script>/)[1];
await fs.writeFile('reference/legacy-data.json', JSON.stringify(JSON.parse(initial), null, 2));
await fs.writeFile('src/font.css', original.match(/@font-face\{[^}]+\}/)[0]);
await fs.writeFile('vendor/Montserrat-OFL.txt', original.match(/<script type="text\/plain" id="montserrat-license">([\s\S]*?)<\/script>/)[1]);
const files = [
  ['https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js','vendor/sheetjs-0.20.3.min.js'],
  ['https://cdn.sheetjs.com/xlsx-0.20.3/package/LICENSE','vendor/SheetJS-LICENSE.txt'],
  ['https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js','vendor/xlsx-js-style-1.2.0.js'],
  ['https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/LICENSE','vendor/xlsx-js-style-LICENSE.txt']
];
for (const [url,path] of files) {
  const response = await fetch(url);
  if (!response.ok) throw Error(`${response.status}: ${url}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  await fs.writeFile(path,buffer);
  console.log(path, buffer.length);
}
