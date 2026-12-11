import { useEffect, useMemo, useReducer } from 'react';
import { clearAccessToken, refreshAccessToken, setUnauthorizedHandler } from '@/lib/api';
import { AUTH_ACTIONS, authReducer, initialAuthState } from './authReducer';
import { AuthDispatchContext, AuthStateContext } from './useAuth';

export function AuthProvider({ children, initialState = null, disableAutoRefresh = false }) {
  const [state, dispatch] = useReducer(authReducer, initialState || initialAuthState);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      dispatch({ type: AUTH_ACTIONS.UNAUTHENTICATED });
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    if (disableAutoRefresh || initialState) {
      return undefined;
    }

    let cancelled = false;

    async function bootstrapSession() {
      try {
        const session = await refreshAccessToken();
        if (!cancelled && session?.user) {
          dispatch({ type: AUTH_ACTIONS.AUTHENTICATED, payload: session.user });
        } else if (!cancelled) {
          dispatch({ type: AUTH_ACTIONS.UNAUTHENTICATED });
        }
      } catch {
        if (!cancelled) {
          clearAccessToken();
          dispatch({ type: AUTH_ACTIONS.UNAUTHENTICATED });
        }
      }
    }

    bootstrapSession();
    return () => {
      cancelled = true;
    };
  }, [disableAutoRefresh, initialState]);

  const memoizedState = useMemo(() => state, [state]);

  return (
    <AuthStateContext.Provider value={memoizedState}>
      <AuthDispatchContext.Provider value={dispatch}>{children}</AuthDispatchContext.Provider>
    </AuthStateContext.Provider>
  );
}
