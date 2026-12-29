import api from '../../lib/axios.js';

export const workflowsApi = {
    getAll: () => api.get('/workflows'),
    getById: (id) => api.get(`/workflows/${id}`),
    create: (data) => api.post('/workflows', data),
    update: (id, data) => api.patch(`/workflows/${id}`, data),
    delete: (id) => api.delete(`/workflows/${id}`),
    trigger: (workflowId, inputData) => api.post('/executions', { workflowId, inputData })
};