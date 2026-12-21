# Automated Buybacks Are Live

Buybacks are increasingly popular in DeFi. From [Hyperliquid's Assistance Fund](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/fees) to [Uniswap's Firepit](https://github.com/Uniswap/protocol-fees#uni-burn-mainnet), protocols are finding different ways to channel revenue back into their tokens.

At Aragon, we've recently been exploring different approaches to buybacks, including as part of a [research report commissioned by CoW DAO](https://forum.cow.fi/t/rfp-cow-value-distribution-mechanism/3328/16).

We found that there's no one-size-fits-all approach to buybacks. We wanted to build a system that incorporates best practices while remaining flexible enough to accommodate a wide range of use cases.

Automated Buybacks are now live.

In this guide, we'll explore when buybacks make sense, the design decisions behind our implementation, how the mechanism works and how to configure it for your protocol.

## Separating buyback policy from execution

A protocol's buyback policy should be simple to communicate, predictable and relatively stable. The optimal way to execute a trade, however, can change from one block to the next.

Efficient trade execution requires navigating fragmented liquidity, optimizing routes, managing slippage and mitigating MEV, all while keeping pace with an evolving market structure.

Drawing inspiration from [Uniswap's TokenJar](https://github.com/Uniswap/protocol-fees) and [CoW Protocol](https://docs.cow.fi/), we leverage an auction mechanism that separates buyback policy from execution.

- **Protocols** define what they want to buy, how much they're willing to spend and under what conditions.
- **Specialized market participants**, known as solvers, find efficient ways to execute those trades. Where multiple solvers have access, they can compete for each fill.

This allows protocols to maintain a consistent, transparent buyback policy while benefiting from ongoing innovation in trade execution.

## How does a buyback work?

Suppose a protocol allocates 72,000 USDC to buybacks over 30 days. It wants to buy 1,000 tokens at a time and burn them. How much will it spend on each trade?

![The DAO spends 1,005 USDC for 1,000 tokens. The solver completes the exchange and the DAO burns the tokens in one transaction.](./demo/diagrams/flow.svg)

### When does the trade clear?

The **Stream Budget** makes 2,400 USDC available per day. The offer grows by 100 USDC per hour, up to a cap of 2,000 USDC. **Open Fill** sets the minimum purchase at 1,000 tokens. Together they form a reverse Dutch auction.

A solver compares three pools. The best quote is 1,000 USDC for 1,000 tokens. Execution costs another 2 USDC, and the solver wants to earn 3 USDC. After 10 hours and 3 minutes, the offer reaches **1,005 USDC** and the solver accepts.

The DAO checks that it received at least 1,000 tokens and spent no more than the offer. The exchange, burn and reset all settle in a single transaction.

![The offer resets after a fill at 1,005 USDC. Without a fill, it reaches the 2,000 USDC cap after 20 hours.](./demo/diagrams/auction.svg)

If no solver accepts, the offer reaches its 2,000 USDC cap after 20 hours. It can stay there indefinitely.

[Try the interactive simulation](./index.html#simulation) in the HTML edition. Compare the three pool quotes, then change the price per token or the quantity per fill. What happens if you lower the cap to 900 USDC before the first fill?

## Configuring a buyback

### How much should you spend?

The appropriate allocation depends on the economics of your protocol and how buybacks fit alongside your other capital allocation decisions, including operating expenses, reinvestment in growth and token incentives.

Consider the magnitude of your buybacks relative to circulating supply, emissions and unlocks. For example, our [research for CoW DAO](https://docs.google.com/document/d/1ytNf5oRBLYkO3EupfTb_Y4eAmdbVQjja/edit) found that Jupiter spent approximately $70 million on buybacks during a period in which approximately $1.2 billion of tokens unlocked.

### How large and frequent should purchases be?

Generally, smaller, more frequent purchases help minimize price impact. However, purchases should be sufficiently large that gas and other execution costs remain a small proportion of the trade.

Different protocols take different approaches.

- **[Sky (formerly MakerDAO)](https://etherscan.io/address/0x374D9c3d5134052Bc558F432Afa1df6575f07407)** executed buybacks approximately every 35 minutes in our sample from 14–20 December 2026.
- **[CoW DAO](https://forum.cow.fi/t/cow-token-buyback-an-update-on-1-year-of-execution/3168)** uses weekly TWAP orders, splitting purchases into smaller transactions.
- **[Uniswap](https://github.com/Uniswap/protocol-fees)** uses a market-driven mechanism. Over the [same seven-day sample](./buyback-intervals-2026-12-14-to-20.csv), intervals between Ethereum TokenJar releases ranged from 52 minutes to 15 hours, with a median of 5 hours and 20 minutes.

### How much are you willing to pay?

In a reverse Dutch auction, the price offered for a fixed quantity of tokens increases over time. Setting a maximum offer allows a protocol to limit the price at which it is willing to buy.

In our example, the treasury offers at most 2,000 USDC for 1,000 tokens. That sets a ceiling of 2 USDC per token. How does the timing change as the market moves?

| Price per token | Solver needs for 1,000 tokens | Time to fill |
|---|---:|---:|
| 0.50 USDC | 505 USDC | 5h 03m |
| 1.00 USDC | 1,005 USDC | 10h 03m |
| 1.50 USDC | 1,505 USDC | 15h 03m |
| 2.50 USDC | 2,505 USDC | No fill at the cap |

*Each scenario starts with a fresh offer. The solver accepts as soon as it can cover the tokens, 2 USDC in execution costs and 3 USDC in margin.*

The mechanism naturally buys more tokens when prices are low and fewer when prices are high. A maximum offer introduces an additional constraint, allowing purchases to stop above a predetermined valuation.

Governance or an authorized core team can subsequently adjust or remove this constraint.

### What should happen to purchased tokens?

This is where protocols differ considerably. Here are five common approaches.

- **Buy and burn.** Permanently remove purchased tokens from circulation, as with [Uniswap's Firepit](https://github.com/Uniswap/protocol-fees#uni-burn-mainnet).
- **Buy and LP.** Pair purchased tokens with treasury assets to build protocol-owned liquidity, as in earlier iterations of [Maker's Smart Burn Engine](https://github.com/sky-ecosystem/dss-flappers).
- **Buy and distribute.** Distribute purchased tokens as rewards to eligible participants, such as stakers.
- **Buy and compound.** Donate purchased tokens to a vault, increasing the [underlying assets backing existing shares](https://docs.aragon.org/plugins/capital-tree/actions/vault-donate).
- **Buy and hold.** Retain purchased tokens in the treasury for future use.

We generally recommend keeping the mechanism simple and considering **who you want the economic benefits to accrue to**.

Burns apply the supply reduction broadly across existing holders, while staking rewards and vault donations concentrate benefits among a subset of participants. Providing liquidity serves a different objective, improving market depth and potentially generating additional protocol revenue.

## Automated Buybacks in Practice

Automated Buybacks are built on [Capital Tree](https://docs.aragon.org/plugins/capital-tree), an Aragon OSx plugin that allows protocols to compose onchain capital flows using budgets, actions and splitters.

Katana and Coinage use the same underlying auction mechanism to achieve different economic objectives. Both programs launched with execution restricted to authorized solvers.

### Katana — Buyback and Compound

Katana allocates a portion of protocol revenue to KAT buybacks, funded by trading, bridging and sequencer fees.

Using a Stream Budget and Open Fill auction, the treasury exchanges vbUSDC for KAT. A subsequent `VaultDonate` action automatically directs the purchased tokens, net of fees, into the avKAT staking vault, increasing the underlying assets backing existing shares without minting additional shares.

[Explore a live transaction](https://katanascan.com/tx/0xcb7b0093516c03975867991dc09021f33aabd32276673697328610e0d0104d18) · [Learn more about avKAT](https://docs.katana.network/katana/katana-staking/)

### Coinage — Buyback and Burn

Coinage uses USDC from its treasury to purchase COINAGE on Base.

Following each successful auction, a `Burn` action permanently removes the purchased tokens, net of fees, from circulation. The purchase and burn execute atomically within a single transaction.

[Explore a live transaction](https://basescan.org/tx/0x8f6e7bb5796cbc242f6f50aa8a3832cc478fac24d2760c66b0967eddb1656a4a)

## Get Started

If you're exploring automated buybacks for your protocol, [get in touch with the Aragon team](https://www.aragon.org/work-with-us).

For those interested in the technical implementation, the contracts are open source and available for review.

- [Capital Tree documentation](https://docs.aragon.org/plugins/capital-tree)
- [Capital Tree smart contracts](https://github.com/aragon/capital-tree)
- [Capital Tree security audit — Cyfrin](https://github.com/aragon/capital-tree/blob/main/docs/2026-12-07-cyfrin-aragon-capital-tree-v2.0.pdf)
- [Aragon OSx security audits](https://github.com/aragon/osx/tree/main/audits)
- [Build and run a Capital Tree solver](https://docs.aragon.org/plugins/capital-tree/examples/buyback/openfill)
