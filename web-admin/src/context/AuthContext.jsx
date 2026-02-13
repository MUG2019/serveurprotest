import { createContext, useContext, useState, useEffect } from 'react';
import { login as apiLogin, getMe } from '../api/auth';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [restaurants, setRestaurants] = useState([]);
  const [selectedRestaurant, setSelectedRestaurant] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('portal_token');
    if (token) {
      getMe()
        .then((data) => {
          setUser(data.user);
          setRestaurants(data.restaurants || []);
          const saved = localStorage.getItem('selected_restaurant');
          if (saved && data.restaurants?.find((r) => r.id === saved)) {
            setSelectedRestaurant(saved);
          } else if (data.user.restaurantId) {
            setSelectedRestaurant(data.user.restaurantId);
          } else if (data.restaurants?.length > 0) {
            setSelectedRestaurant(data.restaurants[0].id);
          }
        })
        .catch(() => {
          localStorage.removeItem('portal_token');
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = async (username, password) => {
    const data = await apiLogin(username, password);
    localStorage.setItem('portal_token', data.token);
    localStorage.setItem('portal_user', JSON.stringify(data.user));
    setUser(data.user);

    // Fetch restaurants
    const meData = await getMe();
    setRestaurants(meData.restaurants || []);
    const rid = data.user.restaurantId || meData.restaurants?.[0]?.id;
    if (rid) {
      setSelectedRestaurant(rid);
      localStorage.setItem('selected_restaurant', rid);
    }
    return data;
  };

  const logout = () => {
    localStorage.removeItem('portal_token');
    localStorage.removeItem('portal_user');
    localStorage.removeItem('selected_restaurant');
    setUser(null);
    setRestaurants([]);
    setSelectedRestaurant(null);
  };

  const selectRestaurant = (id) => {
    setSelectedRestaurant(id);
    localStorage.setItem('selected_restaurant', id);
  };

  return (
    <AuthContext.Provider
      value={{ user, restaurants, selectedRestaurant, selectRestaurant, login, logout, loading }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
