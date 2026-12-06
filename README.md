# Upswing BRL-Rail Agent (Celo Mainnet)

<p align="center">
  <img src="./assets/upswing_brlrail_logo.png" alt="Upswing BRL-Rail Agent Logo" width="144" height="144"/>
</p>

> **Autonomous Brazilian Real (`Ripio wBRL`) ↔ `USD₮` Stablecoin Corridor, Celo Native x402 Machine-Payable FX Intelligence API, Altana Smart Agentic Wallet Zero-Ruin Spend Guard, Self Agent ID Proof-of-Human Verification, and Agent Vault Zero-Credential Connector on Celo Mainnet (`chainId: 42220`).**  
> Built by **Upswing Labs** (`ops@upswing-labs.dev` · `@upswinglabs`) for **Loops House — Agents Open for Business** (All 4 Tracks: *Stablecoin Corridors / Textile FX*, *Online & Onchain Checkout / Agent Vault*, *Verified Agent Payments / Self Agent ID*, and *Smart Agentic Wallets / Altana*).

---

## Named User, Real Job Done & Measurable Savings

- **Named User & Business:** **Upswing Labs** ([`upswinglabs.gumroad.com`](https://upswinglabs.gumroad.com) · [`upswing-br-landing.upswing-labs.workers.dev`](https://upswing-br-landing.upswing-labs.workers.dev)), an independent Brazilian developer tools & AI automation studio earning international USD revenue (Gumroad kits, bounties, and x402 API calls) while paying monthly BRL operating expenses (`R$ 999/mo` cloud & AI compute bills) via PIX in Brazil — plus remote Brazilian developers facing the exact same USD→BRL repatriation drag.
- **The Job Done End-to-End:**
  1. **Zero-Friction USD₮ → BRL Remittance (`Textile FX`):** Converts USD₮ revenue into Ripio `wBRL` on Celo Mainnet with firm RFQ quotes (2 bps fee folded in, live round-trip spread proven at **`$0.0018`** on `1.10 USD₮ → 6.194 wBRL → 1.098 USD₮`) and deep-links straight to Ripio PIX off-ramp.
  2. **Bounded Autonomous Treasury (`Altana EIP-7702`):** Runs autonomous corridor & gas top-up actions under an onchain KeyStore session key (`0xcF1E...64a7`) with strict daily spend caps, contract allowlists, TTL expiry, and a 1-tx emergency kill-switch (`revokeSession()`).
  3. **Human-Verified Machine API (`Self Agent ID #231` + `Celo x402`):** Monetizes live BRL corridor intelligence via `api.x402.celo.org` with explicit two-tier route separation: `/v1/x402/verified-fx-quote` (`worker/src/index.mjs#L710-L835`) is strictly fail-closed (`HTTP 403 DENIED_UNVERIFIED_AGENT` for unsigned or unregistered callers; `60%` fee discount at `$0.002` + fail-closed per-isolate in-memory ZK nullifier daily quota in `worker/src/self_agent_id.mjs#L336-L569`, with KV/Durable Object upgrade path for multi-PoP global state), while `/v1/x402/fx-quote` remains intentionally open at the standard `$0.005` rate (applying the `60%` discount when valid Self headers are present and surfacing `X-Self-Verification-Error` on invalid headers).
  4. **Zero-Credential Ops & Paid Intel (`Agent Vault`):** Executes zero-credential proxied login fills on `https://github.com/login` inside Agent Vault's URL-locked proxy enclave (`av_login_github_*` mock tokens only; `filledFieldKinds: [login_username, login_password]`, `deniedCount: 0`, post-fill screenshot redacted & DOM snapshot blocked with `sensitive_data_blocked`), buys live Celo/BRL market intelligence on `gateway.usebuy.ai` (`$0.005 USD₮` via `av_wallet_37qq8`), and enforces hard per-transaction spending caps (`HTTP 403 limit_reached`, `limitReason: "per_txn"` on `$0.019`).
- **Concrete Savings vs. Status Quo:**
  - **Money:** Saves **`+R$ 25.10 (+$4.45)` per `$100` payout** (`+R$ 251 / +$44.50` per `$1,000`) compared to traditional 4.5% international wire / PayPal / SWIFT + IOF conversion (`>96%` FX cost reduction).
  - **Time:** **~2 seconds atomic finality** on Celo Mainnet + instant PIX off-ramp vs. **1–3 business days** for legacy cross-border bank wires.
- **Gas & Relayer Architecture Disclosure:** All direct corridor swaps (`Textile FX`), ERC-8004 registration, and Altana session grants/revokes are signed by our agent/admin keys with ERC-8021 tag `celo_3eb0fab28eb0`. Gasless x402 settlements (`api.x402.celo.org`) and Altana EIP-7702 relay calls use EIP-3009 / EIP-7702 user authorizations where the relayer sponsors gas — we rely on onchain signer/authorizer attribution and registered `PayTo` (`0x4d9E88F9bA578d546cdb620219f8F519fF11B1c0`), not relayer gas spend.

---

## Live Onchain Proof Matrix — All 4 Loops House Tracks Executed on Celo Mainnet (`42220`)

Every track has been executed **live on Celo Mainnet** (**9 track execution TXs + 1 ERC-8004 `#10154` registration TX = 10 verified Celo Mainnet TXs**) with verifiable Celoscan transactions, ERC-8021 attribution (`celo_3eb0fab28eb0`), and sanitized JSON receipts committed under [`./evidence/`](./evidence/):

| Track | Live Proof & Onchain Evidence (Celo Mainnet `42220`) | Verification Link / Evidence |
|---|---|---|
| **Identity & Attribution** | ERC-8004 Agent **`#10154`** + ERC-8021 Schema 0 tag **`celo_3eb0fab28eb0`** | [`8004scan #10154`](https://8004scan.io/agents/celo/10154) · [`TX 0x4a999d...f7a1`](https://celoscan.io/tx/0x4a999d52f0f6b732605a7c3f4f8c15d5ec8bb2513d59a8a9c9e7642dd881f7a1) · [`proof`](./evidence/erc8004_registration_proof.json) |
| **Track 1 · Stablecoin Corridors (Textile FX)** | **Leg 1:** `1.10 USD₮ → 6.194169 Ripio wBRL` (`rfq_3czgeMaYAWuWctpx`, Block `83991644`)<br/>**Leg 2 (Round-Trip):** `6.19 wBRL → 1.098162 USD₮` (`$0.0018` spread, Block `83991691`)<br/>**Gas Rebalance:** `0.10 USD₮ → 1.719096 CELO` (Block `83991795`)<br/>**Independent Public-Goods Payout (Transparent Donation):** `0.10 USD₮` → **Celo Public Goods (`CeloPG`) Official Safe** (`0x8591...9c33`, Block `84029580`, `distinctFromSender: true`)<br/>All 4 verified `celo_3eb0fab28eb0` via `@celo/attribution-tags:verifyTx` | [`Leg 1 TX`](https://celoscan.io/tx/0x3eefef659ce588a92c4ab341b87e786e95dd3aa78878e6d001dc5d6283614e45) · [`Leg 2 TX`](https://celoscan.io/tx/0x5d1a7051d8538a1e8bfb269d814fa1b394bcd9c36ff447519a85ea6c5816a061) · [`Gas TX`](https://celoscan.io/tx/0x07238caef267c696c2291b0d567c7d3d4ea17465cc92ce9412c7b67e8dbe42d9) · [`CeloPG Donation TX`](https://celoscan.io/tx/0x84ac81342828ec2192468127b173640f507b35131e3961d50ce131992ba96382) · [`proof`](./evidence/independent_public_goods_payout_proof.json) |
| **Track 2 · Altana Smart Agentic Wallets** | Dedicated EIP-7702 Smart Wallet `0xcF1EDFB5C96b9Dd8718444C59BCC773FDF8364a7`<br/>1. `grantSession` (KeyStore `0x83b3...d27c`, `celo_3eb0fab28eb0`)<br/>2. `inCapAgentExecution` (Session Key only, `CONFIRMED`)<br/>3. `killSwitchRevoke` (1-tx Emergency Kill-Switch)<br/>4. `postRevokeAgentAttempt`: **`blockedAsExpected: true`** (`Key hash ... is unknown`)<br/>5. **Reproducible SDK Review (`+5,000 XP` track):** [`altana-sdk#177`](https://github.com/altananetwork/altana-sdk/issues/177) | [`Altana Explorer`](https://explorer.altana.network/account/0xcF1EDFB5C96b9Dd8718444C59BCC773FDF8364a7) · [`Grant TX`](https://celoscan.io/tx/0xf70a9c2f332892009f9b2ef5c31d887cccca9687404cd95609ba503169250401) · [`Exec TX`](https://celoscan.io/tx/0x301b05e741ea8a45a834b573e7f7b21070baffa8463192f0cb5641be25b98109) · [`Revoke TX`](https://celoscan.io/tx/0xce2763f4ebf0be12c03b5435d95f269f4c19287fec21638f132535a7d4d68ae1) · [`Review #177`](https://github.com/altananetwork/altana-sdk/issues/177) · [`proof`](./evidence/altana_spend_guard_proof.json) |
| **Track 3 · Verified Agent Payments (Self Agent ID)** | Soulbound ZK-Passport **Self Agent ID `#231`** (`0xb286...D0a0`, strength `100`, `18+`, OFAC clean, zero PII)<br/>• Unsigned caller → **`HTTP 403 DENIED_UNVERIFIED_AGENT`**<br/>• Verified `#231` → **60% discount** (`$0.002 USD₮` vs `$0.005`) + per-human nullifier quota (`1/3`)<br/>• Gasless Celo native x402 settlement via `api.x402.celo.org` (Block `83992374`) | [`Judge Verify API`](https://agent-api.self.xyz/api/agent/info/42220/231) · [`x402 TX 0xa31c6d...734f`](https://celoscan.io/tx/0xa31c6d467146f22b2b568a20cdb896ee71f734003a8f0a077a777b0ac59e734f) · [`/self-agent`](https://upswing-brlrail.upswing-labs.workers.dev/self-agent) · [`proof`](./evidence/self_agent_x402_live_proof.json) |
| **Online & Onchain Checkout (Agent Vault)** | Zero-Credential Mock Tokens (`21` tokens incl. `av_login_github_*`, `av_wallet_37qq8`, **`zeroRawLeaksConfirmed: true`**)<br/>• **Live Proxied Login Fill (`wss://proxy.agentvault.io/v1`):** `github.com/login` filled strictly with mock tokens (`filledFieldKinds: login_username, login_password`, `deniedCount: 0`), post-fill screenshot auto-redacted & post-fill DOM snapshot refused (`sensitive_data_blocked`; post-submit DOM state intentionally opaque to agent)<br/>• **Live Celo x402 Payment:** Owner-approved **`$0.005 USD₮`** via `proxy.agentvault.io/v1/wallet/pay` to `gateway.usebuy.ai/v1/social/x/posts/search` (zero key exposure)<br/>• **Live Spend-Limit Enforcement:** Same-seller (`tikhub`) `$0.019` call refused server-side with **`HTTP 403 code: "limit_reached"`** (`limitReason: "per_txn"`, `sent: false`, `$0` spent) | [`x402 TX 0x252a2c...0ede`](https://celoscan.io/tx/0x252a2cdba8fd8547752fa7db894367da8f24c48fad27d85076504a4f90e30ede) · [`/agent-vault`](https://upswing-brlrail.upswing-labs.workers.dev/agent-vault) · [`x402 + limit proof`](./evidence/agent_vault_x402_live_proof.json) · [`proxied login proof`](./evidence/agent_vault_proxied_login_proof.json) |

---

## Live Production Endpoints & Onchain Identity

| Component | Live Verified Value |
|---|---|
| **Production Dashboard & x402 API** | [`https://upswing-brlrail.upswing-labs.workers.dev`](https://upswing-brlrail.upswing-labs.workers.dev) (`$0/mo` Cloudflare Workers Free Tier) |
| **1080p60 Demo Walkthrough Video** | [`https://upswing-brlrail-demo.pages.dev`](https://upswing-brlrail-demo.pages.dev) · Mirror: [`GitHub Release v1.0.0-demo`](https://github.com/Upswing-Labs/celo-brl-rail-agent/releases/tag/v1.0.0-demo) |
| **ERC-8004 Identity NFT (Live)** | Agent **`#10154`** ([`8004scan.io/agents/celo/10154`](https://8004scan.io/agents/celo/10154)) |
| **ERC-8004 Metadata URI** | [`https://upswing-brlrail.upswing-labs.workers.dev/agent.json`](https://upswing-brlrail.upswing-labs.workers.dev/agent.json) (also `/.well-known/agent-card.json`) |
| **Live Corridor Telemetry (Free)** | [`https://upswing-brlrail.upswing-labs.workers.dev/api/corridor/live`](https://upswing-brlrail.upswing-labs.workers.dev/api/corridor/live) *(live Textile `/v2/rfq/levels`)* |
| **Live Textile RFQ Preview (Free)** | [`https://upswing-brlrail.upswing-labs.workers.dev/api/corridor/preview?pair=usdt-wbrl&amount=1.10`](https://upswing-brlrail.upswing-labs.workers.dev/api/corridor/preview?pair=usdt-wbrl&amount=1.10) *(live Textile `POST /v2/rfq/preview`; firm swap signing remains client/script-side so edge holds zero private keys)* |
| **x402 FX Corridor Quote (`$0.005 USD₮` / `0.03 wBRL`)** | [`https://upswing-brlrail.upswing-labs.workers.dev/v1/x402/fx-quote`](https://upswing-brlrail.upswing-labs.workers.dev/v1/x402/fx-quote) *(auto 60% off with Self Agent ID)* |
| **Track 3 · Self-Verified x402 Tier (`$0.002 USD₮` / `0.012 wBRL`)** | [`https://upswing-brlrail.upswing-labs.workers.dev/v1/x402/verified-fx-quote`](https://upswing-brlrail.upswing-labs.workers.dev/v1/x402/verified-fx-quote) *(HTTP 403 if unverified; shared per-human nullifier quota)* |
| **Live Proofs Ledger JSON (Free)** | [`https://upswing-brlrail.upswing-labs.workers.dev/api/proofs`](https://upswing-brlrail.upswing-labs.workers.dev/api/proofs) *(all 10 verified Celo Mainnet TXs & links)* |
| **Altana Smart Wallet Status & Proofs (Free)** | [`https://upswing-brlrail.upswing-labs.workers.dev/altana`](https://upswing-brlrail.upswing-labs.workers.dev/altana) *(wallet `0xcF1E...64a7`, Explorer, kill-switch & review `#177`)* |
| **Self Agent ID Live Status & Badge** | [`https://upswing-brlrail.upswing-labs.workers.dev/self-agent`](https://upswing-brlrail.upswing-labs.workers.dev/self-agent) |
| **Agent Vault Status, Validator & Webhook** | [`https://upswing-brlrail.upswing-labs.workers.dev/agent-vault`](https://upswing-brlrail.upswing-labs.workers.dev/agent-vault) · `POST /api/agent-vault/validate-tokens` · `POST /api/agent-vault/webhook` |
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
├── package.json                     # Root build, test & verify scripts (`npm run verify`)
├── assets/
│   ├── upswing_brlrail_logo.png     # 512x512 Obsidian Dark + Celo Yellow + Emerald monogram
│   └── upswing_brlrail_logo.svg     # Vector SVG served at /icon.svg
├── worker/
│   ├── wrangler.jsonc               # $0 Cloudflare Workers Free Tier config (zero edge keys)
│   └── src/
│       ├── index.mjs                # Compact HTTP router (~42 KB; x402, Self, Agent Vault, Textile, Altana)
│       ├── corridor_fx.mjs          # Live Textile FX levels + /v2/rfq/preview client & Zero-Ruin guard
│       ├── constants.mjs            # Verified Celo Mainnet contracts, x402 assets & live proofs
│       ├── agent_metadata.mjs       # ERC-8004 metadata, Altana status & x402 v2 challenge builders
│       ├── dashboard_html.mjs       # Obsidian Dark UI & SVG brand mark
│       ├── mcp.mjs                  # Read-only MCP 2025-06-18 JSON-RPC router
│       ├── self_agent_id.mjs        # Self Agent ID onchain verify & per-human nullifier quota
│       ├── self_crypto.mjs          # Pure-ESM Keccak-256 + secp256k1 EIP-191 ecrecover
│       └── agent_vault.mjs          # Agent Vault mock-token & webhook guardrails
├── scripts/
│   ├── package.json                 # viem, @celo/attribution-tags, @altananetwork/sdk, @selfxyz/agent-sdk
│   ├── lib/config.mjs               # Celo Mainnet contract registry & zero-leak env/key loader
│   ├── lib/attribution.mjs          # ERC-8021 Schema 0 tagging (`celo_3eb0fab28eb0`) & verifyTx()
│   ├── register_erc8004.mjs         # ERC-8004 registration with ERC-8021 tag appended
│   ├── run_textile_corridor.mjs     # Textile FX RFQ USDt<->wBRL / USDt->CELO (EIP-191 takerProof + ERC-8021)
│   ├── run_public_goods_payout.mjs  # Independent ERC-8021 tagged public-goods treasury payout (blocks self-transfer)
│   ├── run_altana_spend_guard.mjs   # Full Altana Smart Wallet grant -> execute -> revokeSession() proof
│   ├── run_self_agent_id.mjs        # Self Agent ID status, registration & EIP-191 signed probe
│   ├── run_self_agent_x402.mjs      # Self Agent ID end-to-end 403 gate + 60% discount + live x402 settlement
│   ├── finalize_self_agent.mjs      # One-command Self Agent ID onchain verify + Worker deploy finalizer
│   ├── run_agent_vault.mjs          # Agent Vault mock-token & URL-locking guardrail checker
│   ├── run_agent_vault_x402.mjs     # Agent Vault live proxy.agentvault.io/v1/wallet/pay Celo x402 & cap guard
│   ├── finalize_agent_vault.mjs     # One-command Agent Vault zero-leak audit + Worker guardrail finalizer
│   └── run_usebuy_intel.mjs         # Direct paid USDt x402 market intel via gateway.usebuy.ai
├── evidence/                        # Sanitized live Celo Mainnet proof JSONs for all 4 Tracks
├── tests/
│   └── test_worker_and_scripts.mjs  # Comprehensive Node 22 built-in test suite (`npm test`)
├── enrollment_config.json           # Public Loops House enrollment manifest (no secrets)
└── ARCHITECTURE_BLUEPRINT.md        # Complete verified technical specification
```

---

## Quick Verification & Usage

### 1. Run the Full Build Check & Automated Test Suite (Zero Keys Required)
```bash
npm run verify   # runs `npm run build` (syntax checks) + `npm test` (Node 22 built-in test suite)
```

### 2. Probe Live Production x402 & Telemetry Endpoints
```bash
# Health & live Textile corridor rate
curl -s https://upswing-brlrail.upswing-labs.workers.dev/health

# ERC-8004 Agent Identity Metadata JSON
curl -s https://upswing-brlrail.upswing-labs.workers.dev/agent.json

# Free live USDt <-> Ripio wBRL orderbook & indicative Textile /v2/rfq/preview
curl -s https://upswing-brlrail.upswing-labs.workers.dev/api/corridor/live
curl -s "https://upswing-brlrail.upswing-labs.workers.dev/api/corridor/preview?pair=usdt-wbrl&amount=1.10"

# Inspect HTTP 402 x402 v2 payment challenge (USDt EIP-3009 + wBRL "Real Brasileño" Permit2 + eip2612GasSponsoring)
curl -i "https://upswing-brlrail.upswing-labs.workers.dev/v1/x402/fx-quote?amountUsd=100"
curl -i "https://upswing-brlrail.upswing-labs.workers.dev/v1/x402/guard-check?target=0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3&amountUsd=25"

# Reproducible Self Agent ID Live Gate Probe (ZERO passport, ZERO private keys, ZERO npm install):
# Generates a fresh throwaway Ed25519 key in memory, signs per @selfxyz/agent-sdk spec, hits the live Worker,
# and proves live Celo Mainnet SelfAgentRegistry lookup -> HTTP 403 `self_agent_not_verified_onchain`!
node scripts/probe_self_gate_live.mjs

# Reproducible Altana Smart Wallet Live Onchain Receipt & EIP-7702 Delegation Verifier (ZERO keys, ZERO npm install):
# Queries Celo Mainnet RPC live for 0xcF1E...64a7 EIP-7702 bytecode + all 3 lifecycle TX receipts (grant, execute, revoke).
node scripts/verify_altana_onchain.mjs
```
*(Saved live receipts: [`evidence/self_agent_live_signed_403_proof.json`](./evidence/self_agent_live_signed_403_proof.json) and [`evidence/altana_live_onchain_receipts.json`](./evidence/altana_live_onchain_receipts.json). Note: `SELF_CONTRACTS.SEPOLIA_REGISTRY` in `self_agent_id.mjs` is kept purely as a static reference constant; production runtime defaults exclusively to Celo Mainnet `0xaC3DF9ABf80d0F5c020C06B04Cced27763355944`. For Altana live runs: `inCapAgentExecution` executes a zero-spend allowlisted `approve(LimitOrderReactor, 0)` probe via the scoped session key, followed by 1-tx `revokeSession()` and strict post-revoke key-rejection verification; first-time Altana KeyStore 2× registration requires `>= 19.0 CELO` + `>= 0.25 USD₮` on a nonce-0 EOA.)*

### 3. Run Celo Mainnet Scripts (Safe Dry-Run by Default, `--live` to Broadcast)

**Official Textile FX Protocol Alignment:** Our corridor script follows Textile's official [Settlement Architecture](https://fx-docs.textilecredit.com/protocol/settlement.html) and [How to Swap Guide](https://fx-docs.textilecredit.com/guides/how-to-swap.html) (`POST /v2/rfq/request` → `LimitOrderReactor` `0xa9AA...35b3` settlement with 2 bps taker fee folded into `quote.takerPays` → `POST /v2/rfq/:id/submit`). Firm swap signing is intentionally executed in client/script scripts rather than the Cloudflare Worker so zero private keys ever touch edge infrastructure.

**Wallet Funding & Authentication Requirements (`--live`):**
- **Gas:** `>= 0.05 CELO` for ERC-20 `approve` + Textile swap + optional post-swap ERC-20 payout (`>= 19.0 CELO` if running `run_altana_spend_guard.mjs --live` for first-time Altana KeyStore 2× registration).
- **Swap Capital:** `>= 1.00 USD₮` for `usdt-wbrl` (`>= 1.05 USD₮` recommended for round-trip), `>= 5.5 wBRL` for `wbrl-usdt`, or `>= 0.10 USD₮` for `usdt-celo`.
- **Permissionless No-Key Fallback:** `TEXTILE_API_KEY` is **optional**. When `TEXTILE_API_KEY` is omitted, `run_textile_corridor.mjs --live` automatically signs Textile's OpenAPI v2 EIP-191 `takerProof` (`authMode: "eip191_taker_proof"`) using the configured wallet key.
- **Non-Destructive Evidence Behavior:** Dry-runs print JSON to `stdout` without writing files (pass `--write-dry-run` to save under `evidence/runs/`). Live runs write timestamped receipts under `evidence/runs/` and never overwrite committed proofs in `evidence/` unless `--overwrite-evidence` is explicitly passed.

```bash
cd scripts && npm install && cd ..

# Dry-run previews (safe, no private key required, prints JSON to stdout)
node scripts/register_erc8004.mjs
node scripts/run_textile_corridor.mjs --pair usdt-wbrl --amount 1.10
node scripts/run_altana_spend_guard.mjs
node scripts/run_usebuy_intel.mjs

# Live Celo Mainnet execution (TEXTILE_API_KEY optional — falls back to EIP-191 takerProof!)
CELO_AGENT_KEY_FILE=/path/to/celo-agent-key.json node scripts/run_textile_corridor.mjs --pair usdt-wbrl --amount 1.10 --live

# Optional: Swap + ERC-8021 tagged payout to an independent external recipient (blocks self-transfers!)
CELO_AGENT_KEY_FILE=/path/to/celo-agent-key.json node scripts/run_textile_corridor.mjs \
  --pair usdt-wbrl --amount 1.10 --recipient 0x<EXTERNAL_RECIPIENT> --live
```

**Expected Dry-Run Output (`run_textile_corridor.mjs --pair usdt-wbrl --amount 1.10`):**
```json
{
  "mode": "DRY_RUN",
  "chainId": 42220,
  "pair": "usdt-wbrl",
  "sellAmountHuman": "1.10",
  "indicativeBuyHuman": "6.19...",
  "spendGuard": {
    "allowlistedReactors": ["0xa9aa...35b3", "0x01b0...42e2"],
    "allowlistedSpenders": ["0xa9aa...35b3", "0x01b0...42e2", "0x0000...8ba3"],
    "includeAttributionFlag": false,
    "appendedAttributionTag": "celo_3eb0fab28eb0",
    "erc8021Codes": ["upswing_brlrail", "celo_3eb0fab28eb0"]
  }
}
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

- **Zero private keys on Cloudflare Edge:** The Worker holds only public addresses and an optional `X402_API_KEY` facilitator secret; firm corridor swaps and payouts are signed client/script-side.
- **Zero hardcoded credentials:** Onchain scripts load signing material exclusively from `CELO_AGENT_KEY_FILE` or `CELO_AGENT_PRIVATE_KEY` at runtime.
- **Strict Pre-Broadcast Target & Approval Parity (`validateTextileExecutionPlan`):** Every live swap verifies `txSwap.to` is allowlisted AND strictly matches `quote.reactor` (when present), verifies `spender` is in `ALLOWLISTED_TEXTILE_SPENDERS`, verifies `txApproval.to === sellToken` plus decoded ERC-20 `approve(address,uint256)` spender/amount bounds, enforces Textile minimum floors (`1.00 USD₮` / `1.05 USD₮` round-trip), resets non-zero `USD₮` allowances to `0`, and rejects self-transfers on `--recipient` independent payouts.
- **ERC-8021 Single-Suffix Hygiene:** Textile's `includeAttribution` request flag is set to `false` (and upstream calldata is inspected for any returned suffix) so our two ERC-8021 Schema 0 codes (`["upswing_brlrail", "celo_3eb0fab28eb0"]` — app identifier + Loops House hackathon tag) are appended once in a single suffix and verified via `@celo/attribution-tags:verifyTx()` with real `sender` and double-tag rejection.

---

*Built by **Upswing Labs** — `ops@upswing-labs.dev` · [`github.com/Upswing-Labs`](https://github.com/Upswing-Labs)*
