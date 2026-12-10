# State machines

| Domain | States and gates |
| --- | --- |
| Sale request | Submitted parent record groups individually reviewed items. Its aggregate progress derives from the item, quote and appointment records. |
| Item application | Submitted → review / more information / rejected. Replied applications return to submitted. |
| Quote | Preliminary or final with an immutable version. The latest valid version alone can receive an acceptance or rejection. Older acceptances stay in history. Final quotes require a passed physical inspection. |
| Pickup | Booked → cancelled, failed or completed. Completed bookings separately mark received lines. Rescheduling cancels the old booking and creates a new one atomically. |
| Inspection | Physical test outcome passed or failed. Accepted final terms and a passed inspection are admission prerequisites. |
| Custody | Temporary after handover → stored after admission → out after handover or authorized disposition. Missing stock leaves available custody. |
| Ownership | Seller on arrival. Confirmed Quick Exit payment transfers ownership to ExitBox in temporary custody. Buyer ownership is recorded at completed physical fulfillment. Guaranteed buyback requires a separate confirmed manual payment. |
| Inventory health | OK, damaged or missing, independent of custody. Affected inventory cannot be sold. |
| Listing | Draft, published or withdrawn. Publication requires eligible stock, bilingual text, a positive price, photographs and a current authorization. |
| Reservation | Cart saves no inventory. Atomic checkout writes one active hold per stock unit. Expiry or cancellation releases unpaid holds, refund confirmation releases paid holds, and fulfillment ends the hold with stock-out. |
| Order | Open → paid → fulfilled. Open can cancel or expire. Paid orders may enter refund pending before handover and become refunded only after verified payment return. |
| Payment | No payment record until admin confirmation. Evidence can be stored while unpaid. Unique order and reference prevent duplicate verification. |
| Fulfillment | Collection starts scheduled. Delivery proceeds requested → quoted → customer accepted and scheduled. Scheduled work can complete or fail; paid orders retain inventory until physical fulfillment or refund. |
| Consignment | Active → expired or sold. Existing commitments survive expiry. Manual processing may return, donate or execute a guaranteed buyback. Renewal requires a new accepted quote. |
| Settlement | Eligible after payment and completed physical fulfillment. An open after-sales case blocks confirmation. Confirmed manual payout is timestamped with the administrator and reference. |

Order holds and consignment deadlines are evaluated on read and at checkout. The administrator queue refresh and the `ops:deadlines` command materialize overdue cases and notify sellers in-app. The audit trail records manual decisions and state changes.

New consignments with versioned consent start the automatic buyout deadline at first publication. A due item with an active buyer reservation waits for the reservation to end. Eligible stock transfers to ExitBox once per contract and awaits administrator confirmation of the offline payout. Legacy consignments retain their agreed expiry handling.

Quick Exit lots use a single agreed offer for the whole quantity. Once accepted, the seller can schedule home pickup. Staff verify the item and exact count. A failed check blocks buyback and admission. Withdrawal before physical handover retains the recorded offer history and requires cancelling any active pickup first.
