import { useState, useCallback } from 'react';

/**
 * Hook personnalisé pour gérer la pagination
 * @param {Object} options - Options de configuration
 * @param {number} options.initialPage - Page initiale (défaut: 1)
 * @param {number} options.initialLimit - Limite initiale (défaut: 25)
 * @returns {Object} État et fonctions de pagination
 */
export function usePagination({ initialPage = 1, initialLimit = 25 } = {}) {
  const [page, setPage] = useState(initialPage);
  const [limit, setLimit] = useState(initialLimit);
  const [pagination, setPagination] = useState(null);

  // Change de page
  const goToPage = useCallback((newPage) => {
    setPage(newPage);
  }, []);

  // Change la limite et retourne à la page 1
  const changeLimit = useCallback((newLimit) => {
    setLimit(newLimit);
    setPage(1);
  }, []);

  // Met à jour les infos de pagination depuis la réponse API
  const updateFromResponse = useCallback((response) => {
    if (response?.pagination) {
      setPagination(response.pagination);
    }
  }, []);

  // Reset à la page 1
  const reset = useCallback(() => {
    setPage(1);
    setPagination(null);
  }, []);

  // Paramètres de requête pour l'API
  const queryParams = {
    page,
    limit
  };

  return {
    page,
    limit,
    pagination,
    goToPage,
    changeLimit,
    updateFromResponse,
    reset,
    queryParams
  };
}

export default usePagination;
