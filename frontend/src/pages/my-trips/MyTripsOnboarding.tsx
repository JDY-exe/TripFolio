
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Button, Modal, Text } from '../../components/common';
import {
    getFromApi,
    patchToApi,
    getApiErrorMessage,
} from '../../utils/api';

const MY_TRIPS_MASK = 1 << 0;
const ONBOARDING_QUERY_KEY = (userId?: string) => [
    'onboarding-status',
    userId,
];

interface OnboardingResponse {
    status: number;
}

interface MyTripsOnboardingProps {
    userId?: string;
    children: ReactNode;
}

const MyTripsOnboarding = ({
    userId,
    children,
}: MyTripsOnboardingProps) => {
    const queryClient = useQueryClient();
    const [welcomeDismissed, setWelcomeDismissed] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const onboarding = useQuery({
        queryKey: ONBOARDING_QUERY_KEY(userId),
        queryFn: () =>
            getFromApi<OnboardingResponse>('/users/onboarding'),
        enabled: Boolean(userId),
    });

    const completion = useMutation({
        mutationFn: () =>
            patchToApi<OnboardingResponse, { mask: number }>(
                '/users/onboarding',
                { mask: MY_TRIPS_MASK },
            ),
        onSuccess: (data) => {
            queryClient.setQueryData(
                ONBOARDING_QUERY_KEY(userId),
                data,
            );
            setError(null);
        },
        onError: (err) => {
            setError(
                getApiErrorMessage(
                    err,
                    'Failed to save onboarding progress. Please try again.',
                ),
            );
        },
    });

    const status = onboarding.data?.status;
    const alreadyCompleted =
        status !== undefined &&
        (status & MY_TRIPS_MASK) === MY_TRIPS_MASK;

    const stage =
        !userId ||
            onboarding.isPending ||
            onboarding.isError ||
            status === undefined ||
            alreadyCompleted
            ? null
            : welcomeDismissed
                ? 'create'
                : 'welcome';

    return (
        <>
            {stage === 'welcome' && (
                <Modal
                    open
                    title="Welcome to TripFolio!"
                    description="Your trips, all in one place."
                    onClose={() => setWelcomeDismissed(true)}
                    footer={(requestClose) => (
                        <Button onClick={requestClose}>
                            Let's get started
                        </Button>
                    )}
                >
                    <div className="space-y-3">
                        <Text>
                            TripFolio helps you organize and manage your
                            trips from beginning to end.
                        </Text>
                        <Text>
                            Plan itineraries, manage travel logistics,
                            upload photos, track expenses, and share
                            your adventures with other travelers.
                        </Text>
                        <Text>
                            Let's start by creating your first trip!
                        </Text>
                    </div>
                </Modal>
            )}

            <div
                className={
                    stage === 'create'
                        ? 'relative z-[60]'
                        : undefined
                }
            >
                {children}

                {stage === 'create' && (
                    <>
                        {/* Dim everything except the highlighted button */}
                        <div
                            className="fixed inset-0 z-[-1] bg-black/60"
                            aria-hidden="true"
                        />

                        {/* Positioned below the highlighted button */}
                        <div
                            className="absolute right-0 top-full z-[70] mt-3
                w-80 max-w-[calc(100vw-2rem)] rounded-xl
                border border-outline-variant bg-surface
                p-5 text-on-surface shadow-xl"
                            role="dialog"
                            aria-labelledby="create-trip-onboarding-title"
                        >
                            <Text
                                as="h2"
                                id="create-trip-onboarding-title"
                                variant="title"
                            >
                                Create your first trip
                            </Text>

                            <Text className="mt-2">
                                This is where you create a new trip.
                                You can add destinations, invite travelers,
                                and start organizing your plans.
                            </Text>

                            {error && (
                                <Text className="mt-3 text-error" role="alert">
                                    {error}
                                </Text>
                            )}

                            <div className="mt-4 flex justify-end">
                                <Button
                                    disabled={completion.isPending}
                                    onClick={() => completion.mutate()}
                                >
                                    {completion.isPending
                                        ? 'Saving...'
                                        : error
                                            ? 'Try again'
                                            : 'Got it!'}
                                </Button>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </>
    );
};

export default MyTripsOnboarding;
