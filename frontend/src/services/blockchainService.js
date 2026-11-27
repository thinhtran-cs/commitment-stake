// Kết nối ví Core (EIP-1193 provider) và ký tin nhắn đăng nhập.
// Gửi giao dịch tới contract nằm ở ./contracts.js.

export const NETWORK = {
  name: 'Avalanche Fuji',
  chainId: 43113,
  token: 'mUSDC',
}

const FUJI_HEX = '0xa869'

export const CORE_INSTALL_URL = 'https://core.app'
export const NO_WALLET_MESSAGE = 'Core Wallet was not found. Please install the Core Wallet extension.'

export function getCoreProvider() {
  const provider = window.ethereum?.providers?.find((p) => p.isAvalanche) || window.avalanche || window.ethereum
  if (!provider?.request) throw new Error(NO_WALLET_MESSAGE)
  return provider
}

async function ensureFuji(provider) {
  const chainId = await provider.request({ method: 'eth_chainId' })
  if (Number.parseInt(chainId, 16) === NETWORK.chainId) return
  try {
    await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: FUJI_HEX }] })
  } catch (error) {
    if (error.code !== 4902) throw error
    await provider.request({
      method: 'wallet_addEthereumChain',
      params: [
        {
          chainId: FUJI_HEX,
          chainName: 'Avalanche Fuji Testnet',
          nativeCurrency: { name: 'AVAX', symbol: 'AVAX', decimals: 18 },
          rpcUrls: [import.meta.env.VITE_FUJI_RPC_URL || 'https://api.avax-test.network/ext/bc/C/rpc'],
          blockExplorerUrls: ['https://explorer-test.avax.network/c-chain'],
        },
      ],
    })
  }
}

export async function connectWallet() {
  const provider = getCoreProvider()
  const accounts = await provider.request({ method: 'eth_requestAccounts' })
  if (!accounts?.length) throw new Error('No wallet account was selected.')
  await ensureFuji(provider)
  return { address: accounts[0], network: NETWORK.name }
}

/** Ví đã cho phép trang này từ trước và đang ở Fuji: trả về tài khoản, không hỏi gì người dùng. */
export async function restoreWallet() {
  const provider = getCoreProvider()
  const [accounts, chainId] = await Promise.all([
    provider.request({ method: 'eth_accounts' }),
    provider.request({ method: 'eth_chainId' }),
  ])
  if (!accounts?.length || Number.parseInt(chainId, 16) !== NETWORK.chainId) return null
  return { address: accounts[0], network: NETWORK.name }
}

/** Gọi lại khi người dùng đổi tài khoản hoặc đổi mạng trong ví. Trả về hàm hủy đăng ký. */
export function watchWallet({ onAccounts, onChain }) {
  let provider
  try {
    provider = getCoreProvider()
  } catch {
    return () => {}
  }
  provider.on?.('accountsChanged', onAccounts)
  provider.on?.('chainChanged', onChain)
  return () => {
    provider.removeListener?.('accountsChanged', onAccounts)
    provider.removeListener?.('chainChanged', onChain)
  }
}

/** Ký tin nhắn đăng nhập (EIP-191 personal_sign). Không tốn phí, không gửi giao dịch. */
export async function signMessage(message, address) {
  const provider = getCoreProvider()
  const accounts = await provider.request({ method: 'eth_accounts' })
  if (!accounts?.some((account) => account.toLowerCase() === address.toLowerCase())) {
    throw new Error('The selected wallet account does not match the connected account.')
  }
  const hexMessage = `0x${Array.from(new TextEncoder().encode(message), (byte) => byte.toString(16).padStart(2, '0')).join('')}`
  return provider.request({ method: 'personal_sign', params: [hexMessage, address] })
}
