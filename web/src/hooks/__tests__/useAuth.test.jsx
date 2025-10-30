import { renderHook, act } from '@testing-library/react';
import { describe, expect, it, beforeEach, vi } from 'vitest';

import { AuthProvider, useAuth } from '../useAuth.jsx';

const mockPost = vi.fn();
const mockGet = vi.fn();
const mockDefaults = { headers: { common: {} } };

vi.mock('axios', () => ({
  default: {
    create: () => ({
      post: mockPost,
      get: mockGet,
      defaults: mockDefaults
    })
  }
}));

const wrapper = ({ children }) => (
  <AuthProvider>{children}</AuthProvider>
);

describe('useAuth', () => {
  beforeEach(() => {
    mockPost.mockReset();
    mockGet.mockReset();
    Object.keys(mockDefaults.headers.common).forEach((key) => {
      delete mockDefaults.headers.common[key];
    });
    localStorage.clear();
  });

  it('logs in and stores token with user details', async () => {
    const userPayload = { id: 1, username: 'admin', role: 'admin' };
    mockPost.mockImplementation((url) => {
      if (url === '/auth/login') {
        return Promise.resolve({ data: { token: 'test-token', user: userPayload } });
      }
      if (url === '/auth/logout') {
        return Promise.resolve({ data: {} });
      }
      return Promise.resolve({ data: {} });
    });

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.login('admin', 'password123');
    });

    expect(result.current.token).toBe('test-token');
    expect(result.current.user).toEqual(userPayload);
    expect(mockDefaults.headers.common.Authorization).toBe('Bearer test-token');

    const persisted = JSON.parse(localStorage.getItem('ebbapp-auth'));
    expect(persisted).toEqual({ token: 'test-token', user: userPayload });
  });

  it('logs out and clears stored credentials', async () => {
    const userPayload = { id: 1, username: 'admin', role: 'admin' };
    mockPost.mockImplementation((url) => {
      if (url === '/auth/login') {
        return Promise.resolve({ data: { token: 'test-token', user: userPayload } });
      }
      if (url === '/auth/logout') {
        return Promise.resolve({ data: {} });
      }
      return Promise.resolve({ data: {} });
    });

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.login('admin', 'password123');
    });

    await act(async () => {
      await result.current.logout();
    });

    expect(result.current.token).toBeNull();
    expect(result.current.user).toBeNull();
    expect(mockDefaults.headers.common.Authorization).toBeUndefined();
    expect(localStorage.getItem('ebbapp-auth')).toBeNull();
  });
});
