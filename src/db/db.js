// IndexedDB 封装（基于 idb）：notes 与 meta 两个对象仓库。
import { openDB } from 'idb'

const DB_NAME = 'offline-notes'
const DB_VERSION = 1

let dbPromise

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('notes')) {
          db.createObjectStore('notes', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' })
        }
      }
    })
  }
  return dbPromise
}

// 去除 Vue 响应式 Proxy，确保对象可被 structuredClone 写入 IndexedDB。
function plain(obj) {
  return JSON.parse(JSON.stringify(obj))
}

export async function getAllNotes() {
  return (await getDB()).getAll('notes')
}

export async function putNote(note) {
  return (await getDB()).put('notes', plain(note))
}

export async function putNotes(notes) {
  const db = await getDB()
  const tx = db.transaction('notes', 'readwrite')
  for (const n of notes) tx.store.put(plain(n))
  await tx.done
}

export async function deleteNoteHard(id) {
  return (await getDB()).delete('notes', id)
}

export async function clearNotes() {
  return (await getDB()).clear('notes')
}

export async function getMeta(key) {
  const rec = await (await getDB()).get('meta', key)
  return rec ? rec.value : undefined
}

export async function setMeta(key, value) {
  return (await getDB()).put('meta', { key, value: plain(value) })
}
