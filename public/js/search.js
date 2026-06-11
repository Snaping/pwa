/**
 * search.js — Full-text search with highlighting
 */
const Search = (() => {

  function escRe(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function escHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /**
   * Full-text search across all notes (title + content)
   * Returns results sorted by relevance with score
   */
  async function searchNotes(query) {
    const q = query.toLowerCase().trim();
    if (!q) return [];

    const allNotes = await DB.getAllNotes();
    const results = [];

    for (const note of allNotes) {
      const title = note.title.toLowerCase();
      const content = note.content.toLowerCase();

      if (!title.includes(q) && !content.includes(q)) continue;

      let score = 0;
      const re = escRe(q);

      // Title exact match
      if (title === q) score += 100;
      // Title starts with query
      if (title.startsWith(q)) score += 50;
      // Title word-boundary match
      if (new RegExp('\\b' + re, 'i').test(title)) score += 30;
      // Title occurrences
      score += (title.match(new RegExp(re, 'gi')) || []).length * 10;
      // Content occurrences
      score += (content.match(new RegExp(re, 'gi')) || []).length * 1;

      // Extract context snippet
      const context = extractContext(note.content, q);

      results.push({ ...note, score, context });
    }

    return results.sort((a, b) => b.score - a.score);
  }

  /**
   * Extract a context snippet around the first match
   */
  function extractContext(content, query) {
    const lower = content.toLowerCase();
    const idx = lower.indexOf(query);
    if (idx === -1) return '';

    const start = Math.max(0, idx - 40);
    const end = Math.min(content.length, idx + query.length + 60);
    let snippet = content.slice(start, end).replace(/\n/g, ' ');
    if (start > 0) snippet = '…' + snippet;
    if (end < content.length) snippet += '…';
    return snippet;
  }

  /**
   * Highlight matching text in a plain string (returns HTML)
   */
  function highlightText(text, query) {
    if (!query || !text) return escHtml(text || '');
    const escaped = escRe(query);
    const regex = new RegExp(`(${escaped})`, 'gi');
    return escHtml(text).replace(
      new RegExp(`(${escHtml(escaped)})`, 'gi'),
      '<mark class="search-hl">$1</mark>'
    );
  }

  /**
   * Highlight in already-rendered HTML (safely skips HTML tags)
   */
  function highlightHtml(html, query) {
    if (!query) return html;
    const escaped = escRe(query);
    const regex = new RegExp(`(${escaped})`, 'gi');
    return html.replace(/>([^<]+)</g, (_match, text) => {
      return '>' + text.replace(regex, '<mark class="search-hl">$1</mark>') + '<';
    });
  }

  return { searchNotes, highlightText, highlightHtml, extractContext };
})();
