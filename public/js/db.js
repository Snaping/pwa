/**
 * db.js — IndexedDB storage layer (Dexie.js)
 * Handles all data persistence: notes, tags, links, export/import
 */
const DB = (() => {
  const db = new Dexie('NotePWA');

  db.version(1).stores({
    notes: 'id, title, updatedAt, createdAt, syncStatus, version',
    tags: '++id, name, noteId, [noteId+name]',
    links: '++id, sourceId, targetId, [sourceId+targetId]',
    syncMeta: 'key',
  });

  db.on('populate', (tx) => {
    tx.table('syncMeta').put({ key: 'deviceId', value: crypto.randomUUID() });
  });

  const ready = db.open().catch((err) => {
    console.error('DB open failed:', err);
  });

  // ─── Notes CRUD ───────────────────────────────────

  async function createNote(data = {}) {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const note = {
      id,
      title: data.title || 'Untitled',
      content: data.content || '',
      createdAt: now,
      updatedAt: now,
      version: 1,
      syncStatus: 'pending',
    };
    await db.notes.add(note);
    return note;
  }

  async function updateNote(id, changes) {
    const note = await db.notes.get(id);
    if (!note) return null;
    const updated = {
      ...changes,
      updatedAt: new Date().toISOString(),
      version: (note.version || 0) + 1,
      syncStatus: 'pending',
    };
    await db.notes.update(id, updated);
    return { ...note, ...updated };
  }

  async function deleteNote(id) {
    await db.transaction('rw', [db.notes, db.tags, db.links], async () => {
      await db.notes.delete(id);
      await db.tags.where('noteId').equals(id).delete();
      await db.links.where('sourceId').equals(id).delete();
      await db.links.where('targetId').equals(id).delete();
    });
  }

  async function getNote(id) {
    return (await db.notes.get(id)) || null;
  }

  async function getAllNotes() {
    return db.notes.orderBy('updatedAt').reverse().toArray();
  }

  async function getNotesByTag(tagName) {
    const tagEntries = await db.tags.where('name').equals(tagName).toArray();
    const ids = [...new Set(tagEntries.map((t) => t.noteId))];
    if (!ids.length) return [];
    const notes = await db.notes.bulkGet(ids);
    return notes.filter(Boolean).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async function searchNotes(query) {
    const q = query.toLowerCase().trim();
    if (!q) return [];
    const all = await db.notes.toArray();
    return all
      .filter((n) => n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q))
      .map((n) => {
        let score = 0;
        const tl = n.title.toLowerCase();
        const cl = n.content.toLowerCase();
        const re = escRe(q);
        if (tl === q) score += 100;
        if (tl.startsWith(q)) score += 50;
        score += (tl.match(new RegExp(re, 'gi')) || []).length * 10;
        score += (cl.match(new RegExp(re, 'gi')) || []).length * 1;
        return { ...n, score };
      })
      .sort((a, b) => b.score - a.score);
  }

  function escRe(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // ─── Tags ─────────────────────────────────────────

  async function addTagToNote(noteId, tagName) {
    const tag = tagName.trim().toLowerCase();
    if (!tag) return;
    const exists = await db.tags.where({ noteId, name: tag }).first();
    if (!exists) {
      await db.tags.add({ noteId, name: tag });
      await updateNote(noteId, {});
    }
  }

  async function removeTagFromNote(noteId, tagName) {
    await db.tags.where({ noteId, name: tagName }).delete();
    await updateNote(noteId, {});
  }

  async function getTagsForNote(noteId) {
    const tags = await db.tags.where('noteId').equals(noteId).toArray();
    return tags.map((t) => t.name).sort();
  }

  async function getAllTags() {
    const all = await db.tags.toArray();
    const counts = {};
    all.forEach((t) => {
      counts[t.name] = (counts[t.name] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }

  // ─── Bidirectional Links ──────────────────────────

  function extractLinkTitles(content) {
    const regex = /\[\[([^\]]+)\]\]/g;
    const titles = [];
    let m;
    while ((m = regex.exec(content)) !== null) {
      titles.push(m[1].trim());
    }
    return [...new Set(titles)];
  }

  async function updateLinksForNote(sourceId, content) {
    await db.links.where('sourceId').equals(sourceId).delete();
    const titles = extractLinkTitles(content);
    for (const title of titles) {
      const target = await db.notes.where('title').equalsIgnoreCase(title).first();
      if (target && target.id !== sourceId) {
        await db.links.add({ sourceId, targetId: target.id });
      }
    }
  }

  async function getOutgoingLinks(noteId) {
    const links = await db.links.where('sourceId').equals(noteId).toArray();
    const ids = links.map((l) => l.targetId);
    const notes = await db.notes.bulkGet(ids);
    return notes.filter(Boolean);
  }

  async function getBacklinks(noteId) {
    const links = await db.links.where('targetId').equals(noteId).toArray();
    const ids = links.map((l) => l.sourceId);
    const notes = await db.notes.bulkGet(ids);
    return notes.filter(Boolean);
  }

  async function getBacklinksWithContext(noteId) {
    const note = await db.notes.get(noteId);
    if (!note) return [];
    const noteTitle = note.title;

    const links = await db.links.where('targetId').equals(noteId).toArray();
    const results = [];
    for (const link of links) {
      const srcNote = await db.notes.get(link.sourceId);
      if (!srcNote) continue;
      const ctxRegex = new RegExp(`[^\\n]*\\[\\[${escRe(noteTitle)}\\]\\][^\\n]*`, 'gi');
      const contexts = srcNote.content.match(ctxRegex) || [];
      results.push({ note: srcNote, context: contexts[0] || '' });
    }
    return results;
  }

  // ─── Export / Import ──────────────────────────────

  async function exportAll() {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      notes: await db.notes.toArray(),
      tags: await db.tags.toArray(),
      links: await db.links.toArray(),
    };
  }

  async function importAll(data) {
    if (!data || !Array.isArray(data.notes)) throw new Error('Invalid import data');
    await db.transaction('rw', [db.notes, db.tags, db.links], async () => {
      if (data.notes?.length) await db.notes.bulkPut(data.notes);
      if (data.tags?.length) await db.tags.bulkPut(data.tags);
      if (data.links?.length) await db.links.bulkPut(data.links);
    });
  }

  async function clearAll() {
    await db.transaction('rw', [db.notes, db.tags, db.links, db.syncMeta], async () => {
      await db.notes.clear();
      await db.tags.clear();
      await db.links.clear();
    });
  }

  // ─── Sync Meta ────────────────────────────────────

  async function getDeviceId() {
    const meta = await db.syncMeta.get('deviceId');
    if (meta) return meta.value;
    const id = crypto.randomUUID();
    await db.syncMeta.put({ key: 'deviceId', value: id });
    return id;
  }

  return {
    ready: () => ready,
    createNote, updateNote, deleteNote, getNote, getAllNotes,
    getNotesByTag, searchNotes,
    addTagToNote, removeTagFromNote, getTagsForNote, getAllTags,
    extractLinkTitles, updateLinksForNote, getOutgoingLinks,
    getBacklinks, getBacklinksWithContext,
    exportAll, importAll, clearAll,
    getDeviceId,
    _db: db,
  };
})();
