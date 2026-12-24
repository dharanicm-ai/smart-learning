const app = require('./app');

const port = process.env.PORT || 3000;
const server = app.listen(port, (err) => {
  if (err) throw err;
  console.log(`Smart Learning running on http://localhost:${port}`);
});

process.on('SIGTERM', () => server.close(() => process.exit(0)));
