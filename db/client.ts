import dns from "node:dns";
import { MongoClient, type Db } from "mongodb";

export const COLLECTIONS = {
  projects: "projects",
  studies: "studies",
  posts: "posts",
  pageviews: "pageviews",
} as const;

declare global {
  // Reaproveita a conexão entre hot reloads (dev) e invocações (serverless)
  var __mongoClientPromise: Promise<MongoClient> | undefined;
}

export function isDbConfigured() {
  return Boolean(process.env.MONGODB_URI?.trim());
}

export function getClient(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error("MONGODB_URI não definida. Configure em .env.local (veja .env.example).");
  }

  if (!globalThis.__mongoClientPromise) {
    globalThis.__mongoClientPromise = connect(uri).catch((error) => {
      // Não deixa uma falha de conexão "presa" no cache
      globalThis.__mongoClientPromise = undefined;
      throw error;
    });
  }

  return globalThis.__mongoClientPromise;
}

function createClient(uri: string) {
  return new MongoClient(uri, {
    appName: "portfolio",
    // Campos `undefined` são omitidos em vez de virarem `null`
    ignoreUndefined: true,
  });
}

/**
 * URIs `mongodb+srv://` dependem de uma consulta DNS SRV. Em algumas redes locais
 * (ex.: roteador anunciando DNS IPv6 link-local), o resolvedor do Node recusa essa
 * consulta (`querySrv ECONNREFUSED`) mesmo com o DNS do sistema funcionando.
 * Nesse caso, tenta de novo usando resolvedores públicos.
 */
async function connect(uri: string): Promise<MongoClient> {
  try {
    return await createClient(uri).connect();
  } catch (error) {
    const syscall = (error as { syscall?: string } | null)?.syscall;
    if (syscall !== "querySrv") throw error;
    console.warn("[db] Falha na consulta DNS SRV; tentando novamente com DNS público.");
    dns.setServers(["1.1.1.1", "8.8.8.8", ...dns.getServers()]);
    return createClient(uri).connect();
  }
}

export async function getDb(): Promise<Db> {
  const client = await getClient();
  return client.db(process.env.MONGODB_DB?.trim() || "portfolio");
}
