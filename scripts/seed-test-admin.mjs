// Legt einen Testzugang für die Verwaltung an (nur Hash des Passworts), auf Wunsch von David auch für die
// Live-Seite, solange dort keine echten Bestellungen laufen. VOR EINEM ECHTEN START LÖSCHEN:
// dieses Skript, den Aufruf in package.json (vercel-build) und den Eintrag in admin_users
// (delete from admin_users where email = 'test@gewerbe-anmelden.online').
import postgres from "postgres";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) process.exit(0);

const sql = postgres(url, { max: 1 });
try {
  await sql`
    insert into admin_users (email, name, password_hash, totp_secret_enc)
    values ('test@gewerbe-anmelden.online', 'Testzugang', 'scrypt$32768$8$1$6hxQOW8JIBx4lzk7r+yL7Q==$Olg7++lUfpRssETygaSA3cZgdasCybRPsXXPtjQUeo6+/ImNSMERMUEKUKSXp2GQxnhQuG+6RmKu/lkovsL7aQ==', '')
    on conflict (email) do nothing`;
  console.log("Testzugang für die Verwaltung vorhanden.");
} catch (e) {
  console.warn("⚠ Testzugang nicht angelegt:", e.message);
} finally {
  await sql.end();
}
