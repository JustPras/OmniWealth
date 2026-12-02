// Multi-Chain Crypto Wallet Auto-Sync Service
// Supports EVM (Ethereum, BSC, Polygon, Arbitrum, Base, HyperEVM, Optimism, Avalanche, Berachain, Sonic, Linea),
// plus Solana, Bitcoin, Sui, TRON, and TON.
// 100% Read-Only, Non-Custodial: Uses public RPCs/APIs with zero private keys or seed phrases.

import { CryptoNetworkType, CryptoWalletToken, CryptoWallet } from '../types';
import { MarketService } from './market-service';
import { callRustJson } from '../rust-bridge/wasm-runtime';

export interface ScanWalletResult {
  address: string;
  networkType: CryptoNetworkType;
  chains: string[];
  tokens: CryptoWalletToken[];
  totalBalanceIdr: number;
  scannedAt: string;
}

export interface ExtractedWalletAddress {
  address: string;
  networkType: CryptoNetworkType;
}

// Chain and Token configurations
interface EvmChainConfig {
  name: string;
  rpcUrls: string[];
  nativeToken: {
    symbol: string;
    name: string;
    coingeckoId: string;
    decimals: number;
  };
  tokens: {
    contractAddress: string;
    symbol: string;
    name: string;
    coingeckoId: string;
    decimals: number;
  }[];
}

