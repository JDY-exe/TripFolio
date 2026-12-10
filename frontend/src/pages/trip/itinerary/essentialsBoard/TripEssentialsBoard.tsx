import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Briefcase,
  FileText,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  Button,
  IconButton,
  Text,
  displayAlert,
} from '../../../../components/common';
import { deleteFromApi, getApiErrorMessage } from '../../../../utils/api';
import type { TripEssential } from '../../../../queries/trips';
import { AddEssentialModal } from './AddEssentialModal';
import { EssentialAttachmentModal } from './EssentialAttachmentModal';

const essentialsBadgePath =
  'M56.3679 6.02002C57.1442 5.3783 57.5324 5.05744 57.8867 4.78656C66.2354 -1.59552 77.7646 -1.59552 86.1133 4.78656C86.4676 5.05744 86.8558 5.3783 87.6321 6.02002C87.9786 6.30648 88.1519 6.44971 88.3233 6.58606C92.2522 9.71203 97.0693 11.4835 102.068 11.6405C102.286 11.6473 102.51 11.6501 102.957 11.6558C103.96 11.6684 104.462 11.6747 104.906 11.6973C115.361 12.2303 124.193 19.7179 126.528 30.0289C126.627 30.4666 126.721 30.9644 126.907 31.9602C126.99 32.4047 127.032 32.627 127.076 32.8427C128.097 37.789 130.661 42.2744 134.39 45.6409C134.552 45.7878 134.722 45.9353 135.062 46.2304C135.822 46.8914 136.202 47.2219 136.528 47.5275C144.198 54.7262 146.2 66.1979 141.429 75.6132C141.227 76.0128 140.981 76.4547 140.49 77.3386C140.271 77.7332 140.162 77.9304 140.059 78.1246C137.694 82.5768 136.804 87.6775 137.519 92.6782C137.55 92.8964 137.586 93.1196 137.658 93.5661C137.82 94.5662 137.901 95.0663 137.956 95.5117C139.252 106.008 133.488 116.096 123.843 120.21C123.434 120.385 122.965 120.564 122.026 120.922C121.608 121.082 121.398 121.162 121.196 121.244C116.552 123.119 112.625 126.448 109.991 130.743C109.876 130.93 109.762 131.125 109.533 131.514C109.021 132.385 108.765 132.821 108.523 133.198C102.839 142.08 92.0048 146.064 81.9992 142.952C81.5745 142.82 81.1011 142.652 80.1544 142.318C79.7318 142.168 79.5205 142.094 79.3133 142.025C74.5631 140.445 69.4369 140.445 64.6867 142.025C64.4795 142.094 64.2682 142.168 63.8456 142.318C62.8989 142.652 62.4255 142.82 62.0008 142.952C51.9952 146.064 41.1613 142.08 35.4766 133.198C35.2353 132.821 34.9791 132.385 34.4669 131.514C34.2382 131.125 34.1239 130.93 34.009 130.743C31.3752 126.448 27.4482 123.119 22.8044 121.244C22.6018 121.162 22.3924 121.082 21.9736 120.922C21.0354 120.564 20.5663 120.385 20.1569 120.21C10.5122 116.096 4.74763 106.008 6.04367 95.5117C6.09868 95.0663 6.17963 94.5662 6.34151 93.5661C6.41377 93.1196 6.4499 92.8964 6.48109 92.6783C7.19603 87.6775 6.30587 82.5768 3.94121 78.1246C3.83807 77.9304 3.72855 77.7332 3.50951 77.3386C3.01883 76.4547 2.77349 76.0128 2.57099 75.6132C-2.19995 66.1979 -0.197931 54.7262 7.47248 47.5275C7.79804 47.2219 8.17819 46.8914 8.93848 46.2304C9.27787 45.9353 9.44757 45.7878 9.61023 45.6409C13.3394 42.2744 15.9025 37.789 16.9235 32.8427C16.9681 32.627 17.0097 32.4047 17.0929 31.9602C17.2793 30.9644 17.3725 30.4666 17.4717 30.0289C19.8069 19.7179 28.6387 12.2303 39.0944 11.6973C39.5382 11.6747 40.0397 11.6684 41.0426 11.6558C41.4903 11.6501 41.7142 11.6473 41.9322 11.6405C46.9307 11.4835 51.7478 9.71203 55.6767 6.58606C55.8481 6.44971 56.0214 6.30648 56.3679 6.02002Z';

interface TripEssentialsBoardProps {
  tripId: string;
  essentials?: TripEssential[];
  canEdit: boolean;
}

/**
 * Checks whether an essential attachment is a PDF document.
 * @param item - The essential record to inspect.
 * @returns True when the attachment MIME type or filename indicates a PDF.
 */
const isPdfAttachment = (item: TripEssential): boolean =>
  item.mimetype === 'application/pdf' ||
  Boolean(item.fileName?.toLowerCase().endsWith('.pdf'));

/**
 * Displays trip-wide essentials and attachments in the itinerary header style.
 * @param props - Trip identifier, saved essential records, and edit permission.
 * @returns The trip essentials section, or null when empty and read-only.
 */
