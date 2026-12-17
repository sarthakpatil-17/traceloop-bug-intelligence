import api from './api';

export const projectService = {
  async list(params = {}) {
    const { data } = await api.get('/projects', { params });
    return data.data;
  },

  async getById(id) {
    const { data } = await api.get(`/projects/${id}`);
    return data.data.project;
  },

  async create(payload) {
    const { data } = await api.post('/projects', payload);
    return data.data.project;
  },

  async update(id, payload) {
    const { data } = await api.put(`/projects/${id}`, payload);
    return data.data.project;
  },

  async remove(id) {
    const { data } = await api.delete(`/projects/${id}`);
    return data;
  },

  async addMember(projectId, userId) {
    const { data } = await api.post(`/projects/${projectId}/members`, { userId });
    return data.data.project;
  },

  async removeMember(projectId, userId) {
    const { data } = await api.delete(`/projects/${projectId}/members/${userId}`);
    return data.data.project;
  },
};
