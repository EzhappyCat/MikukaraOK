/* 本地构建：src/ + local-only/ -> .build/local/（产物名保持 MikuKara，userData 路径不变） */
require('./build-common').run('local', process.argv.slice(2)).catch(e => {
  console.error(e);
  process.exit(1);
});
