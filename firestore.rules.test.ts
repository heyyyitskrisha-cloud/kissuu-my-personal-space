/**
 * Firestore Security Rules Verification Spec ("Dirty Dozen")
 * Mirrors security_spec.md against firestore.rules.
 * Run with @firebase/rules-unit-testing against the Firebase Local Emulator Suite.
 */
export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Self-Admin Registration', path: '/users/attacker', op: 'create', payload: { role: 'admin', status: 'active' }, expect: 'DENY' },
  { id: 2, name: 'Self-Promotion Update', path: '/users/userA', op: 'update', payload: { role: 'admin' }, expect: 'DENY' },
  { id: 3, name: 'Admin Reading Private Diary', path: '/users/userA/records/diary1', op: 'get', actor: 'admin', expect: 'DENY' },
  { id: 4, name: 'Cross-User Profile Scraping', path: '/users/userB', op: 'get', actor: 'userA', expect: 'DENY' },
  { id: 5, name: 'Unverified Admin Email Spoof', path: '/users', op: 'list', actor: { email: 'heyyyitskrisha@gmail.com', email_verified: false }, expect: 'DENY' },
  { id: 6, name: 'Shadow Field Injection', path: '/users/userA', op: 'create', payload: { isVerified: true }, expect: 'DENY' },
  { id: 7, name: 'Owner ID Spoofing', path: '/users/userA/records/r1', op: 'create', payload: { ownerId: 'userB' }, expect: 'DENY' },
  { id: 8, name: 'Disabled User Write', path: '/users/disabledUser/records/r1', op: 'create', actor: 'disabledUser', expect: 'DENY' },
  { id: 9, name: 'Immutable Timestamp Forgery', path: '/users/userA/records/r1', op: 'create', payload: { createdAt: '2020-01-01T00:00:00Z' }, expect: 'DENY' },
  { id: 10, name: 'ID Poisoning', path: `/users/userA/records/${'a'.repeat(500)}`, op: 'create', expect: 'DENY' },
  { id: 11, name: 'Value Poisoning on Update', path: '/users/userA/records/r1', op: 'update', payload: { title: true }, expect: 'DENY' },
  { id: 12, name: 'Fake Admin Marker Creation', path: '/admins/userA', op: 'create', actor: 'userA', expect: 'DENY' },
] as const;
