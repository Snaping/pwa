/**
 * sync.js — Sync conflict resolution (Last Write Win + 3-way merge)
 */
const SyncEngine = (() => {

  /**
   * Last Write Win: keep the most recently modified version
   */
  function lastWriteWin(localNote, serverNote) {
    const localTime = new Date(localNote.updatedAt).getTime();
    const serverTime = new Date(serverNote.updatedAt).getTime();
    return localTime >= serverTime ? { ...localNote } : { ...serverNote };
  }

  /**
   * 3-way merge using a common ancestor (base)
   */
  function threeWayMerge(baseNote, localNote, serverNote) {
    const baseContent = baseNote?.content || '';
    const localContent = localNote.content || '';
    const serverContent = serverNote.content || '';

    // If only one side changed content, take that change
    if (localContent === serverContent) return { ...localNote, content: localContent };
    if (localContent === baseContent) return { ...serverNote };
    if (serverContent === baseContent) return { ...localNote };

    // Both sides changed — line-based merge
    const baseLines = baseContent.split('\n');
    const localLines = localContent.split('\n');
    const serverLines = serverContent.split('\n');

    const merged = mergeLines(baseLines, localLines, serverLines);

    // Title: prefer whichever side changed it
    const title =
      localNote.title !== (baseNote?.title || '')
        ? localNote.title
        : serverNote.title !== (baseNote?.title || '')
        ? serverNote.title
        : localNote.title;

    // Tags: union of both sides
    const tags = [...new Set([...(localNote.tags || []), ...(serverNote.tags || [])])];

    return {
      ...localNote,
      title,
      content: merged.content,
      tags,
      updatedAt: new Date().toISOString(),
      hasConflict: merged.hasConflict,
    };
  }

  /**
   * Simple line-based 3-way merge
   */
  function mergeLines(base, local, server) {
    const merged = [...base];
    let hasConflict = false;

    const localChanges = new Map();
    const serverChanges = new Map();

    computeDiff(base, local).forEach((c) => localChanges.set(c.line, c));
    computeDiff(base, server).forEach((c) => serverChanges.set(c.line, c));

    // Apply local changes, checking for server conflicts
    for (const [line, lc] of localChanges) {
      const sc = serverChanges.get(line);
      if (sc) {
        // Both changed the same line
        if (lc.text === sc.text) {
          merged[line] = lc.text; // identical change
        } else {
          hasConflict = true;
          merged[line] = `<<<<<<< LOCAL\n${lc.text}\n=======\n${sc.text}\n>>>>>>> SERVER`;
        }
        serverChanges.delete(line);
      } else {
        merged[line] = lc.text;
      }
    }

    // Apply remaining server-only changes
    for (const [line, sc] of serverChanges) {
      merged[line] = sc.text;
    }

    // Handle lines beyond base length (additions)
    const maxLen = Math.max(local.length, server.length);
    for (let i = base.length; i < maxLen; i++) {
      const lLine = i < local.length ? local[i] : undefined;
      const sLine = i < server.length ? server[i] : undefined;

      if (lLine !== undefined && sLine !== undefined && lLine !== sLine) {
        hasConflict = true;
        merged.push(`<<<<<<< LOCAL\n${lLine}\n=======\n${sLine}\n>>>>>>> SERVER`);
      } else {
        merged.push(lLine ?? sLine ?? '');
      }
    }

    return {
      content: merged.filter((l) => l !== undefined).join('\n'),
      hasConflict,
    };
  }

  /**
   * Compute line-level diff between base and modified
   */
  function computeDiff(base, modified) {
    const changes = [];
    const maxLen = Math.max(base.length, modified.length);
    for (let i = 0; i < maxLen; i++) {
      if (i >= base.length) {
        changes.push({ line: i, text: modified[i], type: 'added' });
      } else if (i >= modified.length) {
        changes.push({ line: i, text: '', type: 'deleted' });
      } else if (base[i] !== modified[i]) {
        changes.push({ line: i, text: modified[i], type: 'modified' });
      }
    }
    return changes;
  }

  /**
   * Resolve a sync conflict and save the result
   */
  async function resolveConflict(noteId, strategy, serverNote, baseNote) {
    const localNote = await DB.getNote(noteId);
    if (!localNote) return null;

    let resolved;
    switch (strategy) {
      case 'lww':
        resolved = lastWriteWin(localNote, serverNote);
        break;
      case '3way':
        resolved = threeWayMerge(baseNote, localNote, serverNote);
        break;
      default:
        resolved = { ...localNote };
    }

    resolved.syncStatus = 'synced';
    resolved.conflictResolvedAt = new Date().toISOString();
    await DB.updateNote(noteId, resolved);
    return resolved;
  }

  return { lastWriteWin, threeWayMerge, resolveConflict };
})();
