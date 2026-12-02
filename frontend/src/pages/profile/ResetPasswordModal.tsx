
import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { Button, Text } from '../../components/common';
import {
    patchToApi,
    getApiErrorMessage,
} from '../../utils/api';

interface ResetPasswordModalProps {
    onClose: () => void;
}

const ResetPasswordModal = ({ onClose }: ResetPasswordModalProps) => {
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setError('');

        if (newPassword !== confirmPassword) {
            setError('New passwords do not match.');
            return;
        }
        if (currentPassword === newPassword) {
            setError('Your new password must be different.');
            return;
        }
        try {
            await patchToApi<{ message: string }, {
                currentPassword: string;
                newPassword: string;
            }>('/users/change-password', {
                currentPassword,
                newPassword,
            });
            onClose();
        } catch (err: unknown) {
            setError(
                getApiErrorMessage(
                    err,
                    'Failed to update password. Please try again.',
                ),
            );
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="reset-password-title"
                className="w-full max-w-md rounded-xl bg-surface p-6 shadow-xl"
            >
                <div className="mb-6 flex items-center justify-between">
                    <Text as="h2" id="reset-password-title" variant="title">
                        Reset Password
                    </Text>

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close reset password modal"
                        className="text-on-surface-variant hover:text-on-surface"
                    >
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label
                            htmlFor="current-password"
                            className="mb-1 block text-sm text-on-surface"
                        >
                            Current Password
                        </label>
                        <input
                            id="current-password"
                            type="password"
                            autoComplete="current-password"
                            value={currentPassword}
                            onChange={(e) => {
                                setCurrentPassword(e.target.value)
                                setError('');
                            }
                            }
                            required
                            className="w-full rounded-lg border border-outline bg-surface px-3 py-2 text-on-surface"
                        />
                    </div>

                    <div>
                        <label
                            htmlFor="new-password"
                            className="mb-1 block text-sm text-on-surface"
                        >
                            New Password
                        </label>
                        <input
                            id="new-password"
                            type="password"
                            autoComplete="new-password"
                            value={newPassword}
                            onChange={(e) => {
                                setNewPassword(e.target.value)
                                setError('');
                            }
                            }
                            required
                            className="w-full rounded-lg border border-outline bg-surface px-3 py-2 text-on-surface"
                        />
                    </div>

                    <div>
                        <label
                            htmlFor="confirm-password"
                            className="mb-1 block text-sm text-on-surface"
                        >
                            Confirm New Password
                        </label>
                        <input
                            id="confirm-password"
                            type="password"
                            autoComplete="new-password"
                            value={confirmPassword}
                            onChange={(e) => {
                                setConfirmPassword(e.target.value);
                                setError('');
                            }
                            }
                            required

                            className="w-full rounded-lg border border-outline bg-surface px-3 py-2 text-on-surface"
                        />
                    </div>
                    {error && (
                        <div
                            role="alert"
                            className="rounded-lg border border-error/30 bg-error-container px-4 py-3 text-sm text-on-error-container"
                        >
                            {error}
                        </div>
                    )}

                    <div className="flex justify-end gap-3 pt-4">
                        <Button type="button" variant="outline" onClick={onClose}>
                            Cancel
                        </Button>

                        <Button type="submit">
                            Update Password
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default ResetPasswordModal;
