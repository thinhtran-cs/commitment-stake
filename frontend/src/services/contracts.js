// Gọi contract CommitmentPool và MockUSDC trên Avalanche Fuji bằng viem.
// - Đọc (view): qua RPC công khai, không cần ví, không tốn phí.
// - Ghi (giao dịch): ví Core ký và gửi. Mỗi giao dịch được mô phỏng trước (simulate) để
//   báo lỗi của contract bằng tên (EventFull, SignatureExpired...) trước khi ví hiện cửa sổ ký.
// ABI và địa chỉ lấy từ shared/, cùng nguồn với backend.

import {
  BaseError,
  ContractFunctionRevertedError,
  UserRejectedRequestError,
  createPublicClient,
  createWalletClient,
  custom,
  decodeEventLog,
  http,
} from 'viem'
import { avalancheFuji } from 'viem/chains'
import poolAbi from '../../../shared/abi/CommitmentPool.json'
import usdcAbi from '../../../shared/abi/MockUSDC.json'
import deployments from '../../../shared/deployments/fuji.json'
import { getCoreProvider } from './blockchainService'

export const POOL_ADDRESS = deployments.contracts.CommitmentPool.address
export const USDC_ADDRESS = deployments.contracts.MockUSDC.address
export const EXPLORER_URL = 'https://explorer-test.avax.network/c-chain'

const rpcUrl = import.meta.env.VITE_FUJI_RPC_URL || 'https://api.avax-test.network/ext/bc/C/rpc'
const publicClient = createPublicClient({ chain: avalancheFuji, transport: http(rpcUrl) })

// Lỗi ERC-20 của token (thiếu allowance, thiếu số dư) cũng có thể nổi lên khi gọi pool.
const usdcErrors = usdcAbi.filter((item) => item.type === 'error')
const poolAbiWithTokenErrors = [...poolAbi, ...usdcErrors]

export const txUrl = (hash) => `${EXPLORER_URL}/tx/${hash}`
export const addressUrl = (address) => `${EXPLORER_URL}/address/${address}`

// ---------------------------------------------------------------- đọc

export function isOrganizer(address) {
  return publicClient.readContract({ address: POOL_ADDRESS, abi: poolAbi, functionName: 'isOrganizer', args: [address] })
}

export function usdcBalance(address) {
  return publicClient.readContract({ address: USDC_ADDRESS, abi: usdcAbi, functionName: 'balanceOf', args: [address] })
}

export async function ticketOf(eventId, address) {
  const [status, claimed] = await publicClient.readContract({
    address: POOL_ADDRESS,
    abi: poolAbi,
    functionName: 'ticketOf',
    args: [BigInt(eventId), address],
  })
  return { status: ['NONE', 'REGISTERED', 'CHECKED_IN', 'CANCEL_REFUNDED'][status], claimed }
}

/** sharePerAttendee, claimedCount... chỉ có trên contract (backend không trả). */
export function getEventOnChain(eventId) {
  return publicClient.readContract({ address: POOL_ADDRESS, abi: poolAbi, functionName: 'getEvent', args: [BigInt(eventId)] })
}

// ---------------------------------------------------------------- ghi

function walletClient(account) {
  return createWalletClient({ account, chain: avalancheFuji, transport: custom(getCoreProvider()) })
}

/** Mô phỏng, gửi qua ví, chờ xác nhận. Trả về { hash, receipt }. */
async function send(account, { address, abi, functionName, args }) {
  const { request } = await publicClient.simulateContract({ account, address, abi, functionName, args })
  const hash = await walletClient(account).writeContract(request)
  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error(`Transaction failed on-chain: ${hash}`)
  return { hash, receipt }
}

const pool = (functionName, args) => ({ address: POOL_ADDRESS, abi: poolAbiWithTokenErrors, functionName, args })

/** cfg theo EventConfig của contract (thời gian Unix giây, tiền đơn vị nhỏ nhất). Trả về eventId mới. */
export async function createEvent(account, cfg) {
  const noShowRule = cfg.noShowRule === 'EVENT_FUND' ? 0 : 1
  const { hash, receipt } = await send(account, pool('createEvent', [{ ...cfg, noShowRule }]))
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== POOL_ADDRESS.toLowerCase()) continue
    try {
      const decoded = decodeEventLog({ abi: poolAbi, data: log.data, topics: log.topics })
      if (decoded.eventName === 'EventCreated') return { hash, eventId: Number(decoded.args.eventId) }
    } catch {
      // log khác của contract
    }
  }
  throw new Error('Could not retrieve the event ID from the transaction.')
}

