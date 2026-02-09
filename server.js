import express from "express";
import { MongoClient, ObjectId } from "mongodb";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = process.env.PORT || 3000;
const mongoUri = process.env.MONGODB_URI;

if (!mongoUri) {
  console.error("MONGODB_URI is not set in .env");
  process.exit(1);
}

const client = new MongoClient(mongoUri);
let clientPromise = null;

async function getClient() {
  if (!clientPromise) {
    clientPromise = client.connect();
  }
  return clientPromise;
}

function parseDefaultDb(uri) {
  try {
    const afterSlash = uri.split("/").pop() || "";
    const name = afterSlash.split("?")[0];
    return name || "";
  } catch {
    return "";
  }
}

function coerceId(id) {
  if (!id) return null;
  if (ObjectId.isValid(id) && String(new ObjectId(id)) === id) {
    return new ObjectId(id);
  }
  return id;
}

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/config", (req, res) => {
  res.json({
    defaultDb: parseDefaultDb(mongoUri)
  });
});

app.get("/api/collections", async (req, res) => {
  const dbName = String(req.query.db || "").trim();
  if (!dbName) return res.status(400).json({ error: "db is required" });

  try {
    const conn = await getClient();
    const collections = await conn.db(dbName).listCollections().toArray();
    res.json({
      collections: collections.map((c) => c.name).sort()
    });
  } catch (err) {
    res.status(500).json({ error: err.message || "Failed to list collections" });
  }
});

app.get("/api/documents", async (req, res) => {
  const dbName = String(req.query.db || "").trim();
  const collectionName = String(req.query.collection || "").trim();
  if (!dbName || !collectionName) {
    return res.status(400).json({ error: "db and collection are required" });
  }

  const limit = Math.min(Number(req.query.limit || 20), 200);
  const page = Math.max(Number(req.query.page || 1), 1);
  const skip = (page - 1) * limit;

  let filter = {};
  let sort = { _id: -1 };

  try {
    if (req.query.filter) {
      filter = JSON.parse(String(req.query.filter));
    }
  } catch {
    return res.status(400).json({ error: "Invalid filter JSON" });
  }

  try {
    if (req.query.sort) {
      sort = JSON.parse(String(req.query.sort));
    }
  } catch {
    return res.status(400).json({ error: "Invalid sort JSON" });
  }

  try {
    const conn = await getClient();
    const col = conn.db(dbName).collection(collectionName);

    const [items, total] = await Promise.all([
      col.find(filter).sort(sort).skip(skip).limit(limit).toArray(),
      col.countDocuments(filter)
    ]);

    res.json({
      items,
      total,
      page,
      limit
    });
  } catch (err) {
    res.status(500).json({ error: err.message || "Failed to fetch documents" });
  }
});

app.post("/api/document", async (req, res) => {
  const { db, collection, document } = req.body || {};
  const dbName = String(db || "").trim();
  const collectionName = String(collection || "").trim();

  if (!dbName || !collectionName || !document || typeof document !== "object") {
    return res.status(400).json({ error: "db, collection, and document are required" });
  }

  try {
    const conn = await getClient();
    const col = conn.db(dbName).collection(collectionName);
    const result = await col.insertOne(document);
    res.json({ insertedId: result.insertedId });
  } catch (err) {
    res.status(500).json({ error: err.message || "Failed to insert document" });
  }
});

app.put("/api/document/:id", async (req, res) => {
  const { id } = req.params;
  const { db, collection, update } = req.body || {};
  const dbName = String(db || "").trim();
  const collectionName = String(collection || "").trim();

  if (!dbName || !collectionName || !update || typeof update !== "object") {
    return res.status(400).json({ error: "db, collection, and update are required" });
  }

  const filterId = coerceId(id);
  if (filterId === null) {
    return res.status(400).json({ error: "Invalid id" });
  }

  const updateDoc = { ...update };
  delete updateDoc._id;

  try {
    const conn = await getClient();
    const col = conn.db(dbName).collection(collectionName);
    const result = await col.updateOne({ _id: filterId }, { $set: updateDoc });
    res.json({ matchedCount: result.matchedCount, modifiedCount: result.modifiedCount });
  } catch (err) {
    res.status(500).json({ error: err.message || "Failed to update document" });
  }
});

app.delete("/api/document/:id", async (req, res) => {
  const { id } = req.params;
  const dbName = String(req.query.db || "").trim();
  const collectionName = String(req.query.collection || "").trim();

  if (!dbName || !collectionName) {
    return res.status(400).json({ error: "db and collection are required" });
  }

  const filterId = coerceId(id);
  if (filterId === null) {
    return res.status(400).json({ error: "Invalid id" });
  }

  try {
    const conn = await getClient();
    const col = conn.db(dbName).collection(collectionName);
    const result = await col.deleteOne({ _id: filterId });
    res.json({ deletedCount: result.deletedCount });
  } catch (err) {
    res.status(500).json({ error: err.message || "Failed to delete document" });
  }
});

app.get("/api/document/:id", async (req, res) => {
  const { id } = req.params;
  const dbName = String(req.query.db || "").trim();
  const collectionName = String(req.query.collection || "").trim();

  if (!dbName || !collectionName) {
    return res.status(400).json({ error: "db and collection are required" });
  }

  const filterId = coerceId(id);
  if (filterId === null) {
    return res.status(400).json({ error: "Invalid id" });
  }

  try {
    const conn = await getClient();
    const col = conn.db(dbName).collection(collectionName);
    const doc = await col.findOne({ _id: filterId });
    res.json({ item: doc });
  } catch (err) {
    res.status(500).json({ error: err.message || "Failed to fetch document" });
  }
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(port, () => {
  console.log(`Mongo Explorer running on http://localhost:${port}`);
});
