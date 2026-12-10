import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  Chip,
  MediaUpload,
  Modal,
  Text,
  TextField,
  displayAlert,
} from '../../../../components/common';
import { getApiErrorMessage, postToApi } from '../../../../utils/api';

interface AddEssentialModalProps {
  tripId: string;
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Renders a modal for adding a trip essential with optional details and file attachment.
 * @param props - Trip identifier, modal open state, and close callback.
 * @returns A controlled modal using shared design-system form controls.
 */
export const AddEssentialModal = ({
  tripId,
  isOpen,
  onClose,
}: AddEssentialModalProps) => {
  const [title, setTitle] = useState('');
  const [value, setValue] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const queryClient = useQueryClient();

  /**
   * Resets form state and closes the modal.
   * @returns Nothing.
   */
  const handleClose = () => {
    setTitle('');
    setValue('');
    setFile(null);
    onClose();
  };

  const addMutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      formData.append('title', title.trim());
      if (value.trim()) formData.append('value', value.trim());
      if (file) formData.append('file', file);

      return postToApi(`/trip/${tripId}/essentials`, formData);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['trips'] });
      void queryClient.invalidateQueries({
        queryKey: ['trip-settings', tripId],
      });

      displayAlert({ message: 'Essential added.', tone: 'success' });
      handleClose();
    },
    onError: (error) => {
      displayAlert({
        message: getApiErrorMessage(error, 'Could not add essential.'),
        tone: 'error',
      });
    },
  });

  return (
    <Modal
      open={isOpen}
      title="Add Trip Essential"
      onClose={handleClose}
      dismissDisabled={addMutation.isPending}
      footer={(requestClose) => (
        <>
          <Button
            data-cy="essential-cancel"
            variant="secondary"
            onClick={requestClose}
            disabled={addMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            data-cy="essential-save"
            onClick={() => addMutation.mutate()}
            disabled={!title.trim() || addMutation.isPending}
          >
            {addMutation.isPending ? 'Saving...' : 'Save'}
          </Button>
        </>
      )}
    >
      <div className="grid gap-4">
        <TextField
          id="essential-title"
          data-cy="essential-title"
          label="Title"
          placeholder="e.g., Hotel Confirmation"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          disabled={addMutation.isPending}
          required
        />

        <TextField
          id="essential-value"
          data-cy="essential-value"
          label="Details (optional)"
          placeholder="e.g., #XYZ123"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          disabled={addMutation.isPending}
        />

        <div className="grid gap-2">
          <Text as="span" variant="label">
            Attachment (optional)
          </Text>
          {!file && (
            <MediaUpload
              data-cy="essential-file-upload"
              mediaType="any"
              accept="application/pdf,image/*"
              name="essential-file"
              label="Attach a file"
              disabled={addMutation.isPending}
              onFilesPicked={(files) => setFile(files[0] ?? null)}
            />
          )}
          {file && (
            <div className="flex flex-wrap items-center gap-2">
              <Chip
                data-cy="essential-file-chip"
                label={file.name}
                onRemove={() => setFile(null)}
                disabled={addMutation.isPending}
              />
              <MediaUpload
                data-cy="essential-file-replace"
                mediaType="any"
                accept="application/pdf,image/*"
                buttonOnly
                name="essential-file"
                label="Replace file"
                disabled={addMutation.isPending}
                onFilesPicked={(files) => setFile(files[0] ?? null)}
              />
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
