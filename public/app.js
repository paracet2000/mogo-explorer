const statusEl = document.getElementById("status");
const dbInput = document.getElementById("dbInput");
const collectionSelect = document.getElementById("collectionSelect");
const refreshCollectionsBtn = document.getElementById("refreshCollections");
const loadDocsBtn = document.getElementById("loadDocs");
const filterInput = document.getElementById("filterInput");
const sortInput = document.getElementById("sortInput");
const pageInput = document.getElementById("pageInput");
const limitInput = document.getElementById("limitInput");
const docsList = document.getElementById("docsList");
const docMeta = document.getElementById("docMeta");
const createInput = document.getElementById("createInput");
const createBtn = document.getElementById("createBtn");
const updateInput = document.getElementById("updateInput");
const updateBtn = document.getElementById("updateBtn");
const selectedDoc = document.getElementById("selectedDoc");

let currentDocs = [];
let selectedId = null;

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.style.borderColor = isError ? "#c84b31" : "#e1d6c7";
}

async function fetchJSON(url, options) {
  const res = await fetch(url, options);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Request failed");
  }
  return data;
}

async function loadConfig() {
  const config = await fetchJSON("/api/config");
  if (config.defaultDb && !dbInput.value) {
    dbInput.value = config.defaultDb;
  }
}

async function loadCollections() {
  const db = dbInput.value.trim();
  if (!db) {
    setStatus("Please enter a database name", true);
    return;
  }

  setStatus("Loading collections...");
  const data = await fetchJSON(`/api/collections?db=${encodeURIComponent(db)}`);
  collectionSelect.innerHTML = "";
  data.collections.forEach((name) => {
    const opt = document.createElement("option");
    opt.value = name;
    opt.textContent = name;
    collectionSelect.appendChild(opt);
  });
  setStatus(`Loaded ${data.collections.length} collections`);
}

async function loadDocuments() {
  const db = dbInput.value.trim();
  const collection = collectionSelect.value;
  if (!db || !collection) {
    setStatus("Please select a database and collection", true);
    return;
  }

  const params = new URLSearchParams();
  params.set("db", db);
  params.set("collection", collection);
  params.set("page", pageInput.value || "1");
  params.set("limit", limitInput.value || "20");

  if (filterInput.value.trim()) {
    params.set("filter", filterInput.value.trim());
  }
  if (sortInput.value.trim()) {
    params.set("sort", sortInput.value.trim());
  }

  setStatus("Loading documents...");
  const data = await fetchJSON(`/api/documents?${params.toString()}`);
  currentDocs = data.items || [];
  renderDocs();
  docMeta.textContent = `${data.total} total | page ${data.page}`;
  setStatus("Documents loaded");
}

function renderDocs() {
  docsList.innerHTML = "";
  if (currentDocs.length === 0) {
    docsList.innerHTML = "<div class=\"hint\">No documents found</div>";
    return;
  }

  currentDocs.forEach((doc) => {
    const card = document.createElement("div");
    card.className = "doc-card";

    const pre = document.createElement("pre");
    pre.textContent = JSON.stringify(doc, null, 2);

    const actions = document.createElement("div");
    actions.className = "doc-actions";

    const editBtn = document.createElement("button");
    editBtn.className = "ghost";
    editBtn.textContent = "Edit";
    editBtn.onclick = () => selectDoc(doc);

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "ghost";
    deleteBtn.textContent = "Delete";
    deleteBtn.onclick = () => deleteDoc(doc);

    actions.appendChild(editBtn);
    actions.appendChild(deleteBtn);

    card.appendChild(pre);
    card.appendChild(actions);
    docsList.appendChild(card);
  });
}

function selectDoc(doc) {
  selectedId = String(doc._id);
  selectedDoc.textContent = `Selected: ${selectedId}`;
  updateInput.value = JSON.stringify(doc, null, 2);
}

async function createDoc() {
  const db = dbInput.value.trim();
  const collection = collectionSelect.value;
  if (!db || !collection) {
    setStatus("Please select a database and collection", true);
    return;
  }

  let document = null;
  try {
    document = JSON.parse(createInput.value || "{}");
  } catch {
    setStatus("Invalid JSON in create", true);
    return;
  }

  setStatus("Creating document...");
  await fetchJSON("/api/document", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ db, collection, document })
  });
  createInput.value = "";
  await loadDocuments();
}

async function updateDoc() {
  const db = dbInput.value.trim();
  const collection = collectionSelect.value;
  if (!db || !collection || !selectedId) {
    setStatus("Select a document to update", true);
    return;
  }

  let update = null;
  try {
    update = JSON.parse(updateInput.value || "{}");
  } catch {
    setStatus("Invalid JSON in update", true);
    return;
  }

  setStatus("Updating document...");
  await fetchJSON(`/api/document/${encodeURIComponent(selectedId)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ db, collection, update })
  });
  await loadDocuments();
}

async function deleteDoc(doc) {
  const db = dbInput.value.trim();
  const collection = collectionSelect.value;
  if (!db || !collection) {
    setStatus("Please select a database and collection", true);
    return;
  }

  if (!confirm(`Delete document ${doc._id}?`)) return;

  setStatus("Deleting document...");
  await fetchJSON(`/api/document/${encodeURIComponent(String(doc._id))}?db=${encodeURIComponent(db)}&collection=${encodeURIComponent(collection)}`, {
    method: "DELETE"
  });
  await loadDocuments();
}

refreshCollectionsBtn.addEventListener("click", () => {
  loadCollections().catch((err) => setStatus(err.message, true));
});

loadDocsBtn.addEventListener("click", () => {
  loadDocuments().catch((err) => setStatus(err.message, true));
});

createBtn.addEventListener("click", () => {
  createDoc().catch((err) => setStatus(err.message, true));
});

updateBtn.addEventListener("click", () => {
  updateDoc().catch((err) => setStatus(err.message, true));
});

window.addEventListener("load", async () => {
  try {
    await loadConfig();
    await loadCollections();
    await loadDocuments();
  } catch (err) {
    setStatus(err.message, true);
  }
});
