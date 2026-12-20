// Legt in Vorschau-Deployments einen Testzugang für die Verwaltung an (nur Hash des Passworts).
// In Production wird nichts angelegt, und die Anmeldung mit dieser E-Mail ist dort gesperrt
// (siehe TEST_ADMIN_EMAIL in src/lib/admin/auth-actions.ts). Vor dem Livegang löschen.
import postgres from "postgres";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url || process.env.VERCEL_ENV === "production") process.exit(0);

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
