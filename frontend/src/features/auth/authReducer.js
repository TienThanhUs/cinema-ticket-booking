export const initialAuthState = {
  status: 'loading', // 'loading' | 'authenticated' | 'unauthenticated'
  user: null,
  error: null,
};

export const AUTH_ACTIONS = Object.freeze({
  LOADING: 'AUTH_LOADING',
  AUTHENTICATED: 'AUTH_AUTHENTICATED',
  UNAUTHENTICATED: 'AUTH_UNAUTHENTICATED',
  UPDATE_USER: 'AUTH_UPDATE_USER',
  SET_ERROR: 'AUTH_SET_ERROR',
  CLEAR_ERROR: 'AUTH_CLEAR_ERROR',
});

export function authReducer(state, action) {
  switch (action.type) {
    case AUTH_ACTIONS.LOADING:
      return {
        ...state,
        status: 'loading',
        error: null,
      };
    case AUTH_ACTIONS.AUTHENTICATED:
      return {
        status: 'authenticated',
        user: action.payload,
        error: null,
      };
    case AUTH_ACTIONS.UNAUTHENTICATED:
      return {
        status: 'unauthenticated',
        user: null,
        error: action.payload ?? null,
      };
    case AUTH_ACTIONS.UPDATE_USER:
      if (!state.user) return state;
      return {
        ...state,
        user: {
          ...state.user,
          ...action.payload,
        },
      };
    case AUTH_ACTIONS.SET_ERROR:
      return {
        ...state,
        error: action.payload,
      };
    case AUTH_ACTIONS.CLEAR_ERROR:
      return {
        ...state,
        error: null,
      };
    default:
      return state;
  }
}
