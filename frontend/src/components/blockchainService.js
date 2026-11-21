
export const NETWORK = {
  name: 'Avalanche Fuji',
  chainId: 43113,
  token: 'MockUSDC',
}

// Use the same Core Wallet provider for all requests.
function getCoreProvider() {
  const provider =
    window.ethereum?.providers?.find(
      (p) => p.isAvalanche
    ) ||
    window.avalanche ||
    window.ethereum

  if (!provider?.request) {
    throw new Error(
      'Core Wallet extension was not found.'
    )
  }

  return provider
}

// Connect Core Wallet
export async function connectWallet() {
  const provider = getCoreProvider()

  const accounts = await provider.request({
    method: 'eth_requestAccounts',
  })

  if (!accounts?.length) {
    throw new Error('No wallet account selected.')
  }

  const chainId = await provider.request({
    method: 'eth_chainId',
  })

  if (Number.parseInt(chainId, 16) !== NETWORK.chainId) {
    try {
      await provider.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: '0xA869' }],
      })
    } catch (error) {
      if (error.code === 4902) {
        await provider.request({
          method: 'wallet_addEthereumChain',
          params: [
            {
              chainId: '0xA869',
              chainName: 'Avalanche Fuji Testnet',
              nativeCurrency: {
                name: 'AVAX',
                symbol: 'AVAX',
                decimals: 18,
              },
              rpcUrls: [
                import.meta.env.VITE_FUJI_RPC_URL ||
                  'https://api.avax-test.network/ext/bc/C/rpc',
              ],
              blockExplorerUrls: [
                'https://testnet.snowtrace.io/',
              ],
            },
          ],
        })
      } else {
        throw error
      }
    }
  }

  return {
    address: accounts[0],
    network: NETWORK.name,
    isDemo: false,
  }
}

// Sign backend authentication challenge

export async function signMessage(message, address) {
  const provider = getCoreProvider()

  const accounts = await provider.request({
    method: 'eth_accounts',
  })

  if (!accounts?.some(
    account => account.toLowerCase() === address.toLowerCase()
  )) {
    throw new Error('Wallet address does not match.')
  }

  // Convert message to UTF-8 hex for Core Wallet
  const bytes = new TextEncoder().encode(message)
  const hexMessage = '0x' + Array.from(
    bytes,
    byte => byte.toString(16).padStart(2, '0')
  ).join('')

  return provider.request({
    method: 'personal_sign',
    params: [hexMessage, address],
  })
}


// Real staking will be integrated after wallet auth.
export async function depositStake() {
  throw new Error(
    'Real staking is not connected yet.'
  )
}
