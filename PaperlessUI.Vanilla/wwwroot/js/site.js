// The page: state, rendering and the handlers for the buttons, the upload zone and the two live streams.
// All backend calls go through api-client.js.

import {
  ApiError,
  deleteDocument,
  getDocuments,
  openGenAiEvents,
  openOcrEvents,
  searchDocuments,
  uploadDocument,
} from './api-client.js';

const NOTIFICATION_MS = 2_000;
const OCR_RECONNECT_MS = 5_000;
const SUMMARY_RECONNECT_MS = 10_000;
const PREVIEW_LENGTH = 500;

const element = (id) => document.getElementById(id);
const fromTemplate = (id) => element(id).content.firstElementChild.cloneNode(true);
const field = (root, name) => root.querySelector(`[data-field="${name}"]`);

let documents = [];
let currentSearch = '';
let loading = false;

// ---- Theme -------------------------------------------------------------------

function applyTheme(theme) {
  document.documentElement.setAttribute('data-bs-theme', theme);
  element('themeToggle').querySelector('i').className = theme === 'dark' ? 'bi bi-sun' : 'bi bi-moon';
}

function toggleTheme() {
  const theme = document.documentElement.getAttribute('data-bs-theme') === 'dark' ? 'light' : 'dark';
  localStorage.setItem('theme', theme);
  applyTheme(theme);
}

// ---- Notifications -----------------------------------------------------------

function notify(message, type = 'info') {
  const alert = fromTemplate('notificationTemplate');
  alert.classList.add(`alert-${type}`);
  field(alert, 'message').textContent = message;
  field(alert, 'close').addEventListener('click', () => alert.remove());
  element('notifications').append(alert);
  setTimeout(() => alert.remove(), NOTIFICATION_MS);
}

// ---- Rendering ---------------------------------------------------------------

const formatDate = (iso) =>
  new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

const statusColor = (status) =>
  status === 'Pending' ? 'warning' : status === 'Completed' ? 'success' : 'danger';

// A card's optional parts (processed date, spinner, OCR preview, summary) are removed when they
// don't apply, so the card holds only what it shows.
function documentCard(doc) {
  const card = fromTemplate('documentCardTemplate');
  field(card, 'fileName').textContent = doc.fileName;
  field(card, 'uploaded').textContent = `Uploaded: ${doc.createdAt ? formatDate(doc.createdAt) : 'Unknown'}`;
  if (doc.processedAt) {
    field(card, 'processedText').textContent = `Processed: ${formatDate(doc.processedAt)}`;
  } else {
    field(card, 'processed').remove();
  }

  field(card, 'status').classList.add(`bg-${statusColor(doc.status)}`);
  field(card, 'statusText').textContent = doc.status;
  if (doc.status !== 'Pending') field(card, 'spinner').remove();

  if (doc.status === 'Completed' && doc.content) {
    field(card, 'ocrText').textContent =
      doc.content.length > PREVIEW_LENGTH ? `${doc.content.slice(0, PREVIEW_LENGTH)}…` : doc.content;
  } else {
    field(card, 'ocrPreview').remove();
  }

  if (doc.summary) {
    field(card, 'summaryText').textContent = doc.summary;
  } else {
    field(card, 'summary').remove();
  }

  field(card, 'delete').addEventListener('click', () => remove(doc.id));
  return card;
}

function render() {
  const container = element('documents');
  if (loading) {
    container.replaceChildren(fromTemplate('loadingTemplate'));
    return;
  }

  const search = currentSearch.toLowerCase();
  const visible = search
    ? documents.filter(
        (doc) =>
          doc.fileName.toLowerCase().includes(search) || (doc.content?.toLowerCase().includes(search) ?? false),
      )
    : documents;

  if (visible.length === 0) {
    const empty = fromTemplate('emptyStateTemplate');
    field(empty, 'message').textContent = currentSearch
      ? 'No documents match your search'
      : 'No documents uploaded yet';
    container.replaceChildren(empty);
    return;
  }

  container.replaceChildren(...visible.map(documentCard));
}

// ---- Actions -----------------------------------------------------------------

