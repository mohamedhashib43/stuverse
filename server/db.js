// Pure-JavaScript SQLite adapter (sql.js). This avoids native node-gyp builds
// on Windows while keeping a real, persistent SQLite database on disk.
import initSqlJs from 'sql.js'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import bcrypt from 'bcryptjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const dbFile = path.join(__dirname, 'stuverse.db')
const wasmDir = path.dirname(fileURLToPath(import.meta.resolve('sql.js')))
const SQL = await initSqlJs({ locateFile: file => path.join(wasmDir, file) })
const raw = new SQL.Database(fs.existsSync(dbFile) ? new Uint8Array(fs.readFileSync(dbFile)) : undefined)
raw.run('PRAGMA foreign_keys = ON')

function persist() { fs.writeFileSync(dbFile, Buffer.from(raw.export())) }
const db = {
  exec(sql) { raw.exec(sql); persist() },
  pragma(sql) { raw.run(`PRAGMA ${sql}`) },
  prepare(sql) {
    return {
      get(...params) {
        const stmt = raw.prepare(sql)
        try { stmt.bind(params); return stmt.step() ? stmt.getAsObject() : undefined }
        finally { stmt.free() }
      },
      all(...params) {
        const stmt = raw.prepare(sql), rows = []
        try { stmt.bind(params); while (stmt.step()) rows.push(stmt.getAsObject()); return rows }
        finally { stmt.free() }
      },
      run(...params) {
        raw.run(sql, params)
        const changes = raw.getRowsModified()
        const row = raw.exec('SELECT last_insert_rowid() AS id')
        persist()
        return { changes, lastInsertRowid: row[0]?.values[0]?.[0] ?? 0 }
      }
    }
  }
}

db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
 password TEXT NOT NULL, course TEXT DEFAULT 'Computer Science', year TEXT DEFAULT '2nd Year',
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS tasks (
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title TEXT NOT NULL, subject TEXT DEFAULT 'General', due_date TEXT, priority TEXT DEFAULT 'Medium',
 completed INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS courses (
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 name TEXT NOT NULL, code TEXT DEFAULT '', attendance INTEGER DEFAULT 80, color TEXT DEFAULT '#8b5cf6'
);
CREATE TABLE IF NOT EXISTS notes (
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title TEXT NOT NULL, body TEXT DEFAULT '', tag TEXT DEFAULT 'General', updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS habits (
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title TEXT NOT NULL, emoji TEXT DEFAULT '✨', streak INTEGER DEFAULT 0, checked_today INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS focus_sessions (
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 minutes INTEGER NOT NULL, subject TEXT DEFAULT 'Deep work', created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`)

export function seedUser(userId) {
 const count = db.prepare('SELECT COUNT(*) AS n FROM courses WHERE user_id=?').get(userId).n
 if (count) return
 const courses = [
  ['Human Computer Interaction','CS204',92,'#8b5cf6'], ['Data Structures','CS202',84,'#ff8b6a'],
  ['Database Systems','CS206',76,'#39b9ad'], ['Discrete Mathematics','MA201',88,'#f5b942']
 ]
 const insertCourse = db.prepare('INSERT INTO courses(user_id,name,code,attendance,color) VALUES(?,?,?,?,?)')
 courses.forEach(c => insertCourse.run(userId,...c))
 const tasks = [
  ['Finish HCI wireframes','Human Computer Interaction',new Date(Date.now()+86400000).toISOString().slice(0,10),'High',0],
  ['Revise tree traversals','Data Structures',new Date(Date.now()+2*86400000).toISOString().slice(0,10),'Medium',0],
  ['Submit SQL assignment','Database Systems',new Date(Date.now()+3*86400000).toISOString().slice(0,10),'High',1],
  ['Read chapter 5','Discrete Mathematics',new Date(Date.now()+4*86400000).toISOString().slice(0,10),'Low',0]
 ]
 const it = db.prepare('INSERT INTO tasks(user_id,title,subject,due_date,priority,completed) VALUES(?,?,?,?,?,?)')
 tasks.forEach(t=>it.run(userId,...t))
 const notes = [
  ['HCI — Design principles','Consistency, feedback, affordance, visibility and error prevention. Keep interfaces clear and forgiving.','Class notes'],
  ['DSA — Tree traversal','Inorder: left, root, right. Preorder: root, left, right. Postorder: left, right, root.','Revision'],
  ['Project ideas','Build a student-focused productivity tool with small delightful interactions.','Ideas']
 ]
 const ni = db.prepare('INSERT INTO notes(user_id,title,body,tag) VALUES(?,?,?,?)')
 notes.forEach(n=>ni.run(userId,...n))
 const habits = [['Read 10 pages','📚',5,0],['Morning stretch','🧘',3,0],['Practice coding','💻',8,0]]
 const hi = db.prepare('INSERT INTO habits(user_id,title,emoji,streak,checked_today) VALUES(?,?,?,?,?)')
 habits.forEach(h=>hi.run(userId,...h))
}
export default db
