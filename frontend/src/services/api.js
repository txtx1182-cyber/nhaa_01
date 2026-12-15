const API_BASE = import.meta.env.VITE_API_BASE || '/api';

export function getStoredStaffToken() {
  return localStorage.getItem('nhaa_staff_token');
}

export function setStoredStaffToken(token) {
  if (token) {
    localStorage.setItem('nhaa_staff_token', token);
  } else {
    localStorage.removeItem('nhaa_staff_token');
  }
}

export function getStoredVictimToken() {
  return sessionStorage.getItem('nhaa_victim_token');
}

export function setStoredVictimToken(token) {
  if (token) {
    sessionStorage.setItem('nhaa_victim_token', token);
  } else {
    sessionStorage.removeItem('nhaa_victim_token');
  }
}

async function request(path, { method = 'GET', body = null, token = null, isFormData = false } = {}) {
  const headers = {};
  const activeToken = token || getStoredStaffToken();
  if (activeToken) {
    headers.Authorization = `Bearer ${activeToken}`;
  }
  if (body && !isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
  });

  if (!res.ok) {
    let errBody = {};
    try {
      errBody = await res.json();
    } catch {
      errBody = { error: `Request failed with status ${res.status}` };
    }
    const err = new Error(errBody.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.code = errBody.code;
    err.details = errBody.details;
    throw err;
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/pdf')) {
    return res.blob();
  }
  return res.json();
}

export const api = {
  health: () => request('/health'),

  // Auth
  login: (email, password) => request('/auth/login', { method: 'POST', body: { email, password } }),
  me: (token) => request('/auth/me', { token }),

  // Victim Support Portal
  getGuidance: () => request('/support/guidance'),
  startSupportSession: (payload) => request('/support/sessions', { method: 'POST', body: payload }),
  getSupportSession: (sessionId, victimToken) =>
    request(`/support/sessions/${sessionId}`, { token: victimToken || getStoredVictimToken() }),
  updateShareConsent: (sessionId, consentShare, victimToken) =>
    request(`/support/sessions/${sessionId}/consent`, {
      method: 'POST',
      body: { consentShare },
      token: victimToken || getStoredVictimToken(),
    }),
  sendAudioTurn: (sessionId, formData, victimToken) =>
    request(`/support/sessions/${sessionId}/audio`, {
      method: 'POST',
      body: formData,
      isFormData: true,
      token: victimToken || getStoredVictimToken(),
    }),
  sendTextTurn: (sessionId, payload, victimToken) =>
    request(`/support/sessions/${sessionId}/text`, {
      method: 'POST',
      body: payload,
      token: victimToken || getStoredVictimToken(),
    }),
  skipStep: (sessionId, victimToken) =>
    request(`/support/sessions/${sessionId}/skip`, {
      method: 'POST',
      token: victimToken || getStoredVictimToken(),
    }),
  updateSessionStatus: (sessionId, payload, victimToken) =>
    request(`/support/sessions/${sessionId}/status`, {
      method: 'POST',
      body: payload,
      token: victimToken || getStoredVictimToken(),
    }),
  synthesizeTts: (payload, victimToken) =>
    request('/support/tts', {
      method: 'POST',
      body: payload,
      token: victimToken || getStoredVictimToken() || getStoredStaffToken(),
    }),

  // Therapist Sessions
  listSessions: (status = '') => request(`/sessions${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  getSessionDetail: (sessionId) => request(`/sessions/${sessionId}`),
  assignSession: (sessionId) => request(`/sessions/${sessionId}/assign`, { method: 'POST' }),
  sendTherapistMessage: (sessionId, payload) =>
    request(`/sessions/${sessionId}/therapist-message`, { method: 'POST', body: payload }),

  // Cases & Documentation
  getDashboardSummary: () => request('/cases/dashboard/summary'),
  listCases: ({ search = '', status = '', language = '' } = {}) => {
    const q = new URLSearchParams();
    if (search) q.set('search', search);
    if (status) q.set('status', status);
    if (language) q.set('language', language);
    const qs = q.toString();
    return request(`/cases${qs ? `?${qs}` : ''}`);
  },
  getCaseDetail: (caseId) => request(`/cases/${caseId}`),
  correctTranscriptSegment: (caseId, segmentId, payload) =>
    request(`/cases/${caseId}/segments/${segmentId}/correct`, { method: 'POST', body: payload }),
  addTherapistNote: (caseId, payload) =>
    request(`/cases/${caseId}/notes`, { method: 'POST', body: payload }),
  regenerateCaseSummary: (caseId) =>
    request(`/cases/${caseId}/summary/regenerate`, { method: 'POST' }),
  approveCaseReport: (caseId, payload) =>
    request(`/cases/${caseId}/approve`, { method: 'POST', body: payload }),

  // Reports & PDF Exports
  listReports: () => request('/reports'),
  getReportBundle: (caseId) => request(`/reports/${caseId}`),
  exportCasePdf: (caseId) => request(`/reports/${caseId}/export-pdf`, { method: 'POST' }),
  downloadExportPdf: (exportId) => request(`/reports/exports/${exportId}/download`),
  confirmManualSharing: (caseId, payload) =>
    request(`/reports/${caseId}/share-confirm`, { method: 'POST', body: payload }),

  // Admin
  getAdminOverview: () => request('/admin/overview'),
  createUser: (payload) => request('/admin/users', { method: 'POST', body: payload }),
  toggleUserStatus: (userId, isActive) =>
    request(`/admin/users/${userId}/status`, { method: 'PATCH', body: { isActive } }),
  updateRetentionPolicy: (policyId, payload) =>
    request(`/admin/retention-policies/${policyId}`, { method: 'PUT', body: payload }),
  runRetentionPurge: (dryRun = true) =>
    request('/admin/retention-purge', { method: 'POST', body: { dryRun } }),
};
