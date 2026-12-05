
import { useState } from 'react';
import { ShieldOff } from 'lucide-react';
import {
    Button,
    Text,
    TextField,
} from '../../../components/common';
import {
    getFromApi,
    patchToApi,
    getApiErrorMessage,
} from '../../../utils/api';

interface PublicTrip {
    tripId: string;
    name: string;
    location: string;
    startDate: string;
    endDate: string;
}

interface PublicTripsResponse {
    username: string;
    trips: PublicTrip[];
}

interface UserPublicTripsModalProps {
    onClose: () => void;
}

const dateFormatter = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
});

const UserPublicTripsModal = ({
    onClose,
}: UserPublicTripsModalProps) => {
    const [username, setUsername] = useState('');
    const [trips, setTrips] = useState<PublicTrip[]>([]);
    const [selectedTripId, setSelectedTripId] = useState('');
    const [searched, setSearched] = useState(false);

    const [searching, setSearching] = useState(false);
    const [hiding, setHiding] = useState(false);

    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const selectedTrip = trips.find(
        (trip) => trip.tripId === selectedTripId,
    );

    const handleSearch = async (
        event: React.FormEvent<HTMLFormElement>,
    ) => {
        event.preventDefault();

        const trimmedUsername = username.trim();

        if (!trimmedUsername || searching) return;

        setSearching(true);
        setError('');
        setSuccess('');
        setTrips([]);
        setSelectedTripId('');
        setSearched(false);

        try {
            const result = await getFromApi<PublicTripsResponse>(
                `/admin/users/${encodeURIComponent(trimmedUsername)}/public-trips`,
            );

            setTrips(result.trips);
            setSearched(true);
        } catch (err) {
            setError(
                getApiErrorMessage(err, 'Failed to retrieve public trips.'),
            );
        } finally {
            setSearching(false);
        }
    };

    const handleHideTrip = async () => {
        if (!selectedTrip || hiding) return;

        setHiding(true);
        setError('');
        setSuccess('');

        try {
            await patchToApi(
                `/admin/trips/${selectedTrip.tripId}/make-private`,
                {},
            );

            const hiddenTripName = selectedTrip.name;

            setTrips((current) =>
                current.filter(
                    (trip) => trip.tripId !== selectedTrip.tripId,
                ),
            );

            setSelectedTripId('');
            setSuccess(`"${hiddenTripName}" was successfully hidden.`);
        } catch (err) {
            setError(
                getApiErrorMessage(err, 'Failed to hide this trip.'),
            );
        } finally {
            setHiding(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center
        bg-black/50 p-4"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !hiding) {
                    onClose();
                }
            }}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="public-trips-modal-title"
                className="modal-enter w-full max-w-lg rounded-panel
          border border-outline-variant bg-surface-container-high
          p-6 shadow-xl"
            >
                <div className="mb-5">
                    <Text
                        as="h2"
                        id="public-trips-modal-title"
                        variant="title"
                    >
                        Manage User Public Trips
                    </Text>

                    <Text color="muted" className="mt-1">
                        Search for a user and hide any of their public trips.
                    </Text>
                </div>

                {/* Username search */}
                <form onSubmit={handleSearch} className="flex flex-col gap-3">
                    <TextField
                        id="public-trips-username"
                        label="Username"
                        type="text"
                        placeholder="Enter username..."
                        value={username}
                        onChange={(event) => setUsername(event.target.value)}
                    />

                    <Button
                        type="submit"
                        disabled={!username.trim() || searching}
                    >
                        {searching ? 'Searching...' : 'Search'}
                    </Button>
                </form>

                {/* Search results */}
                {searched && (
                    <div className="mt-5 flex flex-col gap-3">
                        <Text as="h3" variant="label">
                            Public Trips ({trips.length})
                        </Text>

                        {trips.length > 0 ? (
                            <>
                                <select
                                    aria-label="Select a public trip"
                                    value={selectedTripId}
                                    onChange={(event) => {
                                        setSelectedTripId(event.target.value);
                                        setError('');
                                        setSuccess('');
                                    }}
                                    className="w-full rounded-lg border border-outline-variant
                    bg-surface-container px-3 py-3 text-on-surface
                    focus-visible:outline-2 focus-visible:outline-primary"
                                >
                                    <option value="">Select a trip...</option>

                                    {trips.map((trip) => (
                                        <option key={trip.tripId} value={trip.tripId}>
                                            {trip.name} — {trip.location}
                                        </option>
                                    ))}
                                </select>

                                {selectedTrip && (
                                    <div className="rounded-lg bg-surface-container
                    p-4">
                                        <Text variant="label">
                                            {selectedTrip.name}
                                        </Text>

                                        <Text color="muted" variant="caption" className="mt-1">
                                            {selectedTrip.location}
                                        </Text>

                                        <Text color="muted" variant="caption">
                                            {dateFormatter.format(new Date(selectedTrip.startDate))}
                                            {' - '}
                                            {dateFormatter.format(new Date(selectedTrip.endDate))}
                                        </Text>

                                        <button
                                            type="button"
                                            disabled={hiding}
                                            onClick={() => void handleHideTrip()}
                                            className="inline-flex w-full items-center justify-center gap-2
                                            rounded-full bg-error px-5 py-3 font-medium text-on-error
                                            transition hover:opacity-90 disabled:cursor-not-allowed
                                            disabled:opacity-50"
                                        >
                                            <ShieldOff size={17} />
                                            {hiding ? 'Hiding Trip...' : 'Hide Trip'}
                                        </button>
                                    </div>
                                )}
                            </>
                        ) : (
                            <Text color="muted" variant="caption">
                                This user has no public trips.
                            </Text>
                        )}
                    </div>
                )}

                {/* Feedback */}
                {error && (
                    <Text color="error" className="mt-4" variant="caption">
                        {error}
                    </Text>
                )}

                {success && (
                    <Text color="primary" className="mt-4" variant="caption">
                        {success}
                    </Text>
                )}

                <div className="mt-6 flex justify-end">
                    <Button
                        variant="secondary"
                        disabled={hiding}
                        onClick={onClose}
                    >
                        Close
                    </Button>
                </div>
            </section>
        </div>
    );
};

export default UserPublicTripsModal;
