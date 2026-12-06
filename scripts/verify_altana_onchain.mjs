#!/usr/bin/env node
/**
 * Upswing BRL-Rail — Zero-Key Live Celo Mainnet Altana Smart Wallet Onchain Verifier
 *
 * Independently verifies live on Celo Mainnet RPC (zero private keys, zero npm install):
 *   1. EIP-7702 delegation bytecode on Altana Smart Wallet 0xcF1EDFB5C96b9Dd8718444C59BCC773FDF8364a7 (`0xef0100...`)
 *   2. Live eth_getTransactionReceipt confirmation (`status === "0x1"`) for all 3 Altana lifecycle TXs:
 *      - grantSession:        0xf70a9c2f332892009f9b2ef5c31d887cccca9687404cd95609ba503169250401
 *      - inCapAgentExecution: 0x301b05e741ea8a45a834b573e7f7b21070baffa8463192f0cb5641be25b98109
 *      - revokeSession:       0xce2763f4ebf0be12c03b5435d95f269f4c19287fec21638f132535a7d4d68ae1
 *
 * Usage:
 *   node scripts/verify_altana_onchain.mjs [--rpc https://forno.celo.org] [--save]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildAltanaStatusLive } from "../worker/src/agent_metadata.mjs";
import { CONTRACTS } from "../worker/src/constants.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE_FILE = path.resolve(__dirname, "../evidence/altana_live_onchain_receipts.json");
const DEFAULT_RPC_URL = "https://forno.celo.org";

export async function verifyAltanaOnChain({ rpcUrl = DEFAULT_RPC_URL, fetchFn = fetch } = {}) {
  const cfg = {
    chainId: 42220,
    attributionTag: "celo_3eb0fab28eb0",
    celoRpcUrl: rpcUrl,
    contracts: CONTRACTS,
  };
  const status = await buildAltanaStatusLive(cfg, { fetchFn });
  const live = status.liveOnChainVerification || {};
  return {
    mode: "LIVE_ONCHAIN_RPC_VERIFICATION",
    chainId: 42220,
    rpcUrl,
    smartWallet: status.smartWallet,
    eip7702Delegated: Boolean(live.eip7702Delegated),
    delegatedTarget: live.delegatedTarget || null,
    allReceiptsConfirmed: Boolean(live.allReceiptsConfirmed),
    verifiedCount: live.verifiedCount || 0,
    totalExpected: live.totalExpected || 3,
    receipts: live.receipts || null,
    spendGuardPolicy: status.spendGuardPolicy,
    productReviewIssue: status.liveProofs.productReviewIssue,
    timestamp: new Date().toISOString(),
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const rpcIdx = args.indexOf("--rpc");
  const rpcUrl = rpcIdx >= 0 && args[rpcIdx + 1] ? args[rpcIdx + 1] : DEFAULT_RPC_URL;
  const save = args.includes("--save");

  const report = await verifyAltanaOnChain({ rpcUrl });
  console.log(JSON.stringify(report, null, 2));
  if (save) {
    fs.writeFileSync(EVIDENCE_FILE, JSON.stringify(report, null, 2) + "\n", "utf-8");
    console.error(`Saved live Altana onchain receipts to ${EVIDENCE_FILE}`);
  }
  if (!report.allReceiptsConfirmed || !report.eip7702Delegated) {
    process.exitCode = 1;
  }
}
