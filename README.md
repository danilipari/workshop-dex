# Workshop DEX

## Setup

```bash
npm install
```

Crea un file `.env` con:
- `PRIVATE_KEY` - chiave privata wallet (senza 0x)
- `SEPOLIA_RPC_URL` - RPC endpoint Sepolia (opzionale)

## Comandi

```bash
# Test
npm test
npm run compile

# Deploy locale
npm run deploy:simple
npm run deploy:vault

# Deploy Sepolia
npm run deploy:simple:sepolia
npm run deploy:vault:sepolia
```

## Architettura

**SimpleDEX:**
- DEX base con AMM (XY=K)
- Tiene ETH e token nel contratto
- Fee 1% sugli swap

**DEXWithVault:**
- Separa logica (DEX) da storage (Vault)
- Vault gestisce ETH e token
- Più sicuro e riutilizzabile

**CryptoDevToken:**
- ERC20 base
- Supply iniziale: 10,000 CD

## Deploy Sepolia

**SimpleDEX:**
- **CryptoDevToken**: [`0xDfA982dFa59f69cCfc348F9ed774Eb941584dcc5`](https://sepolia.etherscan.io/address/0xDfA982dFa59f69cCfc348F9ed774Eb941584dcc5)
- **SimpleDEX**: [`0x1AD5cbF2FDcB71E1E6D7eFDD3b173a79E6959F86`](https://sepolia.etherscan.io/address/0x1AD5cbF2FDcB71E1E6D7eFDD3b173a79E6959F86)

**DEXWithVault:**
- **CryptoDevToken**: [`0xacFD2A1670938DC5A697C4Ae39Ac1d32BFc6108b`](https://sepolia.etherscan.io/address/0xacFD2A1670938DC5A697C4Ae39Ac1d32BFc6108b)
- **DEXVault**: [`0xbA2f2f2F868db00e4906ba9421b950B3E3d5A4AB`](https://sepolia.etherscan.io/address/0xbA2f2f2F868db00e4906ba9421b950B3E3d5A4AB)
- **DEXWithVault**: [`0x11b11D61a566f0EF992bF2A6868749Be24930FdC`](https://sepolia.etherscan.io/address/0x11b11D61a566f0EF992bF2A6868749Be24930FdC)

## Note

- AMM formula: XY=K
- Fee: 1% su ogni swap
- LP tokens: minted/burned su add/remove liquidity
- Vault: autorizzazione owner-controlled
