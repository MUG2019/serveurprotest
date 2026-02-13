/**
 * Context pour la gestion des commandes et du panier
 * Gère l'état local et la synchronisation avec le serveur
 */

import React, { createContext, useContext, useReducer, useEffect } from 'react';
import SocketService from '../services/SocketService';
import { fetchFromServer } from '../utils/api';

// Actions
const ACTIONS = {
  SET_ORDERS: 'SET_ORDERS',
  ADD_ORDER: 'ADD_ORDER',
  UPDATE_ORDER: 'UPDATE_ORDER',
  REMOVE_ORDER: 'REMOVE_ORDER',
  SET_CART: 'SET_CART',
  ADD_TO_CART: 'ADD_TO_CART',
  UPDATE_CART_ITEM: 'UPDATE_CART_ITEM',
  REMOVE_FROM_CART: 'REMOVE_FROM_CART',
  CLEAR_CART: 'CLEAR_CART',
  SET_LOADING: 'SET_LOADING',
  SET_ERROR: 'SET_ERROR',
};

// État initial
const initialState = {
  orders: [],
  cart: [],
  currentTableId: null,
  isLoading: false,
  error: null,
};

// Reducer
function ordersReducer(state, action) {
  switch (action.type) {
    case ACTIONS.SET_ORDERS:
      return { ...state, orders: action.payload, error: null };

    case ACTIONS.ADD_ORDER:
      return { ...state, orders: [...state.orders, action.payload] };

    case ACTIONS.UPDATE_ORDER:
      return {
        ...state,
        orders: state.orders.map((order) =>
          order.id === action.payload.id ? { ...order, ...action.payload } : order
        ),
      };

    case ACTIONS.REMOVE_ORDER:
      return {
        ...state,
        orders: state.orders.filter((order) => order.id !== action.payload),
      };

    case ACTIONS.SET_CART:
      return { ...state, cart: action.payload };

    case ACTIONS.ADD_TO_CART:
      const existingIndex = state.cart.findIndex(
        (item) => item.id === action.payload.id &&
                  JSON.stringify(item.modifiers) === JSON.stringify(action.payload.modifiers)
      );

      if (existingIndex >= 0) {
        const updatedCart = [...state.cart];
        updatedCart[existingIndex].quantity += action.payload.quantity || 1;
        return { ...state, cart: updatedCart };
      }

      return { ...state, cart: [...state.cart, { ...action.payload, quantity: action.payload.quantity || 1 }] };

    case ACTIONS.UPDATE_CART_ITEM:
      return {
        ...state,
        cart: state.cart.map((item, index) =>
          index === action.payload.index ? { ...item, ...action.payload.updates } : item
        ),
      };

    case ACTIONS.REMOVE_FROM_CART:
      return {
        ...state,
        cart: state.cart.filter((_, index) => index !== action.payload),
      };

    case ACTIONS.CLEAR_CART:
      return { ...state, cart: [], currentTableId: null };

    case ACTIONS.SET_LOADING:
      return { ...state, isLoading: action.payload };

    case ACTIONS.SET_ERROR:
      return { ...state, error: action.payload };

    default:
      return state;
  }
}

// Context
const OrdersContext = createContext(null);

