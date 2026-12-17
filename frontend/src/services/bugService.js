import api from './api';

export const bugService = {
  async list(params = {}) {
    const { data } = await api.get('/bugs', { params });
    return data.data;
  },

  async getById(id) {
    const { data } = await api.get(`/bugs/${id}`);
    return data.data.bug;
  },

  async create(payload) {
    const isFormData = payload instanceof FormData;
    const { data } = await api.post('/bugs', payload, {
      headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : undefined,
    });
    return data.data.bug;
  },

  async update(id, payload) {
    const { data } = await api.put(`/bugs/${id}`, payload);
    return data.data.bug;
  },

  async updateStatus(id, payload) {
    const { data } = await api.patch(`/bugs/${id}/status`, payload);
    return data.data.bug;
  },

  async assign(id, assigneeId) {
    const { data } = await api.patch(`/bugs/${id}/assign`, { assigneeId: assigneeId || null });
    return data.data.bug;
  },

  async remove(id) {
    const { data } = await api.delete(`/bugs/${id}`);
    return data;
  },

  async checkDuplicates(payload) {
    const { data } = await api.post('/bugs/check-duplicates', payload);
    return data.data;
  },

  async getComments(bugId) {
    const { data } = await api.get(`/bugs/${bugId}/comments`);
    return data.data.comments;
  },

  async addComment(bugId, content) {
    const { data } = await api.post(`/bugs/${bugId}/comments`, { content });
    return data.data.comment;
  },

  async updateComment(commentId, content) {
    const { data } = await api.put(`/comments/${commentId}`, { content });
    return data.data.comment;
  },

  async deleteComment(commentId) {
    const { data } = await api.delete(`/comments/${commentId}`);
    return data;
  },

  async getActivities(bugId) {
    const { data } = await api.get(`/bugs/${bugId}/activities`);
    return data.data.activities;
  },
};