const EVM_CHAINS: EvmChainConfig[] = [
  {
    name: 'Ethereum',
    rpcUrls: [
      'https://ethereum-rpc.publicnode.com',
      'https://cloudflare-eth.com',
      'https://rpc.ankr.com/eth',
    ],
    nativeToken: {
      symbol: 'ETH',
      name: 'Ethereum',
      coingeckoId: 'ethereum',
      decimals: 18,
    },
    tokens: [
      {
        contractAddress: '0xdac17f958d2ee523a2206206994597c13d831ec7',
        symbol: 'USDT',
        name: 'Tether USD',
        coingeckoId: 'tether',
        decimals: 6,
      },
      {
        contractAddress: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
        symbol: 'USDC',
        name: 'USD Coin',
        coingeckoId: 'usd-coin',
        decimals: 6,
      },
      {
        contractAddress: '0x6b175474e89094c44da98b954eedeac495271d0f',
        symbol: 'DAI',
        name: 'Dai Stablecoin',
        coingeckoId: 'dai',
        decimals: 18,
      },
      {
        contractAddress: '0x514910771af9ca656af840dff83e8264ecf986ca',
        symbol: 'LINK',
        name: 'Chainlink',
        coingeckoId: 'chainlink',
        decimals: 18,
      },
      {
        contractAddress: '0x1f9840a85d5af5bf1d1762f925bdaddc4201f984',
        symbol: 'UNI',
        name: 'Uniswap',
        coingeckoId: 'uniswap',
        decimals: 18,
      },
      {
        contractAddress: '0x6982508145454ce325ddbe47a25d4ec3d2311933',
        symbol: 'PEPE',
        name: 'Pepe',
        coingeckoId: 'pepe',
        decimals: 18,
      },
    ],
  },
  {
    name: 'BNB Smart Chain',
    rpcUrls: [
      'https://bsc-rpc.publicnode.com',
      'https://binance.llamarpc.com',
      'https://rpc.ankr.com/bsc',
    ],
    nativeToken: {
      symbol: 'BNB',
      name: 'BNB',
      coingeckoId: 'binancecoin',
      decimals: 18,
    },
    tokens: [
      {
        contractAddress: '0x55d398326f99059ff775485246999027b3197955',
        symbol: 'USDT',
        name: 'Tether USD (BSC)',
        coingeckoId: 'tether',
        decimals: 18,
      },
      {
        contractAddress: '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d',
        symbol: 'USDC',
        name: 'USD Coin (BSC)',
        coingeckoId: 'usd-coin',
        decimals: 18,
      },
    ],
  },
  {
    name: 'Polygon',
    rpcUrls: [
      'https://polygon-bor-rpc.publicnode.com',
      'https://polygon-rpc.com',
      'https://rpc.ankr.com/polygon',
    ],
    nativeToken: {
      symbol: 'POL',
      name: 'Polygon',
      coingeckoId: 'matic-network',
      decimals: 18,
    },
    tokens: [
      {
        contractAddress: '0xc2132d05d31c914a87c6611c10748aeb04b58e8f',
        symbol: 'USDT',
        name: 'Tether USD (Polygon)',
        coingeckoId: 'tether',
        decimals: 6,
      },
      {
        contractAddress: '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359',
        symbol: 'USDC',
        name: 'USD Coin (Polygon)',
        coingeckoId: 'usd-coin',
        decimals: 6,
      },
    ],
  },
  {
    name: 'Arbitrum One',
    rpcUrls: [
      'https://arbitrum-one-rpc.publicnode.com',
      'https://arb1.arbitrum.io/rpc',
      'https://rpc.ankr.com/arbitrum',
    ],
    nativeToken: {
      symbol: 'ETH',
      name: 'Ethereum (Arbitrum)',
      coingeckoId: 'ethereum',
      decimals: 18,
    },
    tokens: [
      {
        contractAddress: '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9',
        symbol: 'USDT',
        name: 'Tether USD (Arbitrum)',
        coingeckoId: 'tether',
        decimals: 6,
      },
      {
        contractAddress: '0xaf88d065e77c8cc2239327c5edb3a432268e5831',
        symbol: 'USDC',
        name: 'USD Coin (Arbitrum)',
        coingeckoId: 'usd-coin',
        decimals: 6,
      },
      {
        contractAddress: '0x912ce59144191c1204e64559fe8253a0e49e6548',
        symbol: 'ARB',
        name: 'Arbitrum',
        coingeckoId: 'arbitrum',
        decimals: 18,
      },
    ],
  },
  {
    name: 'Base',
    rpcUrls: [
      'https://base-rpc.publicnode.com',
      'https://mainnet.base.org',
      'https://base.llamarpc.com',
    ],
    nativeToken: {
      symbol: 'ETH',
      name: 'Ethereum (Base)',
      coingeckoId: 'ethereum',
      decimals: 18,
    },
    tokens: [
      {
        contractAddress: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
        symbol: 'USDC',
        name: 'USD Coin (Base)',
        coingeckoId: 'usd-coin',
        decimals: 6,
      },
    ],
  },
  {
    name: 'HyperEVM',
    rpcUrls: ['https://rpc.hyperliquid.xyz/evm'],
    nativeToken: {
      symbol: 'HYPE',
      name: 'Hyperliquid',
      coingeckoId: 'hyperliquid',
      decimals: 18,
    },
    tokens: [
      {
        contractAddress: '0x5555555555555555555555555555555555555555',
        symbol: 'WHYPE',
        name: 'Wrapped HYPE',
        coingeckoId: 'hyperliquid',
        decimals: 18,
      },
      {
        contractAddress: '0xb88339CB7199b77E23DB6E890353E22632Ba630f',
        symbol: 'USDC',
        name: 'USD Coin (HyperEVM)',
        coingeckoId: 'usd-coin',
        decimals: 6,
      },
      {
        contractAddress: '0xb8ce59fc3717ada4c02eadf9682a9e934f625ebb',
        symbol: 'USDT0',
        name: 'USDT0 (HyperEVM)',
        coingeckoId: 'tether',
        decimals: 6,
      },
    ],
  },
  {
    name: 'Optimism',
    rpcUrls: [
      'https://optimism-rpc.publicnode.com',
      'https://mainnet.optimism.io',
      'https://rpc.ankr.com/optimism',
    ],
    nativeToken: {
      symbol: 'ETH',
      name: 'Ethereum (Optimism)',
      coingeckoId: 'ethereum',
      decimals: 18,
    },
    tokens: [
      {
        contractAddress: '0x4200000000000000000000000000000000000042',
        symbol: 'OP',
        name: 'Optimism',
        coingeckoId: 'optimism',
        decimals: 18,
      },
      {
        contractAddress: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85',
        symbol: 'USDC',
        name: 'USD Coin (Optimism)',
        coingeckoId: 'usd-coin',
        decimals: 6,
      },
      {
        contractAddress: '0x01bFF41798a0BcF287b996046Ca68b395DbC1071',
        symbol: 'USDT0',
        name: 'USDT0 (Optimism)',
        coingeckoId: 'tether',
        decimals: 6,
      },
    ],
  },
  {
    name: 'Avalanche C-Chain',
    rpcUrls: [
      'https://avalanche-c-chain-rpc.publicnode.com',
      'https://api.avax.network/ext/bc/C/rpc',
    ],
    nativeToken: {
      symbol: 'AVAX',
      name: 'Avalanche',
      coingeckoId: 'avalanche-2',
      decimals: 18,
    },
    tokens: [
      {
        contractAddress: '0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E',
        symbol: 'USDC',
        name: 'USD Coin (Avalanche)',
        coingeckoId: 'usd-coin',
        decimals: 6,
      },
      {
        contractAddress: '0x9702230A8Ea36601fcd26556641fb84509488d1c',
        symbol: 'USDT',
        name: 'Tether USD (Avalanche)',
        coingeckoId: 'tether',
        decimals: 6,
      },
    ],
  },
  {
    name: 'Berachain',
    rpcUrls: ['https://rpc.berachain.com/'],
    nativeToken: {
      symbol: 'BERA',
      name: 'Berachain',
      coingeckoId: 'berachain-bera',
      decimals: 18,
    },
    tokens: [
      {
        contractAddress: '0xFCBD14DC51f0A4d49d5E53C2E0950e0bC26d0Dce',
        symbol: 'HONEY',
        name: 'Honey / BUSD (Berachain)',
        coingeckoId: 'honey-3',
        decimals: 18,
      },
    ],
  },
  {
    name: 'Sonic',
    rpcUrls: ['https://sonic-rpc.publicnode.com', 'https://rpc.soniclabs.com'],
    nativeToken: {
      symbol: 'S',
      name: 'Sonic',
      coingeckoId: 'sonic-3',
      decimals: 18,
    },
    tokens: [
      {
        contractAddress: '0x29219dd400f2Bf60E5a23d13Be72B486D4038894',
        symbol: 'USDC',
        name: 'USD Coin (Sonic)',
        coingeckoId: 'usd-coin',
        decimals: 6,
      },
      {
        contractAddress: '0x6047828dc181963ba44974801ff68e538da5eaf9',
        symbol: 'USDT',
        name: 'Tether USD (Sonic)',
        coingeckoId: 'tether',
        decimals: 6,
      },
    ],
  },
  {
    name: 'Linea',
    rpcUrls: ['https://linea-rpc.publicnode.com', 'https://rpc.linea.build'],
    nativeToken: {
      symbol: 'ETH',
      name: 'Ethereum (Linea)',
      coingeckoId: 'ethereum',
      decimals: 18,
    },
    tokens: [
      {
        contractAddress: '0x176211869cA2b568f2A7D4EE941E073a821EE1ff',
        symbol: 'USDC',
        name: 'USD Coin (Linea)',
        coingeckoId: 'usd-coin',
        decimals: 6,
      },
      {
        contractAddress: '0xA219439258ca9d29e925ef1516f4043b446745e1',
        symbol: 'USDT',
        name: 'Tether USD (Linea)',
        coingeckoId: 'tether',
        decimals: 6,
      },
    ],
  },
];

