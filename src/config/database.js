import { MongoClient } from "mongodb";
import config from "./env.js";

let client;
let db;

export const connectDB = async () => {
  if (db) return db;

  client = new MongoClient(config.mongoUri);
  await client.connect();

  db = client.db(config.dbName);

  // Verify the connection is actually usable.
  await db.command({ ping: 1 });
  console.log(`MongoDB connected: ${config.dbName}`);

  return db;
};

export const getDB = () => {
  if (!db) {
    throw new Error("Database not connected. Call connectDB() before using getDB().");
  }
  return db;
};

export const getCollection = (name) => getDB().collection(name);

export const closeDB = async () => {
  if (client) {
    await client.close();
    client = undefined;
    db = undefined;
    console.log("MongoDB connection closed");
  }
};
