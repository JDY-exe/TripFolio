
import { Navigate, Outlet } from 'react-router';
import { useQuery } from '@tanstack/react-query';

import { useAuth } from '../contexts/AuthContext';
import { AuthStatus } from '../types/auth';
import { getFromApi } from '../utils/api';

interface AdminStatusResponse {
  isAdmin: boolean;
}

export default function RequireAdmin() {
  const { status } = useAuth();

  const {
    data,
    isPending,
    isFetching,
    isError,
  } = useQuery({
    queryKey: ['admin-status'],
    queryFn: () =>
      getFromApi<AdminStatusResponse>('/admin/status'),
    enabled: status === AuthStatus.Authenticated,
    retry: false,
  });

  // Wait until authentication has been checked.
  if (status === AuthStatus.Checking) {
    return null;
  }

  // Require authentication first.
  if (status === AuthStatus.Anonymous) {
    return <Navigate to="/auth" replace />;
  }

  // Don't render the dashboard until admin status is confirmed.
  if (isPending || isFetching) {
    return null;
  }

  // Fail closed if the request fails or the user isn't an admin.
  if (isError || !data?.isAdmin) {
    return <Navigate to="/my-trips" replace />;
  }

  return <Outlet />;
}
