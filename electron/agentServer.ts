/**
 * The agent bridge's socket.
 *
 * Listens where agentSocket.ts says, reads one line of JSON from each
 * connection, hands it to the main process to answer, and writes the
 * answer back as one line. What a request means is not known here.
 *
 * The socket is the whole of the bridge's exposure. Whatever can open
 * it can read and change every open document, so it is made readable by
 * its owner alone, it exists only while the bridge is switched on, and
 * it is taken away when the app quits.
 */

import { chmodSync, existsSync, unlinkSync } from "node:fs";
import net from "node:net";
import { MAX_REQUEST_BYTES } from "./agentSocket";

export interface AgentServer {
  close(): void;
}

/** Answers one request, as the text to send back. Never rejects. */
export type AgentHandler = (envelope: unknown) => Promise<string>;

function failure(error: string): string {
  return JSON.stringify({ ok: false, code: "bad-request", error });
}

function removeSocket(socketPath: string): void {
  // A named pipe is not a file, and goes when the server does.
  if (process.platform === "win32") return;
  try {
    if (existsSync(socketPath)) unlinkSync(socketPath);
  } catch {
    // Left behind, it is found and removed the next time the bridge starts.
  }
}

/**
 * Start listening. Null when the socket could not be made, which leaves
 * the app as it would be with the bridge switched off.
 */
export function startAgentServer(socketPath: string, handle: AgentHandler): AgentServer | null {
  // Only one copy of the app runs, so a socket already here was left by
  // one that crashed.
  removeSocket(socketPath);

  const server = net.createServer((connection) => {
    let received = "";
    let answered = false;
    connection.setEncoding("utf8");
    connection.on("data", (chunk: string) => {
      if (answered) return;
      received += chunk;
      if (received.length > MAX_REQUEST_BYTES) {
        answered = true;
        connection.end(`${failure("The request is too large.")}\n`);
        return;
      }
      const end = received.indexOf("\n");
      if (end < 0) return;
      answered = true;
      let envelope: unknown;
      try {
        envelope = JSON.parse(received.slice(0, end));
      } catch {
        connection.end(`${failure("The request is not JSON.")}\n`);
        return;
      }
      void handle(envelope).then((reply) => {
        if (!connection.destroyed) connection.end(`${reply}\n`);
      });
    });
    connection.on("error", () => {
      // The caller went away; there is nobody to answer.
    });
  });

  server.on("error", (error) => {
    console.error(`The agent bridge could not listen on ${socketPath}: ${error.message}`);
  });

  try {
    server.listen(socketPath, () => {
      if (process.platform === "win32") return;
      try {
        chmodSync(socketPath, 0o600);
      } catch {
        // The data folder is the owner's own already.
      }
    });
  } catch {
    return null;
  }

  return {
    close() {
      server.close();
      removeSocket(socketPath);
    },
  };
}
