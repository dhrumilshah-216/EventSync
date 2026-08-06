import Dexie from 'dexie';

/**
 * EventSyncDB - Local-first IndexedDB store powered by Dexie.
 *
 * Version 1 schema exposes a single `contacts` table used for offline
 * lead capture at the stall kiosk. Every record carries a `sync_status`
 * field so the sync engine can later reconcile against the backend.
 */
export const db = new Dexie('EventSyncDB');

db.version(1).stores({
  // ++id -> auto-incrementing primary key
  // indexes: name, email, company, intent, sync_status, created_at
  contacts:
    '++id, name, email, company, intent, sync_status, created_at',
  // Lightweight local audit trail used by AuditLogs.
  audit: '++id, action, entity_type, entity_id, created_at',
});

/**
 * Local-only mutation helper: insert a new contact record with a
 * 'pending' sync status. No network call is made here.
 *
 * @param {{name: string, email: string, company: string, intent: string}} contact
 * @returns {Promise<number>} the new record id
 */
export async function addPendingContact(contact) {
  return db.contacts.add({
    ...contact,
    sync_status: 'pending',
    created_at: new Date().toISOString(),
  });
}

/**
 * Update the sync status of a given contact.
 * @param {number} id
 * @param {'pending'|'synced'|'failed'} status
 */
export function setContactSyncStatus(id, status) {
  return db.contacts.update(id, { sync_status: status });
}

export default db;
