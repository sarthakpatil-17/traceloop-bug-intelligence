import api from './api';

export const userService = {
  async list(params = {}) {
    const { data } = await api.get('/users', { params });
    return data.data.users;
  },

  async updateRole(userId, role) {
    const { data } = await api.patch(`/users/${userId}/role`, { role });
    return data.data.user;
  },
};
