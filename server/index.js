import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import db, { seedUser } from './db.js'

const app = express()
const PORT = process.env.PORT || 4000
const SECRET = process.env.JWT_SECRET || 'dev-only-change-me-before-deploying'
app.use(cors({ origin: process.env.CLIENT_URL || true }))
app.use(express.json({ limit: '1mb' }))

const auth = (req,res,next) => {
 const token = (req.headers.authorization || '').replace(/^Bearer\s+/,'')
 try { if (!token) throw new Error(); req.user = jwt.verify(token,SECRET); next() }
 catch { res.status(401).json({ error:'Please sign in to continue.' }) }
}
const sign = user => jwt.sign({ id:user.id, email:user.email },SECRET,{ expiresIn:'7d' })
const safeUser = u => ({ id:u.id, name:u.name, email:u.email, course:u.course, year:u.year })

app.get('/api/health',(_,res)=>res.json({ok:true,app:'Stuverse API'}))
app.post('/api/auth/register',(req,res)=>{
 const {name,email,password} = req.body || {}
 if (!name?.trim() || !email?.trim() || !password || password.length < 8) return res.status(400).json({error:'Enter your name, email and a password with at least 8 characters.'})
 try {
  const hash = bcrypt.hashSync(password,10)
  const info = db.prepare('INSERT INTO users(name,email,password) VALUES(?,?,?)').run(name.trim(),email.toLowerCase().trim(),hash)
  const user = db.prepare('SELECT * FROM users WHERE id=?').get(info.lastInsertRowid); seedUser(user.id)
  res.status(201).json({token:sign(user),user:safeUser(user)})
 } catch (error) {
  if (String(error?.message || '').toLowerCase().includes('unique')) return res.status(409).json({error:'An account with this email already exists. Try signing in instead.'})
  console.error('Registration failed:', error)
  res.status(500).json({error:'We could not create your account right now. Please try again.'})
 }
})
app.post('/api/auth/login',(req,res)=>{
 const {email,password} = req.body || {}
 const user = db.prepare('SELECT * FROM users WHERE email=?').get((email||'').toLowerCase().trim())
 if (!user || !bcrypt.compareSync(password||'',user.password)) return res.status(401).json({error:'Email or password is incorrect.'})
 seedUser(user.id); res.json({token:sign(user),user:safeUser(user)})
})
app.post('/api/auth/demo',(_,res)=>{
 let user = db.prepare('SELECT * FROM users WHERE email=?').get('hello@stuverse.demo')
 if (!user) {
  const info = db.prepare('INSERT INTO users(name,email,password,course,year) VALUES(?,?,?,?,?)').run('Alex Morgan','hello@stuverse.demo',bcrypt.hashSync('stuverse-demo-2026',10),'Creative Computing','2nd Year')
  user = db.prepare('SELECT * FROM users WHERE id=?').get(info.lastInsertRowid)
 }
 seedUser(user.id); res.json({token:sign(user),user:safeUser(user)})
})
app.get('/api/auth/me',auth,(req,res)=>{
 const user=db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id)
 if(!user) return res.status(404).json({error:'User not found'})
 res.json({user:safeUser(user)})
})
app.get('/api/dashboard',auth,(req,res)=>{
 const id=req.user.id
 const tasks=db.prepare('SELECT * FROM tasks WHERE user_id=? ORDER BY completed ASC, due_date ASC').all(id)
 const courses=db.prepare('SELECT * FROM courses WHERE user_id=?').all(id)
 const habits=db.prepare('SELECT * FROM habits WHERE user_id=?').all(id)
 const focus=db.prepare("SELECT COALESCE(SUM(minutes),0) AS total FROM focus_sessions WHERE user_id=? AND date(created_at)=date('now')").get(id)
 const weekly=db.prepare("SELECT date(created_at) AS day, SUM(minutes) AS minutes FROM focus_sessions WHERE user_id=? AND created_at >= datetime('now','-6 days') GROUP BY date(created_at)").all(id)
 res.json({tasks,courses,habits,focusToday:focus.total,weeklyFocus:weekly})
})
app.get('/api/tasks',auth,(req,res)=>res.json(db.prepare('SELECT * FROM tasks WHERE user_id=? ORDER BY completed ASC,due_date ASC').all(req.user.id)))
app.post('/api/tasks',auth,(req,res)=>{
 const {title,subject='General',due_date='',priority='Medium'}=req.body||{}
 if(!title?.trim()) return res.status(400).json({error:'Task title is required.'})
 const info=db.prepare('INSERT INTO tasks(user_id,title,subject,due_date,priority) VALUES(?,?,?,?,?)').run(req.user.id,title.trim(),subject,due_date,priority)
 res.status(201).json(db.prepare('SELECT * FROM tasks WHERE id=?').get(info.lastInsertRowid))
})
app.patch('/api/tasks/:id',auth,(req,res)=>{
 const row=db.prepare('SELECT * FROM tasks WHERE id=? AND user_id=?').get(req.params.id,req.user.id)
 if(!row) return res.status(404).json({error:'Task not found'})
 const completed=req.body.completed===undefined?row.completed:(req.body.completed?1:0)
 db.prepare('UPDATE tasks SET completed=? WHERE id=?').run(completed,row.id)
 res.json(db.prepare('SELECT * FROM tasks WHERE id=?').get(row.id))
})
app.delete('/api/tasks/:id',auth,(req,res)=>{db.prepare('DELETE FROM tasks WHERE id=? AND user_id=?').run(req.params.id,req.user.id);res.json({ok:true})})
app.get('/api/courses',auth,(req,res)=>res.json(db.prepare('SELECT * FROM courses WHERE user_id=?').all(req.user.id)))
app.post('/api/courses',auth,(req,res)=>{
 const {name,code='',attendance=80,color='#8b5cf6'}=req.body||{}
 if(!name?.trim()) return res.status(400).json({error:'Course name is required'})
 const info=db.prepare('INSERT INTO courses(user_id,name,code,attendance,color) VALUES(?,?,?,?,?)').run(req.user.id,name.trim(),code,Math.min(100,Math.max(0,Number(attendance))),color)
 res.status(201).json(db.prepare('SELECT * FROM courses WHERE id=?').get(info.lastInsertRowid))
})
app.patch('/api/courses/:id',auth,(req,res)=>{
 const row=db.prepare('SELECT * FROM courses WHERE id=? AND user_id=?').get(req.params.id,req.user.id)
 if(!row) return res.status(404).json({error:'Course not found'})
 const value=Math.min(100,Math.max(0,Number(req.body.attendance ?? row.attendance)))
 db.prepare('UPDATE courses SET attendance=? WHERE id=?').run(value,row.id)
 res.json(db.prepare('SELECT * FROM courses WHERE id=?').get(row.id))
})
app.get('/api/notes',auth,(req,res)=>res.json(db.prepare('SELECT * FROM notes WHERE user_id=? ORDER BY updated_at DESC').all(req.user.id)))
app.post('/api/notes',auth,(req,res)=>{
 const {title,body='',tag='General'}=req.body||{}
 if(!title?.trim()) return res.status(400).json({error:'Note title is required'})
 const info=db.prepare('INSERT INTO notes(user_id,title,body,tag) VALUES(?,?,?,?)').run(req.user.id,title.trim(),body,tag)
 res.status(201).json(db.prepare('SELECT * FROM notes WHERE id=?').get(info.lastInsertRowid))
})
app.delete('/api/notes/:id',auth,(req,res)=>{db.prepare('DELETE FROM notes WHERE id=? AND user_id=?').run(req.params.id,req.user.id);res.json({ok:true})})
app.get('/api/habits',auth,(req,res)=>res.json(db.prepare('SELECT * FROM habits WHERE user_id=?').all(req.user.id)))
app.post('/api/habits',auth,(req,res)=>{
 const {title,emoji='✨'}=req.body||{}
 if(!title?.trim()) return res.status(400).json({error:'Habit name is required'})
 const info=db.prepare('INSERT INTO habits(user_id,title,emoji) VALUES(?,?,?)').run(req.user.id,title.trim(),emoji)
 res.status(201).json(db.prepare('SELECT * FROM habits WHERE id=?').get(info.lastInsertRowid))
})
app.post('/api/habits/:id/check',auth,(req,res)=>{
 const h=db.prepare('SELECT * FROM habits WHERE id=? AND user_id=?').get(req.params.id,req.user.id)
 if(!h) return res.status(404).json({error:'Habit not found'})
 const checked=h.checked_today?0:1
 db.prepare('UPDATE habits SET checked_today=?,streak=MAX(0,streak+?) WHERE id=?').run(checked,checked?1:-1,h.id)
 res.json(db.prepare('SELECT * FROM habits WHERE id=?').get(h.id))
})
app.post('/api/focus',auth,(req,res)=>{
 const minutes=Math.min(240,Math.max(1,Number(req.body.minutes)||25))
 const subject=(req.body.subject||'Deep work').slice(0,80)
 const info=db.prepare('INSERT INTO focus_sessions(user_id,minutes,subject) VALUES(?,?,?)').run(req.user.id,minutes,subject)
 res.status(201).json(db.prepare('SELECT * FROM focus_sessions WHERE id=?').get(info.lastInsertRowid))
})
app.get('/api/profile',auth,(req,res)=>{const u=db.prepare('SELECT id,name,email,course,year FROM users WHERE id=?').get(req.user.id);res.json(u)})
app.patch('/api/profile',auth,(req,res)=>{
 const {name,course,year}=req.body||{}
 db.prepare('UPDATE users SET name=?,course=?,year=? WHERE id=?').run((name||'').trim()||'Student',(course||'').trim(),(year||'').trim(),req.user.id)
 res.json(db.prepare('SELECT id,name,email,course,year FROM users WHERE id=?').get(req.user.id))
})
app.listen(PORT,()=>console.log(`Stuverse API running at http://localhost:${PORT}`))
