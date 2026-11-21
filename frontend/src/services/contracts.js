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
  if (receipt.status !== 'success') throw new Error(`Giao dịch bị từ chối trên chain: ${hash}`)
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
  throw new Error('Không đọc được eventId từ giao dịch tạo sự kiện.')
}

/** approve (nếu allowance chưa đủ) rồi register. Trả về các tx hash. */
export async function register(account, eventId, depositRaw) {
  const deposit = BigInt(depositRaw)
  const balance = await usdcBalance(account)
  if (balance < deposit) throw new Error('Ví không đủ mUSDC để đặt cọc.')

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

// ---------------------------------------------------------------- lỗi dễ hiểu

const CONTRACT_ERRORS = {
  NotApprovedOrganizer: 'Ví này chưa được duyệt làm organizer.',
  NotEventOrganizer: 'Chỉ organizer của sự kiện này mới làm được.',
  EventNotFound: 'Không tìm thấy sự kiện trên contract.',
  InvalidConfig: 'Cấu hình sự kiện không hợp lệ',
  EventNotOpen: 'Sự kiện đã chốt hoặc đã hủy.',
  RegistrationClosed: 'Đã hết hạn đăng ký.',
  EventFull: 'Sự kiện đã hết chỗ.',
  AlreadyRegistered: 'Ví này đã đăng ký sự kiện rồi.',
  NotRegistered: 'Ví này chưa đăng ký hoặc đã check-in rồi.',
  CheckInNotOpen: 'Đang ngoài khung giờ check-in.',
  SignatureExpired: 'Mã QR đã hết hạn. Nhờ organizer cấp mã mới.',
  DeadlineTooFar: 'Mã QR có hạn dùng không hợp lệ.',
  NonceAlreadyUsed: 'Mã QR này đã được dùng.',
  InvalidSignature: 'Mã QR không hợp lệ hoặc không phải của ví này.',
  TooEarlyToFinalize: 'Chưa hết giờ check-in nên chưa chốt được.',
  NotFinalized: 'Sự kiện chưa được chốt.',
  NotEligible: 'Ví này không có phần để nhận.',
  AlreadyClaimed: 'Ví này đã nhận phần chia rồi.',
  ERC20InsufficientAllowance: 'Chưa cho phép contract dùng đủ mUSDC (approve).',
  ERC20InsufficientBalance: 'Ví không đủ mUSDC.',
}

export function friendlyError(error) {
  if (error instanceof BaseError) {
    if (error.walk((e) => e instanceof UserRejectedRequestError) || error.walk((e) => e?.code === 4001)) {
      return 'Bạn đã từ chối yêu cầu trong ví.'
    }
    const reverted = error.walk((e) => e instanceof ContractFunctionRevertedError)
    const name = reverted?.data?.errorName
    if (name) {
      const reason = name === 'InvalidConfig' && reverted.data.args?.[0] ? `: ${reverted.data.args[0]}` : ''
      return (CONTRACT_ERRORS[name] ?? name) + reason
    }
    if (/insufficient funds/i.test(error.message)) return 'Ví không đủ AVAX để trả phí giao dịch.'
    return error.shortMessage || error.message
  }
  if (error?.code === 4001) return 'Bạn đã từ chối yêu cầu trong ví.'
  return error?.message || 'Có lỗi xảy ra, vui lòng thử lại.'
}
