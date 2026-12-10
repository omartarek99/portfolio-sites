// Runs once, on first start with an empty volume (mongosh executes files in /docker-entrypoint-initdb.d).
// The API, worker and backup use this least-privilege user, never the root account.
const dbName = process.env.MONGO_DB || 'vizo';
db.getSiblingDB(dbName).createUser({
  user: process.env.MONGO_APP_USER,
  pwd: process.env.MONGO_APP_PASSWORD,
  roles: [{ role: 'readWrite', db: dbName }],
});
