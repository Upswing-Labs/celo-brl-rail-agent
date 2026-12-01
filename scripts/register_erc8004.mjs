#!/usr/bin/env node
/**
 * Register Upswing BRL-Rail Agent on Celo Mainnet ERC-8004 IdentityRegistry
 * (0x8004A169FB4a3325136EB29fA0ceB6D2e539a432) with agentURI pointing to
 * https://upswing-brlrail.upswing-labs.workers.dev/agent.json AND ERC-8021
 * attribution tag `celo_3eb0fab28eb0` appended to the registration calldata!
 *
 * Safe DRY-RUN by default. Pass `--live` with `CELO_AGENT_KEY_FILE` (or `CELO_AGENT_PRIVATE_KEY`)
 * to broadcast on Celo Mainnet (chainId 42220).
 *
 * Examples:
 *   node scripts/register_erc8004.mjs
 *   CELO_AGENT_KEY_FILE=/path/to/key.json node scripts/register_erc8004.mjs --live
 *   CELO_AGENT_KEY_FILE=/path/to/key.json node scripts/register_erc8004.mjs --live --update-uri 123
 */
import { pathToFileURL } from "node:url";
import {
  AGENT_URI,
  AGENT_WALLET_ADDRESS,
  ATTRIBUTION_CODES,
  ATTRIBUTION_TAG,
  CELO_CHAIN_ID,
  CELO_RPC_URL,
  CONTRACTS,
  loadAgentPrivateKey,
  parseCliArgs,
  writeEvidence,
} from "./lib/config.mjs";
import {
  appendAttributionTag,
  decodeAttributionSuffix,
  verifyTransactionAttribution,
} from "./lib/attribution.mjs";

export const ERC8004_REGISTRY_ABI = [
  {
    name: "register",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "agentURI", type: "string" },
      {
        name: "metadata",
        type: "tuple[]",
        components: [
          { name: "metadataKey", type: "string" },
          { name: "metadataValue", type: "bytes" },
        ],
      },
    ],
    outputs: [{ name: "agentId", type: "uint256" }],
  },
  {
    name: "setAgentURI",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "agentId", type: "uint256" },
      { name: "newURI", type: "string" },
    ],
    outputs: [],
  },
  {
    name: "balanceOf",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "owner", type: "address" }],
    outputs: [{ type: "uint256" }],
  },
  {
    name: "tokenURI",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "tokenId", type: "uint256" }],
    outputs: [{ type: "string" }],
  },
  {
    type: "event",
    name: "Registered",
    inputs: [
      { name: "agentId", type: "uint256", indexed: true },
      { name: "agentURI", type: "string", indexed: false },
      { name: "owner", type: "address", indexed: true },
    ],
  },
];

