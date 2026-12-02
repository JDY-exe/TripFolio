import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { getFromApi } from "../../utils/api";

interface AdminStatusResponse {
  isAdmin: boolean;
}

const Admin = () => {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const checkAdmin = async () => {
      try {
        const response = await getFromApi<AdminStatusResponse>(
          "/admin/status"
        );

        if (response.isAdmin) {
          setIsAdmin(true);
        } else {
          navigate("/my-trips", { replace: true });
        }
      } catch {
        navigate("/my-trips", { replace: true });
      } finally {
        setLoading(false);
      }
    };

    checkAdmin();
  }, [navigate]);

  if (loading) {
    return <div>Loading...</div>;
  }

  if (!isAdmin) {
    return null;
  }

  return (
    <div>
      <h1>Admin Dashboard</h1>
      <p>Welcome to the administration page.</p>
    </div>
  );
};

export default Admin;