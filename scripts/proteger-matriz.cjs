const fs = require('node:fs/promises');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const Core = require('../src/core.js');
const Protection = require('../src/protection.js');

async function main() {
  const [sourcePath, passwordPath] = process.argv.slice(2);
  if (!sourcePath || !passwordPath) {
    throw Error('Uso: node scripts/proteger-matriz.cjs dados.json CAMINHO-EXTERNO-DA-SENHA.txt');
  }
  const dir = await fs.realpath(path.dirname(path.resolve(passwordPath)));
  const relative = path.relative(await fs.realpath(path.join(__dirname, '..')), dir);
  if (!path.isAbsolute(relative) && relative.split(path.sep)[0] !== '..') {
    throw Error('A senha deve ser gravada fora do repositório.');
  }
  const input = JSON.parse(await fs.readFile(sourcePath, 'utf8'));
  const state = Core.validateState(input.version ? input : Core.freshState(input));
  const password = randomBytes(24).toString('base64url');
  const sealed = await Protection.seal(state, password);
  const verified = await Protection.open(sealed, password);
  if (JSON.stringify(state) !== JSON.stringify(verified)) throw Error('A validação da criptografia falhou.');
  const secretFile = path.join(dir, path.basename(passwordPath));
  await fs.writeFile(secretFile, password + '\n', { flag: 'wx', mode: 0o600 });
  await fs.writeFile(path.join(__dirname, '../reference/matriz-protegida.json'), JSON.stringify(sealed) + '\n');
  console.log('Base protegida e verificada com ' + state.rows.length + ' genótipos.');
}
main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
