import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Button,
  LoadingIndicator,
  Modal,
  Text,
} from '../../../../components/common';
import type { TripEssential } from '../../../../queries/trips';
import { getApiErrorMessage, getBlobFromApi } from '../../../../utils/api';

interface EssentialAttachmentModalProps {
  tripId: string;
  open: boolean;
  item: TripEssential | null;
  onClose: () => void;
  onExited?: () => void;
}

interface AttachmentLoadState {
  key: string;
  url?: string;
  error?: string;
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
 * Displays an essential's attached PDF or image inline with a separate download action.
 * @param props - Trip identifier, modal visibility, selected essential item, and close callbacks.
 * @returns A wide modal showing the inline document preview and download button.
 */
export const EssentialAttachmentModal = ({
  tripId,
  open,
  item,
  onClose,
  onExited,
}: EssentialAttachmentModalProps) => {
  const [loaded, setLoaded] = useState<AttachmentLoadState | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const requestKey = item && item.fileUrl ? `${item._id}:${retryCount}` : null;

  useEffect(() => {
    if (!item || !item.fileUrl || !requestKey) return;

    let cancelled = false;
    let createdUrl: string | null = null;

    const loadAttachment = async () => {
      try {
        const blob = await getBlobFromApi(
          `/trip/${tripId}/essentials/${item._id}/download`,
        );
        if (cancelled) return;

        const typedBlob =
          item.mimetype && blob.type !== item.mimetype
            ? new Blob([blob], { type: item.mimetype })
            : blob;
        createdUrl = window.URL.createObjectURL(typedBlob);
        setLoaded({ key: requestKey, url: createdUrl });
      } catch (cause) {
        if (!cancelled) {
          setLoaded({
            key: requestKey,
            error: getApiErrorMessage(
              cause,
              'Could not load the attached file.',
            ),
          });
        }
      }
    };

    void loadAttachment();

    return () => {
      cancelled = true;
      if (createdUrl) window.URL.revokeObjectURL(createdUrl);
    };
  }, [item, requestKey, tripId]);

  const current = loaded?.key === requestKey ? loaded : null;
  const isLoading = Boolean(requestKey && !current);
  const objectUrl = current?.url ?? null;
  const error = current?.error ?? null;

  /**
   * Triggers a local download of the currently loaded attachment.
   * @returns Nothing.
   */
  const handleDownload = () => {
    if (!item || !objectUrl) return;

    const ext = item.fileName?.split('.').pop() || 'pdf';
    const safeTitle = item.title.replace(/[^a-z0-9]/gi, '_').toLowerCase();

    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = `${safeTitle}.${ext}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  const isPdf = Boolean(item && isPdfAttachment(item));

  return (
    <Modal
      open={open}
      title={item?.title ?? 'Attachment'}
      description={item?.fileName}
      showCloseButton
      panelClassName="max-w-4xl"
      onClose={onClose}
      onExited={onExited}
      footer={(requestClose) => (
        <>
          <Button
            data-cy="essential-viewer-close"
            variant="secondary"
            onClick={requestClose}
          >
            Close
          </Button>
          <Button
            data-cy="essential-viewer-download"
            leadingIcon={<Download aria-hidden size={18} />}
            disabled={!objectUrl || isLoading}
            onClick={handleDownload}
          >
            Download
          </Button>
        </>
      )}
    >
      {isLoading && (
        <div
          role="status"
          className="flex min-h-80 flex-col items-center justify-center gap-3"
        >
          <LoadingIndicator label="Loading attachment" />
          <Text color="muted" variant="caption">
            Loading attachment...
          </Text>
        </div>
      )}

      {!isLoading && error && (
        <div className="flex min-h-60 flex-col items-center justify-center gap-4 text-center">
          <Text role="alert" color="error">
            {error}
          </Text>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setRetryCount((count) => count + 1)}
          >
            Retry
          </Button>
        </div>
      )}

      {!isLoading && !error && objectUrl && isPdf && (
        <iframe
          data-cy="essential-pdf-frame"
          title={item?.fileName || item?.title || 'PDF preview'}
          src={objectUrl}
          className="h-[70vh] w-full rounded-xl bg-surface-container"
        />
      )}

      {!isLoading && !error && objectUrl && !isPdf && (
        <img
          data-cy="essential-image-preview"
          src={objectUrl}
          alt={item?.fileName || item?.title || 'Attachment preview'}
          className="mx-auto max-h-[70vh] w-full rounded-xl object-contain"
        />
      )}
    </Modal>
  );
};