// Provider
export function OrdersProvider({ children }) {
  const [state, dispatch] = useReducer(ordersReducer, initialState);

  // Écouter les événements Socket pour les mises à jour temps réel
  useEffect(() => {
    const handleNewOrder = (order) => {
      dispatch({ type: ACTIONS.ADD_ORDER, payload: order });
    };

    const handleOrderUpdate = (order) => {
      dispatch({ type: ACTIONS.UPDATE_ORDER, payload: order });
    };

    const handleOrderDeleted = ({ id }) => {
      dispatch({ type: ACTIONS.REMOVE_ORDER, payload: id });
    };

    // S'abonner aux événements
    SocketService.on('new_order', handleNewOrder);
    SocketService.on('order_updated', handleOrderUpdate);
    SocketService.on('order_deleted', handleOrderDeleted);

    return () => {
      SocketService.off('new_order', handleNewOrder);
      SocketService.off('order_updated', handleOrderUpdate);
      SocketService.off('order_deleted', handleOrderDeleted);
    };
  }, []);

  // Actions exposées
  const actions = {
    loadOrders: async (filters = {}) => {
      dispatch({ type: ACTIONS.SET_LOADING, payload: true });
      try {
        const queryParams = new URLSearchParams(filters).toString();
        const response = await fetchFromServer(`/api/orders?${queryParams}`);
        const data = await response.json();

        if (data.success) {
          dispatch({ type: ACTIONS.SET_ORDERS, payload: data.data });
        } else {
          dispatch({ type: ACTIONS.SET_ERROR, payload: data.error });
        }
      } catch (error) {
        dispatch({ type: ACTIONS.SET_ERROR, payload: error.message });
      } finally {
        dispatch({ type: ACTIONS.SET_LOADING, payload: false });
      }
    },

    createOrder: async (orderData) => {
      dispatch({ type: ACTIONS.SET_LOADING, payload: true });
      try {
        const response = await fetchFromServer('/api/orders', {
          method: 'POST',
          body: JSON.stringify(orderData),
        });
        const data = await response.json();

        if (data.success) {
          dispatch({ type: ACTIONS.ADD_ORDER, payload: data.data });
          return data.data;
        } else {
          throw new Error(data.error);
        }
      } catch (error) {
        dispatch({ type: ACTIONS.SET_ERROR, payload: error.message });
        throw error;
      } finally {
        dispatch({ type: ACTIONS.SET_LOADING, payload: false });
      }
    },

    updateOrder: async (orderId, updates) => {
      try {
        const response = await fetchFromServer(`/api/orders/${orderId}`, {
          method: 'PATCH',
          body: JSON.stringify(updates),
        });
        const data = await response.json();

        if (data.success) {
          dispatch({ type: ACTIONS.UPDATE_ORDER, payload: data.data });
          return data.data;
        } else {
          throw new Error(data.error);
        }
      } catch (error) {
        dispatch({ type: ACTIONS.SET_ERROR, payload: error.message });
        throw error;
      }
    },

    // Actions panier
    addToCart: (item) => {
      dispatch({ type: ACTIONS.ADD_TO_CART, payload: item });
    },

    updateCartItem: (index, updates) => {
      dispatch({ type: ACTIONS.UPDATE_CART_ITEM, payload: { index, updates } });
    },

    removeFromCart: (index) => {
      dispatch({ type: ACTIONS.REMOVE_FROM_CART, payload: index });
    },

    clearCart: () => {
      dispatch({ type: ACTIONS.CLEAR_CART });
    },

    getCartTotal: () => {
      return state.cart.reduce((total, item) => {
        let itemTotal = item.price * item.quantity;
        if (item.modifiers) {
          item.modifiers.forEach((mod) => {
            itemTotal += (mod.price_adjustment || 0) * item.quantity;
          });
        }
        return total + itemTotal;
      }, 0);
    },

    getCartCount: () => {
      return state.cart.reduce((count, item) => count + item.quantity, 0);
    },
  };

  return (
    <OrdersContext.Provider value={{ state, actions }}>
      {children}
    </OrdersContext.Provider>
  );
}

// Hook personnalisé
export function useOrders() {
  const context = useContext(OrdersContext);
  if (!context) {
    throw new Error('useOrders doit être utilisé dans un OrdersProvider');
  }
  return context;
}

// Hooks spécifiques
export function useCart() {
  const { state, actions } = useOrders();
  return {
    items: state.cart,
    total: actions.getCartTotal(),
    count: actions.getCartCount(),
    addItem: actions.addToCart,
    updateItem: actions.updateCartItem,
    removeItem: actions.removeFromCart,
    clear: actions.clearCart,
  };
}

export function useActiveOrders() {
  const { state, actions } = useOrders();
  const activeOrders = state.orders.filter(
    (order) => order.status !== 'completed' && order.status !== 'cancelled'
  );
  return { orders: activeOrders, reload: actions.loadOrders };
}

export default OrdersContext;
