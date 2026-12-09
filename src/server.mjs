import { createServer } from "node:http";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { simulateRetailStore } from "./digital-twin.mjs";

const port = Number(process.env.PORT ?? 4173);
const MAX_BODY_BYTES = 16_384;

export async function loadRecords(dataDirectory) {
  await mkdir(dataDirectory, { recursive: true });
  const dataFile = path.join(dataDirectory, "retail-digital-twin.json");
  try {
    return JSON.parse(await readFile(dataFile, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

export async function saveRecords(records, dataDirectory) {
  await mkdir(dataDirectory, { recursive: true });
  const dataFile = path.join(dataDirectory, "retail-digital-twin.json");
  await writeFile(dataFile + ".tmp", JSON.stringify(records, null, 2), "utf8");
  await rename(dataFile + ".tmp", dataFile);
}

function send(response, status, body) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;
  let tooLarge = false;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      tooLarge = true;
      chunks.length = 0;
    } else if (!tooLarge) {
      chunks.push(chunk);
    }
  }
  if (tooLarge) {
    const error = new Error(`request body must not exceed ${MAX_BODY_BYTES} bytes`);
    error.status = 413;
    throw error;
  }
  const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("request body must be a JSON object");
  }
  return value;
}

export function createApp(options = {}) {
  const dataDirectory = path.resolve(options.dataDirectory ?? process.env.ECO_DATA_DIR ?? ".data");
  return createServer(async (request, response) => {
    try {
      if (request.method === "GET" && request.url === "/health") {
        return send(response, 200, { status: "ok", service: "eco-retail-digital-twin" });
      }

      if (request.method === "POST" && request.url === "/simulate") {
        return send(response, 200, simulateRetailStore(await readJsonBody(request)));
      }

      if (request.url === "/products") {
        const records = await loadRecords(dataDirectory);
        if (request.method === "GET") return send(response, 200, { records });
        if (request.method === "POST") {
          const value = await readJsonBody(request);
          if (typeof value.id !== "string" || !value.id.trim()) throw new Error("id is required");
          if (typeof value.status !== "string" || !value.status.trim()) throw new Error("status is required");
          const record = {
            ...value,
            id: value.id.trim(),
            status: value.status.trim(),
            createdAt: new Date().toISOString(),
          };
          if (records.some((item) => item.id === record.id)) {
            return send(response, 409, { error: "id already exists" });
          }
          records.push(record);
          await saveRecords(records, dataDirectory);
          return send(response, 201, record);
        }
      }

      send(response, 404, { error: "not found" });
    } catch (error) {
      send(response, error.status ?? 400, {
        error: error instanceof Error ? error.message : "invalid request",
      });
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  createApp().listen(port, "127.0.0.1", () => {
    console.log(`eco-retail-digital-twin listening on http://127.0.0.1:${port}`);
  });
}
