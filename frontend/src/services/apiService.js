/**
 * apiService - Central HTTP client for the EventSync backend.
 *
 * In the base offline vertical slice, the frontend never calls the network
 * for lead capture. This module is the seam the sync engine will later use
 * to push pending records and pull updates when the device is back online.
 */
const API_BASE = import.meta.env?.VITE_API_BASE ?? '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    throw new Error(`API ${res.status}: ${await res.text()}`);
  }
  return res.json();
}

const apiService = {
  base: API_BASE,

  /** Push a batch of pending contacts to the backend. */
  async syncContacts(contacts) {
    return request('/leads/bulk', {
      method: 'POST',
      body: JSON.stringify({ contacts }),
    });
  },

  /** Fetch all leads from the backend (used for pull reconciliation). */
  async getLeads() {
    return request('/leads');
  },

  /** Health check helper used by the sync engine. */
  async ping() {
    try {
      const res = await fetch(`${API_BASE}/health`);
      return res.ok;
    } catch {
      return false;
    }
  },
};

export default apiService;
