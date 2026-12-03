import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, refreshAuthToken } from '../services/api';
import { startOfflineSyncLoop, stopOfflineSyncLoop, processSyncQueue } from '../services/offlineSync';
import { registerBranchesFromServer, resolveBranchInfo } from '../utils/branchUtils';

const AuthContext = createContext({
  user: null,
  token: null,
  selectedRole: null,
  selectedRestaurant: null,
  isLoading: true,
  selectRole: () => {},
  login: async () => {},
  signup: async () => {},
  logout: async () => {},
  selectAdminRestaurant: async () => {},
  getActiveRestaurantId: () => '',
  getActiveBranchInfo: () => resolveBranchInfo(null),
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [selectedRole, setSelectedRole] = useState(null);
  const [selectedRestaurant, setSelectedRestaurant] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [storedToken, storedUser, storedRole, storedRest] = await Promise.all([
          AsyncStorage.getItem('auth_token'),
          AsyncStorage.getItem('auth_user'),
          AsyncStorage.getItem('selected_role'),
          AsyncStorage.getItem('admin_selected_restaurant'),
        ]);
        if (!mounted) return;
        let parsedUser = null;
        if (storedToken) setToken(storedToken);
        if (storedUser) {
          parsedUser = JSON.parse(storedUser);
          setUser(parsedUser);
        }
        if (storedRole) setSelectedRole(storedRole);
        if (storedRest && parsedUser?.role === 'SUPER_ADMIN') {
          setSelectedRestaurant(JSON.parse(storedRest));
        } else if (storedRest) {
          await AsyncStorage.removeItem('admin_selected_restaurant');
        }

        // Preload public restaurants from live backend DB
        try {
          const restRes = await api.get('/public/restaurants');
          const list = Array.isArray(restRes.data) ? restRes.data : restRes.data?.restaurants || [];
          if (mounted && list.length > 0) {
            registerBranchesFromServer(list);
          }
        } catch (_) {}
      } catch (_) {
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();

    startOfflineSyncLoop(api, refreshAuthToken);
    return () => {
      mounted = false;
      stopOfflineSyncLoop();
    };
  }, []);

  const selectRole = useCallback(async (role) => {
    setSelectedRole(role);
    if (role) {
      await AsyncStorage.setItem('selected_role', role);
    } else {
      await AsyncStorage.removeItem('selected_role');
    }
  }, []);

  const selectAdminRestaurant = useCallback(async (restaurant) => {
    setSelectedRestaurant(restaurant);
    if (restaurant) {
      await AsyncStorage.setItem('admin_selected_restaurant', JSON.stringify(restaurant));
    } else {
      await AsyncStorage.removeItem('admin_selected_restaurant');
    }
  }, []);

  const login = useCallback(async ({ email, password, role }) => {
    // Clear any stale branch selection before establishing a fresh session
    await AsyncStorage.removeItem('admin_selected_restaurant');
    setSelectedRestaurant(null);

    const res = await api.post('/auth/login', { email, password, role });
    const accessToken = res.data?.access_token || res.data?.token;
    const userData = res.data?.user || {
      email,
      role: res.data?.role || role,
      name: res.data?.name || email.split('@')[0],
      restaurant_id: res.data?.restaurant_id,
      restaurant_name: res.data?.restaurant_name,
    };

    if (accessToken) {
      await AsyncStorage.setItem('auth_token', accessToken);
      setToken(accessToken);
    }
    await AsyncStorage.setItem('auth_user', JSON.stringify(userData));
    setUser(userData);

    // Fetch public restaurants + assigned restaurant config to register accurate branch metadata
    try {
      const restRes = await api.get('/public/restaurants');
      const list = Array.isArray(restRes.data) ? restRes.data : restRes.data?.restaurants || [];
      registerBranchesFromServer(list);

      if (userData.restaurant_id && userData.role !== 'SUPER_ADMIN') {
        try {
          const ownRes = await api.get(`/restaurants/${userData.restaurant_id}`);
          if (ownRes?.data?.id) {
            registerBranchesFromServer([...list, ownRes.data]);
          }
        } catch (_) {}
      }
    } catch (_) {}

    processSyncQueue(api, refreshAuthToken);
    return userData;
  }, []);

  const signup = useCallback(async ({ name, email, password, role, restaurant_id }) => {
    const res = await api.post('/auth/signup', { name, email, password, role, restaurant_id });
    const accessToken = res.data?.access_token || res.data?.token;
    const userData = res.data?.user || {
      name,
      email,
      role,
      restaurant_id,
    };

    if (accessToken) {
      await AsyncStorage.setItem('auth_token', accessToken);
      setToken(accessToken);
      await AsyncStorage.setItem('auth_user', JSON.stringify(userData));
      setUser(userData);
    }
    return res.data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch (_) {}
    await AsyncStorage.multiRemove(['auth_token', 'auth_user', 'admin_selected_restaurant', 'selected_role']);
    setToken(null);
    setUser(null);
    setSelectedRestaurant(null);
    setSelectedRole(null);
  }, []);

  const getActiveRestaurantId = useCallback(() => {
    if (user?.role === 'SUPER_ADMIN') {
      if (selectedRestaurant?.id) return String(selectedRestaurant.id);
      if (user?.restaurant_id) return String(user.restaurant_id);
      return '';
    }
    // Non-SUPER_ADMIN users (CASHIER, HOTEL_ADMIN, MANAGER) are strictly locked to their server-assigned restaurant_id
    if (user?.restaurant_id) return String(user.restaurant_id);
    return '';
  }, [user, selectedRestaurant]);

  const getActiveBranchInfo = useCallback(() => {
    if (user?.role === 'SUPER_ADMIN' && selectedRestaurant) {
      return resolveBranchInfo(selectedRestaurant);
    }
    return resolveBranchInfo(user?.restaurant_id, user?.restaurant_name);
  }, [user, selectedRestaurant]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        selectedRole,
        selectedRestaurant,
        isLoading,
        selectRole,
        login,
        signup,
        logout,
        selectAdminRestaurant,
        getActiveRestaurantId,
        getActiveBranchInfo,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
