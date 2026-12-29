import api from '../../lib/axios.js';

export const dashboardApi = {
  getOverview: (timeframe, from, to) =>
    api.get('/dashboard/overview', { params: { timeframe, from, to } }),

  getEnquiriesTrend: (timeframe, from, to) =>
    api.get('/dashboard/enquiries-trend', { params: { timeframe, from, to } }),

  getEnquiryBreakdown: (timeframe, from, to) =>
    api.get('/dashboard/enquiry-breakdown', { params: { timeframe, from, to } }),

  getRecentExecutions: (limit = 5) =>
    api.get('/dashboard/recent-executions', { params: { limit } }),

  getStatus: () => api.get('/dashboard/status'),

  getSidebarBadges: () => api.get('/dashboard/sidebar-badges'),

  getBriefing: (refresh = false) =>
    api.get('/dashboard/briefing', { params: refresh ? { refresh: 'true' } : {} }),

  search: (q) => api.get('/search', { params: { q } }),

  getNotifications: () => api.get('/notifications'),

  markNotificationRead: (id) => api.patch(`/notifications/${id}/read`),

  markAllNotificationsRead: () => api.patch('/notifications/read-all'),
};