/** approve (nếu allowance chưa đủ) rồi register. Trả về các tx hash. */
export async function register(account, eventId, depositRaw) {
  const deposit = BigInt(depositRaw)
  const balance = await usdcBalance(account)
  if (balance < deposit) throw new Error('Insufficient mUSDC balance to make the deposit.')

  let approveHash = null
  const allowance = await publicClient.readContract({
    address: USDC_ADDRESS,
    abi: usdcAbi,
    functionName: 'allowance',
    args: [account, POOL_ADDRESS],
  })
  if (allowance < deposit) {
    ;({ hash: approveHash } = await send(account, {
      address: USDC_ADDRESS,
      abi: usdcAbi,
      functionName: 'approve',
      args: [POOL_ADDRESS, deposit],
    }))
  }
  const { hash } = await send(account, pool('register', [BigInt(eventId)]))
  return { approveHash, hash }
}

/** proof: { eventId, nonce, deadline, signature } do backend cấp (nonce là chuỗi). */
export function checkIn(account, proof) {
  return send(account, pool('checkIn', [BigInt(proof.eventId), BigInt(proof.nonce), BigInt(proof.deadline), proof.signature]))
}

export const finalize = (account, eventId) => send(account, pool('finalize', [BigInt(eventId)]))
export const claim = (account, eventId) => send(account, pool('claim', [BigInt(eventId)]))

/** Chỉ organizer của sự kiện, khi sự kiện còn OPEN. Mọi vé chưa check-in được hoàn đủ cọc. */
export const cancelEvent = (account, eventId) => send(account, pool('cancelEvent', [BigInt(eventId)]))

/** Sự kiện đã bị hủy: attendee tự lấy lại đủ cọc (vé phải còn REGISTERED). */
export const refundCancelled = (account, eventId) => send(account, pool('refundCancelled', [BigInt(eventId)]))

// ---------------------------------------------------------------- token test

export const AVAX_FAUCET_URL = 'https://build.avax.network/console/primary-network/faucet'

export function avaxBalance(address) {
  return publicClient.getBalance({ address })
}

/** MockUSDC.faucet(): 10 mUSDC cho mỗi ví, 24 giờ một lần. */
export const faucet = (account) => send(account, { address: USDC_ADDRESS, abi: usdcAbi, functionName: 'faucet', args: [] })

// ---------------------------------------------------------------- lỗi dễ hiểu

const CONTRACT_ERRORS = {
  NotApprovedOrganizer: 'This wallet is not an approved organizer.',
  NotEventOrganizer: 'Only the organizer of this event can perform this action.',
  EventNotFound: 'Event not found on the smart contract.',
  InvalidConfig: 'Invalid event configuration',
  EventNotOpen: 'This event has been finalized or cancelled.',
  RegistrationClosed: 'Registration is closed.',
  EventFull: 'This event is fully booked.',
  AlreadyRegistered: 'This wallet is already registered for this event.',
  NotRegistered: 'This wallet is not registered or has already checked in.',
  CheckInNotOpen: 'Check-in is not open at this time.',
  SignatureExpired: 'This QR code has expired. Please request a new one.',
  DeadlineTooFar: 'Invalid QR code expiration time.',
  NonceAlreadyUsed: 'This QR code has already been used.',
  InvalidSignature: 'Invalid QR code or incorrect attendee wallet.',
  TooEarlyToFinalize: 'Check-in has not ended yet. The event cannot be finalized.',
  NotFinalized: 'This event has not been finalized.',
  NotEligible: 'This wallet has nothing to claim for this event.',
  AlreadyClaimed: 'This wallet has already claimed its share.',
  ERC20InsufficientAllowance: 'Insufficient token allowance. Please approve mUSDC first.',
  ERC20InsufficientBalance: 'Insufficient mUSDC balance.',
  FaucetCooldown: 'This wallet already used the faucet in the last 24 hours.',
}

/** Thông tin thêm cho vài lỗi có tham số. */
function errorDetail(name, args) {
  if (name === 'InvalidConfig' && args?.[0]) return `: ${args[0]}.`
  if (name === 'InvalidConfig') return '.'
  if (name === 'FaucetCooldown' && args?.[0]) {
    const at = new Date(Number(args[0]) * 1000)
    return ` Try again after ${at.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}.`
  }
  return ''
}

export function friendlyError(error) {
  if (error instanceof BaseError) {
    if (error.walk((e) => e instanceof UserRejectedRequestError) || error.walk((e) => e?.code === 4001)) {
      return 'You rejected the request in your wallet.'
    }
    const reverted = error.walk((e) => e instanceof ContractFunctionRevertedError)
    const name = reverted?.data?.errorName
    if (name) {
      return (CONTRACT_ERRORS[name] ?? name) + errorDetail(name, reverted.data.args)
    }
    if (/insufficient funds/i.test(error.message)) return 'Insufficient AVAX to pay transaction fees.'
    return error.shortMessage || error.message
  }
  if (error?.code === 4001) return 'You rejected the request in your wallet.'
  return error?.message || 'Something went wrong. Please try again.'
}
