# Upswing BRL-Rail Agent (Celo Mainnet)

<p align="center">
  <img src="./assets/upswing_brlrail_logo.png" alt="Upswing BRL-Rail Agent Logo" width="144" height="144"/>
</p>

> **Autonomous Brazilian Real (`Ripio wBRL`) ↔ `USD₮` Stablecoin Corridor, Celo Native x402 Machine-Payable FX Intelligence API, Altana Smart Agentic Wallet Zero-Ruin Spend Guard, Self Agent ID Proof-of-Human Verification, and Agent Vault Zero-Credential Connector on Celo Mainnet (`chainId: 42220`).**  
> Built by **Upswing Labs** (`ops@upswing-labs.dev` · `@upswinglabs`) for **Loops House — Agents Open for Business** (All 4 Tracks: *Stablecoin Corridors / Textile FX*, *Altana Smart Agentic Wallets*, *Verified Agent Payments / Self Agent ID*, and *Online & Onchain Checkout / Agent Vault*).

---

## Live Production Endpoints & Onchain Identity

| Component | Live Verified Value |
|---|---|
| **Production Dashboard & x402 API** | [`https://upswing-brlrail.upswing-labs.workers.dev`](https://upswing-brlrail.upswing-labs.workers.dev) (`$0/mo` Cloudflare Workers Free Tier) |
| **ERC-8004 Identity NFT (Live)** | Agent **`#10154`** ([`8004scan.io/agents/celo/10154`](https://8004scan.io/agents/celo/10154)) |
| **ERC-8004 Metadata URI** | [`https://upswing-brlrail.upswing-labs.workers.dev/agent.json`](https://upswing-brlrail.upswing-labs.workers.dev/agent.json) (also `/.well-known/agent-card.json`) |
| **Live Corridor Telemetry (Free)** | [`https://upswing-brlrail.upswing-labs.workers.dev/api/corridor/live`](https://upswing-brlrail.upswing-labs.workers.dev/api/corridor/live) |
| **x402 FX Corridor Quote (`$0.005 USD₮` / `0.03 wBRL`)** | [`https://upswing-brlrail.upswing-labs.workers.dev/v1/x402/fx-quote`](https://upswing-brlrail.upswing-labs.workers.dev/v1/x402/fx-quote) *(auto 60% off with Self Agent ID)* |
| **Track 3 · Self-Verified x402 Tier (`$0.002 USD₮` / `0.012 wBRL`)** | [`https://upswing-brlrail.upswing-labs.workers.dev/v1/x402/verified-fx-quote`](https://upswing-brlrail.upswing-labs.workers.dev/v1/x402/verified-fx-quote) *(HTTP 403 if unverified; shared per-human nullifier quota)* |
| **Track 3 · Self Agent ID Live Status & Badge** | [`https://upswing-brlrail.upswing-labs.workers.dev/self-agent`](https://upswing-brlrail.upswing-labs.workers.dev/self-agent) |
| **Track 4 · Agent Vault Status, Validator & Webhook** | [`https://upswing-brlrail.upswing-labs.workers.dev/agent-vault`](https://upswing-brlrail.upswing-labs.workers.dev/agent-vault) · `POST /api/agent-vault/validate-tokens` · `POST /api/agent-vault/webhook` |
| **x402 Zero-Ruin Guard Check (`$0.005 USD₮` / `0.03 wBRL`)** | [`https://upswing-brlrail.upswing-labs.workers.dev/v1/x402/guard-check`](https://upswing-brlrail.upswing-labs.workers.dev/v1/x402/guard-check) |
| **Health Endpoint** | [`https://upswing-brlrail.upswing-labs.workers.dev/health`](https://upswing-brlrail.upswing-labs.workers.dev/health) |
| **Agent / PayTo Wallet (Celo Mainnet `42220`)** | `0x4d9E88F9bA578d546cdb620219f8F519fF11B1c0` |
| **Official ERC-8021 Attribution Tag** | **`celo_3eb0fab28eb0`** (appCode: `["upswing_brlrail", "celo_3eb0fab28eb0"]`) |
| **Public Repository** | [`https://github.com/Upswing-Labs/celo-brl-rail-agent`](https://github.com/Upswing-Labs/celo-brl-rail-agent) |

---

## System Architecture

```mermaid
flowchart TB
    subgraph EDGE["Cloudflare Worker ($0 Free Tier) — upswing-brlrail.upswing-labs.workers.dev"]
        UI["Obsidian Dark Live Dashboard (GET /)"]
        AGENTJSON["ERC-8004 / A2A Metadata (GET /agent.json)"]
        CORRIDOR["Live USDt <-> wBRL Orderbook (GET /api/corridor/live)"]
        X402FX["x402 FX Quote API (GET /v1/x402/fx-quote)"]
        X402GUARD["x402 Zero-Ruin Guard API (GET /v1/x402/guard-check)"]
    end

    subgraph CELO["Celo Mainnet (chainId: 42220) — Tagged ERC-8021: celo_3eb0fab28eb0"]
        FAC["Celo Hosted x402 Facilitator (api.x402.celo.org)<br/>USDt EIP-3009 + wBRL Permit2 ('Real Brasileño' + eip2612GasSponsoring)"]
        ERC8004["ERC-8004 IdentityRegistry<br/>0x8004A169FB4a3325136EB29fA0ceB6D2e539a432"]
        TEXTILE["Textile FX RFQ<br/>LimitOrderReactor 0xa9AA...35b3 & VaultOrderExecutor 0x01b0...42e2"]
        ALTANA["Altana Smart Agentic Wallet (EIP-7702 + KeyStore 0x83b3...d27c)<br/>Spend Cap + Contract Allowlist + TTL + 1-Tx revokeSession() Kill-Switch"]
        USEBUY["usebuy.ai x402 Gateway ($0.005 USDt market intel)"]
    end

    X402FX <-->|"POST /verify & /settle"| FAC
    X402GUARD <-->|"POST /verify & /settle"| FAC
    CORRIDOR -->|"GET /v2/rfq/levels?chainId=42220"| TEXTILE
    ALTANA -->|"Scoped Session Key (appCode: celo_3eb0fab28eb0)"| TEXTILE
    ALTANA -->|"Paid x402 Intel"| USEBUY
    ALTANA -->|"agentURI -> /agent.json"| ERC8004
```

---

## Verified Celo Mainnet (`42220`) Contracts

| Protocol / Token | Address | Critical Implementation Notes |
|---|---|---|
| **Tether USD (`USD₮`, 6 dec)** | `0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e` | x402 `eip3009`, EIP-712 `"Tether USD"` v1. **Never** confuse with 18-dec fee adapter `0x0E2A...`. |
| **Ripio Real Brasileiro (`wBRL`, 18 dec)** | `0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0` | x402 `permit2` + `extensions.eip2612GasSponsoring`. Exact onchain EIP-712 name: **`"Real Brasileño"`** (UTF-8 `ñ`) v1. |
| **Circle `USDC` (6 dec)** | `0xcebA9300f2b948710d2653dD7B07f33A8B32118C` | x402 `eip3009`, `"USDC"` v2. |
| **Tether America `USA₮` (6 dec)** | `0xD2ab3C9A02DBBAB236BfEC45D1d755DF4267F771` | x402 `eip3009`, `"Tether America USD"` v1. |
| **ERC-8004 `IdentityRegistry`** | `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` | Non-payable agent identity NFT (`register` + `setAgentURI`). |
| **ERC-8004 `ReputationRegistry`** | `0x8004BAa17C55a88189AE136b182e5fdA19dE9b63` | Onchain reputation & feedback registry. |
| **Textile `LimitOrderReactor`** | `0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3` | Primary RFQ fill contract (`executeBatch`), 2 bps fee folded in. |
| **Textile `VaultOrderExecutor`** | `0x01b006d5c687bde182aa36F542f1f014144742e2` | Operator-Vault fill executor (explicitly allowlisted alongside reactor!). |
| **Canonical `Permit2`** | `0x000000000022D473030F116dDEE9F6B43aC78BA3` | Gasless Permit2 settlement rail for `wBRL`. |
| **Altana `KeyStore`** | `0x83b30935f36d6ccf9B1ec3b5E47F2866b97cd27c` | Public session-key verification & revocation registry. |
| **Altana `KeyStoreController`** | `0x47bA5fc2A5b0CcB24BA3fAC9D4B59400eE9fd1D6` | `getRegistrationFeeInWei()` & key registration controller. |
| **Altana `Orchestrator` v0.5.5** | `0xaf140d0416a994aebb3fa6212b16ce6700f09751` | EIP-7702 intent relay (`https://relay.altana.network`). |

---

## Repository Structure

```text
celo-brl-rail-agent/
├── assets/
│   ├── upswing_brlrail_logo.png     # 512x512 Obsidian Dark + Celo Yellow + Emerald monogram
│   └── upswing_brlrail_logo.svg     # Vector SVG served at /icon.svg
├── worker/
│   ├── wrangler.jsonc               # $0 Cloudflare Workers Free Tier config (zero edge keys)
│   └── src/index.mjs                # Zero-dependency ESM Worker (Dashboard, ERC-8004, x402, Textile)
├── scripts/
│   ├── package.json                 # viem, @celo/attribution-tags, @altananetwork/sdk
│   ├── lib/config.mjs               # Celo Mainnet contract registry & env/file key loader
│   ├── lib/attribution.mjs          # ERC-8021 Schema 0 tagging (`celo_3eb0fab28eb0`) & verifyTx()
│   ├── register_erc8004.mjs         # ERC-8004 registration with ERC-8021 tag appended
│   ├── run_textile_corridor.mjs     # Textile FX RFQ USDt->wBRL / USDt->CELO (includeAttribution: false)
│   ├── run_altana_spend_guard.mjs   # Full Altana Smart Wallet grant -> execute -> revokeSession() proof
│   └── run_usebuy_intel.mjs         # Paid USDt x402 market intel via gateway.usebuy.ai
├── tests/
│   └── test_worker_and_scripts.mjs  # Comprehensive Node 22 built-in test suite (`node --test`)
├── enrollment_config.json           # Public Loops House enrollment manifest (no secrets)
└── ARCHITECTURE_BLUEPRINT.md        # Complete verified technical specification
```

---

## Quick Verification & Usage

### 1. Run the Full Automated Test Suite (Zero Keys Required)
```bash
node --test tests/test_worker_and_scripts.mjs
```

### 2. Probe Live Production x402 & Telemetry Endpoints
```bash
# Health & live Textile corridor rate
curl -s https://upswing-brlrail.upswing-labs.workers.dev/health

# ERC-8004 Agent Identity Metadata JSON
curl -s https://upswing-brlrail.upswing-labs.workers.dev/agent.json

# Free live USDt <-> Ripio wBRL orderbook
curl -s https://upswing-brlrail.upswing-labs.workers.dev/api/corridor/live

# Inspect HTTP 402 x402 v2 payment challenge (USDt EIP-3009 + wBRL "Real Brasileño" Permit2 + eip2612GasSponsoring)
curl -i "https://upswing-brlrail.upswing-labs.workers.dev/v1/x402/fx-quote?amountUsd=100"
curl -i "https://upswing-brlrail.upswing-labs.workers.dev/v1/x402/guard-check?target=0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3&amountUsd=25"
```

### 3. Run Celo Mainnet Scripts (Safe Dry-Run by Default, `--live` to Broadcast)
```bash
cd scripts && npm install && cd ..

# Dry-run previews (safe, no private key required)
node scripts/register_erc8004.mjs
node scripts/run_textile_corridor.mjs --pair usdt-wbrl --amount 1.10
node scripts/run_altana_spend_guard.mjs
node scripts/run_usebuy_intel.mjs

# Live Celo Mainnet execution (pass key strictly via external env path, never commit keys!)
CELO_AGENT_KEY_FILE=/path/to/celo-agent-key.json node scripts/register_erc8004.mjs --live
CELO_AGENT_KEY_FILE=/path/to/celo-agent-key.json TEXTILE_API_KEY=tx_live_... node scripts/run_textile_corridor.mjs --pair usdt-wbrl --amount 1.10 --live
CELO_AGENT_KEY_FILE=/path/to/celo-agent-key.json node scripts/run_altana_spend_guard.mjs --live
CELO_AGENT_KEY_FILE=/path/to/celo-agent-key.json node scripts/run_usebuy_intel.mjs --live
```

### 4. Deploy Cloudflare Worker (`$0/mo` Free Tier)
```bash
cd worker
npx wrangler deploy
# Optional: bind Celo x402 facilitator API key (100 free mainnet settlements via x402.celo.org + GitHub sign-in)
npx wrangler secret put X402_API_KEY
```

---

## Security & Custody Posture

- **Zero private keys on Cloudflare Edge:** The Worker holds only public addresses and an optional `X402_API_KEY` facilitator secret.
- **Zero hardcoded credentials:** Onchain scripts load signing material exclusively from `CELO_AGENT_KEY_FILE` or `CELO_AGENT_PRIVATE_KEY` at runtime.
- **Zero-Ruin Guardrails:** Every swap enforces Textile minimum floors (`1.00 USD₮` forward / `1.05 USD₮` round-trip), strict reactor allowlisting (`LimitOrderReactor` + `VaultOrderExecutor`), `USD₮` non-zero allowance resets, and blocks Celo's 18-decimal fee-currency adapters.
- **ERC-8021 Single-Tag Hygiene:** Textile's `includeAttribution` is explicitly set to `false` so our sole Loops House attribution code (`celo_3eb0fab28eb0`) is always verifiable via `@celo/attribution-tags` `verifyTx()`.

---

*Built by **Upswing Labs** — `ops@upswing-labs.dev` · [`github.com/Upswing-Labs`](https://github.com/Upswing-Labs)*
