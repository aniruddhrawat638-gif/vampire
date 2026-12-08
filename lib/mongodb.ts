import { Db, MongoClient, ServerApiVersion } from "mongodb";

declare global {
  var __vampireMongoClientPromise: Promise<MongoClient> | undefined;
  var __vampireMongoUri: string | undefined;
}

export async function getMongoClient(): Promise<MongoClient> {
  const uri = (
    process.env.MONGODB_URI || "mongodb://127.0.0.1:27017"
  ).trim();

  if (
    !global.__vampireMongoClientPromise ||
    global.__vampireMongoUri !== uri
  ) {
    global.__vampireMongoUri = uri;
    const isAtlas =
      uri.startsWith("mongodb+srv://") || uri.includes(".mongodb.net");

    const client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      autoSelectFamily: false,
      ...(isAtlas
        ? {
            serverApi: {
              version: ServerApiVersion.v1,
              strict: false,
              deprecationErrors: false,
            },
          }
        : {}),
    });

    global.__vampireMongoClientPromise = client.connect().catch((err) => {
      global.__vampireMongoClientPromise = undefined;
      global.__vampireMongoUri = undefined;
      throw err;
    });
  }

  return global.__vampireMongoClientPromise;
}

export async function getDatabase(): Promise<Db> {
  const dbName = (process.env.MONGODB_DB || "vampire_mart").trim();
  const client = await getMongoClient();
  return client.db(dbName);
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
    global.__vampireMongoClientPromise = undefined;
    global.__vampireMongoUri = undefined;
    const message =
      err instanceof Error ? err.message : "Unable to reach MongoDB server";
    return { db: null, error: message };
  }
}
