const { createApp } = require('./app');

const port = process.env.PORT || 4000;
const { server } = createApp();
server.listen(port, () => console.log(`Kitchen Order Tracker on http://localhost:${port}`));
