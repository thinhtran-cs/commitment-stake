# Notes on the assembled frontend

This copy assembles the individual files uploaded by the user into the original relative folder structure.

The original Bolt helper files `src/utils/format.js` and `src/utils/wait.js` have now been provided and restored.

The app is a demo, not linked to FastAPI or Avalanche. In particular: `src/services/blockchainService.js`, `src/services/eventApi.js`, and `src/components/organizer/CheckInQrPanel.jsx` simulate or visualize client-side state only. The generated QR is not a signed EIP-712 proof.

The event creation form currently omits registration deadline, check-in start/end, QR validity, and the no-show distribution rule. Its refund wording assumes refunds on finalize, which may conflict with the contract group's check-in/refund plan. Align the API and smart contract first.

To test: `npm ci && npm run build && npm run dev`.
