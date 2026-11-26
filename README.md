# Upswing BRL-Rail Agent (Celo Mainnet)

> **Autonomous Brazilian Real (`wBRL`) ↔ `USD₮` Stablecoin Corridor & Spend-Capped Smart Agentic Wallet on Celo Mainnet (`chainId: 42220`)**
> Built by **Upswing Labs** for **Loops House — Agents Open for Business** (Tracks: *Stablecoin Corridors / Textile FX* & *Altana Smart Agentic Wallets*).

## Architecture Highlights
- **ERC-8004 Onchain Agent Identity:** Registered on Celo Mainnet (`0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`).
- **ERC-8021 Attribution Tags:** Every Celo Mainnet transaction appends our hackathon builder attribution code.
- **Stablecoin Corridors (`USD₮ ↔ Ripio wBRL`):** Live Textile FX RFQ integration (`LimitOrderReactor` + `VaultOrderExecutor`) plus native **Celo x402** facilitator (`api.x402.celo.org`) supporting both EIP-3009 `USD₮` and Permit2 `wBRL` (*Real Brasileño*, `eip2612GasSponsoring`).
- **Altana Smart Agentic Wallet (Zero-Ruin Spend Guard):** Non-custodial session keys enforcing strict onchain spend caps, contract allowlists (`Textile`, `Permit2`, `x402`), time expiries, and one-transaction `revokeSession()` emergency halts.
- **Autonomous Data Procurement (`usebuy.ai`):** Real `USD₮` per-request calls over Celo x402 powering live FX/macro corridor intelligence.

See [ARCHITECTURE_BLUEPRINT.md](./ARCHITECTURE_BLUEPRINT.md) for verified Celo Mainnet contract addresses, schemas, and implementation milestones.
