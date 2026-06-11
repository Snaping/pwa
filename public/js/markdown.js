/**
 * markdown.js — Markdown rendering with bidirectional link support
 */
const MarkdownRenderer = (() => {
  // Configure marked.js if available
  if (typeof marked !== 'undefined') {
    marked.setOptions({ breaks: true, gfm: true });
  }

  function escHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function escRe(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * Replace [[title]] patterns with clickable links or broken-link spans
   */
  async function processBidiLinks(html) {
    const allNotes = await DB.getAllNotes();
    const titleMap = {};
    allNotes.forEach((n) => { titleMap[n.title.toLowerCase()] = n; });

    // Handle both raw text and HTML contexts
    return html.replace(/\[\[([^\]]+)\]\]/g, (_match, raw) => {
      const title = raw.trim();
      const target = titleMap[title.toLowerCase()];
      if (target) {
        return `<a class="bidilink" data-note-id="${target.id}" data-note-title="${escHtml(title)}">${escHtml(title)}</a>`;
      }
      return `<span class="bidilink broken" title="Note not found: ${escHtml(title)}">${escHtml(title)}</span>`;
    });
  }

  /**
   * Render Markdown content to HTML, handling bidi links and search highlighting
   */
  async function render(content, searchQuery) {
    if (!content) return '';

    // Step 1: Protect bidi links from marked by using placeholders
    const placeholders = {};
    let processed = content;
    let idx = 0;
    const linkRegex = /\[\[([^\]]+)\]\]/g;
    let m;
    while ((m = linkRegex.exec(content)) !== null) {
      const key = `\x00BL${idx}\x00`;
      placeholders[key] = m[0]; // store original [[title]]
      processed = processed.replace(m[0], key);
      idx++;
    }

    // Step 2: Render Markdown
    let html;
    if (typeof marked !== 'undefined') {
      html = marked.parse(processed);
    } else {
      html = fallbackRender(processed);
    }

    // Step 3: Restore bidi link placeholders and process them
    for (const [key, original] of Object.entries(placeholders)) {
      const rendered = await processBidiLinks(original);
      html = html.split(key).join(rendered);
    }

    // Step 4: Process any bidi links that might appear in other contexts
    // (e.g., if marked escaped them differently)
    if (html.includes('[[')) {
      html = await processBidiLinks(html);
    }

    // Step 5: Highlight search terms if provided
    if (searchQuery) {
      html = highlightSearch(html, searchQuery);
    }

    return html;
  }

  /**
   * Fallback basic Markdown renderer (when marked.js is unavailable)
   */
  function fallbackRender(text) {
    let html = escHtml(text);

    // Code blocks (must be before other rules)
    html = html.replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>');
    html = html.replace(/`([^`\n]+)`/g, '<code>$1</code>');

    // Headers
    html = html.replace(/^######\s+(.+)$/gm, '<h6>$1</h6>');
    html = html.replace(/^#####\s+(.+)$/gm, '<h5>$1</h5>');
    html = html.replace(/^####\s+(.+)$/gm, '<h4>$1</h4>');
    html = html.replace(/^###\s+(.+)$/gm, '<h3>$1</h3>');
    html = html.replace(/^##\s+(.+)$/gm, '<h2>$1</h2>');
    html = html.replace(/^#\s+(.+)$/gm, '<h1>$1</h1>');

    // Bold & italic
    html = html.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');

    // Blockquotes
    html = html.replace(/^&gt;\s+(.+)$/gm, '<blockquote><p>$1</p></blockquote>');

    // Horizontal rule
    html = html.replace(/^---$/gm, '<hr>');

    // Unordered lists
    html = html.replace(/^[-*]\s+(.+)$/gm, '<li>$1</li>');
    html = html.replace(/((?:<li>.*<\/li>\n?)+)/g, '<ul>$1</ul>');

    // Links
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

    // Paragraphs (double newline)
    const blocks = html.split(/\n{2,}/);
    html = blocks.map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return '';
      if (/^<(h[1-6]|ul|ol|blockquote|pre|hr|table)/.test(trimmed)) return trimmed;
      return `<p>${trimmed.replace(/\n/g, '<br>')}</p>`;
    }).join('\n');

    return html;
  }

  /**
   * Highlight search terms in rendered HTML (safely skips HTML tags)
   */
  function highlightSearch(html, query) {
    if (!query) return html;
    const escaped = escRe(query);
    const regex = new RegExp(`(${escaped})`, 'gi');
    return html.replace(/>([^<]+)</g, (match, text) => {
      return '>' + text.replace(regex, '<mark class="search-hl">$1</mark>') + '<';
    });
  }

  return { render, highlightSearch, processBidiLinks };
})();
