import api from "../../lib/axios.js";

export const chatApi = {
  getStatus: () => api.get("/whatsapp/status"),
  getThreads: (params = {}) => api.get("/whatsapp/threads", { params }),
  getEnquiryMessages: (enquiryId) => api.get(`/enquiries/${enquiryId}/messages`),
  sendEnquiryMessage: (enquiryId, text) => api.post(`/enquiries/${enquiryId}/messages`, { text }),
  markThreadRead: (enquiryId) => api.patch(`/enquiries/${enquiryId}/messages/read`),
};
