
import { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import Friends from './Friends';
import ProfileInfo from './ProfileInfo';
import ProfilePictureEditor from './ProfilePictureEditor';
import ResetPasswordModal from './ResetPasswordModal';
import { Text } from '../../components/common';

const Profile = () => {
  const { user, logout, updateProfilePicture } = useAuth();

  const [isPictureModalOpen, setIsPictureModalOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  const openPictureModal = () => setIsPictureModalOpen(true);
  const closePictureModal = () => setIsPictureModalOpen(false);

  const openPasswordModal = () => setIsPasswordModalOpen(true);
  const closePasswordModal = () => setIsPasswordModalOpen(false);

  if (!user) return null;

  return (
    <>
      <Text as="h1" data-cy="profile-title" variant="display">
        My Profile
      </Text>

      <section className="mx-auto max-w-2xl text-on-surface">
        <ProfileInfo
          email={user.email}
          onLogout={logout}
          onPictureClick={openPictureModal}
          pictureUrl={user.profile_picture}
          username={user.username}
          onPasswordClick={openPasswordModal}
        />

        <div className="my-10 h-px bg-outline-variant" />
        <Friends />
      </section>

      {isPictureModalOpen && (
        <ProfilePictureEditor
          onClose={closePictureModal}
          onSave={updateProfilePicture}
          username={user.username}
        />
      )}

      {isPasswordModalOpen && (
        <ResetPasswordModal onClose={closePasswordModal} />
      )}
    </>
  );
};

export default Profile;
