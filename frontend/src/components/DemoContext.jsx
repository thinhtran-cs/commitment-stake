
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'

import * as blockchain from '../services/blockchainService'
import * as eventApi from '../services/eventApi'

const DemoContext = createContext(null)

export function DemoProvider({ children }) {
  const [events, setEvents] = useState([])
  const [attendees, setAttendees] = useState([])

  const [wallet, setWallet] = useState(null)
  const [isConnecting, setIsConnecting] = useState(false)
  const [walletError, setWalletError] = useState(null)

  const [roleResult, setRoleResult] = useState({
    address: null,
    allowed: false,
  })

  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  // Load mock events and attendees
  useEffect(() => {
    let active = true

    Promise.all([
      eventApi.fetchEvents(),
      eventApi.fetchAttendees(),
    ])
      .then(([eventList, attendeeList]) => {
        if (!active) return

        setEvents(eventList)
        setAttendees(attendeeList)
      })
      .catch(() => {
        if (active) {
          setLoadError(
            'We could not load events. Please refresh the page.'
          )
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  // Check organizer permission whenever the wallet changes.
  // Demo only: replace with authenticated FastAPI later.
  useEffect(() => {
    if (!wallet?.address) {
      setRoleResult({
        address: null,
        allowed: false,
      })
      return undefined
    }

    let active = true
    const address = wallet.address

    eventApi.fetchOrganizerAccess(address)
      .then((allowed) => {
        if (active) {
          setRoleResult({
            address,
            allowed: Boolean(allowed),
          })
        }
      })
      .catch(() => {
        if (active) {
          setRoleResult({
            address,
            allowed: false,
          })
        }
      })

    return () => {
      active = false
    }
  }, [wallet?.address])

  // Never reuse a role result from a different wallet.
  const isRoleLoading =
    Boolean(wallet?.address) &&
    roleResult.address !== wallet.address

  const isOrganizer =
    Boolean(wallet?.address) &&
    !isRoleLoading &&
    roleResult.allowed

  // Connect demo wallet
  const connectWallet = useCallback(async () => {
    setIsConnecting(true)
    setWalletError(null)

    try {
      setWallet(await blockchain.connectWallet())
    } catch {
      setWalletError(
        'The wallet could not connect. Please try again.'
      )
    } finally {
      setIsConnecting(false)
    }
  }, [])

  const disconnectWallet = useCallback(() => {
    setWallet(null)
  }, [])

  // Register for event
  const registerForEvent = useCallback(
    async (event) => {
      if (!wallet) {
        throw new Error(
          'Connect a wallet before registering.'
        )
      }

      const deposit = await blockchain.depositStake({
        amountUsdc: event.depositUsdc,
      })

      const attendee = await eventApi.registerRequest({
        event,
        wallet,
        deposit,
      })

      setAttendees((previous) => [
        ...previous,
        attendee,
      ])

      return attendee
    },
    [wallet]
  )

  // Create event: organizer only
  const createEvent = useCallback(
    async (form) => {
      if (!isOrganizer) {
        throw new Error('Organizer access required')
      }

      const event = await eventApi.createEventRequest(form)

      setEvents((previous) => [
        event,
        ...previous,
      ])

      return event
    },
    [isOrganizer]
  )

  // Check in attendee: organizer only
  const checkInAttendee = useCallback(
    async (attendeeId) => {
      if (!isOrganizer) {
        throw new Error('Organizer access required')
      }

      const attendee = attendees.find(
        (item) => item.id === attendeeId
      )

      if (!attendee) {
        throw new Error('Attendee not found.')
      }

      const updated = await eventApi.checkInRequest(
        attendee
      )

      setAttendees((previous) =>
        previous.map((item) =>
          item.id === attendeeId ? updated : item
        )
      )
    },
    [attendees, isOrganizer]
  )

  // Finalize event: organizer only
  const finalizeEvent = useCallback(
    async (eventId) => {
      if (!isOrganizer) {
        throw new Error('Organizer access required')
      }

      const eventAttendees = attendees.filter(
        (item) => item.eventId === eventId
      )

      const finalized =
        await eventApi.finalizeEventRequest(eventAttendees)

      const finalizedById = new Map(
        finalized.map((item) => [item.id, item])
      )

      setAttendees((previous) =>
        previous.map(
          (item) => finalizedById.get(item.id) ?? item
        )
      )

      setEvents((previous) =>
        previous.map((event) =>
          event.id === eventId
            ? { ...event, status: 'ended' }
            : event
        )
      )
    },
    [attendees, isOrganizer]
  )

  const value = useMemo(
    () => ({
      events,
      attendees,
      wallet,

      isOrganizer,
      isRoleLoading,

      isConnecting,
      walletError,
      isLoading,
      loadError,

      connectWallet,
      disconnectWallet,
      registerForEvent,
      createEvent,
      checkInAttendee,
      finalizeEvent,
    }),
    [
      events,
      attendees,
      wallet,
      isOrganizer,
      isRoleLoading,
      isConnecting,
      walletError,
      isLoading,
      loadError,
      connectWallet,
      disconnectWallet,
      registerForEvent,
      createEvent,
      checkInAttendee,
      finalizeEvent,
    ]
  )

  return (
    <DemoContext.Provider value={value}>
      {children}
    </DemoContext.Provider>
  )
}

export function useDemo() {
  const context = useContext(DemoContext)

  if (!context) {
    throw new Error(
      'useDemo must be used inside DemoProvider'
    )
  }

  return context
}