export const TripEssentialsBoard = ({
  tripId,
  essentials = [],
  canEdit,
}: TripEssentialsBoardProps) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [viewedItem, setViewedItem] = useState<TripEssential | null>(null);
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const queryClient = useQueryClient();

  const deleteMutation = useMutation({
    mutationFn: (essentialId: string) =>
      deleteFromApi(`/trip/${tripId}/essentials/${essentialId}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['trips'] });
      void queryClient.invalidateQueries({
        queryKey: ['trip-settings', tripId],
      });
      displayAlert({ message: 'Essential removed.', tone: 'success' });
    },
    onError: (error) => {
      displayAlert({
        message: getApiErrorMessage(error, 'Could not remove essential.'),
        tone: 'error',
      });
    },
  });

  if (!essentials.length && !canEdit) return null;

  return (
    <section
      aria-label="Trip Essentials"
      data-cy="trip-essentials-board"
      className="mb-8 border-b border-outline-variant/40 pb-8"
    >
      <div className="flex items-start gap-4">
        <div
          aria-hidden
          className="relative grid size-16 shrink-0 place-items-center text-on-primary-container"
        >
          <svg
            viewBox="0 0 144 144"
            className="absolute inset-0 size-full fill-primary-container"
          >
            <path d={essentialsBadgePath} />
          </svg>
          <Briefcase className="relative" size={26} strokeWidth={1.75} />
        </div>
        <div className="min-w-0 pt-1">
          <Text as="h3" variant="title">
            Trip Essentials
          </Text>
          <Text color="muted" variant="caption" className="mt-1">
            {essentials.length} {essentials.length === 1 ? 'item' : 'items'}
          </Text>
        </div>
      </div>

      {essentials.length > 0 && (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {essentials.map((item) => {
            const hasAttachment = Boolean(item.fileUrl);
            const isPdf = isPdfAttachment(item);
            const content = (
              <div className={canEdit ? 'pr-20' : undefined}>
                <Text as="h4" variant="title" className="min-w-0 break-words">
                  {item.title}
                </Text>
                {item.value && (
                  <Text color="muted" className="mt-1.5 break-words text-sm">
                    {item.value}
                  </Text>
                )}

                {hasAttachment && (
                  <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                    {isPdf && (
                      <FileText aria-hidden size={16} className="shrink-0" />
                    )}
                    {!isPdf && (
                      <Paperclip aria-hidden size={16} className="shrink-0" />
                    )}
                    <span className="underline decoration-primary/50 underline-offset-2">
                      {item.fileName || 'View Attachment'}
                    </span>
                  </span>
                )}
              </div>
            );

            return (
              <li
                key={item._id}
                data-cy={`essential-card-${item._id}`}
                className="group relative flex flex-col justify-between overflow-hidden rounded-[2rem_0.75rem_2rem_0.75rem] bg-surface-container-low"
              >
                {hasAttachment && (
                  <button
                    type="button"
                    data-cy={`open-essential-${item._id}`}
                    onClick={() => {
                      setViewedItem(item);
                      setIsViewerOpen(true);
                    }}
                    className="flex h-full w-full cursor-pointer flex-col justify-between p-5 text-left transition-colors hover:bg-surface-container focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none"
                  >
                    {content}
                  </button>
                )}
                {!hasAttachment && (
                  <div className="flex h-full flex-col justify-between p-5">
                    {content}
                  </div>
                )}

                {canEdit && (
                  <div className="absolute right-3 top-3 z-10 flex gap-1 rounded-full bg-surface-container-low/90 p-1 opacity-0 pointer-events-none shadow-sm transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-has-[:focus-visible]:pointer-events-auto group-has-[:focus-visible]:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100 motion-reduce:transition-none">
                    <IconButton
                      label={`Edit ${item.title}`}
                      size="sm"
                      icon={<Pencil aria-hidden size={18} />}
                      onClick={() =>
                        displayAlert({
                          message: 'Edit modal coming next!',
                          tone: 'info',
                        })
                      }
                    />
                    <IconButton
                      label={`Delete ${item.title}`}
                      size="sm"
                      variant="dangerGhost"
                      icon={<Trash2 aria-hidden size={18} />}
                      disabled={deleteMutation.isPending}
                      onClick={() => deleteMutation.mutate(item._id)}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {canEdit && (
        <div className="mt-4 grid justify-items-center">
          <Button
            data-cy="add-essential-button"
            variant="ghost"
            leadingIcon={<Plus aria-hidden size={18} />}
            onClick={() => setIsModalOpen(true)}
          >
            Add essential
          </Button>
        </div>
      )}

      <AddEssentialModal
        tripId={tripId}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />

      <EssentialAttachmentModal
        tripId={tripId}
        open={isViewerOpen}
        item={viewedItem}
        onClose={() => setIsViewerOpen(false)}
        onExited={() => setViewedItem(null)}
      />
    </section>
  );
};
