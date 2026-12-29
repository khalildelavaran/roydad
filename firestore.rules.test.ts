/**
 * Phase 0 Payload-First Security TDD specification checks for firestore.rules.
 * Documents the 12 adversarial payloads tested against the ruleset.
 */
export const DIRTY_DOZEN_PAYLOADS = [
  { name: 'unauthenticated_pii_read', path: 'users/user123/private/profile', expected: 'PERMISSION_DENIED' },
  { name: 'unverified_email_user_write', path: 'users/user123', expected: 'PERMISSION_DENIED' },
  { name: 'cross_user_ticket_read', path: 'users/victimUid/tickets/t1', expected: 'PERMISSION_DENIED' },
  { name: 'cross_user_ticket_list', path: 'users/victimUid/tickets', expected: 'PERMISSION_DENIED' },
  { name: 'identity_spoofing_ticket_create', path: 'users/attackerUid/tickets/t1', payload: { userId: 'victimUid' }, expected: 'PERMISSION_DENIED' },
  { name: 'shadow_field_injection', path: 'users/attackerUid/tickets/t1', payload: { isAdmin: true }, expected: 'PERMISSION_DENIED' },
  { name: 'oversized_buyer_name_dos', path: 'users/attackerUid/tickets/t1', payload: { buyerNameLength: 5000 }, expected: 'PERMISSION_DENIED' },
  { name: 'unbounded_seats_array', path: 'users/attackerUid/tickets/t1', payload: { seatsLength: 20 }, expected: 'PERMISSION_DENIED' },
  { name: 'malformed_id_poisoning', path: 'users/user123/tickets/bad$id', expected: 'PERMISSION_DENIED' },
  { name: 'client_forged_timestamp', path: 'users/user123/tickets/t1', payload: { createdAt: '2020-01-01T00:00:00Z' }, expected: 'PERMISSION_DENIED' },
  { name: 'terminal_state_mutation', path: 'users/user123/tickets/t1', operation: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'catalog_tampering', path: 'performances/symphony-1', operation: 'write', expected: 'PERMISSION_DENIED' },
] as const;
