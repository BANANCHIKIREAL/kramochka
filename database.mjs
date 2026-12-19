import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.',import.meta.url))
const filename = process.env.KRAM_DB || join(root, 'data', 'kramochka.sqlite')

export function openDatabase() {
  if (filename !== ':memory:') mkdirSync(dirname(filename), {recursive: true})
  const db = new DatabaseSync(filename)
  db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;')
  if (filename !== ':memory:') db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;')
  db.exec(readFileSync(join(root,'schema.sql'),'utf8'))
  return db
}

function checkDatabase(path) {
  if (!existsSync(path)) throw Error('Файл базы отсутствует. Сначала выполните npm run db:init')
  const db = new DatabaseSync(path, {readOnly:true})
  try {
    const checks = db.prepare('PRAGMA integrity_check').all()
    const foreignKeys = db.prepare('PRAGMA foreign_key_check').all()
    if (checks.length!==1 || checks[0].integrity_check!=='ok' || foreignKeys.length)
      throw Error('Не пройдена проверка целостности или внешних ключей')
    for (const table of ['users','sessions','google_accounts','listings','pictures','favorites','messages','notices','reviews','attributes'])
      db.prepare('SELECT 1 FROM '+table+' LIMIT 0').all()
    console.log('SQLite: целостность, внешние ключи и таблицы в порядке.')
  } finally { db.close() }
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  switch (process.argv[2]) {
    case 'init':
      openDatabase().close()
      checkDatabase(filename)
      break
    case 'check':
      checkDatabase(filename)
      break
    case 'backup': {
      checkDatabase(filename)
      const folder=join(dirname(filename),'backups')
      mkdirSync(folder,{recursive:true})
      const dest=join(folder,'kramochka-'+new Date().toISOString().replace(/[:.]/g,'-')+'.sqlite')
      const db=new DatabaseSync(filename)
      try { db.prepare('VACUUM INTO ?').run(dest) } finally { db.close() }
      checkDatabase(dest)
      console.log('Резервная копия сохранена в',dest)
      break
    }
    default: throw Error('Используйте init, check или backup')
  }
}
