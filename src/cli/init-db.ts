import { config } from "../lib/config";
import { db } from "../lib/db";

db();
console.log(`Database ready: ${config.databasePath}`);
