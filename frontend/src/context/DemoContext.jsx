// Trạng thái chung của app: sự kiện, người tham dự, ví đang kết nối và các thao tác on-chain.
// Dữ liệu đọc từ backend (gộp metadata với số liệu contract); giao dịch gửi thẳng tới contract qua ví.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { getAddress } from 'viem'
import * as blockchain from '../services/blockchainService'
import * as chain from '../services/contracts'
import * as eventApi from '../services/eventApi'
import { getConfig } from '../services/backendApi'
import { wait } from '../utils/wait'

const DemoContext = createContext(null)

// Backend lưu tạm số liệu contract khoảng 3 giây: chờ một chút rồi mới tải lại sau giao dịch.
const REFRESH_DELAY_MS = 3500
// Tải lại định kỳ: thấy thao tác của ví khác, và các nút theo giờ (cấp QR, finalize) tự mở đúng lúc.
const POLL_MS = 15_000

const toUnix = (date, time) => Math.floor(new Date(`${date}T${time}`).getTime() / 1000)
const localToUnix = (value) => Math.floor(new Date(value).getTime() / 1000)

export function DemoProvider({ children }) {
  const [events, setEvents] = useState([])
  const [attendees, setAttendees] = useState([])
  const [wallet, setWallet] = useState(null)
  const [isRestoring, setIsRestoring] = useState(true)
  const [isConnecting, setIsConnecting] = useState(false)
  const [walletError, setWalletError] = useState(null)
  const [roleResult, setRoleResult] = useState({ address: null, allowed: false })
  const [isLoading, setIsLoading] = useState(true)
  const [isWakingUp, setIsWakingUp] = useState(false)
  const [loadError, setLoadError] = useState(null)
  // Tx hash các thao tác của ví này trong phiên, theo `${eventId}:${địa chỉ}`.
  const [txByTicket, setTxByTicket] = useState({})

  const hasLoaded = useRef(false)

  const refresh = useCallback(async () => {
    try {
      const eventList = await eventApi.fetchEvents()
      const attendeeList = await eventApi.fetchAttendees(eventList)
      setEvents(eventList)
      setAttendees(attendeeList)
      setLoadError(null)
      hasLoaded.current = true
    } catch (error) {
      console.error('Load events error:', error)
      // Đã có dữ liệu thì giữ nguyên; lần tải định kỳ sau sẽ thử lại.
      if (!hasLoaded.current) setLoadError('Unable to load events. Please refresh the page.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  const refreshSoon = useCallback(() => wait(REFRESH_DELAY_MS).then(refresh), [refresh])
  useEffect(() => {
  if (!isLoading) {
    setIsWakingUp(false)
    return undefined
  }

  const timer = setTimeout(() => {
    setIsWakingUp(true)
  }, 5000)

  return () => clearTimeout(timer)
}, [isLoading])
  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, POLL_MS)
    return () => clearInterval(timer)
  }, [refresh])

  // Tải lại trang thì nối lại ví đã cho phép trước đó (eth_accounts không bật cửa sổ hỏi).
  useEffect(() => {
    blockchain
      .restoreWallet()
      .then((restored) => restored && setWallet({ ...restored, address: getAddress(restored.address) }))
      .catch(() => {})
      .finally(() => setIsRestoring(false))
  }, [])

  // Ví đổi tài khoản thì app đổi theo; đổi sang mạng khác thì ngắt kết nối.
  useEffect(
    () =>
      blockchain.watchWallet({
        onAccounts: (accounts) => setWallet(accounts?.[0] ? { address: getAddress(accounts[0]) } : null),
        onChain: (chainId) => {
          if (Number.parseInt(chainId, 16) !== blockchain.NETWORK.chainId) setWallet(null)
        },
      }),
    [],
  )

  // Quyền organizer đọc thẳng từ contract: không cần ký gì.
  useEffect(() => {
    if (!wallet?.address) return undefined
    let active = true
    const address = wallet.address
    chain
      .isOrganizer(address)
      .then((allowed) => active && setRoleResult({ address, allowed }))
      .catch((error) => {
        console.error('isOrganizer error:', error)
        if (active) setRoleResult({ address, allowed: false })
      })
    return () => {
      active = false
    }
  }, [wallet?.address])

  const isRoleLoading = Boolean(wallet?.address) && roleResult.address !== wallet.address
  const isOrganizer = Boolean(wallet?.address) && !isRoleLoading && roleResult.allowed

  const connectWallet = useCallback(async () => {
    setIsConnecting(true)
    setWalletError(null)
    try {
      const connected = await blockchain.connectWallet()
      setWallet({ ...connected, address: getAddress(connected.address) })
    } catch (error) {
      console.error('Wallet connection error:', error)
      setWalletError(chain.friendlyError(error))
    } finally {
      setIsConnecting(false)
    }
  }, [])

  const disconnectWallet = useCallback(() => {
    setWallet(null)
    setRoleResult({ address: null, allowed: false })
  }, [])

  const requireWallet = useCallback(() => {
    if (!wallet) throw new Error('Please connect your wallet first.')
    return wallet.address
  }, [wallet])

  const rememberTx = useCallback((eventId, address, entry) => {
    const key = `${eventId}:${address.toLowerCase()}`
    setTxByTicket((previous) => ({ ...previous, [key]: { ...previous[key], ...entry } }))
  }, [])

  // ---------------------------------------------------------------- attendee

  const registerForEvent = useCallback(
    async (event) => {
      const address = requireWallet()
      const { approveHash, hash } = await chain.register(address, event.eventId, event.depositAmountRaw)
      rememberTx(event.id, address, { approveHash, registerHash: hash })
      await refreshSoon()
      return { approveHash, hash }
    },
    [requireWallet, rememberTx, refreshSoon],
  )

  const checkIn = useCallback(
    async (proof) => {
      const address = requireWallet()
      if (address.toLowerCase() !== proof.attendee.toLowerCase()) {
        throw new Error(`This check-in proof belongs to wallet ${proof.attendee}. Please switch to the correct wallet account.`)
      }
      const { hash } = await chain.checkIn(address, proof)
      rememberTx(String(proof.eventId), address, { checkInHash: hash })
      await refreshSoon()
      return hash
    },
    [requireWallet, rememberTx, refreshSoon],
  )

  const claimShare = useCallback(
    async (eventId) => {
      const address = requireWallet()
      const { hash } = await chain.claim(address, eventId)
      rememberTx(String(eventId), address, { claimHash: hash })
      await refreshSoon()
      return hash
    },
    [requireWallet, rememberTx, refreshSoon],
  )

  const fetchProof = useCallback((eventId) => eventApi.fetchProof(eventId, requireWallet()), [requireWallet])

  // ---------------------------------------------------------------- organizer

  const createEvent = useCallback(
    async (form) => {
      const address = requireWallet()
      if (!isOrganizer) throw new Error('This wallet is not authorized as an organizer.')
      const config = await getConfig()
      if (!config.checkInSignerAddress) throw new Error('The check-in signer is not configured on the backend.')

      const cfg = {
        registrationDeadline: BigInt(localToUnix(form.registrationDeadline)),
        startTime: BigInt(toUnix(form.date, form.startTime)),
        endTime: BigInt(toUnix(form.date, form.endTime)),
        checkInStart: BigInt(localToUnix(form.checkInStart)),
        checkInEnd: BigInt(localToUnix(form.checkInEnd)),
        qrTtlSeconds: Number(form.qrTtlMinutes) * 60,
        capacity: Number(form.capacity),
        depositAmount: BigInt(Math.round(Number(form.depositUsdc) * 1_000_000)),
        noShowRule: form.noShowRule,
        fundWallet: getAddress(form.fundWallet || address),
        checkInSigner: config.checkInSignerAddress,
      }
      const { eventId, hash } = await chain.createEvent(address, cfg)

      // Sự kiện đã nằm trên contract. Lưu mô tả vào backend cần ký đăng nhập; lỗi thì sự kiện vẫn còn.
      let metadataError = null
      try {
        await eventApi.saveMetadata(address, {
          eventId,
          title: form.title.trim(),
          description: form.description.trim(),
          location: form.venue.trim(),
        })
      } catch (error) {
        console.error('Save metadata error:', error)
        metadataError = chain.friendlyError(error)
      }
      await refreshSoon()
      return { id: String(eventId), title: form.title.trim(), hash, metadataError }
    },
    [requireWallet, isOrganizer, refreshSoon],
  )

  /** Organizer đã nhìn thấy người thật ở cổng: xin backend ký bằng chứng check-in cho ví đó. */
  const issueProof = useCallback(
    (eventId, attendee) => eventApi.issueProof(requireWallet(), eventId, attendee),
    [requireWallet],
  )

  const finalizeEvent = useCallback(
    async (eventId) => {
      const { hash } = await chain.finalize(requireWallet(), eventId)
      await refreshSoon()
      return hash
    },
    [requireWallet, refreshSoon],
  )

  const value = useMemo(
    () => ({
      events,
      attendees,
      wallet,
      isRestoring,
      isOrganizer,
      isRoleLoading,
      isConnecting,
      walletError,
      isLoading,
      isWakingUp,
      loadError,
      txByTicket,
      refresh,
      connectWallet,
      disconnectWallet,
      registerForEvent,
      checkIn,
      claimShare,
      fetchProof,
      createEvent,
      issueProof,
      finalizeEvent,
    }),
    [
      events,
      attendees,
      wallet,
      isRestoring,
      isOrganizer,
      isRoleLoading,
      isConnecting,
      walletError,
      isLoading,
      isWakingUp,
      loadError,
      txByTicket,
      refresh,
      connectWallet,
      disconnectWallet,
      registerForEvent,
      checkIn,
      claimShare,
      fetchProof,
      createEvent,
      issueProof,
      finalizeEvent,
    ],
  )

  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useDemo() {
  const context = useContext(DemoContext)
  if (!context) throw new Error('useDemo must be used inside DemoProvider')
  return context
}
