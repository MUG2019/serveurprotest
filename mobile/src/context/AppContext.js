/**
 * Context global de l'application
 * Gère l'état utilisateur, connexion, et appareil
 */

import React, { createContext, useContext, useReducer, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS, CONNECTION_MODE } from '../utils/constants';
import { clearAuthToken, setAuthToken } from '../utils/api';
import SocketService from '../services/SocketService';

// Actions
const ACTIONS = {
  SET_USER: 'SET_USER',
  SET_DEVICE_TYPE: 'SET_DEVICE_TYPE',
  SET_CONFIGURED: 'SET_CONFIGURED',
  SET_CONNECTION_STATUS: 'SET_CONNECTION_STATUS',
  SET_CONNECTION_MODE: 'SET_CONNECTION_MODE',
  SET_LOADING: 'SET_LOADING',
  SET_ESTABLISHMENT_INFO: 'SET_ESTABLISHMENT_INFO',
  LOGOUT: 'LOGOUT',
};

// Types d'établissements disponibles
const ESTABLISHMENT_TYPES = {
  restaurant: { label: 'Restaurant', icon: '🍽️' },
  bar: { label: 'Bar', icon: '🍺' },
  nightclub: { label: 'Boîte de nuit', icon: '🎉' },
  shisha_lounge: { label: 'Shisha Lounge', icon: '💨' },
  cafe: { label: 'Café', icon: '☕' },
  fast_food: { label: 'Fast Food', icon: '🍔' },
  hotel_restaurant: { label: 'Restaurant d\'hôtel', icon: '🏨' },
  other: { label: 'Autre', icon: '🏪' }
};

// État initial
const initialState = {
  currentUser: null,
  deviceType: null,
  isConfigured: false,
  isConnected: false,
  connectionMode: CONNECTION_MODE.LOCAL, // 'local' ou 'cloud'
  isLoading: false,
  establishmentInfo: null, // { name, type, typeLabel, typeIcon, ... }
};

// Reducer
function appReducer(state, action) {
  switch (action.type) {
    case ACTIONS.SET_USER:
      return { ...state, currentUser: action.payload };
    case ACTIONS.SET_DEVICE_TYPE:
      return { ...state, deviceType: action.payload };
    case ACTIONS.SET_CONFIGURED:
      return { ...state, isConfigured: action.payload };
    case ACTIONS.SET_CONNECTION_STATUS:
      return { ...state, isConnected: action.payload };
    case ACTIONS.SET_CONNECTION_MODE:
      return { ...state, connectionMode: action.payload };
    case ACTIONS.SET_LOADING:
      return { ...state, isLoading: action.payload };
    case ACTIONS.SET_ESTABLISHMENT_INFO:
      return { ...state, establishmentInfo: action.payload };
    case ACTIONS.LOGOUT:
      return { ...state, currentUser: null };
    default:
      return state;
  }
}

// Context
const AppContext = createContext(null);

