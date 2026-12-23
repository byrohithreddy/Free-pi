import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import express from "express";
import worker from "./backend/src/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";
const isProd = process.env.NODE_ENV === "production";
const frontendDir = path.resolve(__dirname, "frontend");
const frontendDist = path.resolve(frontendDir, "dist");

// Ephemeral in-memory secrets when environment variables are not configured.
const fallbackSecret = crypto.randomBytes(32).toString("hex");
const JWT_SECRET = process.env.JWT_SECRET || fallbackSecret;
const TRANSACTION_SECRET = process.env.TRANSACTION_SECRET || JWT_SECRET;

// ---------------------------------------------------------------------------
// In-memory SQLite (node:sqlite) wrapped in Cloudflare D1's prepare/bind API
// ---------------------------------------------------------------------------
const sqliteDb = new DatabaseSync(":memory:");
const schemaSql = fs.readFileSync(
  path.resolve(__dirname, "backend/schema.sql"),
  "utf-8",
);
sqliteDb.exec(schemaSql);

function ensureColumn(table, column, definition) {
  const cols = sqliteDb.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    sqliteDb.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn("merchants", "payee_name", "TEXT");
ensureColumn("merchants", "merchant_category", "TEXT NOT NULL DEFAULT '0000'");
ensureColumn("merchants", "rotation_enabled", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("merchants", "rotation_mode", "TEXT NOT NULL DEFAULT 'RANDOM'");
ensureColumn("merchants", "rotation_upi_ids", "TEXT NOT NULL DEFAULT '[]'");
ensureColumn("merchants", "rotation_index", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("transactions", "receiving_upi_id", "TEXT");

function createStatement(sql, boundArgs = []) {
  return {
    bind(...args) {
      return createStatement(sql, args);
    },
    async first() {
      const row = sqliteDb.prepare(sql).get(...boundArgs);
      return row ? { ...row } : null;
    },
    async all() {
      const rows = sqliteDb.prepare(sql).all(...boundArgs);
      return { results: rows.map((row) => ({ ...row })) };
    },
    async run() {
      const info = sqliteDb.prepare(sql).run(...boundArgs);
      return { success: true, meta: { changes: info.changes, last_row_id: info.lastInsertRowid } };
    },
  };
}

const d1Adapter = {
  prepare(sql) {
    return createStatement(sql);
  },
};

function resolveRequestOrigin(req) {
  if (isProd && process.env.FRONTEND_URL) {
    return process.env.FRONTEND_URL.replace(/\/+$/, "");
  }
  const forwardedProto = req.get("x-forwarded-proto");
  const proto = forwardedProto ? forwardedProto.split(",")[0].trim() : req.protocol || "http";
  const host = req.get("x-forwarded-host") || req.get("host");
  if (!host) return "";
  return `${proto}://${host}`;
}

async function handleWorkerRequest(req, res) {
  try {
    // Use localhost HTTP internally so the Worker's HTTPS redirect guard never loops behind a proxy.
    const internalUrl = `http://localhost:${PORT}${req.originalUrl}`;
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (value === undefined) continue;
      if (Array.isArray(value)) {
        for (const item of value) headers.append(key, item);
      } else {
        headers.set(key, value);
      }
    }

    const method = req.method.toUpperCase();
    const hasBody = method !== "GET" && method !== "HEAD" && Buffer.isBuffer(req.body) && req.body.length > 0;
    const webRequest = new Request(internalUrl, {
      method,
      headers,
      body: hasBody ? req.body : undefined,
    });

    const env = {
      DB: d1Adapter,
      JWT_SECRET,
      TRANSACTION_SECRET,
      FRONTEND_URL: resolveRequestOrigin(req),
      ADMIN_GROWTH_USERNAME: process.env.ADMIN_GROWTH_USERNAME,
      ADMIN_GROWTH_PASSWORD: process.env.ADMIN_GROWTH_PASSWORD,
      NODE_ENV: process.env.NODE_ENV || "development",
    };

    const webResponse = await worker.fetch(webRequest, env, {
      waitUntil() {},
      passThroughOnException() {},
    });

    res.status(webResponse.status);
    webResponse.headers.forEach((value, key) => {
      if (key.toLowerCase() === "content-length") return;
      res.setHeader(key, value);
    });

    const arrayBuffer = await webResponse.arrayBuffer();
    res.send(Buffer.from(arrayBuffer));
  } catch (err) {
    console.error("[server] Worker proxy error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
}

async function startServer() {
  const app = express();
  app.set("trust proxy", true);

  // Mount Cloudflare Worker API routes under /api
  app.use(
    "/api",
    express.raw({ type: "*/*", limit: "2mb" }),
    handleWorkerRequest,
  );

  if (isProd) {
    app.use(express.static(frontendDist));
    app.use((req, res, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") return next();
      res.sendFile(path.join(frontendDist, "index.html"));
    });
  } else {
    const frontendRequire = createRequire(path.join(frontendDir, "package.json"));
    const viteEntry = frontendRequire.resolve("vite");
    const { createServer: createViteServer } = await import(pathToFileURL(viteEntry).href);
    const vite = await createViteServer({
      configFile: path.resolve(frontendDir, "vite.config.ts"),
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`[Free Pi] Server listening on http://${HOST}:${PORT} (${isProd ? "production" : "development"})`);
  });
}

startServer().catch((err) => {
  console.error("[Free Pi] Failed to start server:", err);
  process.exit(1);
});
