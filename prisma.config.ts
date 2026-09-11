import "dotenv/config";
import { defineConfig } from "prisma/config";

const user = process.env.DB_USER || process.env.DB_USERNAME || "postgres";
const password = process.env.DB_PASSWORD
  ? encodeURIComponent(process.env.DB_PASSWORD)
  : "";
const host = process.env.DB_HOST || "localhost";
const port = process.env.DB_PORT || "5432";
const dbName = process.env.DB_NAME || process.env.DB_DATABASE || "postgres";

const databaseUrl =
  process.env.DATABASE_URL ||
  `postgresql://${user}:${password}@${host}:${port}/${dbName}?schema=public`;

// Đảm bảo process.env.DATABASE_URL luôn có giá trị cho Prisma schema
process.env.DATABASE_URL = databaseUrl;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  engine: "classic",
  datasource: {
    url: databaseUrl,
  },
});
