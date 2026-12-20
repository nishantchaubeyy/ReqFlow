import { useState } from 'react';
import Layout from '../components/Layout';
import RequestBuilder from '../components/RequestBuilder';
import ResponseViewer from '../components/ResponseViewer';
import HistoryPanel from '../components/HistoryPanel';
import useCollections from '../hooks/useCollections';

// A request opened from a collection, with a client-side id so the builder reloads it.
export default function Workspace() {
  const [draft, setDraft] = useState(null);
  const [response, setResponse] = useState(null);
  const [apiErr, setApiErr] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const { collections } = useCollections();

  function loadRequest(req) {
    setDraft({ ...req, _loadedAt: Date.now() });
    setResponse(null);
    setApiErr(null);
  }

  function onExecuted(payload, err) {
    setResponse(payload || null);
    setApiErr(err || null);
  }

  return (
    <Layout onOpenHistory={() => setHistoryOpen(true)} onLoadRequest={loadRequest}>
      <RequestBuilder
        key={draft?._loadedAt || 'blank'}
        draft={draft}
        onExecuted={onExecuted}
        collections={collections}
      />
      <ResponseViewer response={response} error={apiErr} />
      <HistoryPanel
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        onReplayed={(payload) => { onExecuted(payload); setHistoryOpen(false); }}
      />
    </Layout>
  );
}
