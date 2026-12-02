import test from 'node:test';
import assert from 'node:assert';
import { CryptoWalletService } from '../../src/services/crypto-wallet-service';

test('1. Validasi Alamat Publik Multi-Chain (EVM, Solana, Bitcoin)', () => {
  // EVM Addresses
  assert.strictEqual(
    CryptoWalletService.isValidAddress('0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045', 'EVM'),
    true,
    'Alamat EVM Vitalik valid'
  );
  assert.strictEqual(
    CryptoWalletService.isValidAddress('0x0000000000000000000000000000000000000000', 'EVM'),
    true,
    'Alamat EVM burn address valid'
  );
  assert.strictEqual(
    CryptoWalletService.isValidAddress('0x12345', 'EVM'),
    false,
    'Alamat EVM terlalu pendek harus invalid'
  );
  assert.strictEqual(
    CryptoWalletService.isValidAddress('d8dA6BF26964aF9D7eEd9e03E53415D37aA96045', 'EVM'),
    false,
    'Alamat EVM tanpa 0x harus invalid'
  );

  // Solana Addresses
  assert.strictEqual(
    CryptoWalletService.isValidAddress('vines1vzrYbzLMRdu58sy5XTSEPbEK9aZXgHG7xXt21', 'SOLANA'),
    true,
    'Alamat Solana valid'
  );
  assert.strictEqual(
    CryptoWalletService.isValidAddress('9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM', 'SOLANA'),
    true,
    'Alamat Binance Solana hot wallet valid'
  );
  assert.strictEqual(
    CryptoWalletService.isValidAddress('0x1234567890abcdef', 'SOLANA'),
    false,
    'Alamat EVM tidak boleh valid sebagai Solana'
  );

  // Bitcoin Addresses
  assert.strictEqual(
    CryptoWalletService.isValidAddress('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', 'BITCOIN'),
    true,
    'Alamat Bitcoin Genesis (Legacy 1...) valid'
  );
  assert.strictEqual(
    CryptoWalletService.isValidAddress('3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy', 'BITCOIN'),
    true,
    'Alamat Bitcoin SegWit (3...) valid'
  );
  assert.strictEqual(
    CryptoWalletService.isValidAddress('bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', 'BITCOIN'),
    true,
    'Alamat Bitcoin Native SegWit Bech32 (bc1...) valid'
  );
  assert.strictEqual(
    CryptoWalletService.isValidAddress('invalid_btc_address', 'BITCOIN'),
    false,
    'Alamat Bitcoin acak harus invalid'
  );
});

test('2. Deteksi Otomatis Blockchain Network (Auto-Detect Network)', () => {
  assert.strictEqual(
    CryptoWalletService.detectNetworkType('0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045'),
    'EVM',
    'Harus mendeteksi EVM untuk format 0x'
  );
  assert.strictEqual(
    CryptoWalletService.detectNetworkType('bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq'),
    'BITCOIN',
    'Harus mendeteksi BITCOIN untuk format bc1'
  );
  assert.strictEqual(
    CryptoWalletService.detectNetworkType('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa'),
    'BITCOIN',
    'Harus mendeteksi BITCOIN untuk format 1...'
  );
  assert.strictEqual(
    CryptoWalletService.detectNetworkType('9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM'),
    'SOLANA',
    'Harus mendeteksi SOLANA untuk format base58'
  );
  assert.strictEqual(
    CryptoWalletService.detectNetworkType('not-a-crypto-address'),
    null,
    'Harus return null untuk teks tidak valid'
  );
});

test('3. Format & Pemendekan Alamat Dompet (Truncate Address)', () => {
  const evm = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
  const truncatedEvm = CryptoWalletService.truncateAddress(evm, 6, 4);
  assert.strictEqual(truncatedEvm, '0xd8dA...6045');

  const btc = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq';
  const truncatedBtc = CryptoWalletService.truncateAddress(btc, 6, 4);
  assert.strictEqual(truncatedBtc, 'bc1qar...5mdq');

  // String pendek tidak dipotong
  assert.strictEqual(CryptoWalletService.truncateAddress('0x123', 6, 4), '0x123');
});

test('4. Ekstraksi Multi-Alamat Sekaligus dari Teks Bebas (Smart Batch Extract)', () => {
  const rawNotes = `
    Daftar Dompet Kripto Saya:
    - Metamask Utama: 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045
    - Phantom Solana: vines1vzrYbzLMRdu58sy5XTSEPbEK9aZXgHG7xXt21
    - Bitcoin Cold Storage: bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq
    - Bitcoin Donasi: 1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa
  `;

  const extracted = CryptoWalletService.extractAddresses(rawNotes);
  assert.strictEqual(extracted.length, 4, 'Harus mendeteksi 4 alamat unik');

  const evm = extracted.find((e) => e.networkType === 'EVM');
  assert.strictEqual(evm?.address, '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045');

  const sol = extracted.find((e) => e.networkType === 'SOLANA');
  assert.strictEqual(sol?.address, 'vines1vzrYbzLMRdu58sy5XTSEPbEK9aZXgHG7xXt21');

  const btcList = extracted.filter((e) => e.networkType === 'BITCOIN');
  assert.strictEqual(btcList.length, 2);
});

