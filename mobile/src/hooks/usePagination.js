/**
 * Hook de pagination pour React Native
 * Fonctionne avec les donnees serveur et locales (hors-ligne)
 */

import { useState, useCallback, useMemo } from 'react';

/**
 * Hook de pagination universel
 * @param {Object} options - Options de configuration
 * @param {number} options.initialLimit - Nombre d'elements par page (defaut: 20)
 * @param {number} options.initialPage - Page initiale (defaut: 1)
 * @returns {Object} Etat et fonctions de pagination
 */
export function usePagination({ initialLimit = 999999, initialPage = 1 } = {}) {
  const [page, setPage] = useState(initialPage);
  const [limit, setLimit] = useState(initialLimit);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  // Calculs derives
  const totalPages = useMemo(() => Math.ceil(total / limit), [total, limit]);
  const hasNext = page < totalPages;
  const hasPrev = page > 1;
  const offset = (page - 1) * limit;
  const from = total > 0 ? offset + 1 : 0;
  const to = Math.min(offset + limit, total);

  // Charger la page suivante
  const nextPage = useCallback(() => {
    if (hasNext && !loading) {
      setPage(p => p + 1);
    }
  }, [hasNext, loading]);

  // Charger la page precedente
  const prevPage = useCallback(() => {
    if (hasPrev && !loading) {
      setPage(p => p - 1);
    }
  }, [hasPrev, loading]);

  // Aller a une page specifique
  const goToPage = useCallback((newPage) => {
    if (newPage >= 1 && newPage <= totalPages && !loading) {
      setPage(newPage);
    }
  }, [totalPages, loading]);

  // Changer la limite
  const changeLimit = useCallback((newLimit) => {
    setLimit(newLimit);
    setPage(1); // Reset a la premiere page
  }, []);

  // Mettre a jour le total (depuis la reponse API ou le compte local)
  const updateTotal = useCallback((newTotal) => {
    setTotal(newTotal);
  }, []);

  // Reset complet
  const reset = useCallback(() => {
    setPage(initialPage);
    setTotal(0);
    setLoading(false);
  }, [initialPage]);

  // Mettre a jour depuis une reponse API paginee
  const updateFromResponse = useCallback((response) => {
    if (response?.pagination) {
      setTotal(response.pagination.total);
      setPage(response.pagination.page);
    }
  }, []);

  // Objet de pagination pour affichage
  const pagination = useMemo(() => ({
    page,
    limit,
    total,
    totalPages,
    hasNext,
    hasPrev,
    from,
    to,
    offset
  }), [page, limit, total, totalPages, hasNext, hasPrev, from, to, offset]);

  // Parametres de requete pour l'API
  const queryParams = useMemo(() => ({
    page,
    limit
  }), [page, limit]);

  return {
    // Etat
    page,
    limit,
    total,
    totalPages,
    hasNext,
    hasPrev,
    offset,
    loading,
    pagination,
    queryParams,

    // Actions
    nextPage,
    prevPage,
    goToPage,
    changeLimit,
    updateTotal,
    updateFromResponse,
    reset,
    setLoading
  };
}

/**
 * Hook de pagination locale (pour donnees en memoire)
 * Ideal pour le mode hors-ligne
 * @param {Array} data - Donnees completes
 * @param {number} pageSize - Nombre d'elements par page
 * @returns {Object} Donnees paginées et controles
 */
export function useLocalPagination(data = [], pageSize = 999999) {
  const [displayCount, setDisplayCount] = useState(pageSize);

  // Donnees affichees (incrementales)
  const displayedData = useMemo(() => {
    return data.slice(0, displayCount);
  }, [data, displayCount]);

  // Verifier s'il y a plus de donnees
  const hasMore = displayCount < data.length;

  // Charger plus de donnees
  const loadMore = useCallback(() => {
    setDisplayCount(prev => Math.min(prev + pageSize, data.length));
  }, [data.length, pageSize]);

  // Reset
  const reset = useCallback(() => {
    setDisplayCount(pageSize);
  }, [pageSize]);

  // Pagination info
  const pagination = useMemo(() => ({
    loaded: displayedData.length,
    total: data.length,
    hasMore,
    progress: data.length > 0 ? (displayedData.length / data.length) * 100 : 0
  }), [displayedData.length, data.length, hasMore]);

  return {
    displayedData,
    hasMore,
    loadMore,
    reset,
    pagination,
    displayCount
  };
}

export default usePagination;
