import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';

export default function useHistory() {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [method, setMethod] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async (p = page, m = method, q = search) => {
    setLoading(true);
    try {
      const params = { page: p, limit: 20 };
      if (m) params.method = m;
      if (q.trim()) params.search = q.trim();
      const res = await api.get('/history', { params });
      setItems(res.data.data.items);
      setTotal(res.data.data.total);
    } catch {
      /* keep last list */
    } finally {
      setLoading(false);
    }
  }, [page, method, search]);

  useEffect(() => { refresh(); }, [refresh]);

  return { items, total, page, setPage, method, setMethod, search, setSearch, loading, refresh };
}
