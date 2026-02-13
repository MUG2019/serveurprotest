import client from './client';

export const login = (username, password) =>
  client.post('/portal/login', { username, password }).then((r) => r.data);

export const getMe = () =>
  client.get('/portal/me').then((r) => r.data);
