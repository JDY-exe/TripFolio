import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { getApiErrorMessage, getFromApi, patchToApi } from '../../utils/api';

const SOCIAL_MASK = 1 << 6;

export type SocialOnboardingStage = 'welcome' | 'search' | 'card' | null;

/** Builds the React Query cache key for the user's onboarding bitmask.
 * @param userId - Authenticated account ID, if available.
 * @returns Query key scoped to the signed-in user.
 */
const onboardingQueryKey = (userId?: string) =>
  ['onboarding-status', userId] as const;

/**
 * Manages the 3-step Global Feed onboarding progression backed by the server bitmask.
 * Preserves the existing `SOCIAL_MASK` contract while keeping stage state out of `SocialFeed`.
 *
 * @param userId - Authenticated account ID; disables onboarding when absent.
 * @returns Current onboarding stage, step transitions, and completion mutation state.
 */
export const useSocialOnboarding = (userId?: string) => {
  const queryClient = useQueryClient();
  const [welcomeDismissed, setWelcomeDismissed] = useState(false);
  const [searchDismissed, setSearchDismissed] = useState(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  const onboarding = useQuery({
    queryKey: onboardingQueryKey(userId),
    queryFn: () => getFromApi<{ status: number }>('/users/onboarding'),
    enabled: Boolean(userId),
  });

  const completeOnboarding = useMutation({
    mutationFn: () =>
      patchToApi<{ status: number }, { mask: number }>('/users/onboarding', {
        mask: SOCIAL_MASK,
      }),
    onSuccess: (result) => {
      queryClient.setQueryData(onboardingQueryKey(userId), result);
      setOnboardingError(null);
    },
    onError: (error) => {
      setOnboardingError(
        getApiErrorMessage(
          error,
          'Failed to save onboarding progress. Please try again.',
        ),
      );
    },
  });

  const onboardingStatus = onboarding.data?.status;
  const socialCompleted =
    onboardingStatus !== undefined &&
    (onboardingStatus & SOCIAL_MASK) === SOCIAL_MASK;

  const stage: SocialOnboardingStage =
    !userId ||
    onboarding.isPending ||
    onboarding.isError ||
    onboardingStatus === undefined ||
    socialCompleted
      ? null
      : !welcomeDismissed
        ? 'welcome'
        : !searchDismissed
          ? 'search'
          : 'card';

  return {
    stage,
    onboardingError,
    isCompleting: completeOnboarding.isPending,
    dismissWelcome: () => setWelcomeDismissed(true),
    dismissSearch: () => setSearchDismissed(true),
    complete: () => completeOnboarding.mutate(),
  };
};
