/**
 * app.js — Main application: state management, rendering, events
 */
const App = (() => {
  // ─── State ────────────────────────────────────────
  const state = {
    notes: [],
    currentNote: null,
    currentTags: [],
    allTags: [],
    searchQuery: '',
    filterTag: null,
    isPreview: false,
    theme: localStorage.getItem('notePWA-theme') || 'light',
    sidebarOpen: false,
    backlinksOpen: false,
    backlinks: [],
    saving: false,
  };

  let saveTimer = null;
  let searchTimer = null;

  // ─── Helpers ──────────────────────────────────────
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  function escHtml(s) {
    if (!s) return '';
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  function formatDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    const now = new Date();
    const diffMs = now - d;
    const diffMin = Math.floor(diffMs / 60000);
    const diffHr = Math.floor(diffMs / 3600000);
    const diffDay = Math.floor(diffMs / 86400000);
    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHr < 24) return `${diffHr}h ago`;
    if (diffDay < 7) return `${diffDay}d ago`;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  // ─── Init ─────────────────────────────────────────
  async function init() {
    applyTheme();
    await DB.ready();
    await loadData();
    bindEvents();
    registerServiceWorker();
    handleShareTarget();
    render();
  }

  // ─── Data ─────────────────────────────────────────
  async function loadData() {
    state.notes = await DB.getAllNotes();
    state.allTags = await DB.getAllTags();
    if (state.currentNote) {
      state.currentNote = await DB.getNote(state.currentNote.id);
      if (state.currentNote) {
        state.currentTags = await DB.getTagsForNote(state.currentNote.id);
      }
    }
  }

  // ─── Theme ────────────────────────────────────────
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
    localStorage.setItem('notePWA-theme', state.theme);
    updateThemeBtn();
  }

  function toggleTheme() {
    state.theme = state.theme === 'light' ? 'dark' : 'light';
    applyTheme();
  }

  function updateThemeBtn() {
    const btn = $('#theme-btn');
    if (!btn) return;
    btn.innerHTML = state.theme === 'light'
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';
    btn.title = state.theme === 'light' ? 'Dark mode' : 'Light mode';
  }

  // ─── Render All ───────────────────────────────────
  function render() {
    renderSidebar();
    renderMainContent();
    if (state.backlinksOpen) renderBacklinks();
  }

  // ─── Sidebar ──────────────────────────────────────
  function renderSidebar() {
    renderTags();
    renderNoteList();
  }

  function renderTags() {
    const el = $('#tags-list');
    if (!el) return;
    if (state.allTags.length === 0) {
      el.innerHTML = '<span style="font-size:12px;color:var(--text-muted)">No tags yet</span>';
      return;
    }
    el.innerHTML = state.allTags.map((t) =>
      `<button class="tag-chip ${state.filterTag === t.name ? 'active-filter' : ''}" data-tag="${escHtml(t.name)}">${escHtml(t.name)} <span class="tag-count">${t.count}</span></button>`
    ).join('');
  }

  async function renderNoteList() {
    const el = $('#note-list');
    if (!el) return;

    let notes;
    let isSearch = false;

    if (state.searchQuery) {
      notes = await Search.searchNotes(state.searchQuery);
      isSearch = true;
    } else if (state.filterTag) {
      notes = await DB.getNotesByTag(state.filterTag);
    } else {
      notes = state.notes;
    }

    if (notes.length === 0) {
      const msg = isSearch ? 'No matching notes'
        : state.filterTag ? `No notes tagged "${escHtml(state.filterTag)}"`
        : 'No notes yet — click + to create one';
      el.innerHTML = `<div class="note-list-empty">${msg}</div>`;
      return;
    }

    el.innerHTML = notes.map((note) => {
      const isActive = state.currentNote?.id === note.id;
      const date = formatDate(note.updatedAt);
      const preview = note.content
        .replace(/\[\[([^\]]+)\]\]/g, '$1')
        .replace(/[#*`>\-\[\]]/g, '')
        .slice(0, 60);
      let titleHtml = escHtml(note.title || 'Untitled');
      let previewHtml = escHtml(preview);

      if (isSearch && state.searchQuery) {
        titleHtml = Search.highlightText(note.title || 'Untitled', state.searchQuery);
        previewHtml = Search.highlightText(preview, state.searchQuery);
      }

      return `<button class="note-list-item ${isActive ? 'active' : ''}" data-id="${note.id}">
        <div class="note-item-title">${titleHtml}</div>
        <div class="note-item-date">${date}</div>
        <div class="note-item-preview">${previewHtml}</div>
      </button>`;
    }).join('');
  }

  // ─── Main Content ─────────────────────────────────
  function renderMainContent() {
    const emptyState = $('#empty-state');
    const noteView = $('#note-view');

    if (!state.currentNote) {
      if (emptyState) emptyState.hidden = false;
      if (noteView) noteView.hidden = true;
      return;
    }

    if (emptyState) emptyState.hidden = true;
    if (noteView) noteView.hidden = false;

    // Title (don't overwrite if focused)
    const titleInput = $('#note-title');
    if (titleInput && document.activeElement !== titleInput) {
      titleInput.value = state.currentNote.title;
    }

    // Preview toggle button
    const previewBtn = $('#preview-btn');
    if (previewBtn) {
      previewBtn.innerHTML = state.isPreview
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
      previewBtn.title = state.isPreview ? 'Edit (Ctrl+E)' : 'Preview (Ctrl+E)';
      previewBtn.classList.toggle('active', state.isPreview);
    }

    // Backlinks button
    const backlinksBtn = $('#backlinks-btn');
    if (backlinksBtn) backlinksBtn.classList.toggle('active', state.backlinksOpen);

    if (state.isPreview) {
      renderPreview();
    } else {
      renderEditor();
    }

    renderNoteMetaTags();
  }

  function renderEditor() {
    const editor = $('#note-editor');
    const preview = $('#note-preview');
    if (editor) editor.hidden = false;
    if (preview) preview.hidden = true;

    const textarea = $('#note-content');
    if (textarea && document.activeElement !== textarea) {
      textarea.value = state.currentNote.content;
    }
  }

  async function renderPreview() {
    const editor = $('#note-editor');
    const preview = $('#note-preview');
    if (editor) editor.hidden = true;
    if (preview) preview.hidden = false;

    const content = state.currentNote?.content || '';
    const html = await MarkdownRenderer.render(content, state.searchQuery);

    if (preview) {
      preview.innerHTML = `<div class="markdown-body">${html}</div>`;
    }

    // Bind bidi-link clicks
    $$('.bidilink[data-note-id]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        navigateToNote(el.dataset.noteId);
      });
    });
  }

  function renderNoteMetaTags() {
    const el = $('#meta-tags');
    if (!el || !state.currentNote) return;

    const tags = state.currentTags || [];
    el.innerHTML = tags.map((t) =>
      `<span class="meta-tag">${escHtml(t)}<button class="remove-tag" data-tag="${escHtml(t)}" title="Remove tag">×</button></span>`
    ).join('') + '<input class="tag-input" id="tag-input" placeholder="Add tag…" autocomplete="off">';

    // Bind remove buttons
    el.querySelectorAll('.remove-tag').forEach((btn) => {
      btn.addEventListener('click', () => removeTagFromCurrentNote(btn.dataset.tag));
    });

    // Bind tag input
    const tagInput = $('#tag-input');
    if (tagInput) {
      tagInput.addEventListener('keydown', handleTagInputKeydown);
    }
  }

  // ─── Backlinks ────────────────────────────────────
  async function renderBacklinks() {
    const panel = $('#backlinks-panel');
    const content = $('#backlinks-content');
    const countEl = $('#backlinks-count');

    if (!panel || !state.currentNote) {
      if (panel) panel.hidden = true;
      return;
    }
    panel.hidden = !state.backlinksOpen;
    if (!state.backlinksOpen || !content) return;

    const backlinks = await DB.getBacklinksWithContext(state.currentNote.id);
    state.backlinks = backlinks;
    if (countEl) countEl.textContent = backlinks.length;

    if (backlinks.length === 0) {
      content.innerHTML = '<div class="note-list-empty">No backlinks</div>';
    } else {
      content.innerHTML = backlinks.map((bl) =>
        `<button class="backlink-item" data-id="${bl.note.id}">
          <div class="backlink-title">${escHtml(bl.note.title)}</div>
          <div class="backlink-context">${escHtml(bl.context.slice(0, 80))}</div>
        </button>`
      ).join('');

      content.querySelectorAll('.backlink-item').forEach((el) => {
        el.addEventListener('click', () => navigateToNote(el.dataset.id));
      });
    }
  }

  // ─── Note Actions ─────────────────────────────────
  async function createNote(data = {}) {
    const note = await DB.createNote(data);
    await loadData();
    await selectNote(note.id);
    toast('Note created');
    closeSidebar();
    setTimeout(() => {
      const ti = $('#note-title');
      if (ti) { ti.focus(); ti.select(); }
    }, 100);
  }

  async function selectNote(id) {
    // Auto-save before switching
    if (state.currentNote && state.currentNote.id !== id) {
      await saveCurrentNote(true);
    }
    state.currentNote = await DB.getNote(id);
    if (!state.currentNote) return;
    state.currentTags = await DB.getTagsForNote(id);
    state.isPreview = false;
    state.backlinksOpen = false;
    $('#app')?.classList.remove('backlinks-open');
    render();
  }

  async function deleteCurrentNote() {
    if (!state.currentNote) return;
    const title = state.currentNote.title;
    showModal(
      'Delete Note',
      `Are you sure you want to delete "${title}"? This cannot be undone.`,
      async () => {
        await DB.deleteNote(state.currentNote.id);
        state.currentNote = null;
        state.currentTags = [];
        state.backlinksOpen = false;
        await loadData();
        render();
        toast('Note deleted');
      }
    );
  }

  async function navigateToNote(id) {
    await selectNote(id);
    closeSidebar();
  }

  // ─── Auto-Save ────────────────────────────────────
  function scheduleAutoSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveCurrentNote(false), 600);
  }

  async function saveCurrentNote(immediate = false) {
    if (!state.currentNote || (state.saving && !immediate)) return;
    state.saving = true;

    const titleInput = $('#note-title');
    const contentInput = $('#note-content');

    const changes = {};
    if (titleInput) changes.title = titleInput.value || 'Untitled';
    if (contentInput) changes.content = contentInput.value;

    if (changes.title !== state.currentNote.title || changes.content !== state.currentNote.content) {
      const updated = await DB.updateNote(state.currentNote.id, changes);
      if (updated) {
        state.currentNote = updated;
        await DB.updateLinksForNote(updated.id, updated.content);
      }
      await loadData();
      renderSidebar();
      if (state.backlinksOpen) renderBacklinks();
    }

    state.saving = false;
  }

  // ─── Tag Handling ─────────────────────────────────
  async function addTagToCurrentNote(tagName) {
    if (!state.currentNote || !tagName.trim()) return;
    await DB.addTagToNote(state.currentNote.id, tagName.trim());
    state.currentTags = await DB.getTagsForNote(state.currentNote.id);
    state.allTags = await DB.getAllTags();
    renderNoteMetaTags();
    renderSidebar();
  }

  async function removeTagFromCurrentNote(tagName) {
    if (!state.currentNote) return;
    await DB.removeTagFromNote(state.currentNote.id, tagName);
    state.currentTags = await DB.getTagsForNote(state.currentNote.id);
    state.allTags = await DB.getAllTags();
    renderNoteMetaTags();
    renderSidebar();
  }

  function handleTagInputKeydown(e) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      const val = e.target.value.trim().replace(/,/g, '');
      if (val) {
        addTagToCurrentNote(val);
        e.target.value = '';
      }
    } else if (e.key === 'Backspace' && !e.target.value && state.currentTags.length > 0) {
      removeTagFromCurrentNote(state.currentTags[state.currentTags.length - 1]);
    }
  }

  // ─── Export / Import ──────────────────────────────
  async function exportData() {
    try {
      const data = await DB.exportAll();
      const json = JSON.stringify(data, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `notes-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast('Data exported successfully', 'success');
    } catch (err) {
      toast('Export failed: ' + err.message, 'error');
    }
  }

  function triggerImport() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        await DB.importAll(data);
        await loadData();
        state.currentNote = null;
        render();
        toast('Data imported successfully', 'success');
      } catch (err) {
        toast('Import failed: ' + err.message, 'error');
      }
    };
    input.click();
  }

  // ─── Web Share Target ────────────────────────────
  function handleShareTarget() {
    const params = new URLSearchParams(window.location.search);
    const sharedTitle = params.get('share_title');
    const sharedText = params.get('share_text');
    const sharedUrl = params.get('share_url');

    if (sharedText || sharedTitle || sharedUrl) {
      const title = sharedTitle || 'Shared Note';
      let content = '';
      if (sharedText) content += sharedText;
      if (sharedUrl) content += (content ? '\n\n' : '') + sharedUrl;
      createNote({ title, content });
      window.history.replaceState({}, '', window.location.pathname);
    }
  }

  // ─── Service Worker ──────────────────────────────
  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js')
        .then((reg) => console.log('SW registered:', reg.scope))
        .catch((err) => console.warn('SW registration failed:', err));
    }
  }

  // ─── UI Helpers ───────────────────────────────────
  function toast(message, type = '') {
    const container = $('#toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  function showModal(title, message, onConfirm) {
    const overlay = $('#modal-overlay');
    const modalTitle = $('#modal-title');
    const modalBody = $('#modal-body');
    const confirmBtn = $('#modal-confirm');
    const cancelBtn = $('#modal-cancel');
    if (!overlay) return;

    if (modalTitle) modalTitle.textContent = title;
    if (modalBody) modalBody.textContent = message;
    overlay.hidden = false;

    const cleanup = () => {
      overlay.hidden = true;
      confirmBtn?.removeEventListener('click', onYes);
      cancelBtn?.removeEventListener('click', onNo);
    };
    const onYes = () => { cleanup(); onConfirm(); };
    const onNo = () => cleanup();

    confirmBtn?.addEventListener('click', onYes);
    cancelBtn?.addEventListener('click', onNo);
  }

  function toggleSidebar() {
    state.sidebarOpen = !state.sidebarOpen;
    $('.sidebar')?.classList.toggle('open', state.sidebarOpen);
    $('#mobile-overlay')?.classList.toggle('show', state.sidebarOpen);
  }

  function closeSidebar() {
    state.sidebarOpen = false;
    $('.sidebar')?.classList.remove('open');
    $('#mobile-overlay')?.classList.remove('show');
  }

  function toggleBacklinks() {
    state.backlinksOpen = !state.backlinksOpen;
    $('#app')?.classList.toggle('backlinks-open', state.backlinksOpen);
    $('#backlinks-panel').hidden = !state.backlinksOpen;
    if (state.backlinksOpen) renderBacklinks();
  }

  function togglePreview() {
    if (!state.currentNote) return;
    if (state.isPreview) {
      // Going to edit mode
      state.isPreview = false;
    } else {
      // Going to preview — save first
      state.isPreview = true;
      saveCurrentNote(true);
    }
    renderMainContent();
  }

  function toggleDropdown(id) {
    const menu = $(id);
    if (!menu) return;
    const wasOpen = menu.classList.contains('show');
    $$('.dropdown-menu').forEach((m) => m.classList.remove('show'));
    if (!wasOpen) menu.classList.add('show');
  }

  // ─── Event Binding ────────────────────────────────
  function bindEvents() {
    // New note
    $('#new-note-btn')?.addEventListener('click', () => createNote());

    // Search
    const searchInput = $('#search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
          state.searchQuery = e.target.value;
          renderNoteList();
        }, 200);
      });
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.target.value = '';
          state.searchQuery = '';
          renderNoteList();
        }
      });
    }

    // Tag filter (delegated)
    $('#tags-list')?.addEventListener('click', (e) => {
      const chip = e.target.closest('.tag-chip');
      if (!chip) return;
      const tag = chip.dataset.tag;
      state.filterTag = state.filterTag === tag ? null : tag;
      renderSidebar();
    });

    // Note list (delegated)
    $('#note-list')?.addEventListener('click', (e) => {
      const item = e.target.closest('.note-list-item');
      if (!item) return;
      selectNote(item.dataset.id);
      closeSidebar();
    });

    // Title input
    $('#note-title')?.addEventListener('input', scheduleAutoSave);

    // Content input
    const contentInput = $('#note-content');
    if (contentInput) {
      contentInput.addEventListener('input', scheduleAutoSave);
      // Tab key inserts spaces
      contentInput.addEventListener('keydown', (e) => {
        if (e.key === 'Tab') {
          e.preventDefault();
          const start = contentInput.selectionStart;
          const end = contentInput.selectionEnd;
          contentInput.value = contentInput.value.substring(0, start) + '  ' + contentInput.value.substring(end);
          contentInput.selectionStart = contentInput.selectionEnd = start + 2;
          scheduleAutoSave();
        }
      });
    }

    // Preview toggle
    $('#preview-btn')?.addEventListener('click', togglePreview);

    // Backlinks toggle
    $('#backlinks-btn')?.addEventListener('click', toggleBacklinks);
    $('#close-backlinks-btn')?.addEventListener('click', toggleBacklinks);

    // Delete
    $('#delete-btn')?.addEventListener('click', deleteCurrentNote);

    // Theme
    $('#theme-btn')?.addEventListener('click', toggleTheme);

    // Mobile menu
    $('#mobile-menu-btn')?.addEventListener('click', toggleSidebar);
    $('#mobile-overlay')?.addEventListener('click', closeSidebar);

    // Dropdown
    $('#more-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleDropdown('#more-menu');
    });

    $('#more-menu')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      $('#more-menu')?.classList.remove('show');
      const action = btn.dataset.action;
      if (action === 'export') exportData();
      else if (action === 'import') triggerImport();
    });

    // Close dropdowns on outside click
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.dropdown')) {
        $$('.dropdown-menu').forEach((m) => m.classList.remove('show'));
      }
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key === 'n') { e.preventDefault(); createNote(); }
      if (mod && e.key === 'e') { e.preventDefault(); togglePreview(); }
      if (mod && e.key === '/') {
        e.preventDefault();
        const si = $('#search-input');
        if (si) { si.focus(); if (window.innerWidth <= 768) toggleSidebar(); }
      }
      if (e.key === 'Escape') {
        if (state.isPreview) togglePreview();
        else if (state.sidebarOpen) closeSidebar();
      }
    });
  }

  return { init };
})();

// ─── Start ──────────────────────────────────────────
document.addEventListener('DOMContentLoaded', App.init);
