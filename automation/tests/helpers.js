// Shared helpers: unique made-up test data and an optional admin API session for setup / cleanup.
const { request } = require('@playwright/test');

/** A 2-night stay on a random date in 2029-2030, so parallel testers on the shared site rarely collide. */
function futureStay(nights = 2) {
  const start = new Date(Date.UTC(2029, 0, 1) + Math.floor(Math.random() * 700) * 86_400_000);
  const end = new Date(start.getTime() + nights * 86_400_000);
  const iso = (d) => d.toISOString().slice(0, 10);
  return { checkin: iso(start), checkout: iso(end), nights };
}

const guest = {
  firstname: 'Testa',
  lastname: 'Probington',
  email: 'testa.probington@example.com', // made-up, reserved example domain
  phone: '01234567890',
};

/** Logs in to the admin API with SITE_ADMIN_USERNAME / SITE_ADMIN_PASSWORD. Returns null when they are not set. */
async function adminApi(baseURL) {
  const username = process.env.SITE_ADMIN_USERNAME;
  const password = process.env.SITE_ADMIN_PASSWORD;
  if (!username || !password) return null;
  const ctx = await request.newContext({ baseURL });
  const res = await ctx.post('/api/auth/login', { data: { username, password } });
  if (!res.ok()) throw new Error(`admin login failed: ${res.status()}`);
  return ctx; // the token cookie is kept in this context
}

module.exports = { futureStay, guest, adminApi };
