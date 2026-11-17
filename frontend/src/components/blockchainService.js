// Demo wallet and deposit layer. Nothing here touches a real chain or moves funds.
// When shared/ provides the Avalanche Fuji ABI and contract addresses, replace these
// bodies with wallet connection and USDC stake contract calls, keeping the signatures.
import { DEMO_WALLET, randomDemoHash } from '../data/mockData'
import { wait } from '../utils/wait'

export const NETWORK = { name: 'Avalanche Fuji', chainId: 43113, token: 'USDC' }

export async function connectWallet() {
  await wait(900)
  return { address: DEMO_WALLET, network: NETWORK.name, isDemo: true }
}

export async function depositStake({ amountUsdc }) {
  await wait(1500)
  return { txHash: randomDemoHash(), amountUsdc, isDemo: true }
}
