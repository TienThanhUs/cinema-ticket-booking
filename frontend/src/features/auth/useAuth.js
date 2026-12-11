import { createContext, useCallback, useContext, useMemo } from 'react';
import { apiFetch, clearAccessToken, setAccessToken } from '@/lib/api';
import { AUTH_ACTIONS } from './authReducer';

export const AuthStateContext = createContext(null);
export const AuthDispatchContext = createContext(null);

export function useAuthState() {
  const context = useContext(AuthStateContext);
  if (!context) {
    throw new Error('useAuthState phải được dùng bên trong AuthProvider');
  }
  return context;
}

export function useAuthDispatch() {
  const context = useContext(AuthDispatchContext);
  if (!context) {
    throw new Error('useAuthDispatch phải được dùng bên trong AuthProvider');
  }
  return context;
}

export function useAuthActions() {
  const dispatch = useAuthDispatch();

  const login = useCallback(
    async ({ email, password }) => {
      const res = await apiFetch('/api/v1/auth/login', {
        method: 'POST',
        body: { email, password },
        skipAuthRefresh: true,
      });
      setAccessToken(res.data.accessToken);
      dispatch({ type: AUTH_ACTIONS.AUTHENTICATED, payload: res.data.user });
      return res.data.user;
    },
    [dispatch]
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/v1/auth/logout', {
        method: 'POST',
        skipAuthRefresh: true,
      });
    } finally {
      clearAccessToken();
      dispatch({ type: AUTH_ACTIONS.UNAUTHENTICATED });
    }
  }, [dispatch]);

  const updateUser = useCallback(
    (partialUser) => {
      dispatch({ type: AUTH_ACTIONS.UPDATE_USER, payload: partialUser });
    },
    [dispatch]
  );

  return useMemo(() => ({ login, logout, updateUser }), [login, logout, updateUser]);
}