test('5. Multi-RPC Failover: Permintaan Berhasil Saat Node Utama Error', async () => {
  // Simulasi fetch interceptor: node primary gagal 500, node secondary berhasil 200
  const originalFetch = globalThis.fetch;
  let attempts: string[] = [];

  (globalThis as any).fetch = async (url: string | URL | Request, init?: RequestInit) => {
    const urlStr = url.toString();
    attempts.push(urlStr);

    if (urlStr.includes('ethereum-rpc.publicnode.com')) {
      // Primary rate limited (HTTP 429)
      return new Response('Rate limited', { status: 429 });
    }

    if (urlStr.includes('cloudflare-eth.com')) {
      // Secondary fallback node: return 1 ETH (0xde0b6b3a7640000 wei)
      return new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: '0xde0b6b3a7640000',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Default 0 for others to finish quickly
    return new Response(
      JSON.stringify({ jsonrpc: '2.0', id: 1, result: '0x0' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  try {
    const res = await CryptoWalletService.scanEvm('0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045');
    assert.ok(res.tokens.length > 0, 'Harus berhasil mendeteksi token meski primary down');
    const ethToken = res.tokens.find((t) => t.symbol === 'ETH' && t.chain === 'Ethereum');
    assert.ok(ethToken, 'Harus mendeteksi token ETH dari secondary mirror');
    assert.strictEqual(ethToken!.balance, 1, 'Balance harus 1 ETH dari node secondary');
    assert.ok(attempts.some((u) => u.includes('cloudflare-eth.com')), 'Harus mencoba cloudflare-eth.com');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('6. Deteksi Otomatis & Ekstraksi Multi-Chain Baru (Sui, TRON, TON)', () => {
  const sui = '0x02a212de6a9dfa3a69e22387acfbafbb1a9e591bd9d636e7895dcfc8de05f331';
  const tron = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
  const ton = 'EQCD39VS5jcptHL8vMjEXrzGaRcCVYto7HUn4bpAOg8xqB2N';

  assert.strictEqual(CryptoWalletService.isValidAddress(sui, 'SUI'), true);
  assert.strictEqual(CryptoWalletService.isValidAddress(sui, 'EVM'), false, 'Alamat Sui 64-hex bukan alamat EVM');
  assert.strictEqual(CryptoWalletService.isValidAddress(tron, 'TRON'), true);
  assert.strictEqual(CryptoWalletService.isValidAddress(ton, 'TON'), true);

  assert.strictEqual(CryptoWalletService.detectNetworkType(sui), 'SUI');
  assert.strictEqual(CryptoWalletService.detectNetworkType(tron), 'TRON');
  assert.strictEqual(CryptoWalletService.detectNetworkType(ton), 'TON');

  const extracted = CryptoWalletService.extractAddresses(
    `Wallet baru: ${sui} | ${tron} | ${ton} | 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045`
  );
  assert.strictEqual(extracted.length, 4);
  assert.ok(extracted.some((e) => e.networkType === 'SUI' && e.address === sui));
  assert.ok(extracted.some((e) => e.networkType === 'TRON' && e.address === tron));
  assert.ok(extracted.some((e) => e.networkType === 'TON' && e.address === ton));
  assert.ok(extracted.some((e) => e.networkType === 'EVM'));
});

test('7. Pemindaian HyperEVM, Sui, TRON & TON (Mock RPC/API)', async () => {
  const originalFetch = globalThis.fetch;

  (globalThis as any).fetch = async (url: string | URL | Request, init?: RequestInit) => {
    const urlStr = url.toString();
    const bodyText = typeof init?.body === 'string' ? init.body : '';

    if (urlStr.includes('rpc.hyperliquid.xyz/evm')) {
      const parsed = JSON.parse(bodyText || '{}');
      if (parsed.method === 'eth_getBalance') {
        return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: '0x1bc16d674ec80000' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: '0x0' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (urlStr.includes('fullnode.mainnet.sui.io')) {
      return new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: [{ coinType: '0x2::sui::SUI', totalBalance: '2500000000' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (urlStr.includes('api.trongrid.io')) {
      return new Response(
        JSON.stringify({
          data: [
            {
              balance: 15000000,
              trc20: [{ TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t: '50000000' }],
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (urlStr.includes('toncenter.com')) {
      return new Response(JSON.stringify({ ok: true, result: '3500000000' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: '0x0' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const evmRes = await CryptoWalletService.scanEvm('0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045');
    const hypeToken = evmRes.tokens.find((t) => t.chain === 'HyperEVM' && t.symbol === 'HYPE');
    assert.ok(hypeToken && hypeToken.balance === 2, 'Harus mendeteksi 2 HYPE di HyperEVM');

    const suiRes = await CryptoWalletService.scanSui(
      '0x02a212de6a9dfa3a69e22387acfbafbb1a9e591bd9d636e7895dcfc8de05f331'
    );
    assert.strictEqual(suiRes.tokens[0]?.symbol, 'SUI');
    assert.strictEqual(suiRes.tokens[0]?.balance, 2.5);

    const tronRes = await CryptoWalletService.scanTron('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t');
    assert.strictEqual(tronRes.tokens.find((t) => t.symbol === 'TRX')?.balance, 15);
    assert.strictEqual(tronRes.tokens.find((t) => t.symbol === 'USDT')?.balance, 50);

    const tonRes = await CryptoWalletService.scanTon('EQCD39VS5jcptHL8vMjEXrzGaRcCVYto7HUn4bpAOg8xqB2N');
    assert.strictEqual(tonRes.tokens[0]?.symbol, 'TON');
    assert.strictEqual(tonRes.tokens[0]?.balance, 3.5);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
