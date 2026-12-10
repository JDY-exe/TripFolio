import { Compass } from 'lucide-react';
import type { ReactNode } from 'react';
import { Text } from '../../components/common';

interface FeedEmptyStateProps {
  onboardingContent?: ReactNode;
}

/**
 * Displays a quiet, borderless empty state directly on the page surface
 * when the current feed query returns no itineraries.
 *
 * @param props - Optional onboarding callout rendered when the feed starts empty.
 * @returns An accessible empty-feed state.
 */
const FeedEmptyState = ({ onboardingContent }: FeedEmptyStateProps) => (
  <div data-cy="feed-empty-state" className="px-4 py-16 text-center">
    <Compass
      aria-hidden
      size={36}
      strokeWidth={1.5}
      className="mx-auto mb-3 text-on-surface-variant"
    />
    <Text as="h2" variant="title" color="muted">
      No itineraries found
    </Text>

    {onboardingContent}
  </div>
);

export default FeedEmptyState;
