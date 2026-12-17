import api from './api';

export const analyticsService = {
  async getDashboard() {
    const { data } = await api.get('/analytics/dashboard');
    return data.data;
  },

  async getBugAnalytics() {
    const { data } = await api.get('/analytics/bugs');
    return data.data;
  },

  async getProjectAnalytics() {
    const { data } = await api.get('/analytics/projects');
    return data.data;
  },

  async getRecentActivities(limit = 10) {
    const { data } = await api.get('/activities', { params: { limit } });
    return data.data.activities;
  },
};