// Provider
export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(appReducer, initialState);

  // Écouter les changements de connexion Socket
  useEffect(() => {
    const unsubscribe = SocketService.onConnectionChange((connected) => {
      dispatch({ type: ACTIONS.SET_CONNECTION_STATUS, payload: connected });
    });
    return unsubscribe;
  }, []);

  // Écouter les changements de mode de connexion
  useEffect(() => {
    const handleModeChange = (data) => {
      if (data && data.mode) {
        dispatch({ type: ACTIONS.SET_CONNECTION_MODE, payload: data.mode });
      }
    };

    SocketService.on('connection_mode_changed', handleModeChange);
    return () => SocketService.off('connection_mode_changed', handleModeChange);
  }, []);

  // Actions exposées
  const actions = {
    setUser: async (user) => {
      try {
        if (user) {
          await AsyncStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(user));
        } else {
          await AsyncStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
        }
        dispatch({ type: ACTIONS.SET_USER, payload: user });
      } catch (error) {
        console.error('Erreur lors de la sauvegarde utilisateur:', error);
      }
    },

    login: async (user, token, expiresIn) => {
      try {
        if (token) {
          await setAuthToken(token, expiresIn || '7d');
        }
        await AsyncStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(user));
        dispatch({ type: ACTIONS.SET_USER, payload: user });
      } catch (error) {
        console.error('Erreur lors du login:', error);
        throw error;
      }
    },

    logout: async () => {
      try {
        await clearAuthToken();
        await AsyncStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
        dispatch({ type: ACTIONS.LOGOUT });
      } catch (error) {
        console.error('Erreur lors de la déconnexion:', error);
      }
    },

    setDeviceType: async (deviceType) => {
      dispatch({ type: ACTIONS.SET_DEVICE_TYPE, payload: deviceType });
    },

    setConfigured: (configured) => {
      dispatch({ type: ACTIONS.SET_CONFIGURED, payload: configured });
    },

    setLoading: (loading) => {
      dispatch({ type: ACTIONS.SET_LOADING, payload: loading });
    },

    setEstablishmentInfo: (info) => {
      dispatch({ type: ACTIONS.SET_ESTABLISHMENT_INFO, payload: info });
    },

    // Récupérer les informations de l'établissement depuis le serveur
    fetchEstablishmentInfo: async () => {
      try {
        const { fetchFromServer } = require('../utils/api');
        const response = await fetchFromServer('/api/restaurant');
        const data = await response.json();
        if (data.success && data.data) {
          const info = {
            name: data.data.name,
            type: data.data.establishmentType || 'restaurant',
            typeLabel: data.data.establishmentTypeLabel || 'Restaurant',
            typeIcon: data.data.establishmentTypeIcon || '🍽️',
            address: data.data.address,
            phone: data.data.phone,
            email: data.data.email,
            currency: data.data.currency,
          };
          // Sauvegarder en local pour utilisation hors ligne
          await AsyncStorage.setItem(STORAGE_KEYS.ESTABLISHMENT_INFO, JSON.stringify(info));
          dispatch({ type: ACTIONS.SET_ESTABLISHMENT_INFO, payload: info });
          return info;
        }
      } catch (error) {
        console.error('Erreur lors de la récupération des infos établissement:', error);
        // Essayer de charger depuis le cache local
        try {
          const cached = await AsyncStorage.getItem(STORAGE_KEYS.ESTABLISHMENT_INFO);
          if (cached) {
            const info = JSON.parse(cached);
            dispatch({ type: ACTIONS.SET_ESTABLISHMENT_INFO, payload: info });
            return info;
          }
        } catch (e) {
          console.error('Erreur lecture cache:', e);
        }
      }
      return null;
    },
  };

  return (
    <AppContext.Provider value={{ state, actions }}>
      {children}
    </AppContext.Provider>
  );
}

// Hook personnalisé pour utiliser le context
export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp doit être utilisé dans un AppProvider');
  }
  return context;
}

// Hooks spécifiques pour faciliter l'accès
export function useCurrentUser() {
  const { state } = useApp();
  return state.currentUser;
}

export function useDeviceType() {
  const { state } = useApp();
  return state.deviceType;
}

export function useIsConnected() {
  const { state } = useApp();
  return state.isConnected;
}

export function useAuth() {
  const { state, actions } = useApp();
  return {
    user: state.currentUser,
    isAuthenticated: !!state.currentUser,
    login: actions.login,
    logout: actions.logout,
  };
}

// Hook pour récupérer les infos de l'établissement
export function useEstablishmentInfo() {
  const { state } = useApp();
  return state.establishmentInfo;
}

// Hook pour récupérer le nom de l'établissement (avec fallback)
export function useEstablishmentName() {
  const { state } = useApp();
  return state.establishmentInfo?.name || 'Serveur Pro';
}

// Hook pour récupérer le type d'établissement
export function useEstablishmentType() {
  const { state } = useApp();
  return {
    type: state.establishmentInfo?.type || 'restaurant',
    label: state.establishmentInfo?.typeLabel || 'Restaurant',
    icon: state.establishmentInfo?.typeIcon || '🍽️',
  };
}

// Hook pour récupérer la devise de l'établissement
export function useCurrency() {
  const { state } = useApp();
  return state.establishmentInfo?.currency || 'GNF';
}

// Hook pour formater les prix avec la devise de l'établissement
export function useFormatPrice() {
  const currency = useCurrency();
  return (price) => {
    return new Intl.NumberFormat('fr-FR').format(price || 0) + ' ' + currency;
  };
}

// Hook pour récupérer le mode de connexion (local/cloud)
export function useConnectionMode() {
  const { state } = useApp();
  return {
    mode: state.connectionMode,
    isCloud: state.connectionMode === CONNECTION_MODE.CLOUD,
    isLocal: state.connectionMode === CONNECTION_MODE.LOCAL,
    isConnected: state.isConnected,
  };
}

// Hook pour récupérer l'état de connexion complet
export function useConnectionStatus() {
  const { state } = useApp();
  return {
    isConnected: state.isConnected,
    connectionMode: state.connectionMode,
    isCloud: state.connectionMode === CONNECTION_MODE.CLOUD,
    isLocal: state.connectionMode === CONNECTION_MODE.LOCAL,
    isOffline: !state.isConnected,
  };
}

// Exporter les types d'établissements pour utilisation ailleurs
export { ESTABLISHMENT_TYPES };

export default AppContext;
