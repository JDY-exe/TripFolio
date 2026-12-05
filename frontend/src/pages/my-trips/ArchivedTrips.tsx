import { Text } from '../../components/common';
import { useAuth } from '../../contexts/AuthContext';
import { useArchivedTrips } from '../../queries/trips';
import TripList from './TripList';

/**
 * Loads and displays the current user's archived trips.
 *
 * The existing TripList handles loading, retry, and archived card presentation
 * using the archive-only query.
 *
 * @returns The archived trips page and its available trip cards.
 */
const ArchivedTrips = () => {
  const { user } = useAuth();
  const archivedTrips = useArchivedTrips(user?.id);

  return (
    <section className="text-on-surface">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <Text as="h1" data-cy="archived-trips-title" variant="display">
          Archived Trips
        </Text>
      </header>

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <TripList {...archivedTrips} archived />
        {!archivedTrips.isPending &&
          !archivedTrips.isError &&
          archivedTrips.trips.length === 0 && (
            <Text className="col-span-full" color="muted">
              No archived trips yet.
            </Text>
          )}
      </div>
    </section>
  );
};

export default ArchivedTrips;
