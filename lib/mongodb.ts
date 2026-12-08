import { Db, MongoClient } from "mongodb";

declare global {
  var __vampireMongoClientPromise: Promise<MongoClient> | undefined;
}

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017";
const MONGODB_DB = process.env.MONGODB_DB || "vampire_mart";

export async function getMongoClient(): Promise<MongoClient> {
  if (!global.__vampireMongoClientPromise) {
    const client = new MongoClient(MONGODB_URI, {
      serverSelectionTimeoutMS: 2500,
      connectTimeoutMS: 2500,
    });
    global.__vampireMongoClientPromise = client.connect().catch((err) => {
      global.__vampireMongoClientPromise = undefined;
      throw err;
    });
  }
  return global.__vampireMongoClientPromise;
}

export async function getDatabase(): Promise<Db> {
  const client = await getMongoClient();
  return client.db(MONGODB_DB);
}

export async function getDatabaseIfAvailable(): Promise<{
  db: Db | null;
  error: string | null;
}> {
  try {
    const db = await getDatabase();
    await db.command({ ping: 1 });
    return { db, error: null };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unable to reach MongoDB server";
    return { db: null, error: message };
  }
}
