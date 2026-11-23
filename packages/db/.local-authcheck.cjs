const { Client } = require('pg');

(async () => {
  for (const [user, password] of [
    ['lobbystack_auth', 'replace-with-auth-password'],
    ['lobbystack_app', 'replace-with-app-password'],
  ]) {
    const client = new Client({ host: '127.0.0.1', port: 15433, user, password, database: 'lobbystack' });
    try {
      await client.connect();
      const result = await client.query('SELECT id, email, normalized_email, email_verified FROM users WHERE email = $1', ['localtest@example.com']);
      console.log(user, JSON.stringify(result.rows));
      await client.end();
    } catch (error) {
      console.log(user, 'ERROR', error.message);
    }
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