// Fallback prices in case CoinGecko is completely unavailable
const DEFAULT_CRYPTO_FALLBACKS: Record<string, number> = {
  bitcoin: 1045000000,
  ethereum: 44800000,
  solana: 2840000,
  binancecoin: 9400000,
  'matic-network': 6500,
  'avalanche-2': 420000,
  arbitrum: 8500,
  optimism: 18000,
  hyperliquid: 520000,
  'berachain-bera': 65000,
  'honey-3': 16200,
  'sonic-3': 9000,
  sui: 48000,
  tron: 4500,
  'the-open-network': 65000,
  tether: 16200,
  'usd-coin': 16200,
  dai: 16200,
  pepe: 0.15,
  uniswap: 120000,
  chainlink: 180000,
  bonk: 0.35,
  'jupiter-exchange-solana': 14000,
};

/**
 * Executes a JSON-RPC request with multi-node automatic fallback.
 * If the primary node times out or errors (rate-limit / DNS / network),
 * the request immediately falls back to the secondary mirrors.
 */
async function rpcCall<T = any>(
  rpcUrlOrUrls: string | string[],
  method: string,
  params: any[],
  timeoutMs: number = 3800
): Promise<T> {
  const urls = Array.isArray(rpcUrlOrUrls) ? rpcUrlOrUrls : [rpcUrlOrUrls];
  let lastError: any = null;

  for (const url of urls) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Math.floor(Math.random() * 100000),
          method,
          params,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new Error(`RPC HTTP ${res.status} on ${url}`);
      }

      const data = await res.json();
      if (data.error) {
        throw new Error(data.error.message || `RPC Error on ${url}`);
      }

      return data.result as T;
    } catch (err) {
      lastError = err;
      // Continue to next mirror
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw lastError || new Error(`All RPC mirrors failed for method: ${method}`);
}

