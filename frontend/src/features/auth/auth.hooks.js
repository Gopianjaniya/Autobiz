import { useMutation, useQuery } from '@tanstack/react-query';
import { authApi } from './auth.api.js';
import { useAuthStore } from '../../store/authStore.js';
import { QUERY_KEYS } from '../../lib/queryKeys.js';
import { useNavigate } from 'react-router-dom';
import { resolveUserDestination } from '../../utils/navigationResolver.js';

export const useLogin = () => {
  const { setAuth } = useAuthStore();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: authApi.login,
    onSuccess: (response) => {
      const { token, user, workspace, workspaces = [], pendingJoinRequest } = response.data;
      localStorage.removeItem('flowmind_onboarding_incomplete');
      localStorage.removeItem('flowmind_onboarding_step');
      localStorage.setItem('flowmind_setup_completed', 'true');
      setAuth({ token, user, workspace, workspaces });

      // If pending employee join request exists and no active workspace
      if (pendingJoinRequest && !workspace && user.role !== 'owner') {
        localStorage.setItem('flowmind_pending_approval', JSON.stringify(pendingJoinRequest));
        navigate('/approval-pending');
        return;
      }

      const searchParams = new URLSearchParams(window.location.search);
      const intendedRedirect = searchParams.get('redirect');

      const target = resolveUserDestination({
        isAuthenticated: true,
        user,
        workspaces,
        currentWorkspace: workspace,
        intendedRedirect,
      });

      // Existing owner should never be redirected to /onboarding
      if (target === '/onboarding' && user.role === 'owner') {
        navigate('/dashboard');
      } else {
        navigate(target);
      }
    }
  });
};

export const useRegister = () => {
  const { setAuth } = useAuthStore();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: authApi.register,
    onSuccess: (response) => {
      const { token, user, workspace, workspaces = [] } = response.data;
      setAuth({ token, user, workspace, workspaces });

      // Flow 2: New Owner -> Landing -> Register -> Company Setup -> Dashboard
      localStorage.removeItem('flowmind_setup_completed');
      localStorage.setItem('flowmind_onboarding_step', '1');
      localStorage.setItem('flowmind_onboarding_incomplete', 'true');
      navigate('/onboarding');
    }
  });
};

export const useCurrentUser = () => {
  const { token, setWorkspacesList } = useAuthStore();

  return useQuery({
    queryKey: QUERY_KEYS.USER_PROFILE,
    queryFn: authApi.getMe,
    enabled: !!token,
    onSuccess: (res) => {
      if (res?.data?.workspaces) {
        setWorkspacesList(res.data.workspaces);
      }
    }
  });
};
