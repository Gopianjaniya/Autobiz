import api from '../../lib/axios.js';

export const authApi = {
    login: async(credentials) => {
        return await api.post('/auth/login', credentials);
    },
    register: async(data) => {
        return await api.post('/auth/register', data);
    },
    getMe: async() => {
        return await api.get('/auth/me');
    },
    updateDutyStatus: async(dutyStatus) => {
        return await api.patch('/users/duty-status', { dutyStatus });
    },
    forgotPassword: async(email) => {
        return await api.post('/auth/forgot-password', { email });
    },
    resetPassword: async(token, password) => {
        return await api.post('/auth/reset-password', { token, password });
    }
};