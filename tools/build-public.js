/* 发布构建：只读 src/，绝不读 local-only/ -> .build/public/（产物名 MikukaraOK） */
require('./build-common').run('public', process.argv.slice(2)).catch(e => {
  console.error(e);
  process.exit(1);
});
