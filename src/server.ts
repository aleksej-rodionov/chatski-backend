import { createServer } from "node:http";

import { createApp } from "./app.js";

const DEFAULT_PORT = 3000;
const parsedPort = Number.parseInt(process.env.PORT ?? "", 10);
const port = Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : DEFAULT_PORT;

const server = createServer(createApp());

server.listen(port, () => {
  console.log(`Chatski API is listening on http://localhost:${port}`);
});

function shutDown(signal: NodeJS.Signals): void {
  console.log(`${signal} received, shutting down`);

  server.close((error) => {
    if (error) {
      console.error("Failed to close HTTP server", error);
      process.exitCode = 1;
    }
  });
}

process.once("SIGINT", shutDown);
process.once("SIGTERM", shutDown);
