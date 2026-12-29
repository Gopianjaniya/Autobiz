import api from "../../lib/axios.js";

const multipartConfig = (data) =>
  data instanceof FormData
    ? {
        headers: { "Content-Type": undefined },
        transformRequest: [
          (payload, headers) => {
            if (payload instanceof FormData && headers) {
              if (typeof headers.delete === "function") {
                headers.delete("Content-Type");
              } else {
                delete headers["Content-Type"];
              }
            }
            return payload;
          },
        ],
      }
    : undefined;

export const productsApi = {
  // Product catalog CRUD
  list: (params = {}) => api.get("/products", { params }),
  create: (data) => api.post("/products", data, multipartConfig(data)),
  aiDescribe: (data) => api.post("/products/ai-describe", data),
  analyzeImage: (data) => api.post("/products/ai-analyze-image", data, multipartConfig(data)),
  update: (id, data) => api.patch(`/products/${id}`, data, multipartConfig(data)),
  remove: (id) => api.delete(`/products/${id}`),

  // Organization store settings (WhatsApp number, tagline, location, logo)
  updateStoreSettings: (workspaceId, data) =>
    api.patch(`/workspaces/${workspaceId}`, { storeSettings: data }),
  getWorkspace: (workspaceId) => api.get(`/workspaces/${workspaceId}`),

  // Instagram & Facebook Auto-Story scheduler
  getAutoStorySettings: () => api.get("/autostory/settings"),
  updateAutoStorySettings: (data) => api.patch("/autostory/settings", data),
  saveMetaCredentials: (data) => api.post("/autostory/meta-credentials", data),
  testMetaConnection: () => api.post("/autostory/test-connection"),
  getRotationPreview: () => api.get("/autostory/rotation"),
  postStoryNow: (productId) => api.post("/autostory/post-now", { productId }),
  getAutoStoryLogs: (params = {}) => api.get("/autostory/logs", { params }),
};
