/**
 * Upswing BRL-Rail Agent — Read-Only MCP (Model Context Protocol 2025-06-18) JSON-RPC Router.
 * Extracted from worker/src/index.mjs to keep the core Worker entrypoint compact and auditable.
 */
import { buildX402Challenge } from "./agent_metadata.mjs";
import { validateAgentVaultAction } from "./agent_vault.mjs";
import { addressToAgentKey } from "./self_crypto.mjs";

export async function handleMcp(request, cfg, { fetchLiveCorridor, selfAgentService, jsonResponse }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }
  const id = body?.id ?? null;
  const method = body?.method;

  if (method === "initialize") {
    return jsonResponse({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2025-06-18",
        serverInfo: { name: "upswing-brlrail-agent", version: "1.0.0" },
        capabilities: { tools: {} },
      },
    });
  }

  if (method === "tools/list") {
    return jsonResponse({
      jsonrpc: "2.0",
      id,
      result: {
        tools: [
          {
            name: "get_corridor_live",
            description: "Fetch live Celo Mainnet USDt <-> Ripio wBRL orderbook and spread from Textile FX.",
            inputSchema: { type: "object", properties: {} },
          },
          {
            name: "get_x402_pricing",
            description: "Return x402 v2 payment requirements for USDt (EIP-3009) and Ripio wBRL (Permit2).",
            inputSchema: { type: "object", properties: {} },
          },
          {
            name: "check_self_agent_status",
            description: "Query live Celo Mainnet SelfAgentRegistry (0xaC3D...5944) proof-of-human status for an EVM agent address.",
            inputSchema: {
              type: "object",
              properties: {
                address: { type: "string", description: "Optional EVM address (defaults to Upswing BRL-Rail agent wallet)" },
              },
            },
          },
          {
            name: "validate_agent_vault_tokens",
            description: "Validate an Agent Vault fill_login / pay_request payload against mock-token grammar, URL locking, and spend limits.",
            inputSchema: {
              type: "object",
              properties: {
                action: { type: "string", enum: ["fill_login", "fill_checkout", "pay_request"] },
                targetUrl: { type: "string" },
                fields: { type: "array" },
              },
            },
          },
        ],
      },
    });
  }

  if (method === "tools/call") {
    const toolName = body?.params?.name;
    const toolArgs = body?.params?.arguments || {};
    if (toolName === "get_corridor_live") {
      const corridor = await fetchLiveCorridor(cfg);
      return jsonResponse({
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: JSON.stringify(corridor, null, 2) }] },
      });
    }
    if (toolName === "get_x402_pricing") {
      const challenge = buildX402Challenge({
        resourceUrl: `${cfg.publicUrl}/v1/x402/fx-quote`,
        description: "Live Celo USDt <-> Ripio wBRL institutional FX quote",
        payTo: cfg.payTo,
        attributionTag: cfg.attributionTag,
      });
      return jsonResponse({
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: JSON.stringify(challenge, null, 2) }] },
      });
    }
    if (toolName === "check_self_agent_status") {
      const targetAddr = String(toolArgs.address || cfg.payTo).trim();
      const onChain = await selfAgentService.readOnChainStatus(addressToAgentKey(targetAddr), {
        rpcUrl: cfg.celoRpcUrl,
        registryAddress: cfg.selfAgentRegistry,
      });
      return jsonResponse({
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: JSON.stringify(onChain, null, 2) }] },
      });
    }
    if (toolName === "validate_agent_vault_tokens") {
      const report = validateAgentVaultAction(toolArgs);
      return jsonResponse({
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: JSON.stringify(report, null, 2) }] },
      });
    }
    return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${toolName}` } }, 404);
  }

  return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } }, 404);
}
