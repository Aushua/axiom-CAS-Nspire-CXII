// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { handleAgent } from "./agent";
import type { Env } from "./common";

// Nothing below reaches the database, so the bindings can be empty.
const env = { AGENT_TOKEN: "secret-token-123" } as unknown as Env;
const rpc = (body: unknown, token = "secret-token-123") =>
  handleAgent(new Request("https://feedback.test/mcp", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) }), env, "/mcp");

describe("agent API", () => {
  it("answers nobody without the right token, or when no token is set", async () => {
    expect((await rpc({ jsonrpc: "2.0", id: 1, method: "ping" }, "wrong")).status).toBe(401);
    const unset = await handleAgent(new Request("https://feedback.test/api/agent/board", { headers: { Authorization: "Bearer anything" } }), {} as Env, "/api/agent/board");
    expect(unset.status).toBe(401);
  });
  it("speaks MCP: initialize, notifications, tools/list, unknown methods", async () => {
    const init = await (await rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } })).json<{ result: { protocolVersion: string; capabilities: object } }>();
    expect(init.result.protocolVersion).toBe("2025-03-26");
    expect(init.result.capabilities).toHaveProperty("tools");
    expect((await rpc({ jsonrpc: "2.0", method: "notifications/initialized" })).status).toBe(202);
    const list = await (await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" })).json<{ result: { tools: { name: string; annotations: { readOnlyHint: boolean } }[] } }>();
    expect(list.result.tools.map((t) => t.name)).toEqual(["board_overview", "list_posts", "get_post", "get_roadmap", "export_board", "add_comment", "create_post", "update_post", "delete_post"]);
    // Reads say so; the writes (as Axiom) don't.
    expect(list.result.tools.filter((t) => !t.annotations.readOnlyHint).map((t) => t.name)).toEqual(["add_comment", "create_post", "update_post", "delete_post"]);
    const unknown = await (await rpc({ jsonrpc: "2.0", id: 3, method: "resources/list" })).json<{ error: { code: number } }>();
    expect(unknown.error.code).toBe(-32601);
  });
  it("deletes only a post, and wants JSON for a write", async () => {
    const call = (method: string, path: string, body?: string) =>
      handleAgent(new Request(`https://feedback.test${path}`, { method, body, headers: { Authorization: "Bearer secret-token-123" } }), env, path).catch((e: { status: number }) => e);
    expect(((await call("DELETE", "/api/agent/comments/1")) as { status: number }).status).toBe(404);
    expect(((await call("POST", "/api/agent/posts", "not json")) as { status: number }).status).toBe(400);
  });
});
