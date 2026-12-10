import { Button, Modal, Text } from '../../components/common';
import type { SocialOnboardingStage } from './useSocialOnboarding';

interface SocialFeedWelcomeModalProps {
  open: boolean;
  onDismiss: () => void;
}

/**
 * Introduces first-time visitors to the Global Feed before spotlighting search and cards.
 * @param props - Visibility flag and dismiss callback.
 * @returns A welcome modal when the welcome onboarding step is active.
 */
export const SocialFeedWelcomeModal = ({
  open,
  onDismiss,
}: SocialFeedWelcomeModalProps) => (
  <>
    {open && (
      <Modal
        open
        title="Welcome to the Social Feed!"
        description="Discover adventures shared by other travelers."
        onClose={onDismiss}
        footer={(requestClose) => (
          <Button onClick={requestClose}>Let&apos;s explore</Button>
        )}
      >
        <div className="space-y-3">
          <Text>
            The Global Feed lets you explore public itineraries created and
            shared by other TripFolio users.
          </Text>

          <Text>
            You can discover destinations, filter by friends or recency, and see
            how other travelers organize their adventures.
          </Text>

          <Text>
            You can also interact with other travelers by voting on their
            itineraries.
          </Text>
        </div>
      </Modal>
    )}
  </>
);

interface SocialFeedBackdropProps {
  stage: SocialOnboardingStage;
}

/**
 * Dims surrounding page content during the search and card spotlight onboarding steps.
 * @param props - Active onboarding stage.
 * @returns A backdrop layer during spotlight stages.
 */
export const SocialFeedOnboardingBackdrop = ({
  stage,
}: SocialFeedBackdropProps) => (
  <>
    {(stage === 'search' || stage === 'card') && (
      <div className="fixed inset-0 z-[40] bg-black/60" aria-hidden="true" />
    )}
  </>
);

interface SearchOnboardingPopoverProps {
  onDismiss: () => void;
}

/**
 * Explains location search and feed filters below the spotlighted search bar.
 * @param props - Callback to advance to the card onboarding step.
 * @returns A dialog card anchored beneath the search input.
 */
export const SearchOnboardingPopover = ({
  onDismiss,
}: SearchOnboardingPopoverProps) => (
  <div
    className="absolute left-0 right-0 top-full z-[60] mt-3 rounded-panel border border-outline-variant bg-surface p-5 text-on-surface shadow-raised sm:left-auto sm:w-80"
    role="dialog"
    aria-labelledby="social-search-onboarding-title"
  >
    <Text as="h2" id="social-search-onboarding-title" variant="title">
      Find trips by location
    </Text>

    <Text color="muted" className="mt-2">
      Looking for inspiration in a particular area? Search by city, country, or
      region, and switch between All or Friends itineraries.
    </Text>

    <div className="mt-4 flex justify-end">
      <Button onClick={onDismiss}>Got it!</Button>
    </div>
  </div>
);

interface CardOnboardingCalloutProps {
  isEmptyFeed: boolean;
  error: string | null;
  isCompleting: boolean;
  onComplete: () => void;
}

/**
 * Explains how to vote on and open public itinerary cards during onboarding.
 * Renders inline inside an empty feed or docked near the bottom of the viewport so
 * it never obscures the spotlighted first card.
 *
 * @param props - Layout mode, error feedback, saving state, and completion handler.
 * @returns An accessible onboarding dialog for completing the Global Feed tour.
 */
export const CardOnboardingCallout = ({
  isEmptyFeed,
  error,
  isCompleting,
  onComplete,
}: CardOnboardingCalloutProps) => (
  <div
    className={
      isEmptyFeed
        ? 'relative z-[50] mt-6 rounded-panel border border-outline-variant bg-surface p-5 text-left text-on-surface shadow-raised'
        : 'fixed inset-x-4 bottom-24 z-[60] mx-auto max-w-lg rounded-panel border border-outline-variant bg-surface p-5 text-on-surface shadow-raised'
    }
    role="dialog"
    aria-labelledby="social-card-onboarding-title"
  >
    <Text as="h2" id="social-card-onboarding-title" variant="title">
      {isEmptyFeed
        ? 'Explore public itineraries'
        : "Explore other travelers' trips"}
    </Text>

    <Text color="muted" className="mt-2">
      {isEmptyFeed
        ? "When public trips are available, you'll see them here. You can upvote, downvote, or open any trip to explore its detailed itinerary."
        : 'Each card previews a public trip with its destination, dates, and stops. Upvote or downvote itineraries, share a link, or open the card to explore the full plan.'}
    </Text>

    {error && (
      <Text color="error" className="mt-3" role="alert">
        {error}
      </Text>
    )}

    <div className="mt-4 flex justify-end">
      <Button disabled={isCompleting} onClick={onComplete}>
        {isCompleting ? 'Saving...' : error ? 'Try again' : 'Got it!'}
      </Button>
    </div>
  </div>
);
