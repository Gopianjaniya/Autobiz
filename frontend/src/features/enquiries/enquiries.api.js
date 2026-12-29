import api from '../../lib/axios.js';

export const enquiriesApi = {
  list: (params = {}) => api.get('/enquiries', { params }),

  getCounts: () => api.get('/enquiries/counts'),

  getById: (id) => api.get(`/enquiries/${id}`),

  create: (data) => api.post('/enquiries', data),

  updateStatus: (id, status) => api.patch(`/enquiries/${id}/status`, { status }),

  assign: (id, payload) =>
    api.patch(
      `/enquiries/${id}/assign`,
      payload && typeof payload === 'object' ? payload : { assignedTo: payload }
    ),

  addNote: (id, text) => api.post(`/enquiries/${id}/notes`, { text }),

  generateAiDraft: (id) => api.post(`/enquiries/${id}/ai-reply-draft`),

  getWorkspaceMembers: (workspaceId) => api.get(`/workspaces/${workspaceId}/members`)
};
