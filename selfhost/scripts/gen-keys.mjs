// Generates a JWT secret plus matching anon / service_role keys for the
// self-hosted backend. Usage: node selfhost/scripts/gen-keys.mjs
import { createHmac, randomBytes } from "node:crypto";

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");

function sign(payload, secret) {
  const head = b64({ alg: "HS256", typ: "JWT" });
  const body = b64(payload);
  const sig = createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
}

const secret = randomBytes(32).toString("hex"); // 64 chars
const iat = Math.floor(Date.now() / 1000);
const exp = iat + 60 * 60 * 24 * 365 * 10; // 10 years

const anon = sign({ role: "anon", iss: "supabase", iat, exp }, secret);
const service = sign({ role: "service_role", iss: "supabase", iat, exp }, secret);

console.log(`JWT_SECRET=${secret}`);
console.log(`ANON_KEY=${anon}`);
console.log(`SERVICE_ROLE_KEY=${service}`);
console.log(`POSTGRES_PASSWORD=${randomBytes(18).toString("hex")}`);
console.log(`INGEST_TOKEN=${randomBytes(24).toString("hex")}`);
console.log(`BROKER_CRED_KEY=${randomBytes(32).toString("hex")}`);
