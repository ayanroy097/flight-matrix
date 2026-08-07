import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { config } from "./config";

let instance: Database.Database | null = null;

export function db(): Database.Database {
  if (instance) return instance;
  fs.mkdirSync(path.dirname(config.databasePath), { recursive: true });
  instance = new Database(config.databasePath);
  instance.pragma("journal_mode = WAL");
  instance.pragma("foreign_keys = ON");
  instance.pragma("busy_timeout = 5000");
  migrate(instance);
  return instance;
}

export function migrate(database = db()): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS search_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      origin TEXT NOT NULL,
      month TEXT NOT NULL,
      scope TEXT NOT NULL,
      min_stay_days INTEGER NOT NULL,
      max_stay_days INTEGER NOT NULL,
      currency TEXT NOT NULL,
      adults INTEGER NOT NULL DEFAULT 1,
      cabins_json TEXT NOT NULL,
      allow_open_jaw INTEGER NOT NULL DEFAULT 1,
      max_stops INTEGER,
      max_duration_minutes INTEGER,
      budget TEXT NOT NULL DEFAULT 'balanced',
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS search_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id INTEGER NOT NULL,
      status TEXT NOT NULL,
      started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      finished_at TEXT,
      provider_requests INTEGER NOT NULL DEFAULT 0,
      message TEXT,
      FOREIGN KEY(profile_id) REFERENCES search_profiles(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS offers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id INTEGER NOT NULL,
      run_id INTEGER NOT NULL,
      route_key TEXT NOT NULL,
      cabin TEXT NOT NULL,
      strategy TEXT NOT NULL,
      outbound_date TEXT NOT NULL,
      return_date TEXT NOT NULL,
      stay_days INTEGER NOT NULL,
      arrival_airport TEXT NOT NULL,
      arrival_city TEXT,
      departure_airport TEXT NOT NULL,
      departure_city TEXT,
      price REAL NOT NULL,
      currency TEXT NOT NULL,
      airlines_json TEXT NOT NULL,
      outbound_stops INTEGER,
      inbound_stops INTEGER,
      outbound_duration_minutes INTEGER,
      inbound_duration_minutes INTEGER,
      mixed_cabin INTEGER NOT NULL DEFAULT 0,
      verified INTEGER NOT NULL DEFAULT 0,
      source_url TEXT,
      score REAL NOT NULL,
      raw_json TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(profile_id) REFERENCES search_profiles(id) ON DELETE CASCADE,
      FOREIGN KEY(run_id) REFERENCES search_runs(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_offers_profile_price ON offers(profile_id, cabin, price);
    CREATE INDEX IF NOT EXISTS idx_offers_route_history ON offers(profile_id, route_key, created_at);
    CREATE INDEX IF NOT EXISTS idx_runs_profile_started ON search_runs(profile_id, started_at DESC);

    CREATE TABLE IF NOT EXISTS provider_cache (
      cache_key TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      created_at_ms INTEGER NOT NULL,
      expires_at_ms INTEGER NOT NULL
    );
  `);
}
