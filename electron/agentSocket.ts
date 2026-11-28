/**
 * Where the agent bridge listens, and how its messages are framed.
 *
 * Shared by the app, which listens, and the `plates` command, which
 * calls: plain Node and nothing of Electron's, so the command can be run
 * with nothing but Node installed.
 *
 * A Unix socket in the app's data folder, and on Windows a named pipe,
 * which has no folder to be in. One request to a connection: a line of
 * JSON in, a line of JSON back, and the connection closes.
 */

import os from "node:os";
import path from "node:path";

/** Names another socket, for a test run or a second copy of the app. */
export const SOCKET_ENV = "ASCII_PLATES_SOCKET";

/** Turns the bridge on whatever Settings says, for a test run. */
export const ENABLE_ENV = "ASCII_PLATES_AGENT";

const SOCKET_NAME = "agent.sock";

/**
 * The app's data folder, worked out the way Electron does, for the
 * command, which has no Electron to ask. The app itself passes the
 * folder it is really using.
 */
export function defaultUserData(): string {
  const home = os.homedir();
  if (process.platform === "darwin") {
    return path.join(home, "Library", "Application Support", "ascii-plates");
  }
  if (process.platform === "win32") {
    return path.join(process.env.APPDATA ?? path.join(home, "AppData", "Roaming"), "ascii-plates");
  }
  return path.join(process.env.XDG_CONFIG_HOME ?? path.join(home, ".config"), "ascii-plates");
}

export function agentSocketPath(userData: string = defaultUserData()): string {
  const named = process.env[SOCKET_ENV];
  if (named) return named;
  if (process.platform === "win32") {
    // A pipe is named, not placed, so it is named for the person: two
    // people at one machine must not find each other's.
    return `\\\\.\\pipe\\ascii-plates-agent-${os.userInfo().username}`;
  }
  return path.join(userData, SOCKET_NAME);
}

/** Which window a request is for. Left out, it is the one last in front. */
export interface AgentTarget {
  /** A window's id, as `windows` lists them. */
  window?: number;
  /** A document by its path, or by its name where one window has that name. */
  file?: string;
}

/** What the command sends: who it is for, and the request itself. */
export interface AgentEnvelope {
  target?: AgentTarget;
  request: { cmd: string } & Record<string, unknown>;
}

/** The most a request may be: a script, never a picture. */
export const MAX_REQUEST_BYTES = 8 * 1024 * 1024;
