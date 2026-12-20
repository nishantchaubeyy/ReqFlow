import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';

export default function useCollections() {
  const [collections, setCollections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const res = await api.get('/collections');
      setCollections(res.data.data.items);
      setError('');
    } catch {
      setError('Could not load collections.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  return { collections, loading, error, refresh, setCollections };
}
