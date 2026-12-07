import { useState } from 'react';
import { useSendTripInvitations } from '../../queries/trips';
import {
  Button,
  ImageUploadField,
  Modal,
  ShareWithFriends,
  Switch,
  InfoPopover,
  Text,
  TextField,
  displayAlert,
  tripCoverImagePreset,
  type ImageCropStatus,
} from '../../components/common';
import { useLoading } from '../../contexts/LoadingContext';
import { patchToApi, postToApi, getFromApi, getApiErrorMessage } from '../../utils/api';
import { useAuth } from '../../contexts/AuthContext';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

interface TripResponse {
  savedTrip: {
    _id: string;
    name: string;
    startDate: string;
    endDate: string;
  };
}

interface CreateTripProps {
  /** Closes the creation dialog. */
  onClose: () => void;
  /** Refreshes the trip collection after creation succeeds. */
  onCreated: () => void;
}

/**
 * Presents trip creation in a modal and saves its optional cover after the trip.
 *
 * @param props - Callbacks for dismissing the dialog and refreshing trips.
 * @returns The trip creation modal and its form.
 */
const CreateTrip = ({ onClose, onCreated }: CreateTripProps) => {
  const { setLoading } = useLoading();
  const sendInvitations = useSendTripInvitations();
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [selectedFriendIds, setSelectedFriendIds] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [coverFile, setCoverFile] = useState<File>();
  const [cropStatus, setCropStatus] = useState<ImageCropStatus>({
    active: false,
    processing: false,
  });
  const [isSaving, setIsSaving] = useState(false);
  const [isOpen, setIsOpen] = useState(true);
  const [location, setLocation] = useState('');

  /**
   * Validates trip details, creates the itinerary, and uploads the optional cover.
   *
   * @param e - Submission event from the creation form.
   * @returns A promise that settles when saving and feedback finish.
   */
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSaving || cropStatus.active) return;
    setError('');

    if (!name || !startDate || !endDate) {
      setError('Please fill out all required fields.');
      return;
    }

    if (new Date(endDate) < new Date(startDate)) {
      setError('Ending date must come after starting date.');
      return;
    }

    setIsSaving(true);
    setLoading(true);
    try {
      const newTrip = await postToApi<TripResponse>('/trip', {
        name,
        startDate,
        endDate,
        isPublic,
        location
      });
      await postToApi('/itinerary', {
        tripId: newTrip.savedTrip._id,
        title: 'Blank Itinerary',
        description: '',
        startDate,
        endDate,
      });

      if (coverFile) {
        const imageData = new FormData();
        imageData.append('image', coverFile);

        try {
          await patchToApi(
            `/trip/${newTrip.savedTrip._id}/profile_picture`,
            imageData,
          );
        } catch {
          displayAlert({
            title: 'Trip created without a cover',
            message: 'The trip was saved, but its cover could not be uploaded.',
            tone: 'error',
          });
        }
      }

      if (selectedFriendIds.length > 0) {
        try {
          await sendInvitations.mutateAsync({
            tripId: newTrip.savedTrip._id,
            recipientIds: selectedFriendIds,
          });
        } catch {
          displayAlert({
            title: 'Trip created with unsent invitations',
            message:
              'The invitation batch could not be confirmed. You can retry from trip settings.',
            tone: 'warning',
          });
        }
      }

      setIsOpen(false);
    } catch {
      setError('Failed to create trip. Please try again.');
    } finally {
      setIsSaving(false);
      setLoading(false);
    }
  };
  // Trip creation onboarding
  const TRIP_CREATION_MASK = 1 << 1;

  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [onboardingStep, setOnboardingStep] = useState(0);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  // Retrieve the user's onboarding progress
  const onboarding = useQuery({
    queryKey: ['onboarding-status', user?.id],
    queryFn: () =>
      getFromApi<{ status: number }>('/users/onboarding'),
    enabled: Boolean(user?.id),
  });

  const onboardingStatus = onboarding.data?.status;

  // Check whether trip creation onboarding was completed
  const tripCreationCompleted =
    onboardingStatus !== undefined &&
    (onboardingStatus & TRIP_CREATION_MASK) === TRIP_CREATION_MASK;

  const onboardingActive =
    Boolean(user?.id) &&
    !onboarding.isPending &&
    !onboarding.isError &&
    onboardingStatus !== undefined &&
    !tripCreationCompleted &&
    isOpen;

  // Save onboarding completion
  const completeOnboarding = useMutation({
    mutationFn: () =>
      patchToApi<{ status: number }, { mask: number }>(
        '/users/onboarding',
        { mask: TRIP_CREATION_MASK },
      ),

    onSuccess: (result) => {
      queryClient.setQueryData(
        ['onboarding-status', user?.id],
        result,
      );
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

  // The four onboarding explanations
  const onboardingSteps = [
    {
      title: 'Name your trip',
      description:
        'Give your trip a name here. Choose something memorable so you can easily identify it later.',
    },
    {
      title: 'Set your travel dates',
      description:
        'Choose when your trip starts and ends. These dates help organize your itinerary and activities.',
    },
    {
      title: 'Share your trip',
      description:
        'You can make your trip public so other signed-in users can view it, or invite friends to collaborate on your trip.',
    },
    {
      title: 'Set your location',
      description:
        'Enter the destination or general location of your trip. This helps identify where you are traveling.',
    },
  ];

  const spotlightClass = (step: number) =>
    onboardingActive && onboardingStep === step
      ? 'relative z-[50] rounded-xl bg-surface p-3 ring-4 ring-primary shadow-xl'
      : '';

  const renderOnboardingTooltip = (step: number) => {
    if (!onboardingActive || onboardingStep !== step) return null;

    return (
      <div
        className="mb-4 rounded-xl border border-outline-variant
        bg-surface p-4 text-on-surface shadow-lg"
        role="dialog"
        aria-labelledby={`trip-onboarding-title-${step}`}
        aria-describedby={`trip-onboarding-description-${step}`}
      >
        <Text
          as="h2"
          id={`trip-onboarding-title-${step}`}
          variant="title"
        >
          {onboardingSteps[step].title}
        </Text>

        <Text
          id={`trip-onboarding-description-${step}`}
          className="mt-2"
        >
          {onboardingSteps[step].description}
        </Text>

        <Text color="muted" variant="caption" className="mt-3">
          Step {step + 1} of {onboardingSteps.length}
        </Text>

        {onboardingError && step === 3 && (
          <Text color="error" role="alert" className="mt-3">
            {onboardingError}
          </Text>
        )}

        <div className="mt-4 flex justify-end">
          <Button
            disabled={completeOnboarding.isPending}
            onClick={() => {
              if (step < onboardingSteps.length - 1) {
                setOnboardingStep((current) => current + 1);
              } else {
                completeOnboarding.mutate();
              }
            }}
          >
            {completeOnboarding.isPending
              ? 'Saving...'
              : onboardingError && step === 3
                ? 'Try again'
                : step === 3
                  ? 'Finish'
                  : 'Next'}
          </Button>
        </div>
      </div>
    );
  };

  return (
    <Modal
      open={isOpen}
      title="Create a New Trip"
      onClose={onClose}
      onExited={onCreated}
      dismissDisabled={isSaving || cropStatus.processing}
      className="[align-items:safe_center]"
      panelClassName="max-w-5xl"
      footer={(requestClose) => (
        <>
          <Button onClick={requestClose} variant="secondary">
            Cancel
          </Button>
          <Button
            data-cy="create-trip"
            type="submit"
            form="create-trip-form"
            disabled={isSaving || cropStatus.active}
          >
            Create Trip
          </Button>
        </>
      )}
    >
      <div className="relative">
        {onboardingActive && (
          <div
            className="absolute inset-0 z-[40] bg-black/60 pointer-events-none"
            aria-hidden="true"
          />
        )}

        {error && (
          <Text
            data-cy="create-trip-error"
            color="error"
            role="alert"
            className="mb-4"
          >
            {error}
          </Text>
        )}

        <form
          id="create-trip-form"
          onSubmit={handleSubmit}
          className="grid gap-8 md:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)]"
        >
          <div className="grid content-start gap-7">
            <div className={spotlightClass(0)}>
              {renderOnboardingTooltip(0)}
              <TextField
                data-cy="trip-name"
                id="trip-name"
                label="Trip Name *"
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />
            </div>

            <div>
              <Text as="h3" variant="title">
                Trip cover
              </Text>
              <Text color="muted" className="mt-1">
                Optional. Crop and zoom your cover image.
              </Text>
              <ImageUploadField
                className="mt-4"
                disabled={isSaving}
                label="Add a cover image"
                name="trip-cover"
                onAccept={setCoverFile}
                onCropStatusChange={setCropStatus}
                pickerHeight={384}
                preset={tripCoverImagePreset}
                previewAlt="Selected trip cover preview"
                replaceLabel="Replace cover image"
                value={coverFile}
              />
            </div>
          </div>

          <div className="grid content-start gap-7 md:border-l md:border-outline-variant md:pl-8">
            <section
              aria-labelledby="create-trip-dates-heading"
              className={`grid gap-4 ${spotlightClass(1)}`}
            >
              {renderOnboardingTooltip(1)}
              <Text as="h3" id="create-trip-dates-heading" variant="title">
                Travel dates
              </Text>
              <TextField
                data-cy="trip-start-date"
                id="trip-start-date"
                label="Start date *"
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                required
              />
              <TextField
                data-cy="trip-end-date"
                id="trip-end-date"
                label="End date *"
                type="date"
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                required
              />
            </section>

            <section
              aria-labelledby="create-trip-share-heading"
              className={`border-t border-outline-variant pt-6 ${spotlightClass(2)}`}
            >
              {renderOnboardingTooltip(2)}
              <Text as="h3" id="create-trip-share-heading" variant="title">
                Sharing
              </Text>
              <div className="mt-3 flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-1">
                  <Text
                    as="label"
                    htmlFor="trip-public"
                    variant="label"
                    className="cursor-pointer"
                  >
                    Make this trip public
                  </Text>
                  <InfoPopover label="About public trips">
                    Any signed-in user can view a public trip.
                  </InfoPopover>
                </div>
                <Switch
                  id="trip-public"
                  data-cy="trip-public"
                  label="Make this trip public"
                  checked={isPublic}
                  onChange={(event) => setIsPublic(event.target.checked)}
                  disabled={isSaving}
                />
              </div>

              <div>
                <ShareWithFriends
                  label="Invite friends"
                  description="Optional. Invitations are sent after you create the trip."
                  multiple
                  selectedFriendIds={selectedFriendIds}
                  onSelectionChange={setSelectedFriendIds}
                  disabled={isSaving}
                />
              </div>
            </section>
            <section
              className={`grid gap-3 border-t border-outline-variant pt-6 ${spotlightClass(3)}`}
            >
              {renderOnboardingTooltip(3)}
              <Text as="h3" variant="title">
                Location
              </Text>

              <TextField
                data-cy="trip-location"
                id="trip-location"
                label="Trip location"
                type="text"
                placeholder="e.g. Paris, France"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
                disabled={isSaving}
              />
            </section>
          </div>
        </form>
      </div>
    </Modal>
  );
};

export default CreateTrip;
