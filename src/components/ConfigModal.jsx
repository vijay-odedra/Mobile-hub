import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';

export default function ConfigModal({ isOpen, onClose }) {
  const { firebaseStatus, appVersion, loadAllData } = useApp();
  const [configInfo, setConfigInfo] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState(null);

  useEffect(() => {
    if (isOpen) {
      fetch('/api/config/info')
        .then(res => res.json())
        .then(data => setConfigInfo(data))
        .catch(() => {});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleOpenFolder = async (type) => {
    try {
      if (window.electronAPI?.openFolder) {
        await window.electronAPI.openFolder(type);
      } else {
        await fetch('/api/open-system-folder', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ folderType: type })
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleRefreshCloud = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      await loadAllData();
      setSyncMessage(`Synced live with Firebase Project: ${firebaseStatus?.projectId || 'stockly-dcbdb'}`);
    } catch (e) {
      setSyncMessage('Sync note: ' + e.message);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="modal-overlay" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }} onClick={onClose}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '600px',
          width: '92%',
          borderRadius: '24px',
          padding: '28px',
          background: '#ffffff',
          boxShadow: '0 25px 60px rgba(0,0,0,0.18)',
          position: 'relative'
        }}
      >
        <button
          onClick={onClose}
          style={{
            position: 'absolute',
            top: '20px',
            right: '20px',
            background: '#f1f5f9',
            border: 'none',
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#64748b',
            fontSize: '1rem'
          }}
        >
          <i className="fas fa-times"></i>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '20px' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '18px',
              background: 'linear-gradient(135deg, #6d54fe 0%, #4338ca 100%)',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.6rem',
              boxShadow: '0 8px 18px rgba(109,84,254,0.3)'
            }}
          >
            <i className="fas fa-cloud"></i>
          </div>
          <div>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#1e1e2d', margin: 0 }}>
              Firebase Cloud &amp; System Config
            </h2>
            <span style={{ fontSize: '0.8rem', color: '#6d54fe', fontWeight: 700 }}>
              ● Stockly v{appVersion} • Centralized Cloud Firestore
            </span>
          </div>
        </div>

        <div style={{ background: '#f8fafc', borderRadius: '16px', padding: '16px', marginBottom: '20px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '0.84rem', marginBottom: '12px' }}>
            <div>
              <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Firebase Project ID:</span>
              <strong style={{ color: '#6d54fe' }}>{firebaseStatus?.projectId || 'stockly-dcbdb'}</strong>
            </div>
            <div>
              <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Connection Status:</span>
              <strong style={{ color: firebaseStatus?.online ? '#10b981' : '#f59e0b' }}>
                {firebaseStatus?.online ? (firebaseStatus?.fromCache ? 'Cached (Syncing)' : 'Live Connected') : 'Offline Mode (Local Cache)'}
              </strong>
            </div>
            <div>
              <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>App Version:</span>
              <strong style={{ color: '#1e1e2d' }}>v{appVersion}</strong>
            </div>
            <div>
              <span style={{ color: '#64748b', display: 'block', fontWeight: 600 }}>Synced Collections:</span>
              <strong style={{ color: '#1e1e2d' }}>products, bills, customers, repairs, staff, users</strong>
            </div>
          </div>

          {configInfo?.userDataDir && (
            <div style={{ marginTop: '8px' }}>
              <span style={{ color: '#64748b', fontSize: '0.76rem', fontWeight: 700, textTransform: 'uppercase', display: 'block', marginBottom: '2px' }}>
                Safe User Data &amp; Logs Directory (Preserved Across Updates):
              </span>
              <code style={{ fontSize: '0.8rem', color: '#1e293b', background: '#e2e8f0', padding: '4px 8px', borderRadius: '6px', wordBreak: 'break-all', display: 'block' }}>
                {configInfo.userDataDir}
              </code>
            </div>
          )}
        </div>

        {syncMessage && (
          <div style={{ background: '#ecfdf5', color: '#047857', padding: '10px 14px', borderRadius: '12px', fontSize: '0.84rem', fontWeight: 600, marginBottom: '16px', border: '1px solid #a7f3d0' }}>
            <i className="fas fa-check-circle" style={{ marginRight: '6px' }}></i> {syncMessage}
          </div>
        )}

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            onClick={() => handleOpenFolder('config')}
            style={{
              flex: '1 1 160px',
              padding: '12px 16px',
              background: '#6d54fe',
              color: 'white',
              border: 'none',
              borderRadius: '14px',
              fontWeight: 700,
              fontSize: '0.86rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              cursor: 'pointer'
            }}
          >
            <i className="fas fa-folder-open"></i> Config Folder
          </button>

          <button
            onClick={() => handleOpenFolder('logs')}
            style={{
              flex: '1 1 140px',
              padding: '12px 16px',
              background: '#f1f5f9',
              color: '#334155',
              border: '1px solid #cbd5e1',
              borderRadius: '14px',
              fontWeight: 700,
              fontSize: '0.86rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              cursor: 'pointer'
            }}
          >
            <i className="fas fa-file-alt"></i> Logs Folder
          </button>

          <button
            onClick={handleRefreshCloud}
            disabled={syncing}
            style={{
              flex: '1 1 140px',
              padding: '12px 16px',
              background: '#10b981',
              color: 'white',
              border: 'none',
              borderRadius: '14px',
              fontWeight: 700,
              fontSize: '0.86rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              cursor: 'pointer'
            }}
          >
            <i className={`fas fa-sync ${syncing ? 'fa-spin' : ''}`}></i> {syncing ? 'Syncing...' : 'Refresh Cloud'}
          </button>
        </div>
      </div>
    </div>
  );
}