function utf8Hex(text) {
  const bytes = new TextEncoder().encode(text);
  return `0x${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Pure ABI encoder fallback for `register(string,(string,bytes)[])` selector if viem is absent during offline unit tests.
 */
async function buildRegistrationCalldata({ agentUri, updateAgentId }) {
  let viem = null;
  try {
    viem = await import("viem");
  } catch {
    viem = null;
  }

  let rawData;
  let functionName;
  if (updateAgentId !== null) {
    functionName = "setAgentURI";
    if (!viem) {
      throw new Error("viem is required to encode setAgentURI. Run `npm install` inside scripts/.");
    }
    rawData = viem.encodeFunctionData({
      abi: ERC8004_REGISTRY_ABI,
      functionName: "setAgentURI",
      args: [BigInt(updateAgentId), agentUri],
    });
  } else {
    functionName = "register";
    const metadataEntries = [
      { metadataKey: "organization", metadataValue: utf8Hex("Upswing Labs") },
      { metadataKey: "attributionTag", metadataValue: utf8Hex(ATTRIBUTION_TAG) },
    ];
    if (viem) {
      rawData = viem.encodeFunctionData({
        abi: ERC8004_REGISTRY_ABI,
        functionName: "register",
        args: [agentUri, metadataEntries],
      });
    } else {
      // Deterministic selector + UTF-8 preview hex for dependency-free dry-run inspection
      rawData = `0x2088573d${utf8Hex(agentUri).slice(2)}`;
    }
  }

  const tagged = await appendAttributionTag(rawData, ATTRIBUTION_CODES);
  return {
    functionName,
    rawData,
    taggedData: tagged.taggedData,
    suffix: tagged.suffix,
    decodedCodes: tagged.codes,
    usedViem: Boolean(viem),
    usedOfficialAttributionPkg: tagged.usedOfficialPackage,
  };
}

export async function runRegisterErc8004(argv = process.argv.slice(2)) {
  const { options, isLive, flags } = parseCliArgs(argv);
  const agentUri = options["agent-uri"] || AGENT_URI;
  const updateAgentId = options["update-uri"] ? String(options["update-uri"]) : null;
  const forceMint = flags.has("force");

  const call = await buildRegistrationCalldata({ agentUri, updateAgentId });
  const roundTrip = decodeAttributionSuffix(call.taggedData);

  if (!isLive) {
    const dryReport = {
      mode: "DRY_RUN",
      chainId: CELO_CHAIN_ID,
      rpcUrl: CELO_RPC_URL,
      registry: CONTRACTS.ERC8004_IDENTITY,
      expectedOwnerWallet: AGENT_WALLET_ADDRESS,
      functionName: call.functionName,
      agentURI: agentUri,
      attributionTag: ATTRIBUTION_TAG,
      attributionCodes: call.decodedCodes,
      erc8021VerifiedRoundTrip: Boolean(roundTrip?.codes?.includes(ATTRIBUTION_TAG)),
      calldataBytes: (call.taggedData.length - 2) / 2,
      taggedCalldataPreview: `${call.taggedData.slice(0, 74)}...${call.taggedData.slice(-76)}`,
      estimatedGasNote: "~180,000 gas (~0.03-0.05 CELO at 200 gwei; 0 CELO protocol fee)",
      nextLiveCommand:
        "CELO_AGENT_KEY_FILE=<path-to-key.json> node scripts/register_erc8004.mjs --live",
      timestamp: new Date().toISOString(),
    };
    if (flags.has("write-dry-run")) {
      const evidenceFile = writeEvidence("runs/erc8004_registration_dryrun.json", dryReport);
      dryReport.evidenceFile = evidenceFile;
    }
    console.log(JSON.stringify(dryReport, null, 2));
    return dryReport;
  }

  const { createPublicClient, createWalletClient, http, decodeEventLog, formatEther } = await import("viem");
  const { celo } = await import("viem/chains");
  const { privateKeyToAccount } = await import("viem/accounts");

  const { privateKey, source } = loadAgentPrivateKey({ required: true });
  const account = privateKeyToAccount(privateKey);

  const publicClient = createPublicClient({
    chain: celo,
    transport: http(CELO_RPC_URL),
  });
  const walletClient = createWalletClient({
    account,
    chain: celo,
    transport: http(CELO_RPC_URL),
  });

  const [celoBalance, existingNftCount] = await Promise.all([
    publicClient.getBalance({ address: account.address }),
    publicClient.readContract({
      address: CONTRACTS.ERC8004_IDENTITY,
      abi: ERC8004_REGISTRY_ABI,
      functionName: "balanceOf",
      args: [account.address],
    }),
  ]);

  if (celoBalance === 0n) {
    throw new Error(
      `Wallet ${account.address} has 0 CELO on Celo Mainnet (42220). Claim the free 0.25 CELO hackathon faucet first.`
    );
  }

  if (updateAgentId === null && existingNftCount > 0n && !forceMint) {
    const skipped = {
      mode: "LIVE_SKIPPED_ALREADY_REGISTERED",
      chainId: CELO_CHAIN_ID,
      wallet: account.address,
      celoBalance: formatEther(celoBalance),
      existingErc8004Balance: existingNftCount.toString(),
      hint: "Wallet already holds an ERC-8004 NFT. Pass --update-uri <agentId> to update URI, or --force to mint another.",
    };
    console.log(JSON.stringify(skipped, null, 2));
    return skipped;
  }

  // Broadcast raw tagged transaction so ERC-8021 suffix celo_3eb0fab28eb0 is guaranteed in tx.input
  const txHash = await walletClient.sendTransaction({
    to: CONTRACTS.ERC8004_IDENTITY,
    data: call.taggedData,
    value: 0n,
  });

  const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
  if (receipt.status !== "success") {
    throw new Error(`ERC-8004 transaction reverted: ${txHash}`);
  }

  let mintedAgentId = updateAgentId;
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== CONTRACTS.ERC8004_IDENTITY.toLowerCase()) continue;
    try {
      const decoded = decodeEventLog({
        abi: ERC8004_REGISTRY_ABI,
        data: log.data,
        topics: log.topics,
      });
      if (decoded.eventName === "Registered") {
        mintedAgentId = decoded.args.agentId.toString();
        break;
      }
    } catch {
      // ignore non-Registered logs (e.g. ERC-721 Transfer)
    }
  }

  const attributionVerification = await verifyTransactionAttribution({
    publicClient,
    hash: txHash,
    expectedTag: ATTRIBUTION_TAG,
  });

  const liveProof = {
    mode: "LIVE_CONFIRMED",
    chainId: CELO_CHAIN_ID,
    keySource: source,
    wallet: account.address,
    registry: CONTRACTS.ERC8004_IDENTITY,
    functionName: call.functionName,
    agentId: mintedAgentId,
    agentURI: agentUri,
    txHash,
    blockNumber: receipt.blockNumber.toString(),
    gasUsed: receipt.gasUsed.toString(),
    celoscanUrl: `https://celoscan.io/tx/${txHash}`,
    scan8004Url: mintedAgentId ? `https://8004scan.io/agents/celo/${mintedAgentId}` : "https://8004scan.io",
    attributionVerification,
    timestamp: new Date().toISOString(),
  };

  const evidenceFile = writeEvidence("erc8004_registration_proof.json", liveProof);
  liveProof.evidenceFile = evidenceFile;
  console.log(JSON.stringify(liveProof, null, 2));
  return liveProof;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runRegisterErc8004().catch((err) => {
    console.error("[register_erc8004] ERROR:", err?.message || err);
    process.exitCode = 1;
  });
}
