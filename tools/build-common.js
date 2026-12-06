/* 构建公共逻辑：src/ 是唯一源码，local 与 public 只差"是否注入 local-only"。 */
const fs = require('fs');
const path = require('path');
const asar = require('@electron/asar');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const LOCAL_ONLY = path.join(ROOT, 'local-only');
// BUILD_TAG：给输出目录加后缀，便于在被占用的旧目录旁干净重建（如 .build/public-fix1）。
const OUT = path.join(ROOT, '.build' + (process.env.BUILD_TAG ? '-' + process.env.BUILD_TAG : ''));

function stage(mode) {
  const target = path.join(OUT, mode, 'app');
  fs.rmSync(target, { recursive: true, force: true });
  fs.mkdirSync(target, { recursive: true });
  fs.cpSync(SRC, target, { recursive: true });

  if (mode === 'local' && fs.existsSync(LOCAL_ONLY)) {
    let injected = 0;
    for (const name of fs.readdirSync(LOCAL_ONLY)) {
      if (name.startsWith('.') || /^README(\.|$)/i.test(name)) continue;
      fs.cpSync(path.join(LOCAL_ONLY, name), path.join(target, name), { recursive: true });
      injected++;
    }
    console.log(`[stage] local-only 注入 ${injected} 项`);
  }

  const pkgPath = path.join(target, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  if (mode === 'public') {
    pkg.build.appId = 'com.mikukara.ok';
    pkg.build.productName = 'MikukaraOK';
    pkg.build.win.target = 'portable';
    pkg.build.win.artifactName = 'MikukaraOK-${version}-portable.exe';
    pkg.build.portable = { artifactName: 'MikukaraOK-${version}-portable.exe' };
  }
  const outDir = path.join(OUT, mode, 'dist');
  pkg.build.directories.output = path.relative(target, outDir).split(path.sep).join('/');
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');

  console.log(`[stage] ${mode} <- src/  (${fs.readdirSync(target).join(', ')})`);
  return { target, outDir };
}

async function buildAsar(mode, target, outDir) {
  const asarPath = path.join(outDir, 'win-unpacked', 'resources', 'app.asar');
  fs.mkdirSync(path.dirname(asarPath), { recursive: true });
  // @electron/asar v3: createPackage(src, dest) 返回 Promise，不是回调接口。
  await asar.createPackage(target, asarPath);
  const size = fs.statSync(asarPath).size;
  console.log(`[asar] ${asarPath}  size=${size}`);
  return asarPath;
}

function packageExe(mode, target, outDir, shell) {
  if (shell) {
    const unpacked = path.join(outDir, 'win-unpacked');
    fs.cpSync(shell, unpacked, {
      recursive: true,
      filter: src => path.basename(src) !== 'app.asar'
    });
    console.log(`[exe] 复用外壳 ${shell} -> ${unpacked}（app.asar 已保留为本次新构建）`);
    return;
  }
  const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const r = spawnSync(npx, ['electron-builder', '--win', 'portable', '--x64'], {
    cwd: target, stdio: 'inherit', shell: process.platform === 'win32'
  });
  if (r.status !== 0) throw new Error(`electron-builder 失败，退出码 ${r.status}`);
}

async function run(mode, args) {
  const asarOnly = args.includes('--asar-only');
  const shellArg = args.find(a => a.startsWith('--shell='));
  const shell = shellArg ? path.resolve(shellArg.slice('--shell='.length)) : null;
  const { target, outDir } = stage(mode);
  await buildAsar(mode, target, outDir);
  if (asarOnly) {
    console.log('[done] --asar-only：未生成 EXE');
    return;
  }
  packageExe(mode, target, outDir, shell);
  console.log(`[done] ${mode} 构建完成：${outDir}`);
}

module.exports = { ROOT, SRC, LOCAL_ONLY, OUT, run };
