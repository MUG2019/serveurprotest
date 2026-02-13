/**
 * Context pour la gestion des tables et zones
 * Synchronisation temps réel avec le serveur
 */

import React, { createContext, useContext, useReducer, useEffect } from 'react';
import SocketService from '../services/SocketService';
import { fetchFromServer } from '../utils/api';

// Actions
const ACTIONS = {
  SET_TABLES: 'SET_TABLES',
  SET_ZONES: 'SET_ZONES',
  UPDATE_TABLE: 'UPDATE_TABLE',
  ADD_TABLE: 'ADD_TABLE',
  REMOVE_TABLE: 'REMOVE_TABLE',
  SET_SELECTED_ZONE: 'SET_SELECTED_ZONE',
  SET_LOADING: 'SET_LOADING',
  SET_ERROR: 'SET_ERROR',
};

// État initial
const initialState = {
  tables: [],
  zones: [],
  selectedZoneId: null,
  isLoading: false,
  error: null,
};

// Reducer
function tablesReducer(state, action) {
  switch (action.type) {
    case ACTIONS.SET_TABLES:
      return { ...state, tables: action.payload, error: null };

    case ACTIONS.SET_ZONES:
      return { ...state, zones: action.payload };

    case ACTIONS.UPDATE_TABLE:
      return {
        ...state,
        tables: state.tables.map((table) =>
          table.id === action.payload.id ? { ...table, ...action.payload } : table
        ),
      };

    case ACTIONS.ADD_TABLE:
      return { ...state, tables: [...state.tables, action.payload] };

    case ACTIONS.REMOVE_TABLE:
      return {
        ...state,
        tables: state.tables.filter((table) => table.id !== action.payload),
      };

    case ACTIONS.SET_SELECTED_ZONE:
      return { ...state, selectedZoneId: action.payload };

    case ACTIONS.SET_LOADING:
      return { ...state, isLoading: action.payload };

    case ACTIONS.SET_ERROR:
      return { ...state, error: action.payload };

    default:
      return state;
  }
}

// Context
const TablesContext = createContext(null);

// Provider
export function TablesProvider({ children }) {
  const [state, dispatch] = useReducer(tablesReducer, initialState);

  // Écouter les événements Socket
  useEffect(() => {
    const handleTableUpdate = (table) => {
      dispatch({ type: ACTIONS.UPDATE_TABLE, payload: table });
    };

    const handleTableCreated = (table) => {
      dispatch({ type: ACTIONS.ADD_TABLE, payload: table });
    };

    const handleTableDeleted = ({ id }) => {
      dispatch({ type: ACTIONS.REMOVE_TABLE, payload: id });
    };

    const handleTablesReset = ({ tables }) => {
      dispatch({ type: ACTIONS.SET_TABLES, payload: tables });
    };

    SocketService.on('table_updated', handleTableUpdate);
    SocketService.on('table_created', handleTableCreated);
    SocketService.on('table_deleted', handleTableDeleted);
    SocketService.on('tables_reset', handleTablesReset);

    return () => {
      SocketService.off('table_updated', handleTableUpdate);
      SocketService.off('table_created', handleTableCreated);
      SocketService.off('table_deleted', handleTableDeleted);
      SocketService.off('tables_reset', handleTablesReset);
    };
  }, []);

  // Actions
  const actions = {
    loadTables: async () => {
      dispatch({ type: ACTIONS.SET_LOADING, payload: true });
      try {
        const response = await fetchFromServer('/api/tables');
        const data = await response.json();

        if (data.success) {
          dispatch({ type: ACTIONS.SET_TABLES, payload: data.data });
        } else {
          dispatch({ type: ACTIONS.SET_ERROR, payload: data.error });
        }
      } catch (error) {
        dispatch({ type: ACTIONS.SET_ERROR, payload: error.message });
      } finally {
        dispatch({ type: ACTIONS.SET_LOADING, payload: false });
      }
    },

    loadZones: async () => {
      try {
        const response = await fetchFromServer('/api/zones');
        const data = await response.json();

        if (data.success) {
          dispatch({ type: ACTIONS.SET_ZONES, payload: data.data });
        }
      } catch (error) {
        console.error('Erreur chargement zones:', error);
      }
    },

    updateTableStatus: async (tableId, status) => {
      try {
        const response = await fetchFromServer(`/api/tables/${tableId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        });
        const data = await response.json();

        if (data.success) {
          dispatch({ type: ACTIONS.UPDATE_TABLE, payload: data.data });
          return data.data;
        } else {
          throw new Error(data.error);
        }
      } catch (error) {
        dispatch({ type: ACTIONS.SET_ERROR, payload: error.message });
        throw error;
      }
    },

    selectZone: (zoneId) => {
      dispatch({ type: ACTIONS.SET_SELECTED_ZONE, payload: zoneId });
    },

    getTablesByZone: (zoneId) => {
      if (!zoneId) return state.tables;
      return state.tables.filter((table) => table.zone_id === zoneId);
    },

    getTableById: (tableId) => {
      return state.tables.find((table) => table.id === tableId);
    },

    getAvailableTables: () => {
      return state.tables.filter((table) => table.status === 'available');
    },

    getOccupiedTables: () => {
      return state.tables.filter((table) => table.status === 'occupied');
    },
  };

  return (
    <TablesContext.Provider value={{ state, actions }}>
      {children}
    </TablesContext.Provider>
  );
}

// Hook personnalisé
export function useTables() {
  const context = useContext(TablesContext);
  if (!context) {
    throw new Error('useTables doit être utilisé dans un TablesProvider');
  }
  return context;
}

// Hooks spécifiques
export function useTablesByZone(zoneId) {
  const { state, actions } = useTables();
  return {
    tables: actions.getTablesByZone(zoneId),
    zones: state.zones,
    isLoading: state.isLoading,
    reload: actions.loadTables,
  };
}

export function useZones() {
  const { state, actions } = useTables();
  return {
    zones: state.zones,
    selectedZoneId: state.selectedZoneId,
    selectZone: actions.selectZone,
    reload: actions.loadZones,
  };
}

export default TablesContext;