async function load() {
  loading = true;
  render();
  try {
    const page = await getDocuments();
    documents = page.items;
  } catch {
    notify('Failed to load documents', 'danger');
  } finally {
    loading = false;
    render();
  }
}

async function upload(file) {
  if (file.type !== 'application/pdf') {
    notify(`${file.name} is not a PDF`, 'warning');
    return;
  }
  try {
    const created = await uploadDocument(file);
    documents = [...documents.filter((doc) => doc.id !== created.id), created];
    render();
    notify(`Uploaded ${file.name}`, 'success');
  } catch (error) {
    notify(
      error instanceof ApiError ? `Failed: ${error.detail ?? 'upload failed'}` : `Error uploading ${file.name}`,
      'danger',
    );
  }
}

async function uploadAll(files) {
  for (const file of files) {
    await upload(file);
  }
}

async function remove(id) {
  if (!confirm('Delete this document?')) return;
  try {
    await deleteDocument(id);
    documents = documents.filter((doc) => doc.id !== id);
    render();
    notify('Document deleted', 'success');
  } catch (error) {
    notify(error instanceof ApiError ? 'Delete failed' : 'Error deleting document', 'danger');
  }
}

async function search() {
  const query = element('searchInput').value.trim();
  if (!query) {
    await clearSearch();
    return;
  }
  try {
    documents = await searchDocuments(query);
    currentSearch = query;
    render();
    notify(`Found ${documents.length} result(s)`, 'info');
  } catch {
    notify('Search failed', 'danger');
  }
}

async function clearSearch() {
  element('searchInput').value = '';
  currentSearch = '';
  await load();
}

// ---- Live updates (Server-Sent Events) ---------------------------------------

function setLiveDisconnected(disconnected) {
  element('liveStatus').hidden = !disconnected;
}

function connectOcrEvents() {
  const events = openOcrEvents();
  events.onopen = () => setLiveDisconnected(false);
  events.onerror = () => {
    setLiveDisconnected(true);
    events.close();
    setTimeout(connectOcrEvents, OCR_RECONNECT_MS);
  };
  events.addEventListener('ocr-completed', () => {
    load();
    notify('OCR completed', 'success');
  });
  events.addEventListener('ocr-failed', () => {
    load();
    notify('OCR failed', 'danger');
  });
}

function connectGenAiEvents() {
  const events = openGenAiEvents();
  events.onopen = () => setLiveDisconnected(false);
  events.onerror = () => {
    setLiveDisconnected(true);
    events.close();
    setTimeout(connectGenAiEvents, SUMMARY_RECONNECT_MS);
  };
  events.addEventListener('genai-completed', () => {
    load();
    notify('Summary generated', 'success');
  });
  events.addEventListener('genai-failed', () => {
    load();
    notify('Summary generation failed', 'danger');
  });
}

// ---- Wiring ------------------------------------------------------------------

const uploadZone = element('uploadZone');
const draggingClasses = ['border-info', 'bg-info', 'bg-opacity-10'];

uploadZone.addEventListener('dragover', (event) => {
  event.preventDefault();
  uploadZone.classList.replace('border-primary', 'border-info');
  uploadZone.classList.add(...draggingClasses);
});
uploadZone.addEventListener('dragleave', () => {
  uploadZone.classList.remove(...draggingClasses);
  uploadZone.classList.add('border-primary');
});
uploadZone.addEventListener('drop', (event) => {
  event.preventDefault();
  uploadZone.classList.remove(...draggingClasses);
  uploadZone.classList.add('border-primary');
  uploadAll(event.dataTransfer.files);
});

element('chooseFilesButton').addEventListener('click', () => element('fileInput').click());
element('fileInput').addEventListener('change', async (event) => {
  await uploadAll(event.target.files);
  event.target.value = '';
});
element('themeToggle').addEventListener('click', toggleTheme);
element('searchButton').addEventListener('click', search);
element('searchInput').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') search();
});
element('clearButton').addEventListener('click', clearSearch);
element('refreshButton').addEventListener('click', load);

applyTheme(localStorage.getItem('theme') === 'dark' ? 'dark' : 'light');
load();
connectOcrEvents();
connectGenAiEvents();