export const CryptoWalletService = {
  /**
   * Validate wallet address according to the network specification
   */
  isValidAddress(address: string, networkType?: CryptoNetworkType): boolean {
    const rustValid = callRustJson<boolean>('isValidWalletAddress', {
      address,
      networkType: networkType ?? null,
    });
    if (rustValid !== undefined) return rustValid;

    const clean = address.trim();
    if (!clean) return false;

    const isSui = /^0x[a-fA-F0-9]{64}$/.test(clean);
    const isEvm = /^0x[a-fA-F0-9]{40}$/.test(clean);
    const isBtc = /^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,62}$/.test(clean);
    const isTon = /^(EQ|UQ)[A-Za-z0-9_-]{46}$/.test(clean);
    const isTron = /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(clean);
    const isSol = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(clean);

    if (networkType === 'SUI') return isSui;
    if (networkType === 'EVM') return isEvm;
    if (networkType === 'BITCOIN') return isBtc;
    if (networkType === 'TON') return isTon;
    if (networkType === 'TRON') return isTron;
    if (networkType === 'SOLANA') return isSol;

    // Auto check if networkType is not specified
    return isSui || isEvm || isBtc || isTon || isTron || isSol;
  },

  /**
   * Automatically detect the blockchain network type based on public address format
   */
  detectNetworkType(address: string): CryptoNetworkType | null {
    const rustNet = callRustJson<CryptoNetworkType | null>('detectWalletNetwork', { address });
    if (rustNet !== undefined) return rustNet;

    const clean = address.trim();
    if (/^0x[a-fA-F0-9]{64}$/.test(clean)) return 'SUI';
    if (/^0x[a-fA-F0-9]{40}$/.test(clean)) return 'EVM';
    if (/^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,62}$/.test(clean)) return 'BITCOIN';
    if (/^(EQ|UQ)[A-Za-z0-9_-]{46}$/.test(clean)) return 'TON';
    if (/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(clean)) return 'TRON';
    if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(clean)) return 'SOLANA';
    return null;
  },

  /**
   * Format address for display (e.g. 0xd8dA...6045)
   */
  truncateAddress(address: string, lead: number = 6, tail: number = 4): string {
    const rustTrunc = callRustJson<string>('truncateWalletAddress', { address, lead, tail });
    if (rustTrunc !== undefined) return rustTrunc;

    const clean = address.trim();
    if (clean.length <= lead + tail) return clean;
    return `${clean.slice(0, lead)}...${clean.slice(-tail)}`;
  },

  /**
   * Smart Multi-Address Batch Extractor:
   * Parses arbitrary user text/notes and extracts all valid Sui, EVM, Bitcoin, TON, TRON, and Solana addresses.
   */
  extractAddresses(text: string): ExtractedWalletAddress[] {
    const rustAddrs = callRustJson<ExtractedWalletAddress[]>('extractWalletAddresses', { text });
    if (rustAddrs !== undefined) return rustAddrs;

    const raw = text.trim();
    if (!raw) return [];

    const seen = new Set<string>();
    const results: ExtractedWalletAddress[] = [];
    const pushMatch = (addr: string, net: CryptoNetworkType) => {
      if (!seen.has(addr)) {
        seen.add(addr);
        results.push({ address: addr, networkType: net });
      }
    };

    // Order matters: longer/prefixed formats (Sui 64-hex, BTC, TON, TRON T...) before Solana Base58
    (raw.match(/\b0x[a-fA-F0-9]{64}\b/g) || []).forEach((a) => pushMatch(a, 'SUI'));
    (raw.match(/\b0x[a-fA-F0-9]{40}\b/g) || []).forEach((a) => pushMatch(a, 'EVM'));
    (raw.match(/\b(bc1[a-zA-HJ-NP-Z0-9]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})\b/g) || []).forEach((a) =>
      pushMatch(a, 'BITCOIN')
    );

    const tonRe = /(?:^|[^A-Za-z0-9_-])((?:EQ|UQ)[A-Za-z0-9_-]{46})(?:$|[^A-Za-z0-9_-])/g;
    let tonMatch: RegExpExecArray | null;
    while ((tonMatch = tonRe.exec(raw)) !== null) {
      if (tonMatch[1]) pushMatch(tonMatch[1], 'TON');
    }

    (raw.match(/\bT[1-9A-HJ-NP-Za-km-z]{33}\b/g) || []).forEach((a) => pushMatch(a, 'TRON'));
    (raw.match(/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/g) || []).forEach((a) => pushMatch(a, 'SOLANA'));

    return results;
  },

  /**
   * Scan EVM Multi-Chain balances (Ethereum, BSC, Polygon, Arbitrum, Base, HyperEVM, Optimism, Avalanche, Berachain, Sonic, Linea)
   */
  async scanEvm(address: string): Promise<{ chains: string[]; tokens: CryptoWalletToken[] }> {
    const cleanAddress = address.trim().toLowerCase();
    const cleanAddressNo0x = cleanAddress.replace(/^0x/, '');
    const paddedAddress = cleanAddressNo0x.padStart(64, '0');
    // ERC-20 balanceOf(address) selector: 0x70a08231
    const balanceOfData = `0x70a08231${paddedAddress}`;

    const tokensFound: CryptoWalletToken[] = [];
    const chainsWithActivity = new Set<string>();

    await Promise.allSettled(
      EVM_CHAINS.map(async (chain) => {
        try {
          // 1. Fetch Native Gas Token Balance (ETH, BNB, POL)
          const nativeBalanceHex = await rpcCall<string>(chain.rpcUrls, 'eth_getBalance', [cleanAddress, 'latest']);
          if (nativeBalanceHex && nativeBalanceHex !== '0x0') {
            const rawWei = BigInt(nativeBalanceHex);
            const nativeBalance = Number(rawWei) / 10 ** chain.nativeToken.decimals;
            if (nativeBalance > 0.000001) {
              tokensFound.push({
                chain: chain.name,
                symbol: chain.nativeToken.symbol,
                name: chain.nativeToken.name,
                balance: nativeBalance,
                priceIdr: 0,
                valueIdr: 0,
                coingeckoId: chain.nativeToken.coingeckoId,
              });
              chainsWithActivity.add(chain.name);
            }
          }
        } catch (err) {
          // Silently handle RPC transient errors for this chain
        }

        // 2. Fetch Known Popular ERC-20 Tokens on this Chain
        await Promise.allSettled(
          chain.tokens.map(async (tok) => {
            try {
              const resHex = await rpcCall<string>(chain.rpcUrls, 'eth_call', [
                {
                  to: tok.contractAddress,
                  data: balanceOfData,
                },
                'latest',
              ]);

              if (resHex && resHex !== '0x' && resHex !== '0x0') {
                const rawBal = BigInt(resHex);
                const tokenBal = Number(rawBal) / 10 ** tok.decimals;
                if (tokenBal > 0.0001) {
                  tokensFound.push({
                    chain: chain.name,
                    symbol: tok.symbol,
                    name: tok.name,
                    balance: tokenBal,
                    priceIdr: 0,
                    valueIdr: 0,
                    contractAddress: tok.contractAddress,
                    coingeckoId: tok.coingeckoId,
                  });
                  chainsWithActivity.add(chain.name);
                }
              }
            } catch {
              // Ignore single token call failures
            }
          })
        );
      })
    );

    const activeChains = Array.from(chainsWithActivity);
    return {
      chains: activeChains.length > 0 ? activeChains : ['Ethereum'],
      tokens: tokensFound,
    };
  },

  /**
   * Scan Solana native SOL and SPL token balances
   */
  async scanSolana(address: string): Promise<{ chains: string[]; tokens: CryptoWalletToken[] }> {
    const cleanAddress = address.trim();
    const tokensFound: CryptoWalletToken[] = [];
    const SOLANA_RPC_URLS = [
      'https://api.mainnet-beta.solana.com',
      'https://solana-rpc.publicnode.com',
      'https://rpc.ankr.com/solana',
    ];

    try {
      // 1. Fetch Native SOL Balance
      const balanceData = await rpcCall<{ value: number }>(SOLANA_RPC_URLS, 'getBalance', [cleanAddress]);
      if (balanceData && typeof balanceData.value === 'number') {
        const solBalance = balanceData.value / 1e9;
        if (solBalance > 0.00001) {
          tokensFound.push({
            chain: 'Solana',
            symbol: 'SOL',
            name: 'Solana',
            balance: solBalance,
            priceIdr: 0,
            valueIdr: 0,
            coingeckoId: 'solana',
          });
        }
      }
    } catch (e) {
      console.warn('Solana getBalance failed:', e);
    }

    try {
      // 2. Fetch SPL Token Accounts
      const tokenAccounts = await rpcCall<{
        value: Array<{
          account: {
            data: {
              parsed: {
                info: {
                  mint: string;
                  tokenAmount: {
                    uiAmount: number;
                    decimals: number;
                  };
                };
              };
            };
          };
        }>;
      }>(SOLANA_RPC_URLS, 'getTokenAccountsByOwner', [
        cleanAddress,
        { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' },
        { encoding: 'jsonParsed' },
      ]);

      if (tokenAccounts?.value) {
        for (const item of tokenAccounts.value) {
          const info = item?.account?.data?.parsed?.info;
          const uiAmount = info?.tokenAmount?.uiAmount;
          const mint = info?.mint;

          if (uiAmount && uiAmount > 0.0001 && mint) {
            // Check known mint addresses
            let symbol = 'SPL';
            let name = 'Solana Token';
            let coingeckoId = 'solana';

            if (mint === 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v') {
              symbol = 'USDC';
              name = 'USD Coin (Solana)';
              coingeckoId = 'usd-coin';
            } else if (mint === 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB') {
              symbol = 'USDT';
              name = 'Tether USD (Solana)';
              coingeckoId = 'tether';
            } else if (mint === 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263') {
              symbol = 'BONK';
              name = 'Bonk';
              coingeckoId = 'bonk';
            } else if (mint === 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN') {
              symbol = 'JUP';
              name = 'Jupiter';
              coingeckoId = 'jupiter-exchange-solana';
            }

            tokensFound.push({
              chain: 'Solana',
              symbol,
              name,
              balance: uiAmount,
              priceIdr: 0,
              valueIdr: 0,
              contractAddress: mint,
              coingeckoId,
            });
          }
        }
      }
    } catch {
      // Ignore SPL token query error
    }

    return {
      chains: ['Solana'],
      tokens: tokensFound,
    };
  },

  /**
   * Scan Bitcoin balance with multi-endpoint fallback
   */
  async scanBitcoin(address: string): Promise<{ chains: string[]; tokens: CryptoWalletToken[] }> {
    const cleanAddress = address.trim();
    const tokensFound: CryptoWalletToken[] = [];

    const fetchWithTimeout = async (url: string, ms: number) => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), ms);
      try {
        const res = await fetch(url, { signal: controller.signal });
        return res.ok ? res : null;
      } finally {
        clearTimeout(timeoutId);
      }
    };

    try {
      // 1. Primary: blockchain.info balance API
      const res = await fetchWithTimeout(`https://blockchain.info/balance?active=${cleanAddress}`, 5000);
      if (res) {
        const json = await res.json();
        const data = json[cleanAddress];
        if (data && typeof data.final_balance === 'number') {
          const btcBalance = data.final_balance / 100000000;
          if (btcBalance > 0) {
            tokensFound.push({
              chain: 'Bitcoin',
              symbol: 'BTC',
              name: 'Bitcoin',
              balance: btcBalance,
              priceIdr: 0,
              valueIdr: 0,
              coingeckoId: 'bitcoin',
            });
          }
        }
      }
    } catch (e) {
      // Silently fall through to secondary endpoint
    }

    if (tokensFound.length === 0) {
      // 2. Secondary: Blockstream Esplora (chain_stats funded_txo_sum - spent_txo_sum)
      try {
        const res2 = await fetchWithTimeout(`https://blockstream.info/api/address/${cleanAddress}`, 5000);
        if (res2) {
          const json2 = await res2.json();
          const funded = json2?.chain_stats?.funded_txo_sum || 0;
          const spent = json2?.chain_stats?.spent_txo_sum || 0;
          const sats = funded - spent;
          const btcBalance = sats / 100000000;
          if (btcBalance > 0) {
            tokensFound.push({
              chain: 'Bitcoin',
              symbol: 'BTC',
              name: 'Bitcoin',
              balance: btcBalance,
              priceIdr: 0,
              valueIdr: 0,
              coingeckoId: 'bitcoin',
            });
          }
        }
      } catch (e) {
        console.warn('Bitcoin fallback (blockstream.info) failed:', e);
      }
    }

    return {
      chains: ['Bitcoin'],
      tokens: tokensFound,
    };
  },

  /**
   * Scan Sui native SUI and stablecoin balances (USDC / USDT) via public fullnode JSON-RPC
   */
  async scanSui(address: string): Promise<{ chains: string[]; tokens: CryptoWalletToken[] }> {
    const cleanAddress = address.trim().toLowerCase();
    const tokensFound: CryptoWalletToken[] = [];
    const SUI_RPC_URLS = ['https://fullnode.mainnet.sui.io:443'];

    const KNOWN_SUI_COINS: Record<string, { symbol: string; name: string; coingeckoId: string; decimals: number }> = {
      '0x2::sui::sui': { symbol: 'SUI', name: 'Sui', coingeckoId: 'sui', decimals: 9 },
      '0xdba34672e30cb065b1f93e3ab55318768fd6fef66c15942c9f7cb846e2f900e7::usdc::usdc': {
        symbol: 'USDC',
        name: 'USD Coin (Sui)',
        coingeckoId: 'usd-coin',
        decimals: 6,
      },
      '0x5d4b302506645c37ff133b98c4b50a5ae14841659738d6d733d59d0d217a93bf::coin::coin': {
        symbol: 'USDC',
        name: 'Wormhole USDC (Sui)',
        coingeckoId: 'usd-coin',
        decimals: 6,
      },
      '0x375f70cf2ae4c00bf37117d0c85a2c71545e6ee05c4a5c7d282cd66a4504b068::usdt::usdt': {
        symbol: 'USDT',
        name: 'Tether USD (Sui)',
        coingeckoId: 'tether',
        decimals: 6,
      },
    };

    try {
      const balances = await rpcCall<Array<{ coinType: string; totalBalance: string }>>(
        SUI_RPC_URLS,
        'suix_getAllBalances',
        [cleanAddress]
      );
      if (Array.isArray(balances)) {
        for (const item of balances) {
          const meta = KNOWN_SUI_COINS[(item.coinType || '').toLowerCase()];
          if (!meta || !item.totalBalance) continue;
          const bal = Number(BigInt(item.totalBalance)) / 10 ** meta.decimals;
          if (bal > 0.0001) {
            tokensFound.push({
              chain: 'Sui',
              symbol: meta.symbol,
              name: meta.name,
              balance: bal,
              priceIdr: 0,
              valueIdr: 0,
              contractAddress: item.coinType,
              coingeckoId: meta.coingeckoId,
            });
          }
        }
      }
    } catch (e) {
      console.warn('Sui suix_getAllBalances failed:', e);
    }

    return {
      chains: ['Sui'],
      tokens: tokensFound,
    };
  },

  /**
   * Scan TRON native TRX and TRC-20 USDT balances via TronGrid API
   */
  async scanTron(address: string): Promise<{ chains: string[]; tokens: CryptoWalletToken[] }> {
    const cleanAddress = address.trim();
    const tokensFound: CryptoWalletToken[] = [];
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const res = await fetch(`https://api.trongrid.io/v1/accounts/${encodeURIComponent(cleanAddress)}`, {
        signal: controller.signal,
      });
      if (res.ok) {
        const json = await res.json();
        const account = Array.isArray(json?.data) ? json.data[0] : null;
        if (account) {
          if (typeof account.balance === 'number' && account.balance > 0) {
            const trxBal = account.balance / 1e6;
            if (trxBal > 0.0001) {
              tokensFound.push({
                chain: 'TRON',
                symbol: 'TRX',
                name: 'TRON',
                balance: trxBal,
                priceIdr: 0,
                valueIdr: 0,
                coingeckoId: 'tron',
              });
            }
          }

          if (Array.isArray(account.trc20)) {
            const TRON_USDT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
            for (const entry of account.trc20) {
              if (entry && entry[TRON_USDT] !== undefined) {
                const usdtBal = Number(BigInt(entry[TRON_USDT])) / 1e6;
                if (usdtBal > 0.0001) {
                  tokensFound.push({
                    chain: 'TRON',
                    symbol: 'USDT',
                    name: 'Tether USD (TRC-20)',
                    balance: usdtBal,
                    priceIdr: 0,
                    valueIdr: 0,
                    contractAddress: TRON_USDT,
                    coingeckoId: 'tether',
                  });
                }
              }
            }
          }
        }
      }
    } catch (e) {
      console.warn('TRON scan failed:', e);
    } finally {
      clearTimeout(timeoutId);
    }

    return {
      chains: ['TRON'],
      tokens: tokensFound,
    };
  },

  /**
   * Scan TON native Toncoin balance via TON Center v2 API
   */
  async scanTon(address: string): Promise<{ chains: string[]; tokens: CryptoWalletToken[] }> {
    const cleanAddress = address.trim();
    const tokensFound: CryptoWalletToken[] = [];
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const res = await fetch(
        `https://toncenter.com/api/v2/getAddressBalance?address=${encodeURIComponent(cleanAddress)}`,
        { signal: controller.signal }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && json?.result) {
          const tonBal = Number(BigInt(String(json.result))) / 1e9;
          if (tonBal > 0.0001) {
            tokensFound.push({
              chain: 'TON',
              symbol: 'TON',
              name: 'Toncoin',
              balance: tonBal,
              priceIdr: 0,
              valueIdr: 0,
              coingeckoId: 'the-open-network',
            });
          }
        }
      }
    } catch (e) {
      console.warn('TON scan failed:', e);
    } finally {
      clearTimeout(timeoutId);
    }

    return {
      chains: ['TON'],
      tokens: tokensFound,
    };
  },

  /**
   * Master Scan Function:
   * Detects network, scans on-chain balances, fetches real-time IDR quotes,
   * and calculates total wallet value in IDR.
   */
  async scanWallet(address: string, networkType?: CryptoNetworkType): Promise<ScanWalletResult> {
    const targetNetwork = networkType || this.detectNetworkType(address) || 'EVM';
    let chains: string[] = [];
    let tokens: CryptoWalletToken[] = [];

    if (targetNetwork === 'EVM') {
      const res = await this.scanEvm(address);
      chains = res.chains;
      tokens = res.tokens;
    } else if (targetNetwork === 'SOLANA') {
      const res = await this.scanSolana(address);
      chains = res.chains;
      tokens = res.tokens;
    } else if (targetNetwork === 'BITCOIN') {
      const res = await this.scanBitcoin(address);
      chains = res.chains;
      tokens = res.tokens;
    } else if (targetNetwork === 'SUI') {
      const res = await this.scanSui(address);
      chains = res.chains;
      tokens = res.tokens;
    } else if (targetNetwork === 'TRON') {
      const res = await this.scanTron(address);
      chains = res.chains;
      tokens = res.tokens;
    } else if (targetNetwork === 'TON') {
      const res = await this.scanTon(address);
      chains = res.chains;
      tokens = res.tokens;
    }

    // Collect unique coingecko IDs to price all detected tokens
    const coingeckoIds = Array.from(new Set(tokens.map((t) => t.coingeckoId)));
    let prices: Record<string, { priceIdr: number }> = {};

    if (coingeckoIds.length > 0) {
      try {
        prices = await MarketService.fetchCryptoPrices(coingeckoIds);
      } catch {
        // Degrade to fallbacks
      }
    }

    let totalBalanceIdr = 0;
    const pricedTokens = tokens.map((token) => {
      const price = prices[token.coingeckoId]?.priceIdr || DEFAULT_CRYPTO_FALLBACKS[token.coingeckoId] || 0;
      const valueIdr = token.balance * price;
      totalBalanceIdr += valueIdr;

      return {
        ...token,
        priceIdr: price,
        valueIdr,
      };
    });

    return {
      address: address.trim(),
      networkType: targetNetwork,
      chains,
      tokens: pricedTokens,
      totalBalanceIdr,
      scannedAt: new Date().toISOString(),
    };
  },
};
